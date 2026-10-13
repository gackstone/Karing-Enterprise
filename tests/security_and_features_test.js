const assert = require('assert');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const { handler: uploadHandler } = require('../lib/upload');
const { handler: authHandler } = require('../lib/auth');
const { handler: receiptsHandler } = require('../lib/receipts');
const { checkRateLimit, resetRateLimit } = require('../lib/audit');

const JWT_SECRET = process.env.JWT_SECRET || 'secret';
const adminToken = jwt.sign({ id: 1, role: 'admin', email: 'admin@karing.com' }, JWT_SECRET);
const cashierToken = jwt.sign({ id: 2, role: 'cashier', email: 'cashier@karing.com' }, JWT_SECRET);

async function runSecurityAndFeaturesTest() {
  console.log('====================================================');
  console.log('STARTING SECURITY, IMAGES, & TICKETING TEST SUITE');
  console.log('====================================================');

  let passed = 0;
  let failed = 0;

  async function it(name, fn) {
    try {
      await fn();
      console.log(`[PASS] ${name}`);
      passed++;
    } catch (err) {
      console.error(`[FAIL] ${name}: ${err.message}`);
      failed++;
    }
  }

  // 1. Image Upload Security
  await it('Upload: Rejects unauthenticated request (403)', async () => {
    const res = await uploadHandler({
      httpMethod: 'POST',
      headers: {},
      body: JSON.stringify({ image: 'data:image/png;base64,iVBORw0KGgo=' })
    });
    assert.strictEqual(res.statusCode, 403);
  });

  await it('Upload: Rejects unauthorized cashier role (403)', async () => {
    const res = await uploadHandler({
      httpMethod: 'POST',
      headers: { authorization: `Bearer ${cashierToken}` },
      body: JSON.stringify({ image: 'data:image/png;base64,iVBORw0KGgo=' })
    });
    assert.strictEqual(res.statusCode, 403);
  });

  await it('Upload: Rejects executable / spoofed file mime type (422)', async () => {
    const res = await uploadHandler({
      httpMethod: 'POST',
      headers: { authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ image: 'data:application/x-msdownload;base64,TVqQAAMAAAAEAAAA//8AALg=' })
    });
    assert.strictEqual(res.statusCode, 422);
  });

  await it('Upload: Rejects content where magic bytes do not match declared PNG format (422)', async () => {
    // Declares PNG but content is plain text ASCII
    const fakePng = Buffer.from('NOT A REAL PNG FILE').toString('base64');
    const res = await uploadHandler({
      httpMethod: 'POST',
      headers: { authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ image: `data:image/png;base64,${fakePng}` })
    });
    assert.strictEqual(res.statusCode, 422);
    const data = JSON.parse(res.body);
    assert.ok(data.message.includes('File content does not match'));
  });

  await it('Upload: Accepts valid PNG with genuine magic bytes', async () => {
    // 1x1 transparent PNG with genuine magic bytes (89 50 4E 47 0D 0A 1A 0A)
    const validPngBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
    const res = await uploadHandler({
      httpMethod: 'POST',
      headers: { authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        image: `data:image/png;base64,${validPngBase64}`,
        fileName: 'test-thumb.png'
      })
    });
    assert.strictEqual(res.statusCode, 200);
    const data = JSON.parse(res.body);
    assert.strictEqual(data.success, true);
    assert.ok(data.image_url);
  });

  // 2. Authentication Rate Limiting
  await it('Auth: Sliding window rate limits rapid failed attempts', async () => {
    const testIp = '192.168.1.100';
    const testEmail = 'attacker@karing.com';
    const key = `login:${testIp}:${testEmail}`;
    resetRateLimit(key);

    for (let i = 0; i < 5; i++) {
      const check = checkRateLimit(key, 5, 60000);
      assert.strictEqual(check.allowed, true);
    }
    const blockedCheck = checkRateLimit(key, 5, 60000);
    assert.strictEqual(blockedCheck.allowed, false);
    assert.ok(blockedCheck.retryAfter > 0);
    resetRateLimit(key);
  });

  // 3. Security Headers
  await it('Security Headers: X-Content-Type-Options, X-Frame-Options, and Referrer-Policy present', async () => {
    const res = await authHandler({
      httpMethod: 'OPTIONS',
      headers: {}
    });
    assert.strictEqual(res.headers['X-Content-Type-Options'], 'nosniff');
    assert.strictEqual(res.headers['X-Frame-Options'], 'DENY');
    assert.strictEqual(res.headers['Referrer-Policy'], 'strict-origin-when-cross-origin');
  });

  // 4. Ticketing & Receipts Data Structure
  await it('Receipts: Rejects invalid or negative sale_id', async () => {
    const res = await receiptsHandler({
      httpMethod: 'GET',
      headers: { authorization: `Bearer ${cashierToken}` },
      queryStringParameters: { sale_id: '-1' }
    });
    assert.strictEqual(res.statusCode, 404);
  });

  console.log('====================================================');
  console.log(`TEST SUMMARY: ${passed} passed, ${failed} failed`);
  console.log('====================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runSecurityAndFeaturesTest().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
