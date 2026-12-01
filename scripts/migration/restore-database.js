const fs = require('fs');
const path = require('path');
const {
  BACKUP_ROOT,
  APPLICATION_TABLES,
  assertSourceDestinationSeparation,
  assertDestinationWriteConfirmed,
  createDestinationPgClient
} = require('./config');

async function runRestoreDatabase() {
  console.log('====================================================================');
  console.log('KARING POS — PHASE 10: DEPENDENCY-AWARE DATABASE RESTORATION');
  console.log('====================================================================');

  assertDestinationWriteConfirmed();
  const { src, dst } = assertSourceDestinationSeparation();

  const dbDir = path.join(BACKUP_ROOT, 'database');
  const orderedSqlFiles = [
    'extensions.sql',
    'roles.sql',
    'schema.sql',
    'functions.sql',
    'data.sql',
    'policies.sql',
    'grants.sql',
    'sequences.sql',
    'migration_history.sql'
  ];

  for (const f of orderedSqlFiles) {
    const p = path.join(dbDir, f);
    if (!fs.existsSync(p)) {
      throw new Error(`Missing required database backup artifact: ${p}. Run npm run backup:database first.`);
    }
  }

  console.log(`[1/4] Connecting to DESTINATION PostgreSQL (${dst.projectRef})...`);
  const client = await createDestinationPgClient(true);

  const stepResults = [];
  try {
    const dbIdentity = await client.query('SELECT current_database() AS db, current_user AS usr, version() AS ver');
    console.log(
      `[INFO] Connected to destination DB: ${dbIdentity.rows[0].db} as ${dbIdentity.rows[0].usr}`
    );

    console.log('[2/4] Executing dependency-ordered SQL restoration scripts...');
    for (const file of orderedSqlFiles) {
      const filePath = path.join(dbDir, file);
      const sql = fs.readFileSync(filePath, 'utf8');
      const start = Date.now();
      await client.query(sql);
      const elapsedMs = Date.now() - start;
      console.log(`  - Applied ${file.padEnd(24)} (${elapsedMs} ms)`);
      stepResults.push({ file, status: 'APPLIED', elapsed_ms: elapsedMs });
    }

    // Reload PostgREST schema cache so REST endpoints & RPCs are immediately live
    await client.query("NOTIFY pgrst, 'reload schema';");

    console.log('[3/4] Verifying restored destination table counts & sequence states...');
    const restoredCounts = {};
    const sequenceStates = {};

    for (const table of APPLICATION_TABLES) {
      const countRes = await client.query(`SELECT COUNT(*)::int AS cnt, COALESCE(MAX(id), 0)::bigint AS max_id FROM public.${table}`);
      const seqRes = await client.query(
        `SELECT last_value::bigint AS last_val, is_called FROM public.${table}_id_seq`
      );
      restoredCounts[table] = countRes.rows[0].cnt;
      sequenceStates[table] = {
        max_id: Number(countRes.rows[0].max_id),
        sequence_last_value: Number(seqRes.rows[0].last_val),
        is_called: Boolean(seqRes.rows[0].is_called)
      };
      console.log(
        `  - public.${table.padEnd(20)}: ${String(restoredCounts[table]).padStart(5)} rows (max_id=${sequenceStates[table].max_id}, seq=${sequenceStates[table].sequence_last_value})`
      );
    }

    console.log('[4/4] Database restoration completed successfully.');
    return {
      destination_project_ref: dst.projectRef,
      source_project_ref: src.projectRef,
      restored_at: new Date().toISOString(),
      steps: stepResults,
      restored_table_counts: restoredCounts,
      sequence_states: sequenceStates
    };
  } finally {
    await client.end();
  }
}

if (require.main === module) {
  runRestoreDatabase()
    .then(() => console.log('Database restore finished successfully.'))
    .catch((err) => {
      console.error('Database restore failed:', err.message);
      process.exit(1);
    });
}

module.exports = { runRestoreDatabase };
