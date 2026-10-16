require('dotenv').config();
const https = require('https');
const { getSupabaseClient, jsonResponse } = require('./db');
const { verifyTokenFromHeader } = require('./auth');
const {
  normalizeKenyanPhone,
  getPayheroConfig,
  initiatePayheroStkPush,
  queryPayheroTransaction
} = require('./payhero');
const { finalizePaidSale, markSaleFailed } = require('./sale-finalizer');

const MPESA_ENV = process.env.MPESA_ENVIRONMENT || 'sandbox';
const MPESA_KEY = process.env.MPESA_CONSUMER_KEY || '';
const MPESA_SECRET = process.env.MPESA_CONSUMER_SECRET || '';
const MPESA_SHORTCODE = process.env.MPESA_SHORTCODE || '';
const MPESA_PASSKEY = process.env.MPESA_PASSKEY || '';
const MPESA_CALLBACK_URL = process.env.MPESA_CALLBACK_URL || '';

function getMpesaBaseUrl() {
  return MPESA_ENV === 'production'
    ? 'https://api.safaricom.co.ke'
    : 'https://sandbox.safaricom.co.ke';
}

let cachedToken = null;
let tokenExpiresAt = 0;

function httpRequest(url, method = 'GET', payload = null, headers = {}) {
  return new Promise((resolve, reject) => {
    let parsedUrl;
    try {
      parsedUrl = new URL(url);
    } catch (e) {
      return reject(new Error(`Invalid URL: ${url}`));
    }

    const options = {
      hostname: parsedUrl.hostname,
      port: parsedUrl.port || 443,
      path: parsedUrl.pathname + parsedUrl.search,
      method,
      headers: {
        Accept: 'application/json',
        ...headers
      },
      timeout: 15000
    };

    const req = https.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => {
        const statusCode = res.statusCode || 500;
        let parsed = null;
        try {
          if (body && body.trim()) {
            parsed = JSON.parse(body);
          }
        } catch (e) {
          console.error(`[M-PESA Client] Non-JSON response received (HTTP ${statusCode}): ${body.slice(0, 500).replace(/\s+/g, ' ')}`);
          if (statusCode >= 500) {
            return reject(new Error(`M-PESA API service is temporarily unavailable (HTTP ${statusCode}). Please try again shortly.`));
          }
          if (statusCode === 401 || statusCode === 403) {
            return reject(new Error('M-PESA API authentication failed. Please verify credentials.'));
          }
          return reject(new Error(`Invalid response received from M-PESA API (HTTP ${statusCode}).`));
        }

        if (statusCode >= 400) {
          const msg = (parsed && (parsed.errorMessage || parsed.ResponseDescription || parsed.error)) || `M-PESA API error (HTTP ${statusCode}).`;
          return reject(new Error(msg));
        }

        resolve(parsed || {});
      });
    });

    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Request to M-PESA timed out. Please try again.'));
    });

    req.on('error', (err) => reject(new Error(`Network error contacting M-PESA: ${err.message}`)));

    if (payload) {
      req.write(JSON.stringify(payload));
    }
    req.end();
  });
}

async function getAccessToken() {
  const now = Math.floor(Date.now() / 1000);
  if (cachedToken && tokenExpiresAt > now + 60) {
    return cachedToken;
  }

  const credentials = Buffer.from(`${MPESA_KEY}:${MPESA_SECRET}`).toString('base64');
  const url = `${getMpesaBaseUrl()}/oauth/v1/generate?grant_type=client_credentials`;

  const response = await httpRequest(url, 'GET', null, {
    Authorization: `Basic ${credentials}`
  });

  if (!response.access_token) {
    throw new Error('Unable to authenticate with M-PESA Daraja.');
  }

  cachedToken = response.access_token;
  const expiresIn = Number(response.expires_in || 3599);
  tokenExpiresAt = now + expiresIn;

  return cachedToken;
}

