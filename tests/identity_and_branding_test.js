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

// 1. Verify register.html is removed and index.html is clean sign-in
runTest('register.html is deleted and index.html has no hardcoded personal name or credentials', () => {
  assert(!fs.existsSync(path.join(__dirname, '../register.html')), 'register.html should be deleted');
  const content = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  assert(!content.includes('Gackstone Baraka'), 'index.html should not contain "Gackstone Baraka"');
  assert(!content.includes('register.html'), 'index.html should not link to register.html');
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

// 8. Verify mpesa.js and payhero.js contain no legacy brand descriptions
runTest('lib/mpesa.js and lib/payhero.js have no legacy Karing branding in payment payloads', () => {
  const mpesaContent = fs.readFileSync(path.join(__dirname, '../lib/mpesa.js'), 'utf8');
  const payheroContent = fs.readFileSync(path.join(__dirname, '../lib/payhero.js'), 'utf8');
  assert(
    !mpesaContent.includes("Karing Enterprise POS Sale"),
    'mpesa.js should not have Karing Enterprise in STK payload'
  );
  assert(
    !payheroContent.includes("Karing Enterprise"),
    'payhero.js should not have Karing Enterprise branding'
  );
});

// 9. Verify auth and user creation does not hardcode any personal names or credentials
runTest('lib/auth.js and lib/users.js do not hardcode any personal names or credentials', () => {
  const authContent = fs.readFileSync(path.join(__dirname, '../lib/auth.js'), 'utf8');
  assert(!authContent.includes('Gackstone'), 'lib/auth.js should not contain hardcoded personal names');
  assert(!authContent.includes('Baraka'), 'lib/auth.js should not contain hardcoded personal names');
  const usersContent = fs.readFileSync(path.join(__dirname, '../lib/users.js'), 'utf8');
  assert(!usersContent.includes('Gackstone'), 'lib/users.js should not contain hardcoded personal names');
  assert(usersContent.includes('const name = String(body.name || \'\').trim();'), 'lib/users.js must dynamically parse name from request payload');
});

console.log('\n----------------------------------------------------');
console.log(`Results: ${passedTests}/${totalTests} tests passed`);
console.log('----------------------------------------------------\n');

if (passedTests !== totalTests) {
  process.exit(1);
}
