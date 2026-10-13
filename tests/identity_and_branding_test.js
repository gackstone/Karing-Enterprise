/**
 * tests/identity_and_branding_test.js
 * Automated test suite to verify elimination of hardcoded personal user identities,
 * credentials, and legacy business branding across the BizzFlow POS application.
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

let passedTests = 0;
let totalTests = 0;

function runTest(name, fn) {
  totalTests++;
  try {
    fn();
    console.log(`  ✓ PASS: ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(`    Error: ${err.message}`);
  }
}

console.log('====================================================');
console.log('BIZZFLOW POS — IDENTITY & BRANDING INTEGRITY TEST');
console.log('====================================================\n');

// 1. Verify register.html
runTest('register.html has no hardcoded personal name or personal store in placeholders', () => {
  const content = fs.readFileSync(path.join(__dirname, '../register.html'), 'utf8');
  assert(!content.includes('Gackstone Baraka'), 'register.html should not contain "Gackstone Baraka"');
  assert(!content.includes('Baraka Supermarket'), 'register.html should not contain "Baraka Supermarket"');
  assert(content.includes('placeholder="Enter your full name"'), 'register.html should have neutral name placeholder');
  assert(content.includes('placeholder="e.g. Skyline Supermarket"'), 'register.html should have neutral business placeholder');
});

// 2. Verify login.html
runTest('login.html has neutral credential placeholders and no hardcoded values', () => {
  const content = fs.readFileSync(path.join(__dirname, '../login.html'), 'utf8');
  assert(!content.includes('Gackstone'), 'login.html should not contain "Gackstone"');
  assert(!content.includes('value="admin@'), 'login.html should not have pre-filled email value');
  assert(!content.includes('value="password'), 'login.html should not have pre-filled password value');
});

// 3. Verify api.js session clearing
runTest('assets/js/api.js clears cached settings on clearSession()', () => {
  const content = fs.readFileSync(path.join(__dirname, '../assets/js/api.js'), 'utf8');
  assert(
    content.includes("localStorage.removeItem('karing_pos_settings')"),
    'api.js clearSession() must remove karing_pos_settings from localStorage to prevent profile leakage'
  );
});

// 4. Verify layout.js fallback initials
runTest('assets/js/layout.js uses neutral BP fallback initials', () => {
  const content = fs.readFileSync(path.join(__dirname, '../assets/js/layout.js'), 'utf8');
  assert(!content.includes("return 'KE';"), 'layout.js getInitials() should not return legacy KE fallback');
  assert(content.includes("return 'BP';"), 'layout.js getInitials() should return neutral BP fallback');
});

// 5. Verify settings/index.html form defaults and branding
runTest('modules/settings/index.html does not have hardcoded legacy defaults in form inputs', () => {
  const content = fs.readFileSync(path.join(__dirname, '../modules/settings/index.html'), 'utf8');
  assert(!content.includes('value="Karing Enterprise"'), 'settings/index.html must not hardcode value="Karing Enterprise"');
  assert(!content.includes('value="Karing Enterprise POS"'), 'settings/index.html must not hardcode value="Karing Enterprise POS"');
  assert(!content.includes('e.g. BN-2026-KE'), 'settings/index.html must not reference KE in tax/business placeholder');
  assert(content.includes("business_name: 'BizzFlow POS'"), 'DEFAULT_SETTINGS must use BizzFlow POS');
  assert(content.includes("pos_sale_prefix: 'BF-'"), 'DEFAULT_SETTINGS pos_sale_prefix must use BF-');
});

// 6. Verify receipt template initials
runTest('modules/receipts/receipt.html uses neutral BP fallback branding', () => {
  const content = fs.readFileSync(path.join(__dirname, '../modules/receipts/receipt.html'), 'utf8');
  assert(!content.includes("biz.name || 'KE'"), 'receipt.html must not have KE in default logo mark fallback');
  assert(content.includes("biz.name || 'BP'"), 'receipt.html must have BP in default logo mark fallback');
});

// 7. Verify Module Page Titles
runTest('Module pages have updated page titles and app metadata', () => {
  const modulesToCheck = [
    'modules/settings/index.html',
    'modules/inventory/index.html',
    'modules/reports/index.html',
    'modules/users/index.html'
  ];

  modulesToCheck.forEach(modPath => {
    const content = fs.readFileSync(path.join(__dirname, '..', modPath), 'utf8');
    assert(
      content.includes('BizzFlow POS') || content.includes('BizzFlow'),
      `${modPath} should feature BizzFlow in title or app metadata`
    );
    assert(
      !content.includes('<title>Settings - Karing Enterprise</title>'),
      `${modPath} should not have legacy title`
    );
  });
});

// 8. Verify mpesa.js transaction description
runTest('lib/mpesa.js uses BizzFlow POS Sale in STK push payload', () => {
  const content = fs.readFileSync(path.join(__dirname, '../lib/mpesa.js'), 'utf8');
  assert(
    !content.includes("TransactionDesc: 'Karing Enterprise POS Sale'"),
    'mpesa.js should not have Karing Enterprise in STK payload'
  );
  assert(
    content.includes("TransactionDesc: 'BizzFlow POS Sale'"),
    'mpesa.js must use BizzFlow POS Sale in STK payload'
  );
});

// 9. Verify lib/auth.js handles registration dynamically and safely
runTest('lib/auth.js does not hardcode any personal names or credentials', () => {
  const content = fs.readFileSync(path.join(__dirname, '../lib/auth.js'), 'utf8');
  assert(!content.includes('Gackstone'), 'lib/auth.js should not contain hardcoded personal names');
  assert(!content.includes('Baraka'), 'lib/auth.js should not contain hardcoded personal names');
  assert(content.includes('const name = String(body.name || \'\').trim();'), 'lib/auth.js must dynamically parse name from request payload');
});

console.log('\n----------------------------------------------------');
console.log(`Results: ${passedTests}/${totalTests} tests passed`);
console.log('----------------------------------------------------\n');

if (passedTests !== totalTests) {
  process.exit(1);
}
