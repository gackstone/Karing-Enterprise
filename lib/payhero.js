const https = require('https');
const { getPayheroConfig } = require('./payment-config');

/**
 * Normalizes Kenyan phone numbers to E.164 format without '+' (2547XXXXXXXX or 2541XXXXXXXX).
 * Accepts: 07XXXXXXXX, 01XXXXXXXX, 2547XXXXXXXX, 2541XXXXXXXX, +2547XXXXXXXX, 7XXXXXXXX, 1XXXXXXXX.
 */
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

/**
 * Ensures the PayHero payments API URL is strictly:
 * https://backend.payhero.co.ke/api/v2/payments
 * Strips duplicate /payments, double slashes, and fixes missing /api/v2.
 */
function formatPayheroPaymentsUrl(rawUrl = null) {
  let url = String(
    rawUrl ||
    process.env.PAYHERO_API_BASE_URL ||
    'https://backend.payhero.co.ke/api/v2'
  ).trim();

  // Strip trailing slashes
  url = url.replace(/\/+$/, '');

  // Strip duplicate trailing /payments
  if (url.endsWith('/payments')) {
    url = url.slice(0, -9).replace(/\/+$/, '');
  }

  // Ensure /api/v2 prefix if omitted
  if (url === 'https://backend.payhero.co.ke' || url === 'http://backend.payhero.co.ke') {
    url = 'https://backend.payhero.co.ke/api/v2';
  } else if (url === 'https://backend.payhero.co.ke/api' || url === 'http://backend.payhero.co.ke/api') {
    url = 'https://backend.payhero.co.ke/api/v2';
  }

  return `${url}/payments`;
}

/**
 * Low-level HTTP request helper for PayHero API with timeouts, retry for network glitches,
 * status validation before decoding, and safe JSON parsing.
 */
function payheroHttpRequest(url, method = 'GET', payload = null, headers = {}, options = {}) {
  const timeoutMs = options.timeoutMs || 15000;
  const maxRetries = options.retries !== undefined ? options.retries : 1;

  function attempt(retryCount) {
    return new Promise((resolve, reject) => {
      let parsedUrl;
      try {
        parsedUrl = new URL(url);
      } catch (err) {
        return reject(new Error(`Invalid URL provided to PayHero client: ${url}`));
      }

      const bodyStr = payload ? JSON.stringify(payload) : null;
      const requestHeaders = {
        Accept: 'application/json',
        'Accept-Encoding': 'identity',
        ...headers
      };

      if (bodyStr) {
        requestHeaders['Content-Type'] = 'application/json';
        requestHeaders['Content-Length'] = Buffer.byteLength(bodyStr);
      }

      const reqOptions = {
        hostname: parsedUrl.hostname,
        port: parsedUrl.port || 443,
        path: parsedUrl.pathname + parsedUrl.search,
        method,
        headers: requestHeaders,
        timeout: timeoutMs
      };

      const req = https.request(reqOptions, (res) => {
        let rawBody = '';
        res.on('data', (chunk) => { rawBody += chunk; });
        res.on('end', () => {
          const contentType = res.headers['content-type'] || '';
          const statusCode = res.statusCode || 500;
          let parsedJson = null;

          if (rawBody && rawBody.trim()) {
            try {
              parsedJson = JSON.parse(rawBody);
            } catch (jsonErr) {
              // Raw response is not JSON (e.g. HTML 502/503 Bad Gateway, Cloudflare block, etc.)
              console.error(`[PayHeroService] Non-JSON response received. HTTP ${statusCode}, Content-Type: ${contentType}. Body preview: ${rawBody.slice(0, 500).replace(/\s+/g, ' ')}`);

              if (statusCode >= 500 || statusCode === 404 || statusCode === 502 || statusCode === 503) {
                return reject(new Error(`Payment gateway temporarily unavailable (HTTP ${statusCode}). Please try again in a few moments.`));
              }
              if (statusCode === 401 || statusCode === 403) {
                return reject(new Error('Payment gateway authentication failed. Please check PayHero API credentials.'));
              }
              return reject(new Error(`Invalid response from payment service (HTTP ${statusCode}). Please try again.`));
            }
          }

          if (statusCode >= 400) {
            console.log(`[PayHero Error] HTTP status: ${statusCode}`, 'Response body:', rawBody);
            const serverMsg = parsedJson && (parsedJson.error_message || parsedJson.errorMessage || parsedJson.message || parsedJson.error || (typeof parsedJson.response === 'string' ? parsedJson.response : null));
            const userFriendlyMsg = serverMsg || `PayHero payment error (HTTP ${statusCode}).`;
            const err = new Error(userFriendlyMsg);
            err.statusCode = statusCode;
            err.response = parsedJson || rawBody;
            err.rawBody = rawBody;
            return reject(err);
          }

          resolve({
            statusCode,
            contentType,
            data: parsedJson || {}
          });
        });
      });

      req.on('timeout', () => {
        req.destroy();
        const timeoutErr = new Error(`Request to PayHero timed out after ${timeoutMs}ms.`);
        timeoutErr.code = 'ETIMEDOUT';
        timeoutErr.isTimeout = true;
        
        if (retryCount < maxRetries && (method === 'GET')) {
          console.warn(`[PayHeroService] GET request timed out, retrying (${retryCount + 1}/${maxRetries})...`);
          return attempt(retryCount + 1).then(resolve, reject);
        }
        reject(new Error('Payment gateway request timed out. Please try again.'));
      });

      req.on('error', (err) => {
        console.error(`[PayHeroService] Network error: ${err.message} (code: ${err.code})`);
        
        const isSafeNetworkErr = ['ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN', 'ENOTFOUND'].includes(err.code);
        if (isSafeNetworkErr && retryCount < maxRetries && method === 'GET') {
          console.warn(`[PayHeroService] Retrying GET request after ${err.code}...`);
          return attempt(retryCount + 1).then(resolve, reject);
        }

        reject(new Error('Network error connecting to payment gateway. Please check internet connection and try again.'));
      });

      if (bodyStr) {
        req.write(bodyStr);
      }
      req.end();
    });
  }

  return attempt(0);
}

