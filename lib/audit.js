const { getSupabaseClient } = require('./db');

async function logAuditEvent({ userId = null, action, entity = null, entityId = null, details = {}, ip = null, userAgent = null, status = 'success' }) {
  try {
    const client = getSupabaseClient();
    // Fire and forget or safe await
    await client.from('audit_logs').insert({
      user_id: userId,
      action: String(action).slice(0, 64),
      entity: entity ? String(entity).slice(0, 64) : null,
      entity_id: entityId ? String(entityId).slice(0, 64) : null,
      details: typeof details === 'object' && details !== null ? details : { raw: details },
      ip_address: ip ? String(ip).slice(0, 45) : null,
      user_agent: userAgent ? String(userAgent).slice(0, 255) : null,
      status: String(status).slice(0, 20)
    });
  } catch (err) {
    // Audit log insertion should never bring down the primary business transaction
    console.warn('[Audit Log Warning]:', err.message);
  }
}

// In-memory sliding window rate limiter for login brute-force protection
const rateLimitMap = new Map();

function checkRateLimit(key, maxAttempts = 5, windowMs = 60000) {
  const now = Date.now();
  const entry = rateLimitMap.get(key) || { attempts: 0, resetAt: now + windowMs };

  if (now > entry.resetAt) {
    entry.attempts = 1;
    entry.resetAt = now + windowMs;
    rateLimitMap.set(key, entry);
    return { allowed: true, remaining: maxAttempts - 1 };
  }

  if (entry.attempts >= maxAttempts) {
    const retryAfter = Math.ceil((entry.resetAt - now) / 1000);
    return { allowed: false, retryAfter };
  }

  entry.attempts += 1;
  rateLimitMap.set(key, entry);
  return { allowed: true, remaining: maxAttempts - entry.attempts };
}

function resetRateLimit(key) {
  rateLimitMap.delete(key);
}

module.exports = {
  logAuditEvent,
  checkRateLimit,
  resetRateLimit
};
