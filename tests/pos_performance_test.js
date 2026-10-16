const assert = require('assert');
const fs = require('fs');
const path = require('path');

console.log('====================================================');
console.log('STARTING POS PRODUCT PERFORMANCE & CACHING TEST SUITE');
console.log('====================================================');

let passed = 0;
let failed = 0;

function it(name, fn) {
  try {
    fn();
    console.log(`[PASS] ${name}`);
    passed++;
  } catch (err) {
    console.error(`[FAIL] ${name}: ${err.message}`);
    failed++;
  }
}

const root = path.join(__dirname, '..');
const migrationSql = fs.readFileSync(path.join(root, 'migrations/004_pos_product_performance_indexes.sql'), 'utf8');
const productsJs = fs.readFileSync(path.join(root, 'lib/products.js'), 'utf8');
const adapterJs = fs.readFileSync(path.join(root, 'lib/adapter.js'), 'utf8');
const apiJs = fs.readFileSync(path.join(root, 'assets/js/api.js'), 'utf8');
const posCheckoutJs = fs.readFileSync(path.join(root, 'assets/js/pos_checkout.js'), 'utf8');
const posCheckoutHtml = fs.readFileSync(path.join(root, 'modules/pos/pos_checkout.html'), 'utf8');
const posCss = fs.readFileSync(path.join(root, 'assets/css/pos.css'), 'utf8');
const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const dashboardHtml = fs.readFileSync(path.join(root, 'dashboard.html'), 'utf8');

// 1. Database Indexes
it('Database migration defines composite and partial indexes for POS querying', () => {
  assert(migrationSql.includes('idx_products_pos_active_stock'), 'Must include active stock composite index');
  assert(migrationSql.includes('idx_products_category_active'), 'Must include category filter index');
  assert(migrationSql.includes('idx_products_sku_lookup'), 'Must include SKU lookup index');
  assert(migrationSql.includes('idx_products_name_trgm') || migrationSql.includes('idx_products_name_lower'), 'Must include name search index');
});

// 2. Backend payload optimization & caching
it('Backend restricts SELECT columns to POS grid fields only', () => {
  assert(productsJs.includes("select('id, sku, barcode, name, category, selling_price, stock_quantity, image_url"), 'Must only select required POS grid columns');
});

it('Backend strips multi-megabyte inline base64 blobs', () => {
  assert(productsJs.includes('sanitizeImageUrl'), 'Must define sanitizeImageUrl function');
  assert(productsJs.includes('base64'), 'Must check for data:image and base64');
});

it('Backend implements server-side pagination with count metadata', () => {
  assert(productsJs.includes('range(fromIndex, toIndex)'), 'Must paginate using range');
  assert(productsJs.includes('count: totalCount'), 'Must fetch totalCount metadata');
  assert(productsJs.includes('pagination:'), 'Must include pagination block in response');
});

it('Backend generates MD5 ETag and supports HTTP 304 Not Modified', () => {
  assert(productsJs.includes("createHash('md5')"), 'Must generate MD5 ETag hash');
  assert(productsJs.includes('if-none-match'), 'Must check If-None-Match header');
  assert(productsJs.includes('statusCode: 304'), 'Must return HTTP 304');
  assert(productsJs.includes('stale-while-revalidate='), 'Must set Cache-Control with stale-while-revalidate');
});

it('Vercel adapter supports HTTP 304 status and exposes If-None-Match header', () => {
  assert(adapterJs.includes('res.status(304).end()'), 'Adapter must support 304 responses');
  assert(adapterJs.includes('If-None-Match'), 'Adapter must allow If-None-Match CORS header');
});

// 3. Client-side Stale-While-Revalidate and IndexedDB Engine
it('api.js implements KaringProductStore with IndexedDB and localStorage fallback', () => {
  assert(apiJs.includes('KaringProductStore ='), 'Must define KaringProductStore');
  assert(apiJs.includes('bizzflow_pos_db'), 'Must use IndexedDB database');
  assert(apiJs.includes('getAll()'), 'Must implement getAll()');
  assert(apiJs.includes('saveAll('), 'Must implement saveAll()');
  assert(apiJs.includes('findByBarcodeOrSku('), 'Must implement findByBarcodeOrSku()');
  assert(apiJs.includes('updateStock('), 'Must implement updateStock()');
});

it('api.js detects HTTP 304 without throwing and captures ETag', () => {
  assert(apiJs.includes('response.status === 304'), 'Must handle 304 status');
  assert(apiJs.includes('data.__etag = response.headers.get(\'ETag\')'), 'Must capture ETag');
});

it('api.js provides prefetchProducts() for background pre-warming', () => {
  assert(apiJs.includes('prefetchProducts()'), 'Must expose prefetchProducts()');
});

// 4. POS Checkout UX & Rendering
it('pos_checkout.html renders skeleton product cards instead of blocking spinner on initial paint', () => {
  assert(posCheckoutHtml.includes('product-card-skeleton'), 'Must include product-card-skeleton');
  assert(posCheckoutHtml.includes('skeleton-shimmer'), 'Must include skeleton shimmer elements');
  assert(!posCheckoutHtml.includes('Loading products...'), 'Initial HTML must not display blocking Loading products text');
});

it('pos.css provides skeleton styling and shimmer keyframe animation', () => {
  assert(posCss.includes('.product-card-skeleton'), 'Must define .product-card-skeleton');
  assert(posCss.includes('@keyframes skeleton-shimmer'), 'Must define @keyframes skeleton-shimmer');
  assert(posCss.includes('.product-grid-sentinel'), 'Must define sentinel styling for infinite scroll');
});

it('pos_checkout.js renders cached products instantly on boot before network response', () => {
  assert(posCheckoutJs.includes('window.KaringProductStore.getAll()'), 'Must read KaringProductStore on load');
  assert(/Promise\.all\(\s*\[\s*loadCategories\(\),\s*loadProducts/.test(posCheckoutJs), 'Must fetch categories and products in parallel');
});

it('pos_checkout.js performs instant exact-match barcode lookup against local cache', () => {
  assert(posCheckoutJs.includes('window.KaringProductStore.findByBarcodeOrSku(code)'), 'Must query local store first for barcode');
});

it('pos_checkout.js implements infinite scroll sentinel pagination', () => {
  assert(posCheckoutJs.includes('loadNextPage()'), 'Must define loadNextPage()');
  assert(posCheckoutJs.includes('scrollHeight - scrollTop - clientHeight < 240'), 'Must attach infinite scroll listener');
});

it('pos_checkout.js immediately updates local cache and memory stock after sale', () => {
  assert(posCheckoutJs.includes('deductLocalStock(payload.items)'), 'Must deduct local stock after checkout');
  assert(posCheckoutJs.includes('window.KaringProductStore.updateStock(prodId, qty)'), 'Must persist deducted stock to store');
});

it('index.html and dashboard.html trigger product prefetching', () => {
  assert(indexHtml.includes('KaringApi.prefetchProducts()'), 'index.html must prefetch on login');
  assert(dashboardHtml.includes('KaringApi.prefetchProducts()'), 'dashboard.html must prefetch during idle time');
});

console.log('====================================================');
console.log(`TEST SUMMARY: ${passed} passed, ${failed} failed`);
console.log('====================================================');

if (failed > 0) {
  process.exit(1);
}