class PayHeroService {
  constructor(customConfig = null) {
    this.config = customConfig || getPayheroConfig();
  }

  /**
   * Returns current configuration status without exposing secrets.
   */
  getStatus() {
    return {
      isConfigured: this.config.isConfigured,
      accountId: this.config.accountId,
      channelId: this.config.channelId,
      tillNumber: this.config.tillNumber,
      baseUrl: this.config.baseUrl,
      callbackUrl: this.config.callbackUrl
    };
  }

  /**
   * Initiates an STK push payment via PayHero v2 Payments API.
   * Validates amount and phone format, sends JSON request with timeout and basic auth.
   */
  async initiateStkPush({ amount, phoneNumber, saleId, externalReference, customerName }) {
    if (!this.config.isConfigured) {
      const err = new Error('PayHero payment provider is not fully configured (missing API credentials or channel ID).');
      err.statusCode = 503;
      throw err;
    }

    const phone = normalizeKenyanPhone(phoneNumber);
    if (!phone) {
      const err = new Error('Enter a valid Kenyan phone number, for example 0712345678 or 254712345678.');
      err.statusCode = 400;
      throw err;
    }

    const intAmount = Math.max(1, Math.ceil(Number(amount) || 0));
    if (isNaN(intAmount) || Number(amount) <= 0 || isNaN(Number(amount))) {
      const err = new Error('Payment amount must be greater than zero (minimum 1 KSh).');
      err.statusCode = 400;
      throw err;
    }

    const trackingRef = String(externalReference || `SALE-${saleId || Date.now()}`).trim();
    const custName = String(customerName || 'Walk-in customer').trim() || 'Walk-in customer';
    const channelId = Number(this.config.channelId || process.env.PAYHERO_CHANNEL_ID || 11461);
    const callbackUrl = String(this.config.callbackUrl || process.env.PAYHERO_CALLBACK_URL || 'https://www.karingpos.shop/api/mpesa-callback').trim();

    const requestBody = {
      amount: intAmount,
      phone_number: phone,
      channel_id: channelId,
      provider: 'm-pesa',
      external_reference: trackingRef,
      customer_name: custName,
      callback_url: callbackUrl
    };

    const rawToken = String(this.config.basicAuth || process.env.PAYHERO_BASIC_AUTH_TOKEN || '').trim();
    const authHeader = rawToken.startsWith('Basic ') ? rawToken : `Basic ${rawToken}`;

    const url = formatPayheroPaymentsUrl(this.config.baseUrl);
    console.log('[PayHero] Final Payments API URL:', url);

    const res = await payheroHttpRequest(
      url,
      'POST',
      requestBody,
      {
        Authorization: authHeader,
        'Content-Type': 'application/json'
      },
      { timeoutMs: 15000, retries: 0 }
    );

    const body = res.data || {};
    if (body.success === false && (body.error_message || body.message || body.error)) {
      const errMsg = body.error_message || body.message || body.error;
      const err = new Error(errMsg);
      err.statusCode = 400;
      err.response = body;
      throw err;
    }

    const reference = body.reference || body.CheckoutRequestID || null;

    return {
      success: true,
      status: body.status || 'QUEUED',
      reference,
      checkout_request_id: reference || `PH-${Date.now()}`,
      external_reference: body.external_reference || trackingRef,
      message: body.message || `STK Push sent via PayHero (Till ${this.config.tillNumber || ''}). Waiting for customer prompt confirmation.`
    };
  }

