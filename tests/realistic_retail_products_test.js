const assert = require('assert');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const { handler: productsHandler } = require('../lib/products');
const { getSupabaseClient } = require('../lib/db');
const { DEMO_PRODUCTS, getDemoProducts } = require('../lib/demo');
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'secret';
const demoToken = jwt.sign({ id: 9999, email: 'demo@bizzflowpos.shop', role: 'admin', is_demo: true }, JWT_SECRET);

async function runTests() {
  console.log('====================================================');
  console.log('STARTING REALISTIC RETAIL PRODUCTS TEST SUITE');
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

  // 1. Image Assets Existence & Validity on disk
  await it('Packaged retail product image assets exist on disk in assets/img/products/', () => {
    const requiredImages = [
      'active_men_lotion.png',
      'active_men_lotion.webp',
      'always_pad.png',
      'always_pad.webp',
      'afia_1_5l.png',
      'afia_1_5l.webp',
      'afia_500ml.png',
      'afia_500ml.webp',
      'ajab_flour.png',
      'ajab_flour.webp',
      'alpa_sugar.png',
      'alpa_sugar.webp',
      'amara_coconut.png',
      'amara_coconut.webp',
      'amara_for_men.png',
      'amara_for_men.webp',
      'ariel_original.png',
      'ariel_original.webp',
      'ariel_lavender.png',
      'ariel_lavender.webp',
      'ariel_floral.png',
      'ariel_floral.webp',
      'blueband.png',
      'menengai_soap.png',
      'omo_washing_powder.png',
      'pembe_flour.png',
      'mumias_sugar.png'
    ];

    requiredImages.forEach(imgName => {
      const p = path.join(__dirname, '../assets/img/products', imgName);
      assert.ok(fs.existsSync(p), `Missing product asset: ${imgName}`);
      const stats = fs.statSync(p);
      assert.ok(stats.size > 500, `Asset ${imgName} is suspiciously small: ${stats.size} bytes`);
    });
  });

  // 2. Demo Catalog Structure & Asset Mappings
  await it('Demo products are updated with realistic packaged retail products and image links', () => {
    assert.strictEqual(DEMO_PRODUCTS.length, 35, 'Must maintain exactly 35 demo items');

    const demoItems = getDemoProducts({});
    assert.strictEqual(demoItems.length, 35);

    // Verify key reference products exist in demo
    const activeMen = demoItems.find(p => p.name.includes('ACTIVE MEN'));
    assert.ok(activeMen, 'ACTIVE MEN must be present in demo');
    assert.strictEqual(activeMen.selling_price, 55);
    assert.strictEqual(activeMen.image_url, '/assets/img/products/active_men_lotion.png');

    const afia15 = demoItems.find(p => p.name.includes('Afia 1.5ltrs'));
    assert.ok(afia15, 'Afia 1.5L must be present in demo');
    assert.strictEqual(afia15.selling_price, 190);
    assert.strictEqual(afia15.image_url, '/assets/img/products/afia_1_5l.png');

    const afia500 = demoItems.find(p => p.name.includes('AFIA 500ML'));
    assert.ok(afia500, 'AFIA 500ML must be present in demo');
    assert.strictEqual(afia500.selling_price, 80);
    assert.strictEqual(afia500.image_url, '/assets/img/products/afia_500ml.png');

    const ajab = demoItems.find(p => p.name.includes('AJAB'));
    assert.ok(ajab, 'AJAB flour must be present in demo');
    assert.strictEqual(ajab.selling_price, 95);
    assert.strictEqual(ajab.image_url, '/assets/img/products/ajab_flour.png');

    const alpa = demoItems.find(p => p.name.includes('ALPA'));
    assert.ok(alpa, 'ALPA sugar must be present in demo');
    assert.strictEqual(alpa.selling_price, 20);
    assert.strictEqual(alpa.image_url, '/assets/img/products/alpa_sugar.png');

    const amaraCoconut = demoItems.find(p => p.name.includes('AMARA COCONUT'));
    assert.ok(amaraCoconut, 'AMARA COCONUT must be present in demo');
    assert.strictEqual(amaraCoconut.selling_price, 170);

    const amaraMen = demoItems.find(p => p.name.includes('AMARA FOR MEN'));
    assert.ok(amaraMen, 'AMARA FOR MEN must be present in demo');
    assert.strictEqual(amaraMen.selling_price, 160);

    const always = demoItems.find(p => p.name.includes('Always'));
    assert.ok(always, 'Always must be present in demo');
    assert.strictEqual(always.selling_price, 30);
  });

  // 3. Database Products Verification
  await it('Production products table references realistic packaged retail assets', async () => {
    try {
      const client = getSupabaseClient();
      const { data: dbProducts, error } = await client
        .from('products')
        .select('id, name, selling_price, image_url')
        .in('id', [65, 243, 34, 18, 97, 41, 40, 162, 90]);

      if (error) throw error;
      assert.ok(dbProducts && dbProducts.length >= 8);

      const findDb = (id) => dbProducts.find(p => p.id === id);

      assert.strictEqual(findDb(65).selling_price, 55);
      assert.strictEqual(findDb(65).image_url, '/assets/img/products/active_men_lotion.png');

      assert.strictEqual(findDb(243).selling_price, 190);
      assert.strictEqual(findDb(243).image_url, '/assets/img/products/afia_1_5l.png');

      assert.strictEqual(findDb(34).selling_price, 80);
      assert.strictEqual(findDb(34).image_url, '/assets/img/products/afia_500ml.png');

      assert.strictEqual(findDb(18).selling_price, 95);
      assert.strictEqual(findDb(18).image_url, '/assets/img/products/ajab_flour.png');

      assert.strictEqual(findDb(97).selling_price, 20);
      assert.strictEqual(findDb(97).image_url, '/assets/img/products/alpa_sugar.png');

      assert.strictEqual(findDb(41).selling_price, 170);
      assert.strictEqual(findDb(41).image_url, '/assets/img/products/amara_coconut.png');

      assert.strictEqual(findDb(40).selling_price, 160);
      assert.strictEqual(findDb(40).image_url, '/assets/img/products/amara_for_men.png');
    } catch (e) {
      if (e && (e.message.includes('fetch failed') || e.code === 'ENOTFOUND')) {
        console.log('   (Note: Supabase live fetch skipped due to local network connectivity)');
        return;
      }
      throw e;
    }
  });

  // 4. Products Table Preservation
  await it('Preserves database row integrity with 280 total records', async () => {
    try {
      const client = getSupabaseClient();
      const { count, error } = await client.from('products').select('*', { count: 'exact', head: true });
      if (error) throw error;
      assert.strictEqual(count, 280, 'Total products table rows must remain strictly 280');
    } catch (e) {
      if (e && (e.message.includes('fetch failed') || e.code === 'ENOTFOUND')) {
        console.log('   (Note: Supabase live fetch skipped due to local network connectivity)');
        return;
      }
      throw e;
    }
  });

  console.log('====================================================');
  console.log(`TEST SUMMARY: ${passed} passed, ${failed} failed`);
  console.log('====================================================');

  if (failed > 0) process.exit(1);
}

runTests().catch(err => {
  console.error('Test execution failure:', err);
  process.exit(1);
});
