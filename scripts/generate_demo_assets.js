const fs = require('fs');
const path = require('path');

const demoImages = {
  'soap': { bg1: '#e0f2fe', bg2: '#bae6fd', icon: '🧼', name: 'Menengai Soap 800g', brand: 'Menengai Cream', color: '#0284c7' },
  'omo': { bg1: '#fee2e2', bg2: '#fecaca', icon: '✨', name: 'Omo Powder 1kg', brand: 'Omo Fast Action', color: '#dc2626' },
  'oil': { bg1: '#fef3c7', bg2: '#fde68a', icon: '🌻', name: 'Rina Cooking Oil 2L', brand: 'Rina Pure Veg', color: '#d97706' },
  'flour': { bg1: '#fef9c3', bg2: '#fef08a', icon: '🌾', name: 'Pembe Maize Flour 2kg', brand: 'Pembe Millers', color: '#ca8a04' },
  'sugar': { bg1: '#f1f5f9', bg2: '#e2e8f0', icon: '🍬', name: 'Mumias Sugar 1kg', brand: 'Mumias White', color: '#475569' },
  'tissue': { bg1: '#fdf2f8', bg2: '#fce7f3', icon: '🧻', name: 'Fay Tissues 4-Pack', brand: 'Fay 2-Ply Soft', color: '#db2777' },
  'battery': { bg1: '#ffedd5', bg2: '#fed7aa', icon: '🔋', name: 'Eveready AA 4-Pack', brand: 'Eveready Heavy Duty', color: '#ea580c' },
  'notebook': { bg1: '#ede9fe', bg2: '#ddd6fe', icon: '📓', name: 'Kasuku Book A4 200P', brand: 'Kasuku Premium', color: '#7c3aed' },
  'dishwash': { bg1: '#ecfdf5', bg2: '#a7f3d0', icon: '🍋', name: 'Sunlight Liquid 750ml', brand: 'Sunlight Lemon', color: '#059669' },

  'water': { bg1: '#e0f2fe', bg2: '#7dd3fc', icon: '💧', name: 'Keringet Water 500ml', brand: 'Keringet Natural', color: '#0284c7' },
  'soda': { bg1: '#fee2e2', bg2: '#f87171', icon: '🥤', name: 'Coca-Cola 500ml', brand: 'Coca-Cola Original', color: '#b91c1c' },
  'bread': { bg1: '#fef3c7', bg2: '#fde047', icon: '🍞', name: 'Broadways Bread 400g', brand: 'Broadways White', color: '#b45309' },
  'milk': { bg1: '#f0fdf4', bg2: '#bbf7d0', icon: '🥛', name: 'Brookside Milk 500ml', brand: 'Brookside Dairy', color: '#15803d' },
  'rice': { bg1: '#f8fafc', bg2: '#e2e8f0', icon: '🍚', name: 'Daawat Basmati 2kg', brand: 'Daawat Aromatic', color: '#334155' },
  'goldenfry': { bg1: '#fef9c3', bg2: '#fde047', icon: '🍳', name: 'Golden Fry Oil 1L', brand: 'Golden Fry Veg', color: '#a16207' },
  'biscuits': { bg1: '#ffedd5', bg2: '#fdba74', icon: '🍪', name: 'Manji Digestives 400g', brand: 'Manji Kenya', color: '#c2410c' },
  'weetabix': { bg1: '#fef3c7', bg2: '#facc15', icon: '🥣', name: 'Weetabix Cereal 450g', brand: 'Weetabix Whole Grain', color: '#854d0e' },
  'crisps': { bg1: '#fee2e2', bg2: '#fca5a5', icon: '🥔', name: 'Tropical Heat Crisps 100g', brand: 'Tropical Heat Chilli', color: '#991b1b' },

  'tshirt': { bg1: '#f1f5f9', bg2: '#cbd5e1', icon: '👕', name: "Men's Crew T-Shirt", brand: 'Premium Cotton', color: '#1e293b' },
  'blouse': { bg1: '#fdf2f8', bg2: '#fbcfe8', icon: '👚', name: 'Floral Chiffon Blouse', brand: 'Casual Elegance', color: '#9d174d' },
  'jeans': { bg1: '#e0e7ff', bg2: '#c7d2fe', icon: '👖', name: 'Slim Stretch Denim Jeans', brand: 'Classic Denim', color: '#3730a3' },
  'dress': { bg1: '#fae8ff', bg2: '#f5d0fe', icon: '👗', name: 'A-Line Summer Midi Dress', brand: 'Summer Elegance', color: '#86198f' },
  'sandals': { bg1: '#fef3c7', bg2: '#fde68a', icon: '👡', name: 'Flat Leather Sandals', brand: 'Genuine Handcrafted', color: '#78350f' },
  'handbag': { bg1: '#fce7f3', bg2: '#fbcfe8', icon: '👜', name: 'Vegan Leather Handbag', brand: 'Structured Chic', color: '#831843' },
  'belt': { bg1: '#f5f5f4', bg2: '#d6d3d1', icon: '🎗️', name: 'Reversible Leather Belt', brand: 'Genuine Leather', color: '#292524' },
  'sunglasses': { bg1: '#f0fdfa', bg2: '#ccfbf1', icon: '🕶️', name: 'Polarized Aviator Glasses', brand: 'UV400 Polarized', color: '#134e4a' },

  'cable': { bg1: '#ecfdf5', bg2: '#6ee7b7', icon: '🔌', name: 'Oraimo USB-C Cable 1m', brand: 'Oraimo DuraLine 2', color: '#047857' },
  'charger': { bg1: '#f0f9ff', bg2: '#bae6fd', icon: '⚡', name: 'Anker 20W PD Nano Charger', brand: 'Anker PowerPort', color: '#0369a1' },
  'earphones': { bg1: '#fee2e2', bg2: '#f87171', icon: '🎧', name: 'JBL Tune 110 Earphones', brand: 'JBL Pure Bass', color: '#991b1b' },
  'powerbank': { bg1: '#f5f3ff', bg2: '#c4b5fd', icon: '🔋', name: 'Oraimo 10,000mAh Bank', brand: 'Oraimo Toast 10', color: '#5b21b6' },
  'mouse': { bg1: '#f8fafc', bg2: '#cbd5e1', icon: '🖱️', name: 'Logitech M170 Mouse', brand: 'Logitech Optical', color: '#1e293b' },
  'keyboard': { bg1: '#18181b', bg2: '#27272a', icon: '⌨️', name: 'Redragon RGB Keyboard', brand: 'Redragon K552', color: '#22c55e' },
  'router': { bg1: '#ecfeff', bg2: '#a5f3fc', icon: '📶', name: 'TP-Link N300 Router', brand: 'TP-Link TL-WR840N', color: '#0e7490' },
  'phone': { bg1: '#f0fdf4', bg2: '#bbf7d0', icon: '📱', name: 'Samsung Galaxy A05 64GB', brand: 'Samsung 4G Dual SIM', color: '#15803d' },
  'kettle': { bg1: '#f8fafc', bg2: '#e2e8f0', icon: '🫖', name: 'Ramtons 1.8L Kettle', brand: 'Ramtons Stainless Steel', color: '#334155' }
};

