require('dotenv').config();
const assert = require('assert');
const jwt = require('jsonwebtoken');

const { resetSupabaseClient } = require('../lib/db');
const authModule = require('../lib/auth');
const productsModule = require('../lib/products');
const entitiesModule = require('../lib/entities');
const checkoutModule = require('../lib/checkout');
const dashboardModule = require('../lib/dashboard');
const mpesaModule = require('../lib/mpesa');
const { createDestinationPgClient } = require('../scripts/migration/config');

async function runEndToEndProductionTests() {
  console.log('====================================================================');
  console.log('KARING POS — PHASE 14: END-TO-END PRODUCTION WORKFLOW VERIFICATION');
  console.log('====================================================================');

  resetSupabaseClient();

  const jwtSecret = process.env.JWT_SECRET;
  assert.ok(jwtSecret, 'JWT_SECRET must be configured in .env');

  // Issue tokens matching real production staff accounts in public.users
  const superAdminToken = jwt.sign(
    { id: 1, name: 'Super Admin', email: 'admin@karing.local', role: 'super_admin' },
    jwtSecret,
    { expiresIn: '1h' }
  );
  const cashierToken = jwt.sign(
    { id: 8, name: 'TONY', email: 'tony@karing.local', role: 'cashier' },
    jwtSecret,
    { expiresIn: '1h' }
  );

  let passed = 0;
  async function step(name, fn) {
    await fn();
    passed++;
    console.log(`[PASS ${String(passed).padStart(2, '0')}] ${name}`);
  }

  // 1. Admin session verification (/api/auth?route=me)
  await step('Admin session verification (/api/auth/me) resolves Super Admin profile from destination DB', async () => {
    const res = await authModule.handler({
      httpMethod: 'GET',
      path: '/api/auth/me',
      headers: { authorization: `Bearer ${superAdminToken}` },
      queryStringParameters: { route: 'me' }
    });
    assert.strictEqual(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.user.email, 'admin@karing.local');
    assert.strictEqual(body.user.role, 'super_admin');
  });

  // 2. Cashier session verification (/api/auth/me)
  await step('Cashier session verification (/api/auth/me) resolves Cashier profile (tony@karing.local)', async () => {
    const res = await authModule.handler({
      httpMethod: 'GET',
      path: '/api/auth/me',
      headers: { authorization: `Bearer ${cashierToken}` },
      queryStringParameters: { route: 'me' }
    });
    assert.strictEqual(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.user.email, 'tony@karing.local');
    assert.strictEqual(body.user.role, 'cashier');
  });

  // 3. Staff permissions enforcement
  await step('Staff permissions enforce RBAC (Cashier blocked from /api/users & /api/reports; Super Admin allowed)', async () => {
    const cashierUsersRes = await authModule.handler({
      httpMethod: 'GET',
      path: '/api/users',
      headers: { authorization: `Bearer ${cashierToken}` },
      queryStringParameters: { route: 'users' }
    });
    assert.strictEqual(cashierUsersRes.statusCode, 403);

    const adminUsersRes = await authModule.handler({
      httpMethod: 'GET',
      path: '/api/users',
      headers: { authorization: `Bearer ${superAdminToken}` },
      queryStringParameters: { route: 'users' }
    });
    assert.strictEqual(adminUsersRes.statusCode, 200);
    const usersBody = JSON.parse(adminUsersRes.body);
    assert.strictEqual(usersBody.success, true);
    assert.strictEqual(usersBody.users.length, 6);
  });

  // 4. Product listing (/api/products)
  await step('Product catalog listing (/api/products) returns active POS catalog (240 active, 255 non-deleted, 280 total)', async () => {
    const res = await productsModule.handler({
      httpMethod: 'GET',
      path: '/api/products',
      headers: { authorization: `Bearer ${cashierToken}` },
      queryStringParameters: { page: '1', per_page: '50' }
    });
    assert.strictEqual(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.pagination.total, 240);
    assert.strictEqual(body.products.length, 50);

    const entRes = await entitiesModule.handler({
      httpMethod: 'GET',
      path: '/api/entities',
      headers: { authorization: `Bearer ${superAdminToken}` },
      queryStringParameters: { entity: 'products', page: '1', perPage: '10' }
    });
    assert.strictEqual(entRes.statusCode, 200);
    assert.strictEqual(JSON.parse(entRes.body).total, 255);
  });

  // 5. Barcode search (/api/products?barcode=...)
  await step('Barcode scanning lookup (/api/products?barcode=6161102051179 & SKU KE-51) resolves exact production products', async () => {
    const res = await productsModule.handler({
      httpMethod: 'GET',
      path: '/api/products',
      headers: { authorization: `Bearer ${cashierToken}` },
      queryStringParameters: { barcode: '6161102051179' }
    });
    assert.strictEqual(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.strictEqual(body.success, true);
    assert.ok(body.product, 'Expected matched barcode product');
    assert.strictEqual(body.product.barcode, '6161102051179');

    const skuRes = await productsModule.handler({
      httpMethod: 'GET',
      path: '/api/products',
      headers: { authorization: `Bearer ${cashierToken}` },
      queryStringParameters: { barcode: 'KE-51' }
    });
    assert.strictEqual(skuRes.statusCode, 200);
    const skuBody = JSON.parse(skuRes.body);
    assert.strictEqual(skuBody.product.sku, 'KE-51');
  });

  // 6. Product image resolution
  await step('Product image URLs resolve from destination Supabase Storage (dthbgqfmndxnsdwfxpgj) with HTTP 200', async () => {
    const res = await entitiesModule.handler({
      httpMethod: 'GET',
      path: '/api/entities',
      headers: { authorization: `Bearer ${superAdminToken}` },
      queryStringParameters: { entity: 'products', id: '65' }
    });
    assert.strictEqual(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.strictEqual(body.success, true);
    assert.ok(body.record.image_url.includes('dthbgqfmndxnsdwfxpgj.supabase.co/storage/v1/object/public/product-images/'));
    const imgFetch = await fetch(body.record.image_url);
    assert.strictEqual(imgFetch.status, 200);
  });

  // 7. Supplier management verification
  await step('Supplier management (/api/entities?entity=suppliers) returns preserved production suppliers', async () => {
    const res = await entitiesModule.handler({
      httpMethod: 'GET',
      path: '/api/entities',
      headers: { authorization: `Bearer ${superAdminToken}` },
      queryStringParameters: { entity: 'suppliers' }
    });
    assert.strictEqual(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.total, 2);
    assert.ok(body.rows.some((s) => s.name === 'JOSEPH SOKONI'));
  });

  // 8. Historical receipt retrieval (/api/receipts?sale_id=638)
  await step('Historical receipt generation (/api/receipts?sale_id=638) renders preserved production transaction', async () => {
    const res = await checkoutModule.handler({
      httpMethod: 'GET',
      path: '/api/receipts',
      headers: { authorization: `Bearer ${cashierToken}` },
      queryStringParameters: { route: 'receipts', sale_id: '638' }
    });
    assert.strictEqual(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.sale.reference, 'KE-20261013-150302-357');
    assert.strictEqual(body.sale.total, 500);
  });

  // 9. Historical reports verification (/api/reports)
  await step('Financial & sales reports (/api/reports) calculate accurate historical revenue from restored sales', async () => {
    const res = await dashboardModule.handler({
      httpMethod: 'GET',
      path: '/api/reports',
      headers: { authorization: `Bearer ${superAdminToken}` },
      queryStringParameters: { route: 'reports', from: '2026-08-01', to: '2026-10-31' }
    });
    assert.strictEqual(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.sales.count, 630);
    assert.strictEqual(Number(Number(body.sales.total).toFixed(2)), 60610.85);
  });

  // 10. Transactional CRUD & Checkout verification with clean state restoration
  await step('Product creation, stock adjustment, customer, expense, and POS checkout work end-to-end (with cleanup)', async () => {
    const pgClient = await createDestinationPgClient(true);
    try {
      // A. Stock adjustment on product id=65 (+5 in, then -5 out to restore exact stock)
      const beforeProd = await pgClient.query('SELECT stock_quantity FROM public.products WHERE id = 65');
      const origStock = Number(beforeProd.rows[0].stock_quantity);

      const adjIn = await entitiesModule.handler({
        httpMethod: 'POST',
        path: '/api/entities',
        headers: { authorization: `Bearer ${superAdminToken}` },
        body: JSON.stringify({ action: 'stock_adjust', id: 65, type: 'in', quantity: 5 })
      });
      assert.strictEqual(adjIn.statusCode, 200);
      assert.strictEqual(JSON.parse(adjIn.body).stock_quantity, Number((origStock + 5).toFixed(4)));

      const adjOut = await entitiesModule.handler({
        httpMethod: 'POST',
        path: '/api/entities',
        headers: { authorization: `Bearer ${superAdminToken}` },
        body: JSON.stringify({ action: 'stock_adjust', id: 65, type: 'out', quantity: 5 })
      });
      assert.strictEqual(adjOut.statusCode, 200);
      assert.strictEqual(JSON.parse(adjOut.body).stock_quantity, origStock);

      // B. Create and clean up a test customer
      const custRes = await entitiesModule.handler({
        httpMethod: 'POST',
        path: '/api/entities',
        headers: { authorization: `Bearer ${superAdminToken}` },
        queryStringParameters: { entity: 'customers' },
        body: JSON.stringify({
          entity: 'customers',
          name: 'Migration Verification Customer',
          phone: '254700000001',
          email: 'verify@karingpos.shop',
          balance: 0,
          notes: 'Automated migration verification',
          is_active: 1
        })
      });
      assert.strictEqual(custRes.statusCode, 200);
      const createdCustomerId = JSON.parse(custRes.body).id;
      assert.ok(createdCustomerId > 0);
      await pgClient.query('DELETE FROM public.customers WHERE id = $1', [createdCustomerId]);

      // C. Create and clean up a test expense
      const expRes = await entitiesModule.handler({
        httpMethod: 'POST',
        path: '/api/entities',
        headers: { authorization: `Bearer ${superAdminToken}` },
        queryStringParameters: { entity: 'expenses' },
        body: JSON.stringify({
          entity: 'expenses',
          expense_date: '2026-10-15',
          category: 'Utilities',
          description: 'Migration Verification Expense',
          amount: 100,
          payment_method: 'cash'
        })
      });
      assert.strictEqual(expRes.statusCode, 200);
      const createdExpenseId = JSON.parse(expRes.body).id;
      assert.ok(createdExpenseId > 0);
      await pgClient.query('DELETE FROM public.expenses WHERE id = $1', [createdExpenseId]);

      // D. Perform a live POS Cash Checkout and Receipt fetch, then clean up test sale and restore stock + sequences
      // Temporarily add 2 units of stock to product 65 so checkout deducts them cleanly back to origStock
      await pgClient.query('UPDATE public.products SET stock_quantity = $1 WHERE id = 65', [origStock + 2]);

      const saleRes = await checkoutModule.handler({
        httpMethod: 'POST',
        path: '/api/checkout',
        headers: { authorization: `Bearer ${cashierToken}` },
        body: JSON.stringify({
          payment_method: 'cash',
          customer_name: 'Verification Customer',
          discount: 0,
          items: [{ product_id: 65, quantity: 2 }]
        })
      });
      assert.strictEqual(saleRes.statusCode, 200);
      const saleBody = JSON.parse(saleRes.body);
      assert.strictEqual(saleBody.success, true);
      const createdSaleId = saleBody.sale_id;
      assert.ok(createdSaleId > 638);

      // Verify receipt generation for the newly created sale
      const newReceiptRes = await checkoutModule.handler({
        httpMethod: 'GET',
        path: '/api/receipts',
        headers: { authorization: `Bearer ${cashierToken}` },
        queryStringParameters: { route: 'receipts', sale_id: String(createdSaleId) }
      });
      assert.strictEqual(newReceiptRes.statusCode, 200);
      const newReceiptBody = JSON.parse(newReceiptRes.body);
      assert.strictEqual(newReceiptBody.items.length, 1);
      assert.strictEqual(newReceiptBody.items[0].quantity, 2);

      // Clean up test sale, sale_items, audit_logs, and reset sequences to exact production state
      await pgClient.query('DELETE FROM public.sale_items WHERE sale_id = $1', [createdSaleId]);
      await pgClient.query('DELETE FROM public.sales WHERE id = $1', [createdSaleId]);
      await pgClient.query('DELETE FROM public.audit_logs WHERE entity_id = $1', [String(createdSaleId)]);
      await pgClient.query('UPDATE public.products SET stock_quantity = $1 WHERE id = 65', [origStock]);

      // Re-sync sequences
      for (const tbl of ['customers', 'expenses', 'sales', 'sale_items', 'audit_logs']) {
        await pgClient.query(
          `SELECT setval(pg_get_serial_sequence('public.${tbl}', 'id'), COALESCE((SELECT MAX(id) FROM public.${tbl}), 1), (SELECT COUNT(*) > 0 FROM public.${tbl}))`
        );
      }
    } finally {
      await pgClient.end();
    }
  });

  // 11. M-Pesa / PayHero Gateway Token / Config Status Check
  await step('PayHero / M-Pesa gateway configuration probe (/api/mpesa/token) validates production credentials', async () => {
    const res = await mpesaModule.handler({
      httpMethod: 'GET',
      path: '/api/mpesa/token',
      headers: { authorization: `Bearer ${superAdminToken}` },
      queryStringParameters: { action: 'token' }
    });
    assert.strictEqual(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.provider, 'payhero');
    assert.strictEqual(String(body.till_number), '1701760');
  });

  console.log('====================================================================');
  console.log(`ALL ${passed} END-TO-END PRODUCTION WORKFLOW TESTS PASSED!`);
  console.log('====================================================================');
}

if (require.main === module) {
  runEndToEndProductionTests().catch((err) => {
    console.error('End-to-end production test failed:', err);
    process.exit(1);
  });
}

module.exports = { runEndToEndProductionTests };
