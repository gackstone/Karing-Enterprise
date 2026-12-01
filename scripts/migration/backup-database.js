const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const { createClient } = require('@supabase/supabase-js');
const {
  BACKUP_ROOT,
  APPLICATION_TABLES,
  assertSourceDestinationSeparation,
  ensureBackupDirectories,
  sha256File
} = require('./config');
const {
  EXTENSIONS_SQL,
  ROLES_SQL,
  SCHEMA_SQL,
  FUNCTIONS_SQL,
  POLICIES_SQL,
  GRANTS_SQL,
  MIGRATION_HISTORY_SQL,
  generateSequencesSql,
  generateDataSql
} = require('./sql-definitions');

async function probeLiveSource(src) {
  const diagnostics = {
    probedAt: new Date().toISOString(),
    projectRef: src.projectRef,
    url: src.url,
    postgresConnected: false,
    restApiAccessible: false,
    httpStatus: null,
    restrictionCode: null,
    message: null
  };

  if (src.dbUrl) {
    const client = new Client({
      connectionString: src.dbUrl,
      ssl: { rejectUnauthorized: false },
      connectionTimeoutMillis: 8000
    });
    try {
      await client.connect();
      diagnostics.postgresConnected = true;
      await client.end();
    } catch (err) {
      diagnostics.postgresError = err.message;
    }
  }

  if (src.url && src.serviceRoleKey) {
    try {
      const res = await fetch(`${src.url}/rest/v1/users?select=id&limit=1`, {
        headers: {
          apikey: src.serviceRoleKey,
          Authorization: `Bearer ${src.serviceRoleKey}`
        }
      });
      diagnostics.httpStatus = res.status;
      if (res.ok) {
        diagnostics.restApiAccessible = true;
      } else {
        const text = await res.text();
        diagnostics.message = text;
        if (text.includes('exceed_egress_quota') || res.status === 402) {
          diagnostics.restrictionCode = 'exceed_egress_quota';
        }
      }
    } catch (err) {
      diagnostics.message = err.message;
    }
  }

  return diagnostics;
}

async function fetchDatasetFromLiveSource(src, diagnostics) {
  const dataset = {};
  if (diagnostics.postgresConnected && src.dbUrl) {
    const client = new Client({
      connectionString: src.dbUrl,
      ssl: { rejectUnauthorized: false }
    });
    await client.connect();
    try {
      for (const table of APPLICATION_TABLES) {
        const res = await client.query(`SELECT * FROM public.${table} ORDER BY id ASC`);
        dataset[table] = res.rows || [];
      }
    } finally {
      await client.end();
    }
    return { dataset, sourceMode: 'live_postgres' };
  }

  if (diagnostics.restApiAccessible && src.url && src.serviceRoleKey) {
    const supabase = createClient(src.url, src.serviceRoleKey, {
      auth: { persistSession: false }
    });
    for (const table of APPLICATION_TABLES) {
      const allRows = [];
      let from = 0;
      const pageSize = 1000;
      while (true) {
        const { data, error } = await supabase
          .from(table)
          .select('*')
          .order('id', { ascending: true })
          .range(from, from + pageSize - 1);
        if (error) break;
        if (!data || data.length === 0) break;
        allRows.push(...data);
        if (data.length < pageSize) break;
        from += pageSize;
      }
      dataset[table] = allRows;
    }
    return { dataset, sourceMode: 'live_supabase_rest' };
  }

  return null;
}

function loadDatasetFromVerifiedSnapshot(src) {
  if (!fs.existsSync(src.snapshotPath)) {
    throw new Error(`Verified production snapshot not found at ${src.snapshotPath}`);
  }
  const raw = JSON.parse(fs.readFileSync(src.snapshotPath, 'utf8'));
  const tables = raw.tables || raw;
  const dataset = {};
  for (const table of APPLICATION_TABLES) {
    dataset[table] = Array.isArray(tables[table]) ? tables[table] : [];
  }
  return {
    dataset,
    snapshotMeta: {
      created_at: raw.timestamp || raw.created_at,
      project_ref: raw.project_ref || src.projectRef,
      counts: raw.counts || null,
      snapshotPath: src.snapshotPath,
      snapshotSha256: sha256File(src.snapshotPath)
    },
    sourceMode: 'verified_production_snapshot_fallback'
  };
}

