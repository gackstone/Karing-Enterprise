const assert = require('assert');
const fs = require('fs');
const path = require('path');

async function runTests() {
  console.log('====================================================');
  console.log('STARTING POS PRODUCT CARD IMAGE & LAYOUT TESTS');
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

  const posCheckoutJsPath = path.join(__dirname, '../assets/js/pos_checkout.js');
  const posCssPath = path.join(__dirname, '../assets/css/pos.css');
  const layoutJsPath = path.join(__dirname, '../assets/js/layout.js');
  const posCheckoutHtmlPath = path.join(__dirname, '../modules/pos/pos_checkout.html');

  const posCheckoutJs = fs.readFileSync(posCheckoutJsPath, 'utf8');
  const posCss = fs.readFileSync(posCssPath, 'utf8');
  const layoutJs = fs.readFileSync(layoutJsPath, 'utf8');
  const posCheckoutHtml = fs.readFileSync(posCheckoutHtmlPath, 'utf8');

  // Test 1: pos_checkout.js card structure verification
  it('Product card template contains only image, product name, and price (no SKU or Stock in rendered card)', () => {
    // Check card template block in renderProducts or createProductCardHtml
    const renderCodeMatch = posCheckoutJs.match(/(?:function createProductCardHtml[\s\S]*?return `[\s\S]*?`;|function renderProducts\(\)[\s\S]*?join\(''\);)/);
    assert(renderCodeMatch, 'Card template function must exist');
    const renderCode = renderCodeMatch[0];

    // Verify presence of required elements
    assert(renderCode.includes('product-card-img-wrap'), 'Must include product-card-img-wrap');
    assert(renderCode.includes('product-card-thumb'), 'Must include product-card-thumb');
    assert(renderCode.includes('product-name'), 'Must include product-name');
    assert(renderCode.includes('product-price'), 'Must include product-price');

    // Verify absence of SKU and Stock elements in rendered output
    assert(!renderCode.includes('product-code'), 'Rendered card must NOT contain product-code');
    assert(!renderCode.includes('product-stock'), 'Rendered card must NOT contain product-stock');
    assert(!renderCode.includes('SKU:'), 'Rendered card must NOT contain visible SKU text');
    assert(!renderCode.includes('Stock:'), 'Rendered card must NOT contain visible Stock label');
  });

  // Test 2: Product card button retains data-product-id
  it('Product card button preserves data-product-id for adding to cart', () => {
    assert(posCheckoutJs.includes('data-product-id="${product.id}"'), 'Card must preserve data-product-id attribute');
    assert(posCheckoutJs.includes('event.target.closest(\'[data-product-id]\')'), 'Click event listener must target [data-product-id]');
  });

  // Test 3: Fallback handling for missing/broken product images
  it('Dedicated image wrap handles missing and broken images gracefully', () => {
    assert(posCheckoutJs.includes('is-fallback'), 'Image wrap must support is-fallback state');
    assert(posCheckoutJs.includes('onerror='), 'Thumbnail image must have onerror fallback handler');
  });

  // Test 4: CSS image container and scaling rules
  it('CSS specifies object-fit: contain, centered position, and uniform container height', () => {
    // Check .product-card-thumb
    assert(posCss.includes('object-fit: contain'), 'Thumb must use object-fit: contain');
    assert(posCss.includes('object-position: center'), 'Thumb must use object-position: center');

    // Check .product-card-img-wrap height
    assert(/\.product-card-img-wrap\s*\{[^}]*height:\s*130px/m.test(posCss), 'Image wrap must have consistent height');
    assert(/\.product-card-img-wrap\s*\{[^}]*display:\s*flex/m.test(posCss), 'Image wrap must use flex display to center');
  });

  // Test 5: CSS typography and color rules for product name & price
  it('CSS restricts product name to max 2 lines and styles price in brand green', () => {
    // Check .product-name line clamping
    assert(posCss.includes('-webkit-line-clamp: 2'), 'Product name must be clamped to 2 lines');
    assert(posCss.includes('overflow: hidden'), 'Product name must hide overflow');

    // Check .product-price color
    assert(/\.product-price\s*\{[^}]*color:\s*var\(--ui-brand/m.test(posCss), 'Product price must use brand green color');
    assert(/\.product-price\s*\{[^}]*font-weight:\s*700/m.test(posCss), 'Product price must be bold (font-weight: 700)');
  });

  // Test 6: CSS hides .product-code and .product-stock if present
  it('CSS explicitly hides product-code and product-stock', () => {
    assert(/\.product-code,\s*\.product-stock\s*\{[^}]*display:\s*none;/m.test(posCss), 'CSS must set display: none on product-code and product-stock');
  });

  // Test 7: Money formatting in layout.js outputs Ksh format
  it('layout.js money formatter outputs Ksh XX.XX format', () => {
    const fnCode = `(function() {
      const window = {
        localStorage: { getItem: () => null, setItem: () => {} },
        addEventListener: () => {}
      };
      const document = {
        documentElement: { setAttribute: () => {} },
        body: { setAttribute: () => {}, classList: { contains: () => false, toggle: () => {} } },
        addEventListener: () => {}
      };
      ${layoutJs}
      return window.KaringLayout.money;
    })()`;
    const moneyFn = eval(fnCode);

    assert.strictEqual(moneyFn(55), 'Ksh 55.00');
    assert.strictEqual(moneyFn(190), 'Ksh 190.00');
    assert.strictEqual(moneyFn(0), 'Ksh 0.00');
    assert.strictEqual(moneyFn(1250.75), 'Ksh 1,250.75');
  });

  // Test 8: POS Checkout HTML summary placeholders use Ksh 0.00
  it('POS Checkout HTML summary placeholders use Ksh 0.00', () => {
    assert(posCheckoutHtml.includes('<strong id="subtotalAmount">Ksh 0.00</strong>'), 'Subtotal should be Ksh 0.00');
    assert(posCheckoutHtml.includes('<strong id="totalAmount" class="summary-total">Ksh 0.00</strong>'), 'Total should be Ksh 0.00');
  });

  console.log('====================================================');
  console.log(`TEST SUMMARY: ${passed} passed, ${failed} failed`);
  console.log('====================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Test execution error:', err);
  process.exit(1);
});