  /**
   * Queries PayHero transaction status for active reconciliation.
   * Supports both PayHero transaction UUID and POS external reference.
   */
  async queryTransaction(reference, externalReference = null) {
    if (!this.config.isConfigured || (!reference && !externalReference)) {
      return null;
    }

    const queries = [];
    if (reference) {
      queries.push(`transaction_reference=${encodeURIComponent(reference)}`);
    }
    if (externalReference && externalReference !== reference) {
      queries.push(`external_reference=${encodeURIComponent(externalReference)}`);
    }

    for (const queryParam of queries) {
      try {
        const url = `${this.config.baseUrl}/transactions?${queryParam}`;
        const res = await payheroHttpRequest(
          url,
          'GET',
          null,
          { Authorization: this.config.basicAuth },
          { timeoutMs: 8000, retries: 0 }
        );

        const txList = Array.isArray(res.data)
          ? res.data
          : (res.data && Array.isArray(res.data.transactions))
            ? res.data.transactions
            : (res.data && Array.isArray(res.data.response))
              ? res.data.response
              : [];
        if (txList.length === 0) continue;

        const matched = txList.find((t) =>
          (reference && (t.transaction_reference === reference || t.provider_reference === reference)) ||
          (externalReference && t.external_reference === externalReference)
        ) || txList[0];

        if (matched) {
          const rawType = String(matched.transaction_type || '').toLowerCase();
          const rawStatus = String(matched.status || '').toLowerCase();

          let status = 'pending';
          if (rawStatus === 'cancelled' || rawStatus === 'canceled' || (matched.message && matched.message.toLowerCase().includes('cancel'))) {
            status = 'cancelled';
          } else if (rawStatus === 'timeout' || (matched.message && matched.message.toLowerCase().includes('timeout'))) {
            status = 'timeout';
          } else if (rawStatus === 'failed') {
            status = 'failed';
          } else if (rawStatus === 'success' || rawStatus === 'completed' || matched.success === true || (rawType === 'inbound_payment' && matched.provider_reference)) {
            status = 'success';
          }

          return {
            found: true,
            status,
            receipt_number: matched.provider_reference || matched.transaction_reference,
            receipt: matched.provider_reference || matched.transaction_reference,
            amount: Number(matched.amount || 0),
            phone_number: matched.phone_number || matched.phone || null,
            transaction_date: matched.created_at || new Date().toISOString(),
            result_description: matched.description || matched.message || `Payment ${status}`,
            external_reference: matched.external_reference || externalReference,
            externalReference: matched.external_reference || externalReference
          };
        }
      } catch (err) {
        // Continue to fallback lookup
      }
    }

    return {
      found: false,
      status: 'pending'
    };
  }

  /**
   * Normalizes incoming PayHero callback webhook payloads.
   */
  parseCallback(payload) {
    if (!payload || typeof payload !== 'object') {
      return null;
    }

    const data = (payload.response && typeof payload.response === 'object') ? payload.response : payload;

    const isPayhero = Boolean(
      data.reference !== undefined ||
      data.external_reference !== undefined ||
      data.ExternalReference !== undefined ||
      data.provider_reference !== undefined ||
      data.provider === 'mpesa_dc' ||
      data.provider === 'm-pesa' ||
      data.channel_id !== undefined ||
      data.ChannelID !== undefined
    );

    if (!isPayhero) {
      return null;
    }

    const rawStatus = String(data.status || payload.status || '').toLowerCase();
    let status = 'failed';

    if (data.success === true || payload.success === true || rawStatus === 'success' || rawStatus === 'complete' || rawStatus === 'completed') {
      status = 'success';
    } else if (rawStatus === 'cancelled' || rawStatus === 'canceled' || (data.message && String(data.message).toLowerCase().includes('cancel'))) {
      status = 'cancelled';
    } else if (rawStatus === 'timeout' || (data.message && String(data.message).toLowerCase().includes('timeout'))) {
      status = 'timeout';
    }

    const reference = String(data.reference || data.CheckoutRequestID || payload.reference || '');
    const externalReference = String(data.external_reference || data.ExternalReference || payload.external_reference || payload.ExternalReference || '');
    const receiptNumber = data.provider_reference || data.receipt_number || data.MpesaReceiptNumber || null;
    const amount = (data.amount !== undefined && data.amount !== null) ? Number(data.amount) : (payload.amount ? Number(payload.amount) : null);
    const phone = data.phone || data.phone_number || payload.phone || payload.phone_number || null;
    const transactionDate = data.transaction_date || data.created_at || new Date().toISOString();
    const message = String(data.message || payload.message || (status === 'success' ? 'Payment processed successfully.' : 'Payment failed.'));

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
}

// Default singleton instance
const defaultService = new PayHeroService();

module.exports = {
  PayHeroService,
  payheroService: defaultService,
  payheroHttpRequest,
  normalizeKenyanPhone,
  formatPayheroPaymentsUrl,
  getPayheroConfig,
  initiatePayheroStkPush: (args) => defaultService.initiateStkPush(args),
  queryPayheroTransaction: (ref, extRef) => defaultService.queryTransaction(ref, extRef),
  parsePayheroCallback: (payload) => defaultService.parseCallback(payload)
};
