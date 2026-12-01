const fs = require('fs');
const path = require('path');
const {
  BACKUP_ROOT,
  assertSourceDestinationSeparation,
  assertDestinationWriteConfirmed,
  createDestinationSupabaseClient,
  createDestinationPgClient,
  sha256Buffer
} = require('./config');

async function runRestoreStorage() {
  console.log('====================================================================');
  console.log('KARING POS — PHASE 6 & 10: SUPABASE STORAGE & IMAGE RESTORATION');
  console.log('====================================================================');

  assertDestinationWriteConfirmed();
  const { src, dst } = assertSourceDestinationSeparation();

  const storageDir = path.join(BACKUP_ROOT, 'storage');
  const bucketManifestPath = path.join(storageDir, 'bucket_manifest.json');
  const objectsManifestPath = path.join(storageDir, 'storage_objects.json');

  if (!fs.existsSync(bucketManifestPath) || !fs.existsSync(objectsManifestPath)) {
    throw new Error('Missing storage backup manifests. Run npm run backup:storage first.');
  }

  const bucketManifest = JSON.parse(fs.readFileSync(bucketManifestPath, 'utf8'));
  const objectsManifest = JSON.parse(fs.readFileSync(objectsManifestPath, 'utf8'));

  const supabase = createDestinationSupabaseClient();

  // 1. Create or update buckets on destination
  console.log(`[1/4] Creating/verifying storage buckets on ${dst.projectRef}...`);
  const { data: existingBuckets, error: listErr } = await supabase.storage.listBuckets();
  if (listErr) {
    throw new Error(`Failed to list destination storage buckets: ${listErr.message}`);
  }

  for (const b of bucketManifest.buckets) {
    const exists = (existingBuckets || []).some((eb) => eb.id === b.id || eb.name === b.name);
    if (!exists) {
      const { error: createErr } = await supabase.storage.createBucket(b.id, {
        public: b.public !== false,
        fileSizeLimit: b.file_size_limit || 5242880,
        allowedMimeTypes: b.allowed_mime_types
      });
      if (createErr) {
        throw new Error(`Failed to create bucket ${b.id}: ${createErr.message}`);
      }
      console.log(`  - Created bucket: ${b.id} (public=${b.public})`);
    } else {
      await supabase.storage.updateBucket(b.id, {
        public: b.public !== false,
        fileSizeLimit: b.file_size_limit || 5242880,
        allowedMimeTypes: b.allowed_mime_types
      });
      console.log(`  - Verified existing bucket: ${b.id} (public=${b.public})`);
    }
  }

  // 2. Upload all staged binary files and verify SHA-256 checksums
  console.log(`[2/4] Uploading ${objectsManifest.objects.length} binary objects to destination storage...`);
  const uploadedResults = [];

  for (const obj of objectsManifest.objects) {
    const localPath = path.join(BACKUP_ROOT, obj.local_backup_path);
    if (!fs.existsSync(localPath)) {
      throw new Error(`Missing local staged storage file: ${localPath}`);
    }
    const fileBuffer = fs.readFileSync(localPath);
    const { error: upErr } = await supabase.storage
      .from(obj.bucket_id)
      .upload(obj.object_name, fileBuffer, {
        contentType: obj.mime_type,
        upsert: true
      });

    if (upErr) {
      throw new Error(`Failed to upload ${obj.object_name}: ${upErr.message}`);
    }

    // Verify public URL accessibility & SHA-256 checksum
    const publicUrl = `${dst.url}/storage/v1/object/public/${obj.bucket_id}/${obj.object_name}`;
    const res = await fetch(publicUrl);
    if (!res.ok) {
      throw new Error(`Public URL verification failed for ${publicUrl} (HTTP ${res.status})`);
    }
    const downloadedBuf = Buffer.from(await res.arrayBuffer());
    const downloadedSha256 = sha256Buffer(downloadedBuf);

    if (downloadedSha256 !== obj.sha256) {
      throw new Error(
        `SHA-256 mismatch for ${obj.object_name}: expected ${obj.sha256}, got ${downloadedSha256}`
      );
    }

    uploadedResults.push({
      bucket_id: obj.bucket_id,
      object_name: obj.object_name,
      origin: obj.origin,
      size_bytes: obj.size_bytes,
      expected_sha256: obj.sha256,
      verified_sha256: downloadedSha256,
      checksum_match: true,
      http_status: res.status,
      public_url: publicUrl
    });
  }

  console.log(`  - Uploaded and SHA-256 verified ${uploadedResults.length}/${objectsManifest.objects.length} files.`);

  // 3. Safely update product image URLs in destination database to point to destination project domain
  console.log(`[3/4] Updating product image URLs in destination public.products (${src.projectRef} -> ${dst.projectRef})...`);
  const pgClient = await createDestinationPgClient(true);
  let updatedProductUrlsCount = 0;

  try {
    for (const mapping of objectsManifest.product_url_mappings || []) {
      const newUrl = mapping.destination_url;
      await pgClient.query(
        `UPDATE public.products
         SET image_url = $1,
             images = $2::jsonb
         WHERE id = $3`,
        [newUrl, JSON.stringify([newUrl]), mapping.product_id]
      );
      updatedProductUrlsCount++;
    }
  } finally {
    await pgClient.end();
  }

  console.log(`[4/4] Updated ${updatedProductUrlsCount} product image_url references to ${dst.url}.`);

  return {
    destination_project_ref: dst.projectRef,
    restored_at: new Date().toISOString(),
    buckets_restored: bucketManifest.buckets.length,
    objects_uploaded: uploadedResults.length,
    all_checksums_verified: uploadedResults.every((r) => r.checksum_match),
    product_urls_updated: updatedProductUrlsCount,
    uploaded_objects: uploadedResults
  };
}

if (require.main === module) {
  runRestoreStorage()
    .then(() => console.log('Storage restore completed successfully.'))
    .catch((err) => {
      console.error('Storage restore failed:', err.message);
      process.exit(1);
    });
}

module.exports = { runRestoreStorage };
