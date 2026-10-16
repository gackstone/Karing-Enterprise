require('dotenv').config();
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const jwt = require('jsonwebtoken');

function runTest(name, fn) {
  try {
    const result = fn();
    if (result && typeof result.then === 'function') {
      return result.then(() => console.log(`✓ ${name}`));
    }
    console.log(`✓ ${name}`);
  } catch (err) {
    console.error(`✗ ${name}:`, err.message);
    process.exit(1);
  }
}

async function runAllTests() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is required to sign test auth tokens');
  }
  const realUserToken = jwt.sign({ id: 1, email: 'cashier@bizzflowpos.com', role: 'cashier' }, secret);
  const demoUserToken = jwt.sign({ id: 999999, email: 'demo@bizzflowpos.com', role: 'admin', is_demo: true }, secret);

  const { handler } = require('../lib/receipts');
  const { getDemoReceipt } = require('../lib/demo');
  const { getSupabaseClient } = require('../lib/db');

  let sampleSale = null;
  try {
    const client = getSupabaseClient();
    const { data: latestSales } = await client.from('sales').select('id, ticket_number, reference').order('id', { ascending: false }).limit(1);
    if (latestSales && latestSales.length > 0) {
      sampleSale = latestSales[0];
    }
  } catch (e) {
    console.log(' (Note: Live Supabase fetch skipped due to local connectivity)');
  }

  // Test 1: Unauthorized without token
  await runTest('API: Returns 401 when no token is provided', async () => {
    const res = await handler({
      httpMethod: 'GET',
      headers: {},
      queryStringParameters: { sale_id: sampleSale ? String(sampleSale.id) : '9001' }
    });
    assert.strictEqual(res.statusCode, 401);
    const body = JSON.parse(res.body);
    assert.strictEqual(body.success, false);
  });

  if (sampleSale) {
    // Test 2: Query by sale_id
    await runTest('API: Resolves valid sale by sale_id with standardized contract', async () => {
      const res = await handler({
        httpMethod: 'GET',
        headers: { authorization: `Bearer ${realUserToken}` },
        queryStringParameters: { sale_id: String(sampleSale.id) }
      });
      assert.strictEqual(res.statusCode, 200);
      const body = JSON.parse(res.body);
      assert.strictEqual(body.success, true);
      assert.ok(body.sale, 'Must contain sale object');
      assert.ok(body.business, 'Must contain business object');
      assert.ok(Array.isArray(body.items), 'Must contain items array');
      assert.ok(body.receipt, 'Must contain legacy receipt object for compatibility');
      assert.strictEqual(body.sale.id, sampleSale.id);
    });

    // Test 3: Query by id parameter
    await runTest('API: Resolves valid sale by id parameter', async () => {
      const res = await handler({
        httpMethod: 'GET',
        headers: { authorization: `Bearer ${realUserToken}` },
        queryStringParameters: { id: String(sampleSale.id) }
      });
      assert.strictEqual(res.statusCode, 200);
      const body = JSON.parse(res.body);
      assert.strictEqual(body.sale.id, sampleSale.id);
    });

    // Test 4: Query by ticket_number parameter
    if (sampleSale.ticket_number) {
      await runTest('API: Resolves valid sale by ticket_number parameter', async () => {
        const res = await handler({
          httpMethod: 'GET',
          headers: { authorization: `Bearer ${realUserToken}` },
          queryStringParameters: { ticket_number: sampleSale.ticket_number }
        });
        assert.strictEqual(res.statusCode, 200);
        const body = JSON.parse(res.body);
        assert.strictEqual(body.sale.id, sampleSale.id);
      });
    }

    // Test 5: Query by reference parameter
    if (sampleSale.reference) {
      await runTest('API: Resolves valid sale by reference parameter', async () => {
        const res = await handler({
          httpMethod: 'GET',
          headers: { authorization: `Bearer ${realUserToken}` },
          queryStringParameters: { reference: sampleSale.reference }
        });
        assert.strictEqual(res.statusCode, 200);
        const body = JSON.parse(res.body);
        assert.strictEqual(body.sale.id, sampleSale.id);
      });
    }
  }

  // Test 6: Demo Mode simulation
  await runTest('API & Demo: Returns unified data structure for demo session', async () => {
    const res = await handler({
      httpMethod: 'GET',
      headers: { authorization: `Bearer ${demoUserToken}` },
      queryStringParameters: { sale_id: '9001' }
    });
    assert.strictEqual(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.is_demo, true);
    assert.ok(body.sale, 'Demo response must contain sale');
    assert.ok(body.business, 'Demo response must contain business');
    assert.ok(Array.isArray(body.items), 'Demo response must contain items array');
    assert.ok(body.receipt, 'Demo response must contain receipt');
    assert.strictEqual(body.sale.id, 9001);
  });

  // Test 7: Demo direct helper getDemoReceipt
  runTest('Demo: getDemoReceipt returns consistent schema', () => {
    const demoData = getDemoReceipt(9001);
    assert.strictEqual(demoData.success, true);
    assert.strictEqual(demoData.is_demo, true);
    assert.ok(demoData.business.name.length > 0);
    assert.strictEqual(demoData.sale.id, 9001);
    assert.ok(demoData.items.length > 0);
  });

  // Test 8: Nonexistent sale returns 404
  await runTest('API: Nonexistent sale returns 404', async () => {
    const res = await handler({
      httpMethod: 'GET',
      headers: { authorization: `Bearer ${realUserToken}` },
      queryStringParameters: { sale_id: '99999999' }
    });
    assert.strictEqual(res.statusCode, 404);
    const body = JSON.parse(res.body);
    assert.strictEqual(body.success, false);
  });

  // Test 9: modules/receipts/receipt.html structure
  runTest('Frontend: receipt.html supports multi-params, auth check, and print layout', () => {
    const receiptHtml = fs.readFileSync(path.join(__dirname, '../modules/receipts/receipt.html'), 'utf8');
    assert.ok(receiptHtml.includes("params.get('sale_id')"), 'Must parse sale_id');
    assert.ok(receiptHtml.includes("params.get('id')"), 'Must parse id');
    assert.ok(receiptHtml.includes("params.get('ticket_number')"), 'Must parse ticket_number');
    assert.ok(receiptHtml.includes("params.get('reference')"), 'Must parse reference');
    assert.ok(receiptHtml.includes('Sign In Required'), 'Must prompt for sign in when session missing');
    assert.ok(receiptHtml.includes('#mobileBottomNav'), 'Print styles must hide mobileBottomNav');
    assert.ok(receiptHtml.includes("biz.name || 'BP'"), 'Must retain BP fallback branding');
    assert.ok(receiptHtml.includes('mode-80mm'), 'Must support 80mm format');
    assert.ok(receiptHtml.includes('mode-58mm'), 'Must support 58mm format');
    assert.ok(receiptHtml.includes('mode-a4'), 'Must support A4 format');
  });

  // Test 10: assets/js/pos_checkout.js M-PESA success action buttons
  runTest('Frontend: pos_checkout.js provides receipt buttons on M-PESA confirmation', () => {
    const posJs = fs.readFileSync(path.join(__dirname, '../assets/js/pos_checkout.js'), 'utf8');
    assert.ok(posJs.includes('Print Receipt'), 'Must render Print Receipt button');
    assert.ok(posJs.includes('View Ticket'), 'Must render View Ticket button');
  });

  // Test 11: vercel.json rewrites
  runTest('Vercel Config: vercel.json includes clean receipt routes', () => {
    const vercelJson = JSON.parse(fs.readFileSync(path.join(__dirname, '../vercel.json'), 'utf8'));
    const rewrites = vercelJson.rewrites || [];
    assert.ok(rewrites.some(r => r.source === '/receipt' && r.destination === '/modules/receipts/receipt.html'));
    assert.ok(rewrites.some(r => r.source === '/receipts' && r.destination === '/modules/receipts/receipt.html'));
  });

  console.log('All Receipt Workflow tests completed successfully!');
}

runAllTests().catch((err) => {
  console.error('Fatal test runner failure:', err);
  process.exit(1);
});
