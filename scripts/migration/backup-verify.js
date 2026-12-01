const fs = require('fs');
const path = require('path');
const {
  ROOT_DIR,
  BACKUP_ROOT,
  APPLICATION_TABLES,
  assertSourceDestinationSeparation,
  ensureBackupDirectories,
  sha256File
} = require('./config');

function walkFiles(dir, baseDir = dir, list = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(baseDir, full).replace(/\\/g, '/');
    if (entry.isDirectory()) {
      if (entry.name === 'snapshots') continue;
      walkFiles(full, baseDir, list);
    } else if (entry.isFile() && rel !== 'backup-manifest.json') {
      const stat = fs.statSync(full);
      list.push({
        path: rel,
        size_bytes: stat.size,
        sha256: sha256File(full)
      });
    }
  }
  return list;
}

async function runBackupVerify() {
  console.log('====================================================================');
  console.log('KARING POS — PHASE 11 & 12: BACKUP VERIFICATION & MANIFEST GENERATION');
  console.log('====================================================================');

  const { src, dst } = assertSourceDestinationSeparation();
  ensureBackupDirectories();

  const configDir = path.join(BACKUP_ROOT, 'configuration');
  const reportsDir = path.join(BACKUP_ROOT, 'reports');

  // 1. Write configuration/environment_template.txt (redacted template)
  const envExamplePath = path.join(ROOT_DIR, '.env.example');
  const envTemplateContent = fs.existsSync(envExamplePath)
    ? fs.readFileSync(envExamplePath, 'utf8')
    : '# Environment Template\nSUPABASE_URL=\nSUPABASE_SERVICE_ROLE_KEY=\n';
  fs.writeFileSync(path.join(configDir, 'environment_template.txt'), envTemplateContent, 'utf8');

  // 2. Write configuration/project_manifest.json
  const projectManifest = {
    application_name: 'Karing Enterprise POS',
    repository: 'https://github.com/gackstonew-lgtm/POS-SYSTEM.git',
    production_domain: 'https://www.karingpos.shop',
    architecture: {
      frontend: 'Static HTML5 / Vanilla JS SPA-style MPA (index.html, pos.html, products.html, inventory.html, sales.html, receipts.html, customers.html, suppliers.html, expenses.html, employees.html, reports.html, users.html)',
      backend: 'Consolidated Vercel Serverless Functions (/api/auth.js, /api/checkout.js, /api/dashboard.js, /api/entities.js, /api/mpesa.js, /api/products.js) backed by lib/*.js',
      database: 'Supabase PostgreSQL 17 with @supabase/supabase-js & pg',
      storage: 'Supabase Storage (bucket: product-images)',
      authentication: 'Custom bcryptjs + jsonwebtoken (public.users) + synchronized Supabase Auth (auth.users)'
    },
    source_supabase_project: {
      project_ref: src.projectRef,
      url: src.url,
      role: 'Historical Source (Read-Only)'
    },
    destination_supabase_project: {
      project_ref: dst.projectRef,
      url: dst.url,
      rest_api_url: `${dst.url}/rest/v1/`,
      region: 'eu-central-1 (aws-1-eu-central-1.pooler.supabase.com)',
      role: 'Active Production Target'
    },
    discovered_application_tables: APPLICATION_TABLES
  };
  fs.writeFileSync(
    path.join(configDir, 'project_manifest.json'),
    JSON.stringify(projectManifest, null, 2),
    'utf8'
  );

  // 3. Write configuration/integration_manifest.json
  const integrationManifest = {
    generated_at: new Date().toISOString(),
    payment_gateways: {
      primary_mpesa_gateway: {
        provider: 'PayHero Kenya (V2 API)',
        module: 'lib/payhero.js',
        base_url: process.env.PAYHERO_API_BASE_URL || 'https://backend.payhero.co.ke/api/v2',
        account_id: process.env.PAYHERO_ACCOUNT_ID || '11417',
        channel_id: process.env.PAYHERO_CHANNEL_ID || '11461',
        till_number: process.env.PAYHERO_TILL_NUMBER || '1701760',
        callback_url: process.env.PAYHERO_CALLBACK_URL || 'https://www.karingpos.shop/api/mpesa-callback',
        configured: Boolean(process.env.PAYHERO_BASIC_AUTH_TOKEN || process.env.PAYHERO_API_USERNAME)
      },
      fallback_mpesa_gateway: {
        provider: 'Safaricom Daraja Lipa Na M-Pesa Online',
        module: 'lib/mpesa.js',
        environment: process.env.MPESA_ENVIRONMENT || 'sandbox',
        callback_url: process.env.MPESA_CALLBACK_URL || 'https://www.karingpos.shop/api/mpesa-callback'
      }
    },
    deployment: {
      platform: 'Vercel',
      config_file: 'vercel.json',
      consolidated_serverless_routes: 6,
      rewrite_rules_count: 14
    }
  };
  fs.writeFileSync(
    path.join(configDir, 'integration_manifest.json'),
    JSON.stringify(integrationManifest, null, 2),
    'utf8'
  );

  // 4. Write karing-pos-backups/README.md
  const readmeContent = `# Karing POS — Complete Disaster Recovery & Cross-Account Migration Bundle

## Overview
This directory contains the complete, verified backup and restoration bundle for **Karing Enterprise POS** (\`https://www.karingpos.shop\`), migrating from source project \`${src.projectRef}\` to destination production project \`${dst.projectRef}\`.

## Directory Structure
- \`backup-manifest.json\`: Master manifest with SHA-256 checksums for every artifact in this bundle.
- \`database/\`:
  - \`full_database.dump\`: Complete self-contained SQL restoration dump.
  - \`schema.sql\`: Table definitions, foreign keys, constraints, and performance indexes.
  - \`data.sql\`: Idempotent \`INSERT ... OVERRIDING SYSTEM VALUE\` statements preserving all primary keys and timestamps.
  - \`roles.sql\`: PostgreSQL role setup (\`anon\`, \`authenticated\`, \`service_role\`).
  - \`extensions.sql\`: PostgreSQL extensions (\`uuid-ossp\`, \`pgcrypto\`, \`pg_trgm\`).
  - \`sequences.sql\`: Sequence synchronization (\`setval\`) for all \`BIGSERIAL\` primary keys.
  - \`functions.sql\`: Database RPCs (\`normalize_barcode\`, \`lookup_product_by_barcode\`, \`execute_query\`) and triggers (\`set_updated_at\`).
  - \`policies.sql\`: Row Level Security (RLS) enablement and policies for \`public.*\` and \`storage.objects\`.
  - \`grants.sql\`: Table, schema, and sequence privilege grants.
  - \`migration_history.sql\`: Migration tracking table (\`public.schema_migrations\`).
- \`authentication/\`:
  - \`auth_manifest.json\`: Staff authentication manifest and role breakdown.
  - \`authentication_backup/\`: Exported \`public.users\`, \`auth.users\`, \`auth.identities\`, role permissions matrix, and recovery guide.
- \`storage/\`:
  - \`bucket_manifest.json\`: Storage bucket configuration (\`product-images\`).
  - \`storage_objects.json\`: Object inventory, SHA-256 checksums, and URL mappings.
  - \`files/product-images/\`: Binary image assets.
- \`configuration/\`:
  - \`environment_template.txt\`: Redacted environment variable template.
  - \`project_manifest.json\`: Architecture and project metadata.
  - \`integration_manifest.json\`: PayHero, M-Pesa, and Vercel integration metadata.
- \`reports/\`:
  - \`backup_report.json\`: Backup execution and completeness report.
  - \`restore_report.json\`: Destination restoration execution report.
  - \`integrity_report.json\`: Source-vs-destination record count, sequence, FK, auth, financial, and storage SHA-256 verification report.

## Automated Commands
\`\`\`bash
npm run backup:full
npm run backup:database
npm run backup:storage
npm run backup:auth
npm run backup:verify
npm run restore:database -- --confirm
npm run restore:auth -- --confirm
npm run restore:storage -- --confirm
npm run restore:verify
npm run restore:full -- --confirm
\`\`\`
`;
  fs.writeFileSync(path.join(BACKUP_ROOT, 'README.md'), readmeContent, 'utf8');

  // 5. Verify required files exist and are non-empty
  const requiredRelativeFiles = [
    'README.md',
    'database/full_database.dump',
    'database/schema.sql',
    'database/data.sql',
    'database/roles.sql',
    'database/extensions.sql',
    'database/sequences.sql',
    'database/functions.sql',
    'database/policies.sql',
    'database/grants.sql',
    'database/migration_history.sql',
    'authentication/auth_manifest.json',
    'storage/bucket_manifest.json',
    'storage/storage_objects.json',
    'configuration/environment_template.txt',
    'configuration/project_manifest.json',
    'configuration/integration_manifest.json'
  ];

  const missingOrEmpty = [];
  for (const rel of requiredRelativeFiles) {
    const p = path.join(BACKUP_ROOT, rel);
    if (!fs.existsSync(p) || fs.statSync(p).size === 0) {
      missingOrEmpty.push(rel);
    }
  }

  if (missingOrEmpty.length > 0) {
    throw new Error(`Backup verification failed. Missing or empty files: ${missingOrEmpty.join(', ')}`);
  }

  // Load dataset & manifests for summary report
  const sourceDataset = JSON.parse(
    fs.readFileSync(path.join(BACKUP_ROOT, 'database', 'source_dataset.json'), 'utf8')
  );
  const authManifest = JSON.parse(
    fs.readFileSync(path.join(BACKUP_ROOT, 'authentication', 'auth_manifest.json'), 'utf8')
  );
  const storageManifest = JSON.parse(
    fs.readFileSync(path.join(BACKUP_ROOT, 'storage', 'storage_objects.json'), 'utf8')
  );

  // Calculate financial summary from backed-up sales
  const sales = (sourceDataset.tables && sourceDataset.tables.sales) || [];
  let paidRevenue = 0;
  let pendingRevenue = 0;
  let totalDiscount = 0;
  let totalTax = 0;
  for (const s of sales) {
    const tot = Number(s.total || 0);
    if (s.payment_status === 'paid') paidRevenue += tot;
    else pendingRevenue += tot;
    totalDiscount += Number(s.discount || 0);
    totalTax += Number(s.tax || 0);
  }

  const backupReport = {
    status: 'VERIFIED_COMPLETE',
    verified_at: new Date().toISOString(),
    source_project_ref: src.projectRef,
    destination_project_ref: dst.projectRef,
    source_mode: sourceDataset.source_mode,
    source_probe_diagnostics: sourceDataset.source_probe_diagnostics,
    snapshot_meta: sourceDataset.snapshot_meta,
    table_record_counts: sourceDataset.table_counts,
    financial_summary: {
      total_sales_count: sales.length,
      paid_sales_count: sales.filter((s) => s.payment_status === 'paid').length,
      pending_sales_count: sales.filter((s) => s.payment_status === 'pending').length,
      paid_revenue_ksh: Number(paidRevenue.toFixed(2)),
      pending_revenue_ksh: Number(pendingRevenue.toFixed(2)),
      total_discount_ksh: Number(totalDiscount.toFixed(2)),
      total_tax_ksh: Number(totalTax.toFixed(2))
    },
    authentication_summary: {
      total_staff_accounts: authManifest.total_staff_accounts,
      roles_breakdown: authManifest.roles_breakdown
    },
    storage_summary: {
      buckets_count: 1,
      total_objects_staged: storageManifest.total_objects_staged,
      extracted_inline_base64_images: storageManifest.extracted_inline_base64_images,
      local_repository_product_assets: storageManifest.local_repository_product_assets,
      source_http_402_restricted_urls_count: (storageManifest.source_http_402_restricted_urls || []).length,
      source_http_402_restricted_urls: storageManifest.source_http_402_restricted_urls || []
    }
  };

  fs.writeFileSync(
    path.join(reportsDir, 'backup_report.json'),
    JSON.stringify(backupReport, null, 2),
    'utf8'
  );

  const allFiles = walkFiles(BACKUP_ROOT);
  const backupManifest = {
    manifest_version: '1.0.0',
    generated_at: new Date().toISOString(),
    application: 'Karing Enterprise POS',
    source_project_ref: src.projectRef,
    destination_project_ref: dst.projectRef,
    total_files: allFiles.length,
    total_size_bytes: allFiles.reduce((acc, f) => acc + f.size_bytes, 0),
    files: allFiles
  };

  fs.writeFileSync(
    path.join(BACKUP_ROOT, 'backup-manifest.json'),
    JSON.stringify(backupManifest, null, 2),
    'utf8'
  );

  // Also record a timestamped snapshot metadata entry
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const snapshotDir = path.join(BACKUP_ROOT, 'snapshots', ts);
  fs.mkdirSync(snapshotDir, { recursive: true });
  fs.writeFileSync(
    path.join(snapshotDir, 'backup-manifest.json'),
    JSON.stringify(backupManifest, null, 2),
    'utf8'
  );
  fs.writeFileSync(
    path.join(snapshotDir, 'backup_report.json'),
    JSON.stringify(backupReport, null, 2),
    'utf8'
  );

  console.log(`Verified ${allFiles.length} backup files (${backupManifest.total_size_bytes} bytes total) with SHA-256 checksums.`);
  return { backupManifest, backupReport };
}

if (require.main === module) {
  runBackupVerify()
    .then(() => console.log('Backup verification completed successfully.'))
    .catch((err) => {
      console.error('Backup verification failed:', err.message);
      process.exit(1);
    });
}

module.exports = { runBackupVerify };
