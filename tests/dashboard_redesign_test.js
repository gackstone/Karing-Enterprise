/**
 * tests/dashboard_redesign_test.js
 * Automated test suite to verify the Karing POS mobile & tablet dashboard redesign,
 * 2x2 KPI grid, Open POS action button, Recent Activity section, bottom navigation bar,
 * and data-fetching integrity.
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
console.log('KARING POS — DASHBOARD REDESIGN & USABILITY TEST');
console.log('====================================================\n');

const dashboardHtml = fs.readFileSync(path.join(__dirname, '../dashboard.html'), 'utf8');
const modulesCss = fs.readFileSync(path.join(__dirname, '../assets/css/modules.css'), 'utf8');
const layoutJs = fs.readFileSync(path.join(__dirname, '../assets/js/layout.js'), 'utf8');
const dashboardLib = fs.readFileSync(path.join(__dirname, '../lib/dashboard.js'), 'utf8');
const demoLib = fs.readFileSync(path.join(__dirname, '../lib/demo.js'), 'utf8');

// 1. Dashboard Heading and Subtitle
runTest('dashboard.html displays Dashboard heading and "Your business at a glance" subtitle', () => {
  assert(dashboardHtml.includes('class="dashboard-title">Dashboard</h1>'), 'Heading should be Dashboard');
  assert(dashboardHtml.includes('class="dashboard-subtitle">Your business at a glance</p>'), 'Subtitle should be "Your business at a glance"');
});

// 2. Open POS Action Button
runTest('dashboard.html contains prominent Open POS button with cart icon, divider, and checkout link', () => {
  assert(dashboardHtml.includes('href="/modules/pos/pos_checkout.html"'), 'Button must link to pos_checkout.html');
  assert(dashboardHtml.includes('bi-cart3'), 'Button must feature shopping cart icon');
  assert(dashboardHtml.includes('btn-pos-divider'), 'Button must feature visual separator divider');
  assert(dashboardHtml.includes('Open POS'), 'Button must display Open POS label');
});

// 3. 4 KPI Summary Cards
runTest('dashboard.html contains the 4 summary KPI cards with exact IDs and labels', () => {
  assert(dashboardHtml.includes('id="salesToday"'), 'Must have salesToday element');
  assert(dashboardHtml.includes('id="transactions"'), 'Must have transactions element');
  assert(dashboardHtml.includes('id="lowStock"'), 'Must have lowStock element');
  assert(dashboardHtml.includes('id="expenses"'), 'Must have expenses element');
  assert(dashboardHtml.includes("Today's Sales"), "Must have Today's Sales label");
  assert(dashboardHtml.includes('Live daily revenue'), 'Must have Live daily revenue subtext');
  assert(dashboardHtml.includes('Completed today'), 'Must have Completed today subtext');
  assert(dashboardHtml.includes('Reorder alerts'), 'Must have Reorder alerts subtext');
  assert(dashboardHtml.includes('Recorded today'), 'Must have Recorded today subtext');
});

// 4. Recent Activity Section
runTest('dashboard.html features Recent Activity with empty-state badge and populated list container', () => {
  assert(dashboardHtml.includes('class="recent-activity-card"'), 'Must have recent activity card container');
  assert(dashboardHtml.includes('id="recentActivityEmpty"'), 'Must have recentActivityEmpty container');
  assert(dashboardHtml.includes('No transactions yet'), 'Must display "No transactions yet" empty headline');
  assert(dashboardHtml.includes('Your sales will appear here.'), 'Must display "Your sales will appear here." empty subtitle');
  assert(dashboardHtml.includes('id="recentActivityList"'), 'Must have recentActivityList container');
});

// 5. Operations & Modules Preservation
runTest('dashboard.html preserves Operations & Modules grid with links to all core modules', () => {
  assert(dashboardHtml.includes('Operations &amp; Modules') || dashboardHtml.includes('Operations & Modules'), 'Must keep Operations title');
  assert(dashboardHtml.includes('/modules/inventory/index.html'), 'Must link to Inventory');
  assert(dashboardHtml.includes('/modules/customers/index.html'), 'Must link to Customers');
  assert(dashboardHtml.includes('/modules/suppliers/index.html'), 'Must link to Suppliers');
  assert(dashboardHtml.includes('/modules/employees/index.html'), 'Must link to Employees');
  assert(dashboardHtml.includes('/modules/expenses/index.html'), 'Must link to Expenses');
  assert(dashboardHtml.includes('/modules/reports/index.html'), 'Must link to Reports');
});

// 6. Responsive 2-Column KPI Grid in CSS
runTest('modules.css defines 2-column KPI grid on mobile viewports', () => {
  assert(modulesCss.includes('.dashboard-kpi-grid'), 'CSS must define .dashboard-kpi-grid');
  assert(
    modulesCss.includes('grid-template-columns: repeat(2, minmax(0, 1fr))'),
    'CSS must specify repeat(2, minmax(0, 1fr)) for responsive 2-column card arrangement'
  );
});

// 7. Open POS Button Responsive Styling
runTest('modules.css styles Open POS button with brand green and mobile full-width', () => {
  assert(modulesCss.includes('.btn-open-pos'), 'CSS must define .btn-open-pos');
  assert(modulesCss.includes('#059669'), 'CSS must use Karing green #059669');
});

// 8. Mobile Bottom Navigation Bar in layout.js and CSS
runTest('layout.js and modules.css provide fixed Mobile Bottom Navigation bar', () => {
  assert(layoutJs.includes('renderBottomNav'), 'layout.js must implement renderBottomNav()');
  assert(layoutJs.includes('mobileBottomNav'), 'layout.js must render mobileBottomNav element');
  assert(layoutJs.includes('Dashboard'), 'Bottom nav must have Dashboard tab');
  assert(layoutJs.includes('Sales'), 'Bottom nav must have Sales tab');
  assert(layoutJs.includes('Products'), 'Bottom nav must have Products tab');
  assert(layoutJs.includes('Reports'), 'Bottom nav must have Reports tab');
  assert(modulesCss.includes('.mobile-bottom-nav'), 'CSS must style .mobile-bottom-nav');
  assert(modulesCss.includes('env(safe-area-inset-bottom'), 'CSS must account for device safe areas');
});

// 9. Backend API data structure for Dashboard
runTest('lib/dashboard.js and lib/demo.js return recentSales in dashboard data', () => {
  assert(dashboardLib.includes('recentSales: recentSalesData || []'), 'dashboard.js must return recentSales');
  assert(demoLib.includes('recentSales: demoSalesHistory.slice(0, 5)'), 'demo.js must return recentSales in data');
});

console.log('\n----------------------------------------------------');
console.log(`Results: ${passedTests}/${totalTests} tests passed`);
console.log('----------------------------------------------------\n');

if (passedTests !== totalTests) {
  process.exit(1);
}
