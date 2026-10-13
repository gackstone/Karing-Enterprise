const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('====================================================');
console.log('STARTING BIZZFLOW POS ANIMATED HERO POSTER TEST SUITE');
console.log('====================================================');

let passed = 0;
let failed = 0;

function it(desc, fn) {
    try {
        fn();
        console.log(`[PASS] ${desc}`);
        passed++;
    } catch (err) {
        console.error(`[FAIL] ${desc}: ${err.message}`);
        failed++;
    }
}

const landingPath = path.join(__dirname, '..', 'landing.html');
const cssPath = path.join(__dirname, '..', 'assets/css/hero-poster.css');
const jsPath = path.join(__dirname, '..', 'assets/js/hero-poster.js');

const html = fs.readFileSync(landingPath, 'utf8');
const css = fs.readFileSync(cssPath, 'utf8');
const js = fs.readFileSync(jsPath, 'utf8');

// 1. Stage and DOM verification
it('Hero showcase contains .bf-animated-poster-stage with accessible role', () => {
    assert.ok(html.includes('class="bf-animated-poster-stage"'));
    assert.ok(html.includes('role="region"'));
    assert.ok(html.includes('aria-label="BizzFlow POS Animated Product Showcase"'));
});

// 2. CSS and JS file inclusions
it('Landing page links hero-poster.css and hero-poster.js', () => {
    assert.ok(html.includes('/assets/css/hero-poster.css'));
    assert.ok(html.includes('/assets/js/hero-poster.js'));
});

// 3. POS Terminal Screen Module Transitions
it('Terminal screen includes 6 distinct business modules', () => {
    assert.ok(html.includes('data-module="dashboard"'));
    assert.ok(html.includes('data-module="inventory"'));
    assert.ok(html.includes('data-module="pos"'));
    assert.ok(html.includes('data-module="analytics"'));
    assert.ok(html.includes('data-module="customers"'));
    assert.ok(html.includes('data-module="reports"'));
});

it('Terminal screen has glare light sweep and navigation dots', () => {
    assert.ok(html.includes('class="bf-screen-glare"'));
    assert.ok(html.includes('class="bf-terminal-dots"'));
    assert.ok(css.includes('@keyframes bfScreenSweep'));
});

it('JavaScript controller supports module cycling and pause-on-hover', () => {
    assert.ok(js.includes('mouseenter'));
    assert.ok(js.includes('stopAutoPlay'));
    assert.ok(js.includes('nextSlide'));
    assert.ok(js.includes('prefers-reduced-motion'));
});

// 4. Thermal Receipt Printing Animation
it('Thermal receipt contains realistic store branding, items, totals, and print keyframes', () => {
    assert.ok(html.includes('class="bf-thermal-receipt"'));
    assert.ok(html.includes('BIZZFLOW POS'));
    assert.ok(html.includes('TXN #KE-94021'));
    assert.ok(html.includes('Menengai Soap'));
    assert.ok(html.includes('Rina Oil 2L'));
    assert.ok(html.includes('KSh 1,135.00'));
    assert.ok(css.includes('@keyframes bfPrintReceipt'));
    assert.ok(css.includes('dashed'));
});

// 5. Benefit Indicators Replacement
it('Replaces unverified financial claims with verified product features while retaining icons', () => {
    assert.ok(html.includes('Fast Billing'));
    assert.ok(html.includes('Live Stock'));
    assert.ok(html.includes('Smart Analytics'));
    assert.ok(html.includes('M-PESA &amp; Card'));
    assert.ok(html.includes('CRM &amp; Loyalty'));
    assert.ok(html.includes('Audit Reports'));
    assert.ok(html.includes('bi-cart-check-fill'));
    assert.ok(html.includes('bi-box-seam-fill'));
    assert.ok(html.includes('bi-graph-up-arrow'));
    assert.ok(html.includes('bi-phone-fill'));
    assert.ok(html.includes('bi-people-fill'));
    assert.ok(html.includes('bi-file-earmark-text-fill'));
});

// 6. Vector Arrow Animations
it('SVG arrows are animated with dash offset draw effects', () => {
    assert.ok(html.includes('class="bf-poster-arrow-svg"'));
    assert.ok(html.includes('class="bf-anim-arrow"'));
    assert.ok(css.includes('stroke-dashoffset'));
    assert.ok(css.includes('@keyframes bfDrawArrow'));
});

// 7. Animated BizzFlow Logo
it('Logo animation includes shopping cart glide, title shimmer, and badge reveal', () => {
    assert.ok(html.includes('class="bf-poster-logo-overlay"'));
    assert.ok(html.includes('class="bf-logo-cart-icon"'));
    assert.ok(html.includes('class="bf-logo-shimmer"'));
    assert.ok(css.includes('@keyframes bfLogoCartGlide'));
    assert.ok(css.includes('@keyframes bfShimmer'));
});

// 8. Commercial Shopping Cart Motion
it('Shopping cart moves smoothly with synchronized wheel rotation', () => {
    assert.ok(html.includes('class="bf-poster-cart-runner"'));
    assert.ok(html.includes('class="bf-cart-wheel"'));
    assert.ok(css.includes('@keyframes bfCartTransit'));
    assert.ok(css.includes('@keyframes bfWheelRotate'));
});

// 9. Accessibility & Reduced Motion
it('CSS provides complete prefers-reduced-motion overrides', () => {
    assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'));
    assert.ok(css.includes('animation: none !important;'));
});

// 10. Integrity of surrounding links & calls to action
it('Landing page navigation and CTA buttons remain completely intact', () => {
    assert.ok(html.includes('id="heroDemoBtn"'));
    assert.ok(html.includes('id="heroCtaBtn"'));
    assert.ok(html.includes('id="navSignInBtn"'));
    assert.ok(html.includes('id="navGetStartedBtn"'));
    assert.ok(html.includes('href="/register.html"'));
});

console.log('====================================================');
console.log(`TEST SUMMARY: ${passed} passed, ${failed} failed`);
console.log('====================================================');

if (failed > 0) {
    process.exit(1);
}
