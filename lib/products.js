const crypto = require('crypto');
const { getSupabaseClient, jsonResponse } = require('./db');
const { verifyTokenFromHeader } = require('./auth');

/**
 * Sanitizes image_url strings to prevent multi-megabyte inline base64 blobs
 * from bloating API payloads. Falls back to lightweight local asset paths where known.
 */
function sanitizeImageUrl(rawUrl, productName = '') {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  // If a multi-megabyte data URI is detected, substitute with known lightweight local asset or omit
  if (trimmed.startsWith('data:') && trimmed.length > 2048) {
    const lower = String(productName || '').toLowerCase();
    if (lower.includes('afia') && lower.includes('1.5')) return '/assets/img/products/afia_1_5l.png';
    if (lower.includes('afia') && (lower.includes('500') || lower.includes('500ml'))) return '/assets/img/products/afia_500ml.png';
    if (lower.includes('amara') && lower.includes('coconut')) return '/assets/img/products/amara_coconut.png';
    if (lower.includes('amara') && lower.includes('men')) return '/assets/img/products/amara_for_men.png';
    if (lower.includes('ajab')) return '/assets/img/products/ajab_flour.png';
    return null;
  }

  return trimmed;
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return jsonResponse(200, { success: true }, {
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-CSRF-Token, If-None-Match'
    });
  }

  const user = verifyTokenFromHeader(event.headers);
  if (!user) {
    return jsonResponse(401, { success: false, message: 'Unauthorized session.' });
  }

  const params = event.queryStringParameters || {};
  const rawBarcode = String(params.barcode || '')
    .replace(/[\x00-\x1F\x7F]/g, '')
    .replace(/^\][A-Za-z][0-9]/, '')
    .trim();
  const skuFallback = String(params.sku_fallback || '1') !== '0';
  const q = String(params.q || '').replace(/[,()*%\\]/g, '').trim().toLowerCase();
  const category = String(params.category || '').trim();

  // Pagination parameters
  const page = Math.max(1, parseInt(params.page || 1, 10) || 1);
  const perPage = Math.min(100, Math.max(1, parseInt(params.per_page || params.perPage || params.limit || 50, 10) || 50));
  const fromIndex = (page - 1) * perPage;
  const toIndex = fromIndex + perPage - 1;

  if (user.is_demo) {
    const { getDemoProducts } = require('./demo');
    const allDemoItems = getDemoProducts({
      q,
      category,
      businessType: params.business_type || params.businessType,
      barcode: rawBarcode
    });

    const total = allDemoItems.length;
    const totalPages = Math.max(1, Math.ceil(total / perPage));
    const paginatedItems = (rawBarcode !== '' || params.all === '1')
      ? allDemoItems
      : allDemoItems.slice(fromIndex, toIndex + 1);

    return jsonResponse(200, {
      success: true,
      products: paginatedItems,
      pagination: {
        page,
        per_page: perPage,
        total,
        total_pages: totalPages,
        has_more: page < totalPages
      },
      is_demo: true
    }, {
      'Cache-Control': 'private, no-cache, stale-while-revalidate=60'
    });
  }

  const client = getSupabaseClient();

  try {
    // -------------------------------------------------------------------------
    // 1. EXACT BARCODE SCANNING LOOKUP (Targeted single product query)
    // -------------------------------------------------------------------------
    if (rawBarcode !== '') {
      const safePattern = rawBarcode.replace(/[%_\\]/g, '\\$&');
      let matchedBy = 'barcode';

      // 1.1 Exact barcode match (uses B-tree index)
      let { data: rows, error: barcodeError } = await client
        .from('products')
        .select('id, sku, barcode, name, category, selling_price, stock_quantity, image_url, is_active')
        .is('deleted_at', null)
        .eq('barcode', rawBarcode)
        .order('is_active', { ascending: false })
        .order('stock_quantity', { ascending: false })
        .order('id', { ascending: true })
        .limit(5);

      if (barcodeError) {
        throw new Error(barcodeError.message);
      }

      // 1.2 Case-insensitive barcode match if alphanumeric barcode differed in case
      if ((!rows || rows.length === 0) && /[a-zA-Z]/.test(rawBarcode)) {
        const { data: ciRows, error: ciError } = await client
          .from('products')
          .select('id, sku, barcode, name, category, selling_price, stock_quantity, image_url, is_active')
          .is('deleted_at', null)
          .ilike('barcode', safePattern)
          .order('is_active', { ascending: false })
          .order('stock_quantity', { ascending: false })
          .order('id', { ascending: true })
          .limit(5);

        if (ciError) {
          throw new Error(ciError.message);
        }
        rows = ciRows || [];
      }

      // 1.3 Exact SKU fallback when store labels encode SKU as Code-128 / Code-39
      if ((!rows || rows.length === 0) && skuFallback) {
        const { data: skuRows, error: skuError } = await client
          .from('products')
          .select('id, sku, barcode, name, category, selling_price, stock_quantity, image_url, is_active')
          .is('deleted_at', null)
          .ilike('sku', safePattern)
          .order('is_active', { ascending: false })
          .order('stock_quantity', { ascending: false })
          .order('id', { ascending: true })
          .limit(5);

        if (skuError) {
          throw new Error(skuError.message);
        }
        if (skuRows && skuRows.length > 0) {
          rows = skuRows;
          matchedBy = 'sku';
        }
      }

      const activeRows = (rows || []).filter((p) => p.is_active !== false && Number(p.is_active) !== 0);
      const inactiveRow = (!activeRows.length && rows && rows.length > 0) ? rows[0] : null;

      const mapped = activeRows.slice(0, 1).map((p) => {
        const stockNum = Number(p.stock_quantity);
        return {
          id: Number(p.id),
          sku: String(p.sku),
          barcode: p.barcode ? String(p.barcode) : null,
          name: String(p.name),
          category: String(p.category),
          price: Number(p.selling_price),
          stock: stockNum,
          in_stock: stockNum > 0,
          image_url: sanitizeImageUrl(p.image_url, p.name),
          matched_by: matchedBy
        };
      });

      return jsonResponse(200, {
        success: true,
        product: mapped.length > 0 ? mapped[0] : null,
        products: mapped,
        inactive_product: inactiveRow ? {
          id: Number(inactiveRow.id),
          sku: String(inactiveRow.sku),
          name: String(inactiveRow.name)
        } : null
      });
    }

    // -------------------------------------------------------------------------
    // 2. POS CATALOG & SEARCH QUERY WITH PAGINATION & INDEXED FILTERS
    // -------------------------------------------------------------------------
    let queryBuilder = client
      .from('products')
      .select('id, sku, barcode, name, category, selling_price, stock_quantity, image_url', { count: 'exact' })
      .is('deleted_at', null)
      .eq('is_active', true)
      .gt('stock_quantity', 0);

    if (q !== '') {
      queryBuilder = queryBuilder.or(`name.ilike.%${q}%,sku.ilike.%${q}%,barcode.ilike.%${q}%`);
    }

    if (category !== '') {
      queryBuilder = queryBuilder.eq('category', category);
    }

    // Server-side pagination
    queryBuilder = queryBuilder
      .order('name', { ascending: true })
      .range(fromIndex, toIndex);

    const { data: products, count: totalCount, error } = await queryBuilder;

    if (error) {
      throw new Error(error.message);
    }

    const mappedProducts = (products || []).map((p) => ({
      id: Number(p.id),
      sku: String(p.sku),
      barcode: p.barcode ? String(p.barcode) : null,
      name: String(p.name),
      category: String(p.category),
      price: Number(p.selling_price),
      stock: Number(p.stock_quantity),
      image_url: sanitizeImageUrl(p.image_url, p.name)
    }));

    const total = totalCount !== null && totalCount !== undefined ? totalCount : mappedProducts.length;
    const totalPages = Math.max(1, Math.ceil(total / perPage));
    const hasMore = page < totalPages;

    const responsePayload = {
      success: true,
      products: mappedProducts,
      pagination: {
        page,
        per_page: perPage,
        total,
        total_pages: totalPages,
        has_more: hasMore
      }
    };

    // Calculate ETag for HTTP caching & 304 validation
    const payloadStr = JSON.stringify(responsePayload);
    const etag = `W/"${crypto.createHash('md5').update(payloadStr).digest('hex')}"`;

    const reqHeaders = event.headers || {};
    const ifNoneMatch = reqHeaders['if-none-match'] || reqHeaders['If-None-Match'];

    if (ifNoneMatch && (ifNoneMatch === etag || ifNoneMatch === etag.replace(/^W\//, ''))) {
      return {
        statusCode: 304,
        headers: {
          'ETag': etag,
          'Cache-Control': 'private, no-cache, stale-while-revalidate=60',
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-CSRF-Token, If-None-Match',
          'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS'
        },
        body: ''
      };
    }

    return jsonResponse(200, responsePayload, {
      'ETag': etag,
      'Cache-Control': 'private, no-cache, stale-while-revalidate=60'
    });
  } catch (error) {
    return jsonResponse(500, { success: false, message: error.message || 'Error searching products.' });
  }
};
