const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('====================================================');
console.log('STARTING UI REFINEMENT, DEMO CLEANUP & BRANDING TEST');
console.log('====================================================');

let passed = 0;
let failed = 0;

function check(label, fn) {
  try {
    fn();
    console.log(`[PASS] ${label}`);
    passed++;
  } catch (err) {
    console.error(`[FAIL] ${label}: ${err.message}`);
    failed++;
  }
}

const landingHtml = fs.readFileSync(path.join(__dirname, '../landing.html'), 'utf8');
const loginHtml = fs.readFileSync(path.join(__dirname, '../login.html'), 'utf8');
const registerHtml = fs.readFileSync(path.join(__dirname, '../register.html'), 'utf8');
const layoutJs = fs.readFileSync(path.join(__dirname, '../assets/js/layout.js'), 'utf8');
const basicsCss = fs.readFileSync(path.join(__dirname, '../assets/css/basics.css'), 'utf8');
const settingsHtml = fs.readFileSync(path.join(__dirname, '../modules/settings/index.html'), 'utf8');
const uploadJs = fs.readFileSync(path.join(__dirname, '../lib/upload.js'), 'utf8');
const receiptsJs = fs.readFileSync(path.join(__dirname, '../lib/receipts.js'), 'utf8');
const receiptHtml = fs.readFileSync(path.join(__dirname, '../modules/receipts/receipt.html'), 'utf8');

// 1. Demo Banner removed completely from dashboard layout & CSS
check('Demo banner element and function removed from layout.js', () => {
  assert(!layoutJs.includes('renderDemoBanner'), 'renderDemoBanner should be completely removed from layout.js');
  assert(!layoutJs.includes('id="bizzflowDemoBanner"'), 'bizzflowDemoBanner element should not be rendered');
  assert(!basicsCss.includes('.demo-mode-top-banner'), '.demo-mode-top-banner CSS rules should be removed from basics.css');
});

// 2. Demo entry standardized to 'Try Demo' and removed from login & register
check('Landing page buttons standardized to "Try Demo"', () => {
  assert(landingHtml.includes('Try Demo'), 'landing.html must include "Try Demo"');
  assert(!landingHtml.includes('Explore Live Demo (Kenyan Stores)'), 'Old long demo copy should not exist in landing.html');
  assert(!landingHtml.includes('Explore Live Demo'), 'Any "Explore Live Demo" in landing.html should be "Try Demo"');
});

check('Demo buttons and divider completely removed from login.html', () => {
  assert(!loginHtml.includes('startDemoBtn'), 'startDemoBtn should not exist in login.html');
  assert(!loginHtml.includes('demo-divider'), 'demo-divider should not exist in login.html');
  assert(!loginHtml.includes('Explore Live Demo'), 'Demo promo text should not exist in login.html');
});

check('Demo buttons and divider completely removed from register.html', () => {
  assert(!registerHtml.includes('startDemoBtn'), 'startDemoBtn should not exist in register.html');
  assert(!registerHtml.includes('demo-divider'), 'demo-divider should not exist in register.html');
  assert(!registerHtml.includes('Explore Live Demo'), 'Demo promo text should not exist in register.html');
});

// 3. Button dimensions standardized
check('Standardized button system defined in basics.css', () => {
  assert(basicsCss.includes('min-height: 38px'), 'btn should have standardized medium min-height');
  assert(basicsCss.includes('--bs-btn-bg: var(--ui-brand)'), 'btn-primary should use refined brand green');
});

// 4. "Super Admin" label removed from top of sidebar
check('"Super Admin" role pill removed from sidebar header', () => {
  assert(!layoutJs.includes('class="sidebar-role-pill"'), 'sidebar-role-pill should not be rendered in sidebar header');
});

// 5. User identity relocated to topbar with dropdown; removed from bottom of sidebar
check('User identity card removed from bottom of sidebar', () => {
  assert(!layoutJs.includes('class="sidebar-user-card"'), 'sidebar-user-card should be removed from sidebar footer');
});

check('Topbar features user account badge & dropdown', () => {
  assert(layoutJs.includes('topbar-account-btn'), 'Topbar must render account trigger button');
  assert(layoutJs.includes('topbar-account-dropdown'), 'Topbar must render account dropdown menu');
  assert(layoutJs.includes('setupAccountDropdown'), 'layout.js must set up account dropdown listener');
  assert(basicsCss.includes('.topbar-account-dropdown'), 'basics.css must style topbar account dropdown');
});

// 6. Business branding in authenticated dashboard
check('Dynamic business branding rendered in topbar and sidebar', () => {
  assert(layoutJs.includes('getStoreBranding()'), 'layout.js must call getStoreBranding()');
  assert(layoutJs.includes('sidebarBrandMarkHtml'), 'layout.js must generate dynamic sidebar brand mark');
  assert(layoutJs.includes('brandMarkHtml'), 'layout.js must generate dynamic topbar brand mark');
});

// 7. Business Logo upload in Settings
check('Settings page contains Business Logo upload UI with preview', () => {
  assert(settingsHtml.includes('id="logoFileInput"'), 'settings should have logo file input');
  assert(settingsHtml.includes('id="logoPreviewImg"'), 'settings should have logo preview image');
  assert(settingsHtml.includes('id="selectLogoBtn"'), 'settings should have select logo button');
  assert(settingsHtml.includes('updateLogoPreview'), 'settings JS should have updateLogoPreview logic');
  assert(settingsHtml.includes('uploadBusinessLogo'), 'settings JS should invoke uploadBusinessLogo');
});

check('lib/upload.js supports business logo upload', () => {
  assert(uploadJs.includes('biz_logo'), 'upload.js should generate biz_logo filename prefix');
  assert(uploadJs.includes('upload_business_logo'), 'upload.js should log upload_business_logo audit action');
});

// 8. Receipt branding
check('Receipt header supports business logo', () => {
  assert(receiptsJs.includes('logo_url:'), 'receipts.js should return business.logo_url');
  assert(receiptHtml.includes('biz.logo_url'), 'receipt.html should render biz.logo_url when present');
});

console.log('====================================================');
console.log(`TEST SUMMARY: ${passed} passed, ${failed} failed`);
console.log('====================================================');

if (failed > 0) {
  process.exit(1);
}