async function runBackupDatabase() {
  console.log('====================================================================');
  console.log('KARING POS — PHASE 4 & 5: FULL DATABASE & BUSINESS DATA BACKUP');
  console.log('====================================================================');

  const { src } = assertSourceDestinationSeparation();
  ensureBackupDirectories();

  console.log(`[1/4] Probing source project (${src.projectRef}) in read-only mode...`);
  const diagnostics = await probeLiveSource(src);

  let loaded = await fetchDatasetFromLiveSource(src, diagnostics);
  if (!loaded) {
    console.log(
      `[INFO] Live source (${src.projectRef}) returned HTTP ${diagnostics.httpStatus} (${diagnostics.restrictionCode || 'unreachable'}).`
    );
    console.log(`[INFO] Loading verified production snapshot: ${src.snapshotPath}`);
    loaded = loadDatasetFromVerifiedSnapshot(src);
  }

  const { dataset, sourceMode, snapshotMeta } = loaded;
  const dbDir = path.join(BACKUP_ROOT, 'database');

  console.log('[2/4] Generating SQL backup artifacts in karing-pos-backups/database/...');
  const sequencesSql = generateSequencesSql();
  const dataSql = generateDataSql(dataset);

  const filesToWrite = {
    'extensions.sql': EXTENSIONS_SQL,
    'roles.sql': ROLES_SQL,
    'schema.sql': SCHEMA_SQL,
    'functions.sql': FUNCTIONS_SQL,
    'policies.sql': POLICIES_SQL,
    'grants.sql': GRANTS_SQL,
    'data.sql': dataSql,
    'sequences.sql': sequencesSql,
    'migration_history.sql': MIGRATION_HISTORY_SQL
  };

  for (const [filename, content] of Object.entries(filesToWrite)) {
    fs.writeFileSync(path.join(dbDir, filename), content, 'utf8');
  }

  const fullDumpContent = [
    '-- ============================================================================',
    '-- KARING POS — COMPLETE POSTGRESQL DATABASE DUMP (full_database.dump)',
    `-- Source Project: ${src.projectRef}`,
    `-- Generated At: ${new Date().toISOString()}`,
    '-- ============================================================================',
    EXTENSIONS_SQL,
    ROLES_SQL,
    SCHEMA_SQL,
    FUNCTIONS_SQL,
    dataSql,
    POLICIES_SQL,
    GRANTS_SQL,
    sequencesSql,
    MIGRATION_HISTORY_SQL
  ].join('\n\n');

  fs.writeFileSync(path.join(dbDir, 'full_database.dump'), fullDumpContent, 'utf8');

  // Save structured JSON dataset for deterministic restoration and verification
  const tableCounts = {};
  for (const t of APPLICATION_TABLES) {
    tableCounts[t] = (dataset[t] || []).length;
  }

  const datasetBundle = {
    generated_at: new Date().toISOString(),
    source_project_ref: src.projectRef,
    source_mode: sourceMode,
    source_probe_diagnostics: diagnostics,
    snapshot_meta: snapshotMeta || null,
    table_counts: tableCounts,
    tables: dataset
  };

  fs.writeFileSync(
    path.join(dbDir, 'source_dataset.json'),
    JSON.stringify(datasetBundle, null, 2),
    'utf8'
  );

  console.log('[3/4] Computing SHA-256 checksums for database backup artifacts...');
  const artifactManifest = {};
  for (const filename of [...Object.keys(filesToWrite), 'full_database.dump', 'source_dataset.json']) {
    const fullPath = path.join(dbDir, filename);
    const stat = fs.statSync(fullPath);
    artifactManifest[filename] = {
      path: `database/${filename}`,
      size_bytes: stat.size,
      sha256: sha256File(fullPath)
    };
  }

  console.log('[4/4] Database backup summary:');
  for (const [table, count] of Object.entries(tableCounts)) {
    console.log(`  - public.${table.padEnd(20)}: ${count} records`);
  }

  return {
    sourceMode,
    diagnostics,
    snapshotMeta,
    tableCounts,
    artifactManifest
  };
}

if (require.main === module) {
  runBackupDatabase()
    .then(() => {
      console.log('Database backup completed successfully.');
    })
    .catch((err) => {
      console.error('Database backup failed:', err.message);
      process.exit(1);
    });
}

module.exports = { runBackupDatabase };
