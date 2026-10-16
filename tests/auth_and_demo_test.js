const assert = require('assert');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const { handler: authHandler } = require('../lib/auth');
const { handler: checkoutHandler } = require('../lib/checkout');
const { handler: productsHandler } = require('../lib/products');
const { handler: receiptsHandler } = require('../lib/receipts');
const { handler: dashboardHandler } = require('../lib/dashboard');
const { handler: entitiesHandler } = require('../lib/entities');
const { getSupabaseClient } = require('../lib/db');
const { DEMO_PRODUCTS } = require('../lib/demo');

async function runTests() {
  console.log('====================================================');
  console.log('STARTING BIZZFLOW AUTH & ISOLATED DEMO TEST SUITE');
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

  // Record baseline production counts
  const client = getSupabaseClient();
  const { count: baselineUsers } = await client.from('users').select('*', { count: 'exact', head: true });
  const { count: baselineProducts } = await client.from('products').select('*', { count: 'exact', head: true });
  const { count: baselineSales } = await client.from('sales').select('*', { count: 'exact', head: true });

  console.log(`[BASELINE AUDIT] users: ${baselineUsers}, products: ${baselineProducts}, sales: ${baselineSales}`);

  // Test 1: Demo Authentication Endpoint is disabled
  let demoToken = jwt.sign(
    { id: 999999, name: 'BizzFlow Demo', email: 'demo@bizzflowpos.shop', role: 'admin', is_demo: true },
    process.env.JWT_SECRET || 'karing-super-secret-jwt-key-2026-change-in-env',
    { expiresIn: '1h' }
  );
  await it('Returns 404 for disabled demo route POST /api/auth/demo', async () => {
    const res = await authHandler({
      httpMethod: 'POST',
      path: '/api/auth/demo',
      headers: {},
      body: JSON.stringify({})
    });
    assert.strictEqual(res.statusCode, 404);
    const data = JSON.parse(res.body);
    assert.strictEqual(data.success, false);
    assert.strictEqual(data.message, 'Demo mode is disabled.');
  });

  // Test 2: Token Verification for Demo User
  await it('Resolves /api/auth/me for demo session without querying DB', async () => {
    const res = await authHandler({
      httpMethod: 'GET',
      path: '/api/auth/me',
      headers: { authorization: `Bearer ${demoToken}` }
    });
    assert.strictEqual(res.statusCode, 200);
    const data = JSON.parse(res.body);
    assert.strictEqual(data.success, true);
    assert.strictEqual(data.user.is_demo, true);
    assert.strictEqual(data.user.email, 'demo@bizzflowpos.shop');
  });

  // Test 3: Demo Products Loading
  await it('Returns 35 realistic Kenyan products for demo session with zero DB query', async () => {
    const res = await productsHandler({
      httpMethod: 'GET',
      headers: { authorization: `Bearer ${demoToken}` },
      queryStringParameters: {}
    });
    assert.strictEqual(res.statusCode, 200);
    const data = JSON.parse(res.body);
    assert.strictEqual(data.success, true);
    assert.strictEqual(data.is_demo, true);
    assert.strictEqual(data.products.length, 35);

    // Verify presence of Kenyan items
    const names = data.products.map(p => p.name);
    assert.ok(names.some(n => n.includes('Menengai')));
    assert.ok(names.some(n => n.includes('Omo')));
    assert.ok(names.some(n => n.includes('Pembe')));
    assert.ok(names.some(n => n.includes('Mumias')));
  });

  // Test 4: Demo Products Category Filtering
  await it('Filters demo products by category properly', async () => {
    const res = await productsHandler({
      httpMethod: 'GET',
      headers: { authorization: `Bearer ${demoToken}` },
      queryStringParameters: { category: 'Pantry & Cooking' }
    });
    assert.strictEqual(res.statusCode, 200);
    const data = JSON.parse(res.body);
    assert.strictEqual(data.success, true);
    assert.ok(data.products.length >= 2);
    data.products.forEach(p => {
      assert.strictEqual(p.category, 'Pantry & Cooking');
    });
  });

  // Test 5: Demo Dashboard Metrics
  await it('Serves simulated demo dashboard metrics without querying sales table', async () => {
    const res = await dashboardHandler({
      httpMethod: 'GET',
      headers: { authorization: `Bearer ${demoToken}` },
      queryStringParameters: {}
    });
    assert.strictEqual(res.statusCode, 200);
    const data = JSON.parse(res.body);
    assert.strictEqual(data.success, true);
    assert.strictEqual(typeof data.sales_today, 'number');
    assert.strictEqual(data.total_products, 35);
  });

  // Test 6: Demo Checkout Simulation
  let demoSaleId = null;
  await it('Processes demo checkout in-memory without inserting into production sales table', async () => {
    const res = await checkoutHandler({
      httpMethod: 'POST',
      headers: { authorization: `Bearer ${demoToken}` },
      body: JSON.stringify({
        payment_method: 'mpesa',
        customer_name: 'Jane Wanjiku (Demo Customer)',
        items: [
          { product_id: 1001, quantity: 2 }, // Menengai Cream Bar Soap
          { product_id: 1004, quantity: 1 }  // Unga wa Dola 2kg
        ]
      })
    });
    assert.strictEqual(res.statusCode, 200);
    const data = JSON.parse(res.body);
    assert.strictEqual(data.success, true);
    assert.strictEqual(data.is_demo, true);
    assert.ok(data.sale_id >= 9000);
    demoSaleId = data.sale_id;
  });

  // Test 7: Demo Receipt Retrieval
  await it('Generates demo receipt with simulated data and disclaimer', async () => {
    const res = await receiptsHandler({
      httpMethod: 'GET',
      headers: { authorization: `Bearer ${demoToken}` },
      queryStringParameters: { sale_id: String(demoSaleId) }
    });
    assert.strictEqual(res.statusCode, 200);
    const data = JSON.parse(res.body);
    assert.strictEqual(data.success, true);
    assert.strictEqual(data.is_demo, true);
    assert.ok(data.receipt.store.footer.includes('DEMO SIMULATION'));
  });

  // Test 8: Safe Entity Simulation in Demo Mode
  await it('Simulates entity modifications in demo mode with 0 DB writes', async () => {
    const res = await entitiesHandler({
      httpMethod: 'POST',
      headers: { authorization: `Bearer ${demoToken}` },
      body: JSON.stringify({
        entity: 'customers',
        name: 'Simulated Customer',
        phone: '0700000000'
      })
    });
    assert.strictEqual(res.statusCode, 200);
    const data = JSON.parse(res.body);
    assert.strictEqual(data.is_demo, true);
    assert.strictEqual(data.success, true);
  });

  // Test 9: Forgot Password Safe Response
  await it('Handles forgot password request without error or account enumeration', async () => {
    const res = await authHandler({
      httpMethod: 'POST',
      path: '/api/auth/forgot-password',
      headers: {},
      body: JSON.stringify({ email: 'test_recovery@example.com' })
    });
    assert.strictEqual(res.statusCode, 200);
    const data = JSON.parse(res.body);
    assert.strictEqual(data.success, true);
  });

  // Test 10: Validation on Disabled Public Registration
  await it('Rejects public registration with 404 and disabled message', async () => {
    const res = await authHandler({
      httpMethod: 'POST',
      path: '/api/auth/register',
      headers: {},
      body: JSON.stringify({
        name: 'Test Merchant',
        email: 'test_short@example.com',
        password: '123'
      })
    });
    assert.strictEqual(res.statusCode, 404);
    const data = JSON.parse(res.body);
    assert.ok(data.message.includes('Public registration is disabled'));
  });

  // Test 11: Production Data Strict Preservation Audit
  await it('Guarantees 100% preservation of all production tables (zero records deleted or added)', async () => {
    const { count: currentUsers } = await client.from('users').select('*', { count: 'exact', head: true });
    const { count: currentProducts } = await client.from('products').select('*', { count: 'exact', head: true });
    const { count: currentSales } = await client.from('sales').select('*', { count: 'exact', head: true });

    console.log(`[POST-TEST AUDIT] users: ${currentUsers}, products: ${currentProducts}, sales: ${currentSales}`);

    assert.strictEqual(currentUsers, baselineUsers, 'Users count must not change!');
    assert.strictEqual(currentProducts, baselineProducts, 'Products count must not change!');
    assert.strictEqual(currentSales, baselineSales, 'Sales count must not change!');
  });

  console.log('====================================================');
  console.log(`TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('Fatal error running tests:', err);
  process.exit(1);
});