function getTimestamp() {
  const d = new Date();
  const YYYY = d.getFullYear();
  const MM = String(d.getMonth() + 1).padStart(2, '0');
  const DD = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${YYYY}${MM}${DD}${hh}${mm}${ss}`;
}

function getPassword(timestamp) {
  return Buffer.from(`${MPESA_SHORTCODE}${MPESA_PASSKEY}${timestamp}`).toString('base64');
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return jsonResponse(200, { success: true });
  }

  const path = String(event.path || '').split('?')[0];
  const params = event.queryStringParameters || {};
  const headers = event.headers || {};
  const matchedPath = String(headers['x-matched-path'] || headers['x-invoke-path'] || '').toLowerCase();

  // -------------------------------------------------------------------------
  // M-PESA & PAYHERO WEBHOOK CALLBACK PROCESSING (Public gateway webhooks)
  // -------------------------------------------------------------------------
  if (
    params.route === 'callback' ||
    params.action === 'callback' ||
    path.endsWith('/callback') ||
    path.endsWith('/mpesa-callback') ||
    path.includes('/payhero/callback') ||
    matchedPath.includes('/callback') ||
    matchedPath.includes('/mpesa-callback')
  ) {
    const mpesaCallback = require('./mpesa-callback');
    return mpesaCallback.handler(event);
  }

  const user = verifyTokenFromHeader(event.headers);
  if (!user) {
    return jsonResponse(401, { success: false, message: 'Unauthorized session.' });
  }
  const client = getSupabaseClient();

  try {
    // -------------------------------------------------------------------------
    // 1. TRANSACTION STATUS INQUIRY & RECONCILIATION
    // -------------------------------------------------------------------------
    if (path.endsWith('/status') || params.action === 'status') {
      const saleId = Number(params.sale_id || 0);
      const checkoutRequestId = String(params.checkout_request_id || '').trim();

      if (saleId <= 0 && !checkoutRequestId) {
        return jsonResponse(422, { success: false, message: 'Missing payment reference.' });
      }

      // Intercept Demo Session
      if (user.is_demo || (saleId >= 9000 && saleId <= 9999)) {
        return jsonResponse(200, {
          success: true,
          status: 'success',
          is_demo: true,
          sale_id: saleId > 0 ? saleId : 9001,
          sale_reference: `DEMO-SALE-${saleId || 9001}`,
          payment_status: 'paid',
          receipt_number: 'QKX79DEMO8',
          phone_number: '254712052104',
          transaction_date: new Date().toISOString(),
          result_code: 0,
          result_description: 'Payment Successful (Demo Simulation)'
        });
      }

      let queryBuilder = client
        .from('mpesa_transactions')
        .select('*, sales!mpesa_transactions_sale_id_fkey(payment_status, reference)');

      if (saleId > 0) {
        queryBuilder = queryBuilder.eq('sale_id', saleId);
      } else {
        queryBuilder = queryBuilder.eq('checkout_request_id', checkoutRequestId);
      }

      queryBuilder = queryBuilder.order('id', { ascending: false }).limit(1);

      let { data: rows, error } = await queryBuilder;

      if (error || !rows || rows.length === 0) {
        // Fallback without FK relation join in case constraint name differs
        let fallbackQuery = client.from('mpesa_transactions').select('*');
        if (saleId > 0) fallbackQuery = fallbackQuery.eq('sale_id', saleId);
        else fallbackQuery = fallbackQuery.eq('checkout_request_id', checkoutRequestId);
        const fallbackRes = await fallbackQuery.order('id', { ascending: false }).limit(1);
        rows = fallbackRes.data || [];
      }

      const tx = rows && rows.length > 0 ? rows[0] : null;
      if (!tx) {
        return jsonResponse(200, { success: true, status: 'not_found', message: 'Waiting for STK Push to be sent.' });
      }

      // If transaction is pending, attempt live reconciliation with PayHero server
      if (tx.status === 'pending') {
        const payheroConfig = getPayheroConfig();
        const refToQuery = tx.merchant_request_id || tx.checkout_request_id;
        const extRef = (tx.sales && tx.sales.reference) ? tx.sales.reference : `SALE-${tx.sale_id}`;

        if (payheroConfig.isConfigured && (refToQuery || extRef)) {
          try {
            const reconciled = await queryPayheroTransaction(refToQuery, extRef);
            if (reconciled && reconciled.status && reconciled.status !== 'pending') {
              tx.status = reconciled.status;
              tx.receipt_number = reconciled.receipt_number || tx.receipt_number;
              tx.transaction_date = reconciled.transaction_date || tx.transaction_date;
              tx.result_description = reconciled.result_description || `Payment ${reconciled.status}`;

              await client
                .from('mpesa_transactions')
                .update({
                  status: reconciled.status,
                  receipt_number: tx.receipt_number,
                  transaction_date: tx.transaction_date,
                  result_code: reconciled.status === 'success' ? 0 : 1,
                  result_description: tx.result_description
                })
                .eq('id', tx.id);

              if (tx.sale_id) {
                if (reconciled.status === 'success') {
                  await finalizePaidSale(client, tx.sale_id);
                } else if (['failed', 'cancelled', 'timeout'].includes(reconciled.status)) {
                  await markSaleFailed(client, tx.sale_id);
                }
              }
            }
          } catch (e) {
            // Non-blocking inquiry failure; continue with recorded DB state
          }
        }
      }

      const sale = tx.sales;

      return jsonResponse(200, {
        success: true,
        status: tx.status,
        sale_id: tx.sale_id ? Number(tx.sale_id) : null,
        sale_reference: sale ? sale.reference : null,
        payment_status: tx.status === 'success' ? 'paid' : (sale ? sale.payment_status : 'pending'),
        receipt_number: tx.receipt_number,
        phone_number: tx.phone_number,
        transaction_date: tx.transaction_date,
        result_code: tx.result_code,
        result_description: tx.result_description
      });
    }

    // -------------------------------------------------------------------------
    // 2. TOKEN STATUS / PROBE (Super Admin only)
    // -------------------------------------------------------------------------
    if (path.endsWith('/token') || params.action === 'token') {
      if (user.role !== 'super_admin') {
        return jsonResponse(403, { success: false, message: 'Permission denied. Super Admin access required.' });
      }
      const payheroConfig = getPayheroConfig();
      if (payheroConfig.isConfigured) {
        return jsonResponse(200, {
          success: true,
          provider: 'payhero',
          account_id: payheroConfig.accountId,
          channel_id: payheroConfig.channelId,
          till_number: payheroConfig.tillNumber
        });
      }
      const token = await getAccessToken();
      return jsonResponse(200, { success: true, access_token: token });
    }

    // -------------------------------------------------------------------------
    // 3. INITIATE M-PESA STK PUSH
    // -------------------------------------------------------------------------
    if (event.httpMethod === 'POST' || path.endsWith('/stkpush')) {
      let body = {};
      try {
        body = JSON.parse(event.body || '{}');
      } catch (e) {
        return jsonResponse(400, { success: false, error: 'Invalid JSON request body.', message: 'Invalid JSON request body.' });
      }

      const saleId = Number(body.sale_id || 0);
      const phoneInput = String(body.phone_number || '').trim();

      // Server-side validation: Return 400 with clear message
      if (saleId <= 0) {
        return jsonResponse(400, {
          success: false,
          error: 'Missing or invalid sale ID.',
          message: 'Missing or invalid sale ID.'
        });
      }

      const normalizedPhone = normalizeKenyanPhone(phoneInput);
      if (!normalizedPhone) {
        return jsonResponse(400, {
          success: false,
          error: 'Enter a valid Kenyan phone number, for example 0712345678 or 254712345678.',
          message: 'Enter a valid Kenyan phone number, for example 0712345678 or 254712345678.'
        });
      }

      // Intercept Demo Session
      if (user.is_demo || (saleId >= 9000 && saleId <= 9999)) {
        return jsonResponse(200, {
          success: true,
          message: 'STK Push sent (DEMO SIMULATION). Prompt appears on phone in live mode.',
          sale_id: saleId,
          merchant_request_id: `DEMO-MR-${saleId}`,
          checkout_request_id: `DEMO-CR-${saleId}`,
          status: 'pending',
          is_demo: true
        });
      }

      const { data: sales, error: saleError } = await client
        .from('sales')
        .select('id, reference, total, payment_method, payment_status, customer_name')
        .eq('id', saleId)
        .limit(1);

      if (saleError) {
        return jsonResponse(500, { success: false, error: saleError.message, message: saleError.message });
      }

      const sale = sales && sales.length > 0 ? sales[0] : null;

      if (!sale) {
        return jsonResponse(400, { success: false, error: 'Sale not found.', message: 'Sale not found.' });
      }
      if (sale.payment_method !== 'mpesa') {
        return jsonResponse(400, { success: false, error: 'This sale is not marked as M-PESA.', message: 'This sale is not marked as M-PESA.' });
      }
      if (sale.payment_status === 'paid') {
        return jsonResponse(400, { success: false, error: 'This sale is already paid.', message: 'This sale is already paid.' });
      }

      const rawAmount = (body.amount !== undefined && body.amount !== null) ? Number(body.amount) : Number(sale.total);
      const roundedAmount = Math.max(1, Math.ceil(Number(rawAmount || 0)));
      if (isNaN(roundedAmount) || roundedAmount < 1) {
        return jsonResponse(400, {
          success: false,
          error: 'Payment amount must be at least 1 KSh.',
          message: 'Payment amount must be at least 1 KSh.'
        });
      }

      // Check existing transactions for this sale (prevent duplicate pushes)
      const { data: existingTx, error: txError } = await client
        .from('mpesa_transactions')
        .select('*')
        .eq('sale_id', saleId)
        .in('status', ['pending', 'success'])
        .order('id', { ascending: false })
        .limit(1);

      if (txError) {
        return jsonResponse(500, { success: false, error: txError.message, message: txError.message });
      }

      const transaction = existingTx && existingTx.length > 0 ? existingTx[0] : null;

      if (transaction && transaction.status === 'success') {
        return jsonResponse(400, { success: false, error: 'This M-PESA payment is already completed.', message: 'This M-PESA payment is already completed.' });
      }
      if (transaction && transaction.status === 'pending') {
        // If pending transaction was initiated less than 45 seconds ago, reuse it
        const elapsed = Date.now() - new Date(transaction.created_at).getTime();
        if (elapsed < 45000) {
          return jsonResponse(200, {
            success: true,
            message: 'STK Push already sent. Waiting for customer confirmation on phone.',
            sale_id: saleId,
            checkout_request_id: transaction.checkout_request_id,
            status: 'pending'
          });
        }
      }

      // --- PRIMARY & EXCLUSIVE PROVIDER: PayHero ---
      const payheroConfig = getPayheroConfig();
      if (!payheroConfig.isConfigured) {
        return jsonResponse(503, {
          success: false,
          error: 'PayHero payment gateway is not fully configured (missing API credentials or Channel ID).',
          message: 'PayHero payment gateway is not fully configured (missing API credentials or Channel ID).'
        });
      }

      try {
        const payheroRes = await initiatePayheroStkPush({
          amount: roundedAmount,
          phoneNumber: normalizedPhone,
          saleId: sale.id,
          externalReference: sale.reference || `SALE-${saleId}`,
          customerName: sale.customer_name || body.customer_name || 'Walk-in customer'
        });

        const { error: insertError } = await client
          .from('mpesa_transactions')
          .insert({
            sale_id: saleId,
            merchant_request_id: payheroRes.reference,
            checkout_request_id: payheroRes.checkout_request_id,
            phone_number: normalizedPhone,
            amount: roundedAmount,
            status: 'pending',
            result_description: payheroRes.message
          });

        if (insertError) {
          console.error('[M-PESA Handler] Error inserting transaction record:', insertError.message);
        }

        return jsonResponse(200, {
          success: true,
          message: payheroRes.message,
          sale_id: saleId,
          merchant_request_id: payheroRes.reference,
          checkout_request_id: payheroRes.checkout_request_id,
          status: 'pending',
          provider: 'payhero',
          till_number: payheroConfig.tillNumber
        });
      } catch (payheroErr) {
        const rawStatus = payheroErr.statusCode || 400;
        let errMsg = payheroErr.message || 'M-PESA STK Push failed.';
        if (errMsg === 'Endpoint not found' || errMsg.includes('Endpoint not found')) {
          errMsg = 'PayHero gateway error: Endpoint not found. Ensure PAYHERO_API_BASE_URL is set to https://backend.payhero.co.ke/api/v2 and API credentials in Vercel are valid.';
        }
        const statusCode = rawStatus === 404 ? 502 : rawStatus;
        return jsonResponse(statusCode, {
          success: false,
          error: errMsg,
          message: errMsg,
          status_code: statusCode,
          gateway_response: payheroErr.response || payheroErr.rawBody || null,
          details: payheroErr.response || undefined
        });
      }
    }

    return jsonResponse(400, { success: false, error: 'Invalid M-PESA operation.', message: 'Invalid M-PESA operation.' });
  } catch (error) {
    const statusCode = error.statusCode || 500;
    const msg = error.message || 'M-PESA handler error.';
    return jsonResponse(statusCode, {
      success: false,
      error: msg,
      message: msg
    });
  }
};
