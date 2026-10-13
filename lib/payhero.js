require('dotenv').config();
const https = require('https');

function normalizeKenyanPhone(phone) {
  let digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return null;

  if (digits.length === 10 && digits.startsWith('0')) {
    digits = '254' + digits.slice(1);
  } else if (digits.length === 9 && (digits.startsWith('7') || digits.startsWith('1'))) {
    digits = '254' + digits;
  }

  return /^254(7|1)\d{8}$/.test(digits) ? digits : null;
}

function getPayheroConfig() {
  const username = process.env.PAYHERO_API_USERNAME || '';
  const password = process.env.PAYHERO_API_PASSWORD || '';
  let basicAuth = process.env.PAYHERO_BASIC_AUTH_TOKEN || '';

  if (!basicAuth && username && password) {
    basicAuth = `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`;
  } else if (basicAuth && !basicAuth.startsWith('Basic ')) {
    basicAuth = `Basic ${basicAuth}`;
  }

  const accountId = Number(process.env.PAYHERO_ACCOUNT_ID || 11417);
  const channelId = Number(process.env.PAYHERO_CHANNEL_ID || 11467);
  const tillNumber = String(process.env.PAYHERO_TILL_NUMBER || '4469444').trim();
  const callbackUrl = String(
    process.env.PAYHERO_CALLBACK_URL ||
    process.env.MPESA_CALLBACK_URL ||
    'https://www.karingpos.shop/api/mpesa-callback'
  ).trim();
  const baseUrl = String(
    process.env.PAYHERO_API_BASE_URL || 'https://backend.payhero.co.ke/api/v2'
  ).replace(/\/+$/, '');

  const isConfigured = Boolean(basicAuth && channelId > 0);

  return {
    username,
    password,
    basicAuth,
    accountId,
    channelId,
    tillNumber,
    callbackUrl,
    baseUrl,
    isConfigured
  };
}

function payheroHttpRequest(url, method = 'GET', payload = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const parsedUrl = new URL(url);
    const bodyStr = payload ? JSON.stringify(payload) : null;

    const requestHeaders = {
      Accept: 'application/json',
      'Accept-Encoding': 'identity', // Prevents incorrect gzip header check errors with Node undici/zlib
      ...headers
    };

    if (bodyStr) {
      requestHeaders['Content-Type'] = 'application/json';
      requestHeaders['Content-Length'] = Buffer.byteLength(bodyStr);
    }

    const options = {
      hostname: parsedUrl.hostname,
      port: parsedUrl.port || 443,
      path: parsedUrl.pathname + parsedUrl.search,
      method,
      headers: requestHeaders
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          if (res.statusCode >= 400) {
            const errorMsg = parsed.error_message || parsed.errorMessage || parsed.message || `PayHero HTTP ${res.statusCode}`;
            return reject(new Error(errorMsg));
          }
          resolve({ statusCode: res.statusCode, data: parsed });
        } catch (err) {
          if (res.statusCode >= 400) {
            return reject(new Error(`PayHero HTTP ${res.statusCode}: ${data.slice(0, 200)}`));
          }
          resolve({ statusCode: res.statusCode, raw: data });
        }
      });
    });

    req.on('error', (err) => {
      reject(new Error(`Network error contacting PayHero: ${err.message}`));
    });

    if (bodyStr) {
      req.write(bodyStr);
    }
    req.end();
  });
}

/**
 * Initiates an M-Pesa STK Push via PayHero v2 Payments API.
 */
