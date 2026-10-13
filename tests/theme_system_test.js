const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('====================================================');
console.log('STARTING BIZZFLOW POS COMPLETE THEME SYSTEM TESTS');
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

const layoutJs = fs.readFileSync(path.join(__dirname, '../assets/js/layout.js'), 'utf8');
const basicsCss = fs.readFileSync(path.join(__dirname, '../assets/css/basics.css'), 'utf8');
const modulesCss = fs.readFileSync(path.join(__dirname, '../assets/css/modules.css'), 'utf8');
const posCss = fs.readFileSync(path.join(__dirname, '../assets/css/pos.css'), 'utf8');

// 1. Strict Theme Toggle Location in Account Menu
check('Theme control placed inside topbar account dropdown', () => {
  assert(layoutJs.includes('topbar-dropdown-theme-section'), 'Dropdown must include theme section');
  assert(layoutJs.includes('id="themeLightBtn"'), 'Dropdown must have Light theme button');
  assert(layoutJs.includes('id="themeDarkBtn"'), 'Dropdown must have Dark theme button');
  assert(layoutJs.includes('Appearance'), 'Section must be labeled Appearance');
  assert(layoutJs.includes('bi-sun-fill'), 'Light button must have sun icon');
  assert(layoutJs.includes('bi-moon-stars-fill'), 'Dark button must have moon icon');
});

check('NO standalone theme button added to dashboard topbar or sidebar', () => {
  // Ensure topbar HTML only has account dropdown theme buttons
  const topbarPart = layoutJs.split('const topbarHtml = `')[1].split('topbarContainer.innerHTML')[0];
  assert(!topbarPart.includes('id="themeToggleBtn"'), 'No standalone theme button in topbar');
  assert(!topbarPart.includes('id="themeSwitcher"'), 'No standalone theme switcher in topbar');
});

// 2. Centralized Theme System Architecture & Storage
check('Centralized theme management methods in layout.js', () => {
  assert(layoutJs.includes('bizzflow_theme_mode'), 'Storage key bizzflow_theme_mode must be used');
  assert(layoutJs.includes('function getTheme()'), 'getTheme function must exist');
  assert(layoutJs.includes('function setTheme(theme)'), 'setTheme function must exist');
  assert(layoutJs.includes('applyThemeImmediately'), 'Theme must apply immediately upon script load');
  assert(layoutJs.includes('KaringLayout = {'), 'KaringLayout export must exist');
  assert(layoutJs.includes('getTheme,'), 'getTheme must be exported');
  assert(layoutJs.includes('setTheme,'), 'setTheme must be exported');
});

// 3. Complete Design Tokens for Dark Theme
check('[data-theme="dark"] tokens defined in basics.css', () => {
  assert(basicsCss.includes('[data-theme="dark"]'), 'Dark theme selector must be defined');
  assert(basicsCss.includes('--ui-bg: #101714'), 'Dark main background token defined');
  assert(basicsCss.includes('--ui-fg: #f3f7f4'), 'Dark primary text token defined');
  assert(basicsCss.includes('--ui-card: #19251e'), 'Dark card background token defined');
  assert(basicsCss.includes('--ui-border: #34443a'), 'Dark border token defined');
  assert(basicsCss.includes('--ui-muted-bg: #202d25'), 'Dark elevated/muted surface token defined');
  assert(basicsCss.includes('--ui-muted-fg: #b5c2b9'), 'Dark secondary text token defined');
  assert(basicsCss.includes('--ui-brand: #0aa94c'), 'Brand green preserved');
});

// 4. Component Styles Adapt to Dark Mode
check('Components adapt to dark mode without breaking', () => {
  assert(basicsCss.includes('.topbar-dropdown-theme-section'), 'Dropdown theme section styled');
  assert(basicsCss.includes('.theme-toggle-btn'), 'Theme toggle buttons styled');
  assert(basicsCss.includes('[data-theme="dark"] .modal-content'), 'Dark modal content styled');
  assert(basicsCss.includes('[data-theme="dark"] .btn-close'), 'Dark close buttons inverted for visibility');
  assert(basicsCss.includes('[data-theme="dark"] .form-control'), 'Dark form controls styled');
});

// 5. CSS variables used in modules and pos layouts
check('Module & POS CSS consume design tokens instead of hardcoded surfaces', () => {
  assert(modulesCss.includes('--bs-table-hover-bg: var(--ui-muted-bg)'), 'Table hover uses theme variable');
  assert(posCss.includes('border-color: var(--ui-brand)'), 'POS card hover uses theme variable');
  assert(!basicsCss.includes('.side-nav a { color: #52525b'), 'Sidebar links consume theme tokens');
});

console.log('====================================================');
console.log(`TEST SUMMARY: ${passed} passed, ${failed} failed`);
console.log('====================================================');

if (failed > 0) {
  process.exit(1);
}
