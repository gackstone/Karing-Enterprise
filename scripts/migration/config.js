require('dotenv').config();
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Client } = require('pg');
const { createClient } = require('@supabase/supabase-js');

const ROOT_DIR = path.resolve(__dirname, '..', '..');
const BACKUP_ROOT = path.join(ROOT_DIR, 'karing-pos-backups');

function normalizeUrl(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw.trim().replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
}

function extractProjectRef(urlOrConn) {
  if (!urlOrConn) return '';
  const m1 = urlOrConn.match(/https?:\/\/([a-z0-9]+)\.supabase\.co/i);
  if (m1) return m1[1];
  const m2 = urlOrConn.match(/postgres\.([a-z0-9]+)[:@]/i);
  if (m2) return m2[1];
  return '';
}

function getSourceConfig() {
  const url = normalizeUrl(process.env.SOURCE_SUPABASE_URL || 'https://ycbmcjjbqvxrfkghozmg.supabase.co');
  const anonKey = process.env.SOURCE_SUPABASE_ANON_KEY || '';
  const serviceRoleKey = process.env.SOURCE_SUPABASE_SERVICE_ROLE_KEY || '';
  const dbUrl = process.env.SOURCE_DATABASE_URL || '';
  const projectRef = process.env.SOURCE_PROJECT_REF || extractProjectRef(url) || extractProjectRef(dbUrl) || 'ycbmcjjbqvxrfkghozmg';
  const snapshotRel = process.env.SOURCE_BACKUP_SNAPSHOT_PATH || 'backups/production_backup_pre_auth_demo.json';
  const snapshotPath = path.resolve(ROOT_DIR, snapshotRel);

  return {
    role: 'SOURCE_READ_ONLY',
    projectRef,
    url,
    anonKey,
    serviceRoleKey,
    dbUrl,
    snapshotPath
  };
}

function getDestinationConfig() {
  const url = normalizeUrl(
    process.env.DESTINATION_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL
  );
  const anonKey =
    process.env.DESTINATION_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    '';
  const publishableKey =
    process.env.DESTINATION_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    '';
  const secretKey =
    process.env.DESTINATION_SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    '';
  const serviceRoleKey =
    process.env.DESTINATION_SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    secretKey ||
    '';
  const dbUrl =
    process.env.DESTINATION_DATABASE_URL ||
    process.env.SUPABASE_DB_URL ||
    process.env.DATABASE_URL ||
    '';
  const sessionDbUrl =
    process.env.DESTINATION_SESSION_DATABASE_URL ||
    process.env.SUPABASE_DIRECT_DB_URL ||
    dbUrl.replace(':6543/', ':5432/');
  const projectRef =
    process.env.DESTINATION_PROJECT_REF ||
    extractProjectRef(url) ||
    extractProjectRef(dbUrl);

  return {
    role: 'DESTINATION_PRODUCTION',
    projectRef,
    url,
    anonKey,
    publishableKey,
    secretKey,
    serviceRoleKey,
    dbUrl,
    sessionDbUrl
  };
}

function assertSourceDestinationSeparation() {
  const src = getSourceConfig();
  const dst = getDestinationConfig();

  if (!dst.url || !dst.serviceRoleKey || !dst.dbUrl) {
    throw new Error(
      'Missing required DESTINATION configuration (DESTINATION_SUPABASE_URL, DESTINATION_SUPABASE_SERVICE_ROLE_KEY, DESTINATION_DATABASE_URL).'
    );
  }

  if (src.projectRef && dst.projectRef && src.projectRef === dst.projectRef) {
    throw new Error(
      `SAFETY VIOLATION: SOURCE project (${src.projectRef}) and DESTINATION project (${dst.projectRef}) must never be identical.`
    );
  }

  if (src.url && dst.url && src.url.toLowerCase() === dst.url.toLowerCase()) {
    throw new Error('SAFETY VIOLATION: SOURCE_SUPABASE_URL and DESTINATION_SUPABASE_URL are identical.');
  }

  return { src, dst };
}

function assertDestinationWriteConfirmed() {
  const args = process.argv.slice(2);
  const confirmedByFlag = args.includes('--confirm') || args.includes('--confirm-destination-write') || args.includes('-y');
  const confirmedByEnv = process.env.CONFIRM_RESTORE === 'true' || process.env.CONFIRM_DESTINATION_WRITE === 'true';

  if (!confirmedByFlag && !confirmedByEnv) {
    throw new Error(
      'Destination write operation requires explicit confirmation. Pass --confirm (or set CONFIRM_RESTORE=true) to authorize writing to the destination database.'
    );
  }
}

async function createDestinationPgClient(preferSessionMode = true) {
  const { dst } = assertSourceDestinationSeparation();
  const connStr = preferSessionMode && dst.sessionDbUrl ? dst.sessionDbUrl : dst.dbUrl;
  const client = new Client({
    connectionString: connStr,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 15000
  });
  await client.connect();
  return client;
}

function createDestinationSupabaseClient() {
  const { dst } = assertSourceDestinationSeparation();
  return createClient(dst.url, dst.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}

function ensureBackupDirectories() {
  const subdirs = [
    BACKUP_ROOT,
    path.join(BACKUP_ROOT, 'database'),
    path.join(BACKUP_ROOT, 'authentication'),
    path.join(BACKUP_ROOT, 'authentication', 'authentication_backup'),
    path.join(BACKUP_ROOT, 'storage'),
    path.join(BACKUP_ROOT, 'storage', 'files'),
    path.join(BACKUP_ROOT, 'storage', 'files', 'product-images'),
    path.join(BACKUP_ROOT, 'configuration'),
    path.join(BACKUP_ROOT, 'reports')
  ];
  for (const dir of subdirs) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return BACKUP_ROOT;
}

function sha256Buffer(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function sha256File(filePath) {
  const buf = fs.readFileSync(filePath);
  return sha256Buffer(buf);
}

function deterministicUuidFromUser(id, email) {
  const hash = crypto
    .createHash('sha256')
    .update(`karing-pos-user:${id}:${String(email || '').toLowerCase().trim()}`)
    .digest('hex');
  return [
    hash.slice(0, 8),
    hash.slice(8, 12),
    '4' + hash.slice(13, 16),
    'a' + hash.slice(17, 20),
    hash.slice(20, 32)
  ].join('-');
}

const APPLICATION_TABLES = [
  'users',
  'products',
  'customers',
  'suppliers',
  'employees',
  'expenses',
  'sales',
  'sale_items',
  'mpesa_transactions',
  'pos_settings',
  'audit_logs'
];

module.exports = {
  ROOT_DIR,
  BACKUP_ROOT,
  APPLICATION_TABLES,
  getSourceConfig,
  getDestinationConfig,
  assertSourceDestinationSeparation,
  assertDestinationWriteConfirmed,
  createDestinationPgClient,
  createDestinationSupabaseClient,
  ensureBackupDirectories,
  sha256Buffer,
  sha256File,
  deterministicUuidFromUser
};
