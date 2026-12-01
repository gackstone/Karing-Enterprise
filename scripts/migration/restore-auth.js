const fs = require('fs');
const path = require('path');
const {
  BACKUP_ROOT,
  assertSourceDestinationSeparation,
  assertDestinationWriteConfirmed,
  createDestinationPgClient
} = require('./config');

async function runRestoreAuth() {
  console.log('====================================================================');
  console.log('KARING POS — PHASE 7 & 10: AUTHENTICATION & STAFF RESTORATION');
  console.log('====================================================================');

  assertDestinationWriteConfirmed();
  const { dst } = assertSourceDestinationSeparation();

  const authBackupSubdir = path.join(BACKUP_ROOT, 'authentication', 'authentication_backup');
  const publicUsersPath = path.join(authBackupSubdir, 'public_users.json');
  const authUsersPath = path.join(authBackupSubdir, 'auth_users.json');
  const authIdentitiesPath = path.join(authBackupSubdir, 'auth_identities.json');

  if (!fs.existsSync(publicUsersPath) || !fs.existsSync(authUsersPath)) {
    throw new Error('Missing authentication backup files. Run npm run backup:auth first.');
  }

  const publicUsers = JSON.parse(fs.readFileSync(publicUsersPath, 'utf8'));
  const authUsers = JSON.parse(fs.readFileSync(authUsersPath, 'utf8'));
  const authIdentities = JSON.parse(fs.readFileSync(authIdentitiesPath, 'utf8'));

  const client = await createDestinationPgClient(true);
  try {
    await client.query('BEGIN');

    // 1. Upsert public.users (Application Auth Table)
    for (const u of publicUsers) {
      await client.query(
        `INSERT INTO public.users (id, name, email, password_hash, role, is_active, last_login_at, created_at, updated_at)
         OVERRIDING SYSTEM VALUE
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name,
           email = EXCLUDED.email,
           password_hash = EXCLUDED.password_hash,
           role = EXCLUDED.role,
           is_active = EXCLUDED.is_active,
           last_login_at = EXCLUDED.last_login_at,
           updated_at = EXCLUDED.updated_at`,
        [
          u.id,
          u.name,
          u.email,
          u.password_hash,
          u.role,
          u.is_active,
          u.last_login_at,
          u.created_at,
          u.updated_at
        ]
      );
    }

    await client.query(
      `SELECT setval(pg_get_serial_sequence('public.users', 'id'), COALESCE((SELECT MAX(id) FROM public.users), 1), true)`
    );

    // 2. Synchronize into Supabase auth.users & auth.identities
    for (const au of authUsers) {
      await client.query(
        `INSERT INTO auth.users (
           instance_id, id, aud, role, email, encrypted_password,
           email_confirmed_at, last_sign_in_at, raw_app_meta_data, raw_user_meta_data,
           created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token,
           is_sso_user, is_anonymous
         ) VALUES (
           $1, $2, $3, $4, $5, $6,
           $7, $8, $9::jsonb, $10::jsonb,
           $11, $12, '', '', '', '',
           false, false
         )
         ON CONFLICT (id) DO UPDATE SET
           email = EXCLUDED.email,
           encrypted_password = EXCLUDED.encrypted_password,
           raw_app_meta_data = EXCLUDED.raw_app_meta_data,
           raw_user_meta_data = EXCLUDED.raw_user_meta_data,
           last_sign_in_at = EXCLUDED.last_sign_in_at,
           updated_at = EXCLUDED.updated_at`,
        [
          au.instance_id,
          au.id,
          au.aud,
          au.role,
          au.email,
          au.encrypted_password,
          au.email_confirmed_at,
          au.last_sign_in_at,
          JSON.stringify(au.raw_app_meta_data),
          JSON.stringify(au.raw_user_meta_data),
          au.created_at,
          au.updated_at
        ]
      );
    }

    for (const idRec of authIdentities) {
      await client.query(
        `INSERT INTO auth.identities (
           id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
         ) VALUES (
           $1, $2, $3, $4::jsonb, $5, $6, $7, $8
         )
         ON CONFLICT (id) DO UPDATE SET
           identity_data = EXCLUDED.identity_data,
           last_sign_in_at = EXCLUDED.last_sign_in_at,
           updated_at = EXCLUDED.updated_at`,
        [
          idRec.id,
          idRec.user_id,
          idRec.provider_id,
          JSON.stringify(idRec.identity_data),
          idRec.provider,
          idRec.last_sign_in_at,
          idRec.created_at,
          idRec.updated_at
        ]
      );
    }

    await client.query('COMMIT');

    // Verify counts and cashier FK integrity
    const pubCount = await client.query('SELECT COUNT(*)::int AS cnt FROM public.users');
    const authCount = await client.query('SELECT COUNT(*)::int AS cnt FROM auth.users');
    const orphanSales = await client.query(
      'SELECT COUNT(*)::int AS cnt FROM public.sales s LEFT JOIN public.users u ON s.cashier_id = u.id WHERE s.cashier_id IS NOT NULL AND u.id IS NULL'
    );

    console.log(
      `Restored ${pubCount.rows[0].cnt} public.users and synchronized ${authCount.rows[0].cnt} auth.users in ${dst.projectRef}.`
    );
    console.log(`Orphan cashier sales references: ${orphanSales.rows[0].cnt}`);

    return {
      destination_project_ref: dst.projectRef,
      restored_public_users: pubCount.rows[0].cnt,
      restored_auth_users: authCount.rows[0].cnt,
      orphan_cashier_sales: orphanSales.rows[0].cnt
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    await client.end();
  }
}

if (require.main === module) {
  runRestoreAuth()
    .then(() => console.log('Authentication restore completed successfully.'))
    .catch((err) => {
      console.error('Authentication restore failed:', err.message);
      process.exit(1);
    });
}

module.exports = { runRestoreAuth };