async function initiatePayheroStkPush({ amount, phoneNumber, saleId, externalReference }) {
  const config = getPayheroConfig();
  if (!config.isConfigured) {
    throw new Error('PayHero payment provider is not fully configured (missing API credentials or channel ID).');
  }

  const phone = normalizeKenyanPhone(phoneNumber);
  if (!phone) {
    throw new Error('Enter a valid Kenyan phone number, for example 0712345678 or 254712345678.');
  }

  const roundedAmount = Math.round(Number(amount));
  if (isNaN(roundedAmount) || roundedAmount <= 0) {
    throw new Error('Payment amount must be greater than zero.');
  }

  const trackingRef = String(externalReference || `SALE-${saleId}`).trim();

  const requestBody = {
    amount: roundedAmount,
    phone_number: phone,
    channel_id: config.channelId,
    provider: 'm-pesa',
    external_reference: trackingRef,
    callback_url: config.callbackUrl
  };

  const url = `${config.baseUrl}/payments`;
  const res = await payheroHttpRequest(url, 'POST', requestBody, {
    Authorization: config.basicAuth
  });

  const body = res.data || {};
  if (body.success === false && body.error_message) {
    throw new Error(body.error_message);
  }

  return {
    success: true,
    status: body.status || 'QUEUED',
    reference: body.reference || null,
    checkout_request_id: body.CheckoutRequestID || body.reference || `PH-${Date.now()}`,
    external_reference: body.external_reference || trackingRef,
    message: 'STK Push sent via PayHero (Till ' + config.tillNumber + '). Waiting for customer prompt confirmation.'
  };
}

/**
 * Reconciles transaction status with PayHero server.
 */
async function queryPayheroTransaction(reference) {
  const config = getPayheroConfig();
  if (!config.isConfigured || !reference) {
    return null;
  }

  try {
    const url = `${config.baseUrl}/transactions?transaction_reference=${encodeURIComponent(reference)}`;
    const res = await payheroHttpRequest(url, 'GET', null, {
      Authorization: config.basicAuth
    });

    const txList = res.data && Array.isArray(res.data.transactions) ? res.data.transactions : [];
    const matched = txList.find((t) => t.transaction_reference === reference || t.provider_reference === reference);

    if (matched && matched.transaction_type === 'inbound_payment') {
      return {
        found: true,
        status: 'success',
        receipt_number: matched.provider_reference || matched.transaction_reference,
        amount: Number(matched.amount || 0),
        phone_number: matched.phone_number || matched.phone || null,
        transaction_date: matched.created_at || new Date().toISOString()
      };
    }

    return null;
  } catch (err) {
    return null;
  }
}

/**
 * Parses and normalizes a PayHero incoming webhook payload.
 */
function parsePayheroCallback(payload) {
  if (!payload || typeof payload !== 'object') {
    return null;
  }

  // PayHero webhooks contain reference, external_reference, and status/success
  const isPayhero = Boolean(
    payload.reference !== undefined ||
    payload.external_reference !== undefined ||
    payload.provider_reference !== undefined ||
    payload.provider === 'mpesa_dc' ||
    payload.provider === 'm-pesa'
  );

  if (!isPayhero) {
    return null;
  }

  const rawStatus = String(payload.status || '').toLowerCase();
  let status = 'failed';

  if (payload.success === true || rawStatus === 'success' || rawStatus === 'complete' || rawStatus === 'completed') {
    status = 'success';
  } else if (rawStatus === 'cancelled' || rawStatus === 'canceled' || (payload.message && payload.message.toLowerCase().includes('cancel'))) {
    status = 'cancelled';
  } else if (rawStatus === 'timeout' || (payload.message && payload.message.toLowerCase().includes('timeout'))) {
    status = 'timeout';
  }

  const reference = String(payload.reference || '');
  const externalReference = String(payload.external_reference || '');
  const receiptNumber = payload.provider_reference ? String(payload.provider_reference) : null;
  const amount = payload.amount ? Number(payload.amount) : null;
  const phone = payload.phone || payload.phone_number ? String(payload.phone || payload.phone_number) : null;
  const transactionDate = payload.transaction_date ? String(payload.transaction_date) : new Date().toISOString();
  const message = String(payload.message || (status === 'success' ? 'Payment processed successfully.' : 'Payment failed.'));

  return {
    is_payhero: true,
    status,
    reference,
    external_reference: externalReference,
    receipt_number: receiptNumber,
    amount,
    phone,
    transaction_date: transactionDate,
    result_code: status === 'success' ? 0 : 1,
    result_description: message
  };
}

module.exports = {
  normalizeKenyanPhone,
  getPayheroConfig,
  initiatePayheroStkPush,
  queryPayheroTransaction,
  parsePayheroCallback
};
