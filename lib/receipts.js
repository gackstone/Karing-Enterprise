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
  const rawId = String(
    params.sale_id ||
    params.id ||
    params.saleId ||
    params.ticket_number ||
    params.ticket ||
    params.reference ||
    params.ref ||
    ''
  ).trim();

  const numId = Number(rawId);
  const isNumeric = !isNaN(numId) && numId > 0;

  // Intercept Demo Session
  const isDemoSaleId = isNumeric && numId >= 9000 && numId <= 9999;
  if (user.is_demo || isDemoSaleId || rawId.startsWith('D-') || rawId.startsWith('DEMO-')) {
    const { getDemoReceipt } = require('./demo');
    const demoReceiptData = getDemoReceipt(isNumeric ? numId : rawId);
    return jsonResponse(200, demoReceiptData);
  }

  if (!rawId) {
    return jsonResponse(404, { success: false, message: 'Receipt not found. Valid sale identifier required.' });
  }

  const client = getSupabaseClient();

  try {
    let sale = null;

    if (isNumeric) {
      // 1. Try querying by primary key id with join
      let { data: sales, error: salesError } = await client
        .from('sales')
        .select('*, users!sales_cashier_id_fkey(name)')
        .eq('id', numId)
        .limit(1);

      if (salesError || !sales || sales.length === 0) {
        // Fallback without relation join in case FK naming differs
        const fallback = await client
          .from('sales')
          .select('*')
          .eq('id', numId)
          .limit(1);
        if (fallback.data && fallback.data.length > 0) {
          sale = fallback.data[0];
        }
      } else {
        sale = sales[0];
      }
    }

    // If not found yet and rawId is present, try ticket_number or reference
    if (!sale && rawId) {
      let { data: sales, error: salesError } = await client
        .from('sales')
        .select('*, users!sales_cashier_id_fkey(name)')
        .or(`ticket_number.eq.${rawId},reference.eq.${rawId}`)
        .limit(1);

      if (salesError || !sales || sales.length === 0) {
        const fallback = await client
          .from('sales')
          .select('*')
          .or(`ticket_number.eq.${rawId},reference.eq.${rawId}`)
          .limit(1);
        if (fallback.data && fallback.data.length > 0) {
          sale = fallback.data[0];
        }
      } else {
        sale = sales[0];
      }
    }

    if (!sale) {
      return jsonResponse(404, { success: false, message: 'Receipt not found.' });
    }

    const saleId = Number(sale.id);

    // Resolve cashier name if not populated by join
    let cashierName = sale.users ? sale.users.name : null;
    if (!cashierName && sale.cashier_id) {
      try {
        const { data: cashier } = await client
          .from('users')
          .select('name')
          .eq('id', sale.cashier_id)
          .maybeSingle();
        if (cashier && cashier.name) {
          cashierName = cashier.name;
        }
      } catch (e) {}
    }
    if (!cashierName) {
      cashierName = 'Cashier';
    }

    // Query M-PESA details
    let mpesa = null;
    try {
      const { data: mpesaTx } = await client
        .from('mpesa_transactions')
        .select('receipt_number, phone_number, transaction_date')
        .eq('sale_id', saleId)
        .eq('status', 'success')
        .order('id', { ascending: false })
        .limit(1);
      if (mpesaTx && mpesaTx.length > 0) {
        mpesa = mpesaTx[0];
      }
    } catch (e) {}

    // Query sale_items
    let items = [];
    let { data: rawItems, error: itemsError } = await client
      .from('sale_items')
      .select('*, products!sale_items_product_id_fkey(name, sku, unit)')
      .eq('sale_id', saleId)
      .order('id', { ascending: true });

    if (itemsError || !rawItems) {
      const fallbackItems = await client
        .from('sale_items')
        .select('*')
        .eq('sale_id', saleId)
        .order('id', { ascending: true });
      rawItems = fallbackItems.data || [];
    }

    // Resolve product names/sku if missing from join
    items = await Promise.all((rawItems || []).map(async (line) => {
      let prodName = line.products ? line.products.name : null;
      let prodSku = line.products ? line.products.sku : null;
      let prodUnit = line.products ? line.products.unit : null;

      if (!prodName && line.product_id) {
        try {
          const { data: prod } = await client
            .from('products')
            .select('name, sku, unit')
            .eq('id', line.product_id)
            .maybeSingle();
          if (prod) {
            prodName = prod.name;
            prodSku = prod.sku;
            prodUnit = prod.unit;
          }
        } catch (e) {}
      }

      return {
        id: Number(line.id),
        name: prodName || 'Retail Item',
        sku: prodSku || '',
        unit: prodUnit || 'pcs',
        quantity: Number(line.quantity),
        unit_price: Number(line.unit_price),
        line_total: Number(line.line_total)
      };
    }));

    // Business settings
    let businessSettings = {};
    try {
      const { data: settingsRow } = await client
        .from('pos_settings')
        .select('settings_json')
        .eq('id', 1)
        .maybeSingle();
      if (settingsRow && settingsRow.settings_json) {
        businessSettings = settingsRow.settings_json;
      }
    } catch (e) {}

    const business = {
      name: businessSettings.business_name || businessSettings.biz_name || 'BizzFlow POS',
      branch: businessSettings.branch_name || businessSettings.biz_branch || 'Main Branch',
      address: businessSettings.address || businessSettings.biz_address || '',
      phone: businessSettings.phone || businessSettings.biz_phone || '',
      email: businessSettings.email || businessSettings.biz_email || '',
      kra_pin: businessSettings.kra_pin || businessSettings.biz_kra_pin || '',
      logo_url: businessSettings.logo_url || businessSettings.biz_logo_url || '',
      footer_message: businessSettings.receipt_footer || businessSettings.receipt_footer_profile || 'Thank you for shopping with us!'
    };

    const saleRecord = {
      id: Number(sale.id),
      reference: String(sale.reference),
      ticket_number: sale.ticket_number || sale.reference,
      created_at: String(sale.created_at),
      cashier_name: cashierName,
      customer_name: sale.customer_name ? String(sale.customer_name) : 'Walk-in customer',
      payment_method: String(sale.payment_method || 'cash'),
      payment_status: String(sale.payment_status || 'paid'),
      subtotal: Number(sale.subtotal || sale.total || 0),
      discount: Number(sale.discount || 0),
      tax: Number(sale.tax || 0),
      total: Number(sale.total || 0),
      mpesa_receipt: mpesa ? mpesa.receipt_number : null,
      mpesa_phone: mpesa ? mpesa.phone_number : null,
      mpesa_date: mpesa ? mpesa.transaction_date : null
    };

    return jsonResponse(200, {
      success: true,
      business,
      sale: saleRecord,
      items,
      receipt: {
        sale_id: saleRecord.id,
        reference: saleRecord.reference,
        ticket_number: saleRecord.ticket_number,
        created_at: saleRecord.created_at,
        payment_method: saleRecord.payment_method,
        cashier_name: saleRecord.cashier_name,
        customer_name: saleRecord.customer_name,
        subtotal: saleRecord.subtotal,
        discount: saleRecord.discount,
        total: saleRecord.total,
        items,
        store: {
          name: business.name,
          branch: business.branch,
          phone: business.phone,
          footer: business.footer_message
        }
      }
    });
  } catch (error) {
    return jsonResponse(500, { success: false, message: error.message || 'Error fetching receipt.' });
  }
};
