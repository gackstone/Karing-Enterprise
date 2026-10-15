require('dotenv').config();

function getPayheroConfig() {
  const username = process.env.PAYHERO_API_USERNAME || '';
  const password = process.env.PAYHERO_API_PASSWORD || '';
  let basicAuth = (process.env.PAYHERO_BASIC_AUTH_TOKEN || '').trim();

  if (!basicAuth && username && password) {
    basicAuth = `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`;
  } else if (basicAuth && !basicAuth.startsWith('Basic ')) {
    basicAuth = `Basic ${basicAuth}`;
  }

  const accountId = Number(process.env.PAYHERO_ACCOUNT_ID || 11417);
  const channelId = Number(process.env.PAYHERO_CHANNEL_ID || 11461);
  const tillNumber = String(process.env.PAYHERO_TILL_NUMBER || '1701760').trim();
  const callbackUrl = String(
    process.env.PAYHERO_CALLBACK_URL ||
    process.env.MPESA_CALLBACK_URL ||
    'https://www.karingpos.shop/api/mpesa-callback'
  ).trim();
  let baseUrl = String(
    process.env.PAYHERO_API_BASE_URL || 'https://backend.payhero.co.ke/api/v2'
  ).trim().replace(/\/+$/, '');
  if (baseUrl.endsWith('/payments')) {
    baseUrl = baseUrl.slice(0, -9).replace(/\/+$/, '');
  }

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

function getMpesaDarajaConfig() {
  const env = process.env.MPESA_ENVIRONMENT || 'sandbox';
  const consumerKey = process.env.MPESA_CONSUMER_KEY || '';
  const consumerSecret = process.env.MPESA_CONSUMER_SECRET || '';
  const shortcode = process.env.MPESA_SHORTCODE || '';
  const passkey = process.env.MPESA_PASSKEY || '';
  const callbackUrl = String(process.env.MPESA_CALLBACK_URL || 'https://www.karingpos.shop/api/mpesa-callback').trim();
  const baseUrl = env === 'production'
    ? 'https://api.safaricom.co.ke'
    : 'https://sandbox.safaricom.co.ke';

  const isConfigured = Boolean(consumerKey && consumerSecret && shortcode && passkey);

  return {
    env,
    consumerKey,
    consumerSecret,
    shortcode,
    passkey,
    callbackUrl,
    baseUrl,
    isConfigured
  };
}

module.exports = {
  getPayheroConfig,
  getMpesaDarajaConfig
};
