const { getSupabaseClient, jsonResponse } = require('./db');
const { verifyTokenFromHeader } = require('./auth');
const { logAuditEvent } = require('./audit');

// Allowed image MIME types and magic byte headers
const ALLOWED_MIME_TYPES = {
  'image/jpeg': ['ffd8ff'],
  'image/png': ['89504e47'],
  'image/webp': ['52494646'], // 'RIFF' header
  'image/gif': ['47494638']   // 'GIF8'
};

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

function validateMagicBytes(buffer, mimeType) {
  const hex = buffer.toString('hex', 0, 8);
  const validSignatures = ALLOWED_MIME_TYPES[mimeType];
  if (!validSignatures) return false;
  return validSignatures.some(sig => hex.toLowerCase().startsWith(sig.toLowerCase()));
}

function sanitizeFileName(name, prefix = 'prod') {
  const clean = String(name || 'image')
    .replace(/[^a-zA-Z0-9_\-\.]/g, '_')
    .toLowerCase();
  const ext = clean.split('.').pop();
  const safeExt = ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext) ? ext : 'png';
  const timestamp = Date.now();
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}_${timestamp}_${rand}.${safeExt}`;
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return jsonResponse(200, { success: true });
  }

  if (event.httpMethod !== 'POST') {
    return jsonResponse(405, { success: false, message: 'Method not allowed.' });
  }

  const user = verifyTokenFromHeader(event.headers);
  if (!user || !['super_admin', 'admin'].includes(user.role)) {
    return jsonResponse(403, { success: false, message: 'Permission denied. Only Admins can upload images.' });
  }

  let body = {};
  try {
    body = JSON.parse(event.body || '{}');
  } catch (e) {
    return jsonResponse(400, { success: false, message: 'Invalid JSON payload.' });
  }

  const base64Data = body.image || body.file;
  const originalFileName = body.fileName || 'upload.jpg';
  let mimeType = String(body.mimeType || 'image/jpeg').toLowerCase();

  if (!base64Data) {
    return jsonResponse(422, { success: false, message: 'No image data provided.' });
  }

  // Handle data URI prefix e.g., "data:image/png;base64,..."
  let cleanBase64 = base64Data;
  const dataUriMatch = base64Data.match(/^data:([a-zA-Z0-9]+\/[a-zA-Z0-9\-\.]+);base64,(.+)$/);
  if (dataUriMatch) {
    mimeType = dataUriMatch[1].toLowerCase();
    cleanBase64 = dataUriMatch[2];
  }

  if (!ALLOWED_MIME_TYPES[mimeType]) {
    return jsonResponse(422, {
      success: false,
      message: `Unsupported file type: ${mimeType}. Allowed formats are JPEG, PNG, WebP, and GIF.`
    });
  }

  let buffer;
  try {
    buffer = Buffer.from(cleanBase64, 'base64');
  } catch (e) {
    return jsonResponse(400, { success: false, message: 'Failed to decode base64 image.' });
  }

  if (buffer.length > MAX_FILE_SIZE_BYTES) {
    return jsonResponse(422, {
      success: false,
      message: `Image exceeds maximum allowed size of 5 MB (size: ${(buffer.length / (1024 * 1024)).toFixed(2)} MB).`
    });
  }

  // Magic bytes / header inspection to prevent malicious polyglots / executable masking
  if (!validateMagicBytes(buffer, mimeType)) {
    return jsonResponse(422, {
      success: false,
      message: 'File content does not match the declared image format. Upload rejected for security.'
    });
  }

  const isLogo = body.type === 'logo' || body.action === 'logo';
  const prefix = isLogo ? 'biz_logo' : 'prod';
  const fileName = sanitizeFileName(originalFileName, prefix);
  const client = getSupabaseClient();
  const bucketName = 'product-images';

  let finalImageUrl = '';

  try {
    // Attempt Supabase Storage upload
    const { data: uploadData, error: uploadError } = await client
      .storage
      .from(bucketName)
      .upload(fileName, buffer, {
        contentType: mimeType,
        upsert: false
      });

    if (uploadError) {
      // If the bucket doesn't exist yet or storage quota reached, create data URL fallback
      console.warn('Supabase storage upload note:', uploadError.message);
      // Fallback: return data URI so image management works even before Supabase bucket is created
      finalImageUrl = `data:${mimeType};base64,${cleanBase64}`;
    } else {
      const { data: publicUrlData } = client.storage.from(bucketName).getPublicUrl(fileName);
      finalImageUrl = publicUrlData ? publicUrlData.publicUrl : `data:${mimeType};base64,${cleanBase64}`;
    }

    await logAuditEvent({
      userId: user.id,
      action: isLogo ? 'upload_business_logo' : 'upload_product_image',
      entity: isLogo ? 'settings' : 'products',
      entityId: isLogo ? '1' : String(body.productId || 'new'),
      details: { fileName, mimeType, size: buffer.length }
    });

    return jsonResponse(200, {
      success: true,
      message: isLogo ? 'Business logo uploaded successfully.' : 'Product image uploaded successfully.',
      image_url: finalImageUrl,
      fileName
    });
  } catch (err) {
    return jsonResponse(500, {
      success: false,
      message: err.message || 'Image upload failed.'
    });
  }
};
