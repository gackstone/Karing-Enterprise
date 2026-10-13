const { getSupabaseClient, jsonResponse } = require('./db');
const { verifyTokenFromHeader } = require('./auth');

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return jsonResponse(200, { success: true });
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

  if (user.is_demo) {
    const { getDemoProducts } = require('./demo');
    const demoItems = getDemoProducts({
      q,
      category,
      businessType: params.business_type || params.businessType,
      barcode: rawBarcode
    });
    return jsonResponse(200, {
      success: true,
      products: demoItems,
      is_demo: true
    });
  }

  const client = getSupabaseClient();

  try {
    if (rawBarcode !== '') {
      const safePattern = rawBarcode.replace(/[%_\\]/g, '\\$&');
      let matchedBy = 'barcode';

      // 1. Exact barcode match (uses B-tree / partial unique index)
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

      // 2. Case-insensitive barcode match if alphanumeric barcode differed in case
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

      // 3. Exact SKU fallback when store labels encode SKU as Code-128 / Code-39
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
          image_url: p.image_url || null,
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

    let queryBuilder = client
      .from('products')
      .select('id, sku, barcode, name, category, selling_price, stock_quantity, image_url')
      .is('deleted_at', null)
      .eq('is_active', true)
      .gt('stock_quantity', 0);

    if (q !== '') {
      queryBuilder = queryBuilder.or(`name.ilike.%${q}%,sku.ilike.%${q}%,barcode.ilike.%${q}%`);
    }

    if (category !== '') {
      queryBuilder = queryBuilder.eq('category', category);
    }

    queryBuilder = queryBuilder.order('name', { ascending: true }).limit(80);

    const { data: products, error } = await queryBuilder;

    if (error) {
      throw new Error(error.message);
    }

    return jsonResponse(200, {
      success: true,
      products: (products || []).map((p) => ({
        id: Number(p.id),
        sku: String(p.sku),
        barcode: p.barcode ? String(p.barcode) : null,
        name: String(p.name),
        category: String(p.category),
        price: Number(p.selling_price),
        stock: Number(p.stock_quantity),
        image_url: p.image_url || null
      }))
    });
  } catch (error) {
    return jsonResponse(500, { success: false, message: error.message || 'Error searching products.' });
  }
};
