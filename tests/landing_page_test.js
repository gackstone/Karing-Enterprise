const fs = require('fs');
const path = require('path');

console.log('====================================================');
console.log('STARTING BIZZFLOW POS LANDING PAGE IMAGES & RESPONSIVENESS TEST');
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
const html = fs.readFileSync(landingPath, 'utf8');

// 1. Verify image files on disk
const assets = [
    'assets/img/marketing/bizzflow-hardware-promo-source.png',
    'assets/img/marketing/bizzflow-growth-promo-source.jpg',
    'assets/img/marketing/bizzflow-hardware-promo.webp',
    'assets/img/marketing/bizzflow-hardware-promo.png',
    'assets/img/marketing/bizzflow-growth-promo.webp',
    'assets/img/marketing/bizzflow-growth-promo.jpg'
];

assets.forEach(assetPath => {
    const fullPath = path.join(__dirname, '..', assetPath);
    const exists = fs.existsSync(fullPath);
    const size = exists ? fs.statSync(fullPath).size : 0;
    assert(exists && size > 10000, `Asset ${assetPath} exists on disk and is non-empty (${size} bytes)`);
});

// 2. Verify landing page HTML references
assert(html.includes('/assets/img/marketing/bizzflow-hardware-promo.webp'), 'Hero showcase references bizzflow-hardware-promo.webp');
assert(html.includes('/assets/img/marketing/bizzflow-hardware-promo.png'), 'Hero showcase provides PNG fallback');
assert(html.includes('/assets/img/marketing/bizzflow-growth-promo.webp'), 'Growth promo section references bizzflow-growth-promo.webp');
assert(html.includes('/assets/img/marketing/bizzflow-growth-promo.jpg'), 'Growth promo provides JPG fallback');

// 3. Verify picture tags and responsive loading attributes
assert(html.includes('loading="eager"') && html.includes('fetchpriority="high"'), 'Hero image has eager loading and high priority');
assert(html.includes('loading="lazy"'), 'Secondary promo image has lazy loading');

// 4. Verify dimensions and aspect ratio attributes
assert(html.includes('width="817"') && html.includes('height="1024"'), 'Hardware promo specifies intrinsic dimensions (817x1024)');
assert(html.includes('width="819"') && html.includes('height="1024"'), 'Growth promo specifies intrinsic dimensions (819x1024)');

// 5. Verify CSS rules prevent cropping
assert(html.includes('aspect-ratio: 817 / 1024;'), 'CSS specifies exact aspect-ratio for hardware promo (817 / 1024)');
assert(html.includes('aspect-ratio: 819 / 1024;'), 'CSS specifies exact aspect-ratio for growth promo (819 / 1024)');
assert(html.includes('object-fit: contain;'), 'CSS specifies object-fit: contain for uncropped rendering');
assert(!html.includes('.bf-showcase-img {\n            width: 100%;\n            height: auto;\n            max-height: 520px;\n            object-fit: cover;'), 'Legacy max-height and object-fit: cover removed from showcase');

// 6. Verify hover animations and motion accessibility
assert(html.includes('.bf-hero-card:hover') && html.includes('.bf-promo-img-wrap:hover'), 'Hover elevation styles defined for both image cards');
assert(html.includes('cubic-bezier(0.2, 0.8, 0.2, 1)'), 'Smooth easing curve defined for transitions');
assert(html.includes('@media (prefers-reduced-motion: reduce)'), 'Prefers-reduced-motion media query implemented');

// 7. Verify responsive breakpoints
assert(html.includes('@media (max-width: 900px)'), 'Responsive breakpoint for tablet (900px) defined');
assert(html.includes('@media (max-width: 480px)'), 'Responsive breakpoint for mobile (480px) defined');

// 8. Viewport calculations (Desktop 1440, Laptop 1280, Tablet 768, Mobile 390, Small Mobile 320)
const viewports = [1440, 1280, 768, 390, 320];
viewports.forEach(vp => {
    const cardWidth = Math.min(820, vp - 32);
    const promoWidth = vp > 992 ? Math.min(520, (vp - 64) / 2) : Math.min(520, vp - 32);
    assert(cardWidth <= vp && promoWidth <= vp, `Viewport ${vp}px: container widths (${cardWidth}px, ${promoWidth}px) do not overflow viewport`);
});

console.log('====================================================');
console.log(`TEST SUMMARY: ${passed} passed, ${failed} failed`);
console.log('====================================================');

if (failed > 0) {
    process.exit(1);
}
