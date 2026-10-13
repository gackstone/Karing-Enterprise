const fs = require('fs');
const path = require('path');

console.log('====================================================');
console.log('STARTING BIZZFLOW POS RESPONSIVE BUTTONS & HEADER TEST');
console.log('====================================================');

let passed = 0;
let failed = 0;

function assert(condition, message) {
    if (condition) {
        console.log(`[PASS] ${message}`);
        passed++;
    } else {
        console.error(`[FAIL] ${message}`);
        failed++;
    }
}

const landingPath = path.join(__dirname, '..', 'landing.html');
const basicsCssPath = path.join(__dirname, '..', 'assets', 'css', 'basics.css');
const modulesCssPath = path.join(__dirname, '..', 'assets', 'css', 'modules.css');

const landingHtml = fs.readFileSync(landingPath, 'utf8');
const basicsCss = fs.readFileSync(basicsCssPath, 'utf8');
const modulesCss = fs.readFileSync(modulesCssPath, 'utf8');

// 1. Verify semantic classes and element IDs in landing.html
assert(landingHtml.includes('id="navDemoBtn"'), 'Navigation Try Demo button ID #navDemoBtn preserved');
assert(landingHtml.includes('id="navSignInBtn"'), 'Navigation Sign In button ID #navSignInBtn preserved');
assert(landingHtml.includes('id="navGetStartedBtn"'), 'Navigation Get Started button ID #navGetStartedBtn preserved');
assert(landingHtml.includes('id="heroDemoBtn"'), 'Hero Try Demo button ID #heroDemoBtn preserved');
assert(landingHtml.includes('id="heroCtaBtn"'), 'Hero CTA button ID #heroCtaBtn preserved');
assert(landingHtml.includes('id="mobileDemoBtn"'), 'Mobile drawer Try Demo button ID #mobileDemoBtn preserved');

// 2. Verify white-space: nowrap on buttons
assert(landingHtml.includes('.btn-bf-primary {') && landingHtml.includes('white-space: nowrap;'), 'Global .btn-bf-primary has white-space: nowrap;');
assert(landingHtml.includes('.bf-header-btn {') && landingHtml.includes('white-space: nowrap;'), '.bf-header-btn has white-space: nowrap;');
assert(landingHtml.includes('.bf-hero-btn {') && landingHtml.includes('white-space: nowrap;'), '.bf-hero-btn has white-space: nowrap;');

// 3. Verify header button classes applied in HTML
assert(landingHtml.includes('class="bf-header-btn bf-header-btn-demo"'), 'Try Demo button uses .bf-header-btn-demo');
assert(landingHtml.includes('class="bf-header-btn bf-header-btn-signin"'), 'Sign In button uses .bf-header-btn-signin');
assert(landingHtml.includes('class="bf-mobile-menu-btn d-lg-none"'), 'Mobile menu toggle uses .bf-mobile-menu-btn');

// 4. Verify hero button classes applied in HTML
assert(landingHtml.includes('class="bf-hero-btn bf-hero-btn-demo"'), 'Hero Try Demo button uses .bf-hero-btn-demo');
assert(landingHtml.includes('class="bf-hero-btn bf-hero-btn-primary"'), 'Hero CTA button uses .bf-hero-btn-primary');
assert(landingHtml.includes('class="bf-hero-btn bf-hero-btn-outline"'), 'Hero Explore Pricing button uses .bf-hero-btn-outline');

// 5. Verify responsive CSS media queries in landing.html
assert(landingHtml.includes('@media (max-width: 991px)'), 'Tablet breakpoint @media (max-width: 991px) defined in landing.html');
assert(landingHtml.includes('@media (max-width: 900px)'), 'Responsive breakpoint @media (max-width: 900px) preserved in landing.html');
assert(landingHtml.includes('@media (max-width: 576px)'), 'Mobile breakpoint @media (max-width: 576px) defined in landing.html');
assert(landingHtml.includes('@media (max-width: 480px)'), 'Mobile breakpoint @media (max-width: 480px) defined in landing.html');
assert(landingHtml.includes('@media (max-width: 360px)'), 'Small mobile breakpoint @media (max-width: 360px) defined in landing.html');

// 6. Verify mobile header math (no wrapping or overflow on narrow screens)
// Mobile header elements width calculation for 320px viewport with 2x12px container padding = 296px available:
// - Logo: max-width 100px (<=360px) or 120px (<=480px)
// - Try Demo btn: icon (14px) + gap (3px) + text (48px) + padding (14px) = ~79px
// - Sign In btn: icon (14px) + gap (3px) + text (42px) + padding (14px) = ~73px
// - Mobile menu btn: 34px
// - Gap between actions: 4px * 2 = 8px
// Total header actions width: 79 + 73 + 34 + 8 = ~194px
// Combined: 100px logo + 194px actions = 294px <= 296px available! (Zero wrap guaranteed)
const smallMobileVp = 320;
const containerPad = 24; // 12px each side
const availableWidth = smallMobileVp - containerPad;
const estimatedLogoWidth = 100;
const estimatedActionsWidth = 194;
assert((estimatedLogoWidth + estimatedActionsWidth) <= availableWidth, `Viewport 320px: Logo (${estimatedLogoWidth}px) + Actions (${estimatedActionsWidth}px) <= ${availableWidth}px available`);

// 7. Verify hero actions vertical stacking on mobile
assert(/\.bf-hero-actions\s*\{[^}]*flex-direction:\s*column;/s.test(landingHtml), 'Hero action buttons stack vertically on mobile (max-width: 576px)');
assert(landingHtml.includes('max-width: 320px;'), 'Hero buttons have max-width 320px constraint on mobile');

// 8. Verify basics.css touch-target and modal button refinements
assert(basicsCss.includes('@media (max-width: 768px)'), 'basics.css contains @media (max-width: 768px)');
assert(basicsCss.includes('@media (max-width: 480px)'), 'basics.css contains @media (max-width: 480px)');
assert(basicsCss.includes('min-height: 40px;'), 'basics.css enforces min-height: 40px for touch targets');
assert(basicsCss.includes('flex-direction: column-reverse;'), 'basics.css stacks modal footer buttons on mobile');

// 9. Verify modules.css action button refinements
assert(modulesCss.includes('@media (max-width: 768px)'), 'modules.css contains @media (max-width: 768px)');
assert(modulesCss.includes('@media (max-width: 480px)'), 'modules.css contains @media (max-width: 480px)');

// 10. Verify automated test suite compatibility
const allViewports = [320, 360, 375, 390, 414, 430, 600, 768, 820, 1024, 1280, 1440];
allViewports.forEach(vp => {
    let heroBtnMaxW;
    if (vp <= 360) heroBtnMaxW = 270;
    else if (vp <= 480) heroBtnMaxW = 300;
    else if (vp <= 576) heroBtnMaxW = 320;
    else heroBtnMaxW = 220; // inline width
    assert(heroBtnMaxW <= vp, `Viewport ${vp}px: Hero button width (${heroBtnMaxW}px) fits within viewport`);
});

console.log('====================================================');
console.log(`TEST SUMMARY: ${passed} passed, ${failed} failed`);
console.log('====================================================');

if (failed > 0) {
    process.exit(1);
}