const demoDir = path.join(__dirname, '..', 'assets', 'img', 'demo');
if (!fs.existsSync(demoDir)) {
  fs.mkdirSync(demoDir, { recursive: true });
}

for (const [key, item] of Object.entries(demoImages)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320" width="320" height="320">
  <defs>
    <linearGradient id="grad_${key}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${item.bg1}" />
      <stop offset="100%" stop-color="${item.bg2}" />
    </linearGradient>
    <filter id="shadow" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="6" stdDeviation="8" flood-color="#000" flood-opacity="0.08"/>
    </filter>
  </defs>
  <rect width="320" height="320" rx="24" fill="url(#grad_${key})" stroke="${item.color}" stroke-width="2" stroke-opacity="0.2" />
  <circle cx="160" cy="130" r="68" fill="#ffffff" filter="url(#shadow)" />
  <text x="160" y="150" font-size="64" text-anchor="middle" dominant-baseline="central">${item.icon}</text>
  <rect x="25" y="226" width="270" height="68" rx="14" fill="#ffffff" filter="url(#shadow)" />
  <text x="160" y="250" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="14" font-weight="700" fill="${item.color}" text-anchor="middle">${item.name}</text>
  <text x="160" y="272" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="600" fill="#64748b" text-anchor="middle">${item.brand} • Kenya</text>
</svg>`;

  fs.writeFileSync(path.join(demoDir, key + '.svg'), svg, 'utf8');
}
console.log('Successfully generated ' + Object.keys(demoImages).length + ' demo SVG images in assets/img/demo/');
