// Isolated In-Memory & Persistent Sample Dataset for BizzFlow POS Interactive Demo
// Guarantees 100% zero reads and zero writes to real production tables

const DEMO_PRODUCTS = [
  // ==========================================
  // 1. RETAIL SHOPS (General Household & Fast-Moving Consumer Goods)
  // ==========================================
  {
    id: 1001,
    business_type: 'retail',
    name: 'Menengai Cream Bar Soap 800g',
    category: 'Household & Cleaning',
    sku: 'RET-MN-SOAP800',
    barcode: '6161100001015',
    cost_price: 150.00,
    selling_price: 195.00,
    stock_quantity: 45,
    unit: 'pcs',
    reorder_level: 10,
    is_active: 1,
    image_url: '/assets/img/products/menengai_soap.png',
    supplier: 'Menengai Oil Refineries Ltd',
    price_source: 'Carrefour Kenya / Naivas Supermarket Shelf Benchmark (Oct 2026)'
  },
  {
    id: 1002,
    business_type: 'retail',
    name: 'Omo Hand Washing Powder 1kg',
    category: 'Household & Cleaning',
    sku: 'RET-OMO-1KG',
    barcode: '6161100001022',
    cost_price: 305.00,
    selling_price: 380.00,
    stock_quantity: 28,
    unit: 'packet',
    reorder_level: 8,
    is_active: 1,
    image_url: '/assets/img/products/omo_washing_powder.png',
    supplier: 'Unilever Kenya Ltd',
    price_source: 'Quickmart / Carrefour Kenya (Oct 2026)'
  },
  {
    id: 1003,
    business_type: 'retail',
    name: 'Afia 1.5ltrs Cooking Oil',
    category: 'Pantry & Cooking',
    sku: 'RET-AFIA-15L',
    barcode: '6164000012464',
    cost_price: 160.00,
    selling_price: 190.00,
    stock_quantity: 35,
    unit: 'bottle',
    reorder_level: 10,
    is_active: 1,
    image_url: '/assets/img/products/afia_1_5l.png',
    supplier: 'Kapa Oil Refineries Ltd',
    price_source: 'Naivas Retail Index (Oct 2026)'
  },
  {
    id: 1004,
    business_type: 'retail',
    name: 'Pembe Maize Meal Flour 2kg',
    category: 'Pantry & Cooking',
    sku: 'RET-PMB-2KG',
    barcode: '6161100001046',
    cost_price: 145.00,
    selling_price: 175.00,
    stock_quantity: 60,
    unit: 'packet',
    reorder_level: 15,
    is_active: 1,
    image_url: '/assets/img/products/pembe_flour.png',
    supplier: 'Pembe Flour Mills Ltd',
    price_source: 'Retail Market Average Kenya (Oct 2026)'
  },
  {
    id: 1005,
    business_type: 'retail',
    name: 'Mumias Pure White Cane Sugar 1kg',
    category: 'Pantry & Cooking',
    sku: 'RET-MUM-1KG',
    barcode: '6161100001053',
    cost_price: 130.00,
    selling_price: 160.00,
    stock_quantity: 40,
    unit: 'packet',
    reorder_level: 12,
    is_active: 1,
    image_url: '/assets/img/products/mumias_sugar.png',
    supplier: 'Mumias Sugar Company',
    price_source: 'Supermarket Retail Average (Oct 2026)'
  },
  {
    id: 1006,
    business_type: 'retail',
    name: 'Always Cotton Soft Sanitary Pads',
    category: 'Household & Cleaning',
    sku: 'RET-ALW-PAD',
    barcode: '6161102051179',
    cost_price: 22.00,
    selling_price: 30.00,
    stock_quantity: 22,
    unit: 'packet',
    reorder_level: 6,
    is_active: 1,
    image_url: '/assets/img/products/always_pad.png',
    supplier: 'Procter & Gamble Kenya',
    price_source: 'Naivas / Quickmart Retail Price (Oct 2026)'
  },
  {
    id: 1007,
    business_type: 'retail',
    name: 'ACTIVE MEN LOTION 100ML',
    category: 'Personal Care',
    sku: 'RET-ACT-MEN100',
    barcode: '6161100045170',
    cost_price: 40.00,
    selling_price: 55.00,
    stock_quantity: 30,
    unit: 'bottle',
    reorder_level: 10,
    is_active: 1,
    image_url: '/assets/img/products/active_men_lotion.png',
    supplier: 'L\'Oreal / Active Brands Kenya',
    price_source: 'Retail Catalog Benchmark (Oct 2026)'
  },
  {
    id: 1008,
    business_type: 'retail',
    name: 'AJAB H/BAKING 1KG',
    category: 'Pantry & Cooking',
    sku: 'RET-AJB-1KG',
    barcode: '6161101660112',
    cost_price: 75.00,
    selling_price: 95.00,
    stock_quantity: 55,
    unit: 'packet',
    reorder_level: 15,
    is_active: 1,
    image_url: '/assets/img/products/ajab_flour.png',
    supplier: 'Grain Industries Limited Kenya',
    price_source: 'Retail Price Index Nairobi (Oct 2026)'
  },
  {
    id: 1009,
    business_type: 'retail',
    name: 'AMARA COCONUT 100ML',
    category: 'Personal Care',
    sku: 'RET-AMR-CCN100',
    barcode: '6161100045545',
    cost_price: 130.00,
    selling_price: 170.00,
    stock_quantity: 12,
    unit: 'bottle',
    reorder_level: 8,
    is_active: 1,
    image_url: '/assets/img/products/amara_coconut.png',
    supplier: 'HACO Industries Kenya Ltd',
    price_source: 'Carrefour Kenya Online (Oct 2026)'
  },

  // ==========================================
  // 2. MINI-MARKETS & CONVENIENCE STORES
  // ==========================================
  {
    id: 2001,
    business_type: 'minimarket',
    name: 'AFIA 500ML',
    category: 'Beverages & Drinks',
    sku: 'MIN-AFIA-500ML',
    barcode: '6008459000972',
    cost_price: 60.00,
    selling_price: 80.00,
    stock_quantity: 80,
    unit: 'bottle',
    reorder_level: 24,
    is_active: 1,
    image_url: '/assets/img/products/afia_500ml.png',
    supplier: 'Kevian Kenya Ltd',
    price_source: 'Retail Convenience Benchmark (Oct 2026)'
  },
  {
    id: 2002,
    business_type: 'minimarket',
    name: 'AMARA FOR MEN 100ML',
    category: 'Personal Care',
    sku: 'MIN-AMR-MEN100',
    barcode: '6161100045118',
    cost_price: 125.00,
    selling_price: 160.00,
    stock_quantity: 72,
    unit: 'bottle',
    reorder_level: 24,
    is_active: 1,
    image_url: '/assets/img/products/amara_for_men.png',
    supplier: 'HACO Industries Kenya Ltd',
    price_source: 'Standard Retail Price Kenya (Oct 2026)'
  },
  {
    id: 2003,
    business_type: 'minimarket',
    name: 'Broadways White Sliced Sandwich Bread 400g',
    category: 'Bakery & Breakfast',
    sku: 'MIN-BDW-400G',
    barcode: '6161100002036',
    cost_price: 54.00,
    selling_price: 65.00,
    stock_quantity: 25,
    unit: 'loaf',
    reorder_level: 10,
    is_active: 1,
    image_url: '/assets/img/products/broadways_bread.png',
    supplier: 'Broadway Bakery Ltd',
    price_source: 'Standard Supermarket Price (Oct 2026)'
  },
  {
    id: 2004,
    business_type: 'minimarket',
    name: 'Brookside Fresh Whole Milk 500ml Pouch',
    category: 'Dairy & Eggs',
    sku: 'MIN-BRK-500ML',
    barcode: '6161100002043',
    cost_price: 48.00,
    selling_price: 60.00,
    stock_quantity: 30,
    unit: 'packet',
    reorder_level: 12,
    is_active: 1,
    image_url: '/assets/img/products/brookside_milk.png',
    supplier: 'Brookside Dairy Ltd',
    price_source: 'Kenya Dairy Board Market Price (Oct 2026)'
  },
  {
    id: 2005,
    business_type: 'minimarket',
    name: 'ALPA 50G',
    category: 'Pantry & Cooking',
    sku: 'MIN-ALP-50G',
    barcode: '6161101660525',
    cost_price: 14.00,
    selling_price: 20.00,
    stock_quantity: 24,
    unit: 'packet',
    reorder_level: 8,
    is_active: 1,
    image_url: '/assets/img/products/alpa_sugar.png',
    supplier: 'Alpa Products Kenya',
    price_source: 'Naivas / Carrefour Kenya (Oct 2026)'
  },
  {
    id: 2006,
    business_type: 'minimarket',
    name: 'ARIEL ORIGINAL 30g',
    category: 'Household & Cleaning',
    sku: 'MIN-ARL-30G',
    barcode: '8700216813426',
    cost_price: 7.50,
    selling_price: 10.00,
    stock_quantity: 60,
    unit: 'packet',
    reorder_level: 15,
    is_active: 1,
    image_url: '/assets/img/products/ariel_original.png',
    supplier: 'Procter & Gamble Kenya',
    price_source: 'Standard Retail Sachet Price (Oct 2026)'
  },
  {
    id: 2007,
    business_type: 'minimarket',
    name: 'ARIEL LAVENDER 80G',
    category: 'Household & Cleaning',
    sku: 'MIN-ARL-LAV80',
    barcode: '8006530147667',
    cost_price: 22.00,
    selling_price: 30.00,
    stock_quantity: 40,
    unit: 'packet',
    reorder_level: 10,
    is_active: 1,
    image_url: '/assets/img/products/ariel_lavender.png',
    supplier: 'Procter & Gamble Kenya',
    price_source: 'Carrefour Kenya (Oct 2026)'
  },
  {
    id: 2008,
    business_type: 'minimarket',
    name: 'ARIEL FLORAL FRESHNESS 30G',
    category: 'Household & Cleaning',
    sku: 'MIN-ARL-FLR30',
    barcode: '8006530147644',
    cost_price: 7.50,
    selling_price: 10.00,
    stock_quantity: 50,
    unit: 'packet',
    reorder_level: 15,
    is_active: 1,
    image_url: '/assets/img/products/ariel_floral.png',
    supplier: 'Procter & Gamble Kenya',
    price_source: 'Supermarket Benchmark (Oct 2026)'
  },
  {
    id: 2009,
    business_type: 'minimarket',
    name: 'Blue Band Margarine 250g',
    category: 'Pantry & Cooking',
    sku: 'MIN-BB-250G',
    barcode: '6164004676235',
    cost_price: 115.00,
    selling_price: 150.00,
    stock_quantity: 35,
    unit: 'tub',
    reorder_level: 10,
    is_active: 1,
    image_url: '/assets/img/products/blueband.png',
    supplier: 'Upfield Kenya',
    price_source: 'Convenience Retail Nairobi (Oct 2026)'
  },

  // ==========================================
  // 3. BOUTIQUES & CLOTHING SHOPS
  // ==========================================
  {
    id: 3001,
    business_type: 'boutique',
    name: "Men's Premium Heavyweight Cotton Crew-Neck T-Shirt",
    category: "Men's Apparel",
    sku: 'BOU-MTSH-01',
    barcode: '6161100003019',
    cost_price: 420.00,
    selling_price: 650.00,
    stock_quantity: 35,
    unit: 'pcs',
    reorder_level: 8,
    is_active: 1,
    image_url: '/assets/img/demo/tshirt.svg',
    supplier: 'Nairobi Fashion Wholesalers',
    price_source: 'Boutique Average Nairobi (Oct 2026)'
  },
  {
    id: 3002,
    business_type: 'boutique',
    name: "Women's Floral Chiffon Long Sleeve Casual Blouse",
    category: "Women's Apparel",
    sku: 'BOU-WBLS-02',
    barcode: '6161100003026',
    cost_price: 780.00,
    selling_price: 1200.00,
    stock_quantity: 20,
    unit: 'pcs',
    reorder_level: 5,
    is_active: 1,
    image_url: '/assets/img/demo/blouse.svg',
    supplier: 'Eastleigh Garment Center',
    price_source: 'Urban Boutique Pricing Kenya (Oct 2026)'
  },
  {
    id: 3003,
    business_type: 'boutique',
    name: "Men's Classic Stretch Denim Jeans - Dark Wash",
    category: "Men's Apparel",
    sku: 'BOU-MJNS-03',
    barcode: '6161100003033',
    cost_price: 1250.00,
    selling_price: 1850.00,
    stock_quantity: 24,
    unit: 'pcs',
    reorder_level: 6,
    is_active: 1,
    image_url: '/assets/img/demo/jeans.svg',
    supplier: 'Rift Valley Textiles',
    price_source: 'Mid-Tier Retail Fashion Kenya (Oct 2026)'
  },
  {
    id: 3004,
    business_type: 'boutique',
    name: "Elegant Flared A-Line Summer Midi Dress",
    category: "Women's Apparel",
    sku: 'BOU-WDRS-04',
    barcode: '6161100003040',
    cost_price: 1600.00,
    selling_price: 2400.00,
    stock_quantity: 16,
    unit: 'pcs',
    reorder_level: 4,
    is_active: 1,
    image_url: '/assets/img/demo/dress.svg',
    supplier: 'Nairobi Trend Collections',
    price_source: 'Kenyan Apparel Retailers (Oct 2026)'
  },
  {
    id: 3005,
    business_type: 'boutique',
    name: "Women's Open-Toe Flat Genuine Leather Slip-On Sandals",
    category: "Footwear",
    sku: 'BOU-WSND-05',
    barcode: '6161100003057',
    cost_price: 720.00,
    selling_price: 1100.00,
    stock_quantity: 18,
    unit: 'pair',
    reorder_level: 5,
    is_active: 1,
    image_url: '/assets/img/demo/sandals.svg',
    supplier: 'Kariokor Leather Artisans',
    price_source: 'Artisan & Footwear Retail Kenya (Oct 2026)'
  },
  {
    id: 3006,
    business_type: 'boutique',
    name: "Structured Top-Handle Vegan Leather Shoulder Handbag",
    category: "Bags & Accessories",
    sku: 'BOU-WHBG-06',
    barcode: '6161100003064',
    cost_price: 1750.00,
    selling_price: 2600.00,
    stock_quantity: 12,
    unit: 'pcs',
    reorder_level: 3,
    is_active: 1,
    image_url: '/assets/img/demo/handbag.svg',
    supplier: 'Urban Leather & Accessories',
    price_source: 'Retail Mall Average Nairobi (Oct 2026)'
  },
  {
    id: 3007,
    business_type: 'boutique',
    name: "Men's Reversible Genuine Leather Dress Belt (Black/Brown)",
    category: "Bags & Accessories",
    sku: 'BOU-MBLT-07',
    barcode: '6161100003071',
    cost_price: 540.00,
    selling_price: 850.00,
    stock_quantity: 25,
    unit: 'pcs',
    reorder_level: 5,
    is_active: 1,
    image_url: '/assets/img/demo/belt.svg',
    supplier: 'Leather Craft Nairobi',
    price_source: 'Kenyan Men Accessories (Oct 2026)'
  },
  {
    id: 3008,
    business_type: 'boutique',
    name: "Unisex Classic Polarized Aviator Sunglasses UV400",
    category: "Bags & Accessories",
    sku: 'BOU-SGLS-08',
    barcode: '6161100003088',
    cost_price: 320.00,
    selling_price: 550.00,
    stock_quantity: 4, // Low stock indicator
    unit: 'pcs',
    reorder_level: 6,
    is_active: 1,
    image_url: '/assets/img/demo/sunglasses.svg',
    supplier: 'Optics Import Kenya',
    price_source: 'Retail Optical Accessories (Oct 2026)'
  },

  // ==========================================
  // 4. ELECTRONICS SHOPS
  // ==========================================
  {
    id: 4001,
    business_type: 'electronics',
    name: "Oraimo DuraLine 2 Fast-Charging 3A USB-C Cable (1m)",
    category: "Cables & Power",
    sku: 'ELE-ORM-USBC',
    barcode: '6161100004016',
    cost_price: 220.00,
    selling_price: 350.00,
    stock_quantity: 50,
    unit: 'pcs',
    reorder_level: 15,
    is_active: 1,
    image_url: '/assets/img/demo/cable.svg',
    supplier: 'Oraimo Official Kenya',
    price_source: 'Oraimo Kenya Store / Jumia Kenya (Oct 2026)'
  },
  {
    id: 4002,
    business_type: 'electronics',
    name: "Anker 20W PowerPort III Nano Fast Wall Charger",
    category: "Cables & Power",
    sku: 'ELE-ANK-20W',
    barcode: '6161100004023',
    cost_price: 1050.00,
    selling_price: 1450.00,
    stock_quantity: 22,
    unit: 'pcs',
    reorder_level: 6,
    is_active: 1,
    image_url: '/assets/img/demo/charger.svg',
    supplier: 'Anker Authorised Distributor',
    price_source: 'Kenyan Electronics Retailers (Oct 2026)'
  },
  {
    id: 4003,
    business_type: 'electronics',
    name: "JBL Tune 110 Pure Bass In-Ear Wired Earphones with Mic",
    category: "Audio & Sound",
    sku: 'ELE-JBL-T110',
    barcode: '6161100004030',
    cost_price: 850.00,
    selling_price: 1200.00,
    stock_quantity: 30,
    unit: 'pcs',
    reorder_level: 8,
    is_active: 1,
    image_url: '/assets/img/demo/earphones.svg',
    supplier: 'Harman / JBL East Africa',
    price_source: 'Jumia / Phoneplace Kenya (Oct 2026)'
  },
  {
    id: 4004,
    business_type: 'electronics',
    name: "Oraimo Toast 10 Byte 10,000mAh Dual Output Power Bank",
    category: "Cables & Power",
    sku: 'ELE-ORM-PB10K',
    barcode: '6161100004047',
    cost_price: 1280.00,
    selling_price: 1750.00,
    stock_quantity: 18,
    unit: 'pcs',
    reorder_level: 5,
    is_active: 1,
    image_url: '/assets/img/demo/powerbank.svg',
    supplier: 'Oraimo Official Kenya',
    price_source: 'Oraimo Kenya Online / Kilimall (Oct 2026)'
  },
  {
    id: 4005,
    business_type: 'electronics',
    name: "Logitech M170 Wireless Optical Mouse (Grey/Black)",
    category: "Computer Accessories",
    sku: 'ELE-LOG-M170',
    barcode: '6161100004054',
    cost_price: 920.00,
    selling_price: 1300.00,
    stock_quantity: 25,
    unit: 'pcs',
    reorder_level: 6,
    is_active: 1,
    image_url: '/assets/img/demo/mouse.svg',
    supplier: 'Redington East Africa Ltd',
    price_source: 'Nairobi Computer Shops (Oct 2026)'
  },
  {
    id: 4006,
    business_type: 'electronics',
    name: "Redragon K552 Kumara RGB Mechanical Gaming Keyboard",
    category: "Computer Accessories",
    sku: 'ELE-RED-K552',
    barcode: '6161100004061',
    cost_price: 3100.00,
    selling_price: 4200.00,
    stock_quantity: 8,
    unit: 'pcs',
    reorder_level: 3,
    is_active: 1,
    image_url: '/assets/img/demo/keyboard.svg',
    supplier: 'Gaming Hardware Kenya',
    price_source: 'Kenyan PC Retailers (Oct 2026)'
  },
  {
    id: 4007,
    business_type: 'electronics',
    name: "TP-Link TL-WR840N 300Mbps Wireless N Wi-Fi Router",
    category: "Networking & Smart",
    sku: 'ELE-TPL-WR840',
    barcode: '6161100004078',
    cost_price: 1480.00,
    selling_price: 1950.00,
    stock_quantity: 15,
    unit: 'pcs',
    reorder_level: 5,
    is_active: 1,
    image_url: '/assets/img/demo/router.svg',
    supplier: 'TP-Link East Africa',
    price_source: 'Aliscotech / Nairobi Networking (Oct 2026)'
  },
  {
    id: 4008,
    business_type: 'electronics',
    name: "Samsung Galaxy A05 64GB 4GB RAM Dual SIM 4G Smartphone",
    category: "Smartphones & Tablets",
    sku: 'ELE-SMG-A05',
    barcode: '6161100004085',
    cost_price: 11200.00,
    selling_price: 12800.00,
    stock_quantity: 6,
    unit: 'pcs',
    reorder_level: 2,
    is_active: 1,
    image_url: '/assets/img/demo/phone.svg',
    supplier: 'Samsung Brand Shop Kenya',
    price_source: 'Safaricom Shop / Phoneplace Kenya (Oct 2026)'
  },
  {
    id: 4009,
    business_type: 'electronics',
    name: "Ramtons 1.8 Litre Cordless Stainless Steel Electric Kettle",
    category: "Home Appliances",
    sku: 'ELE-RAM-KT18',
    barcode: '6161100004092',
    cost_price: 1650.00,
    selling_price: 2200.00,
    stock_quantity: 5, // Low stock indicator
    unit: 'pcs',
    reorder_level: 4,
    is_active: 1,
    image_url: '/assets/img/demo/kettle.svg',
    supplier: 'Ramtons Appliances Kenya',
    price_source: 'Ramtons Official / Carrefour Kenya (Oct 2026)'
  }
];

// Add gross margins dynamically
DEMO_PRODUCTS.forEach(p => {
  const profit = p.selling_price - p.cost_price;
  p.margin_pct = Math.round((profit / p.selling_price) * 1000) / 10;
});

// In-memory demo state for simulated transactions during demo sessions
let demoStockState = {};
DEMO_PRODUCTS.forEach(p => {
  demoStockState[p.id] = p.stock_quantity;
});

let demoSalesHistory = [
  {
    id: 9001,
    reference: 'DEMO-SALE-9001',
    customer_id: null,
    customer_name: 'Walk-in Customer',
    subtotal: 1250.00,
    discount: 0,
    tax: 0,
    total: 1250.00,
    payment_method: 'mpesa',
    payment_status: 'completed',
    cashier_id: 999999,
    created_at: new Date(Date.now() - 3600000 * 2).toISOString(),
    ticket_number: 'D-001',
    items: [
      { product_id: 1001, product_name: 'Menengai Cream Bar Soap 800g', quantity: 2, unit_price: 195.00, subtotal: 390.00 },
      { product_id: 1003, product_name: 'Rina Pure Vegetable Cooking Oil 2L', quantity: 1, unit_price: 570.00, subtotal: 570.00 },
      { product_id: 1008, product_name: 'Kasuku Exercise Book A4 200 Pages', quantity: 2, unit_price: 145.00, subtotal: 290.00 }
    ]
  },
  {
    id: 9002,
    reference: 'DEMO-SALE-9002',
    customer_id: null,
    customer_name: 'Walk-in Customer',
    subtotal: 1550.00,
    discount: 0,
    tax: 0,
    total: 1550.00,
    payment_method: 'cash',
    payment_status: 'completed',
    cashier_id: 999999,
    created_at: new Date(Date.now() - 3600000).toISOString(),
    ticket_number: 'D-002',
    items: [
      { product_id: 4001, product_name: 'Oraimo DuraLine 2 Fast-Charging USB-C Cable', quantity: 1, unit_price: 350.00, subtotal: 350.00 },
      { product_id: 4003, product_name: 'JBL Tune 110 Pure Bass Earphones', quantity: 1, unit_price: 1200.00, subtotal: 1200.00 }
    ]
  }
];

// Helper to filter demo products
function getDemoProducts({ q = '', category = '', businessType = '', barcode = '' } = {}) {
  let list = DEMO_PRODUCTS.map(p => ({
    ...p,
    stock_quantity: demoStockState[p.id] !== undefined ? demoStockState[p.id] : p.stock_quantity
  }));

  if (barcode) {
    const cleanBarcode = String(barcode).trim();
    return list.filter(p => p.barcode === cleanBarcode || p.sku.toLowerCase() === cleanBarcode.toLowerCase());
  }

  if (businessType && businessType !== 'all') {
    list = list.filter(p => p.business_type === businessType);
  }

  if (category && category !== 'All Categories' && category !== 'All Records') {
    list = list.filter(p => p.category.toLowerCase() === category.toLowerCase());
  }

  if (q) {
    const cleanQ = q.toLowerCase();
    list = list.filter(p =>
      p.name.toLowerCase().includes(cleanQ) ||
      p.sku.toLowerCase().includes(cleanQ) ||
      p.barcode.includes(cleanQ) ||
      p.category.toLowerCase().includes(cleanQ)
    );
  }

  return list;
}

// Demo Dashboard KPIs
function getDemoDashboardMetrics() {
  const totalSalesToday = demoSalesHistory.reduce((acc, s) => acc + s.total, 0);
  const products = DEMO_PRODUCTS.map(p => ({
    ...p,
    stock_quantity: demoStockState[p.id] !== undefined ? demoStockState[p.id] : p.stock_quantity
  }));
  const lowStockCount = products.filter(p => p.stock_quantity <= p.reorder_level).length;

  return {
    success: true,
    data: {
      salesToday: totalSalesToday,
      transactionsToday: demoSalesHistory.length,
      lowStockCount: lowStockCount,
      totalProducts: products.length,
      expensesToday: 0,
      recentSales: demoSalesHistory.slice(0, 5)
    },
    sales_today: totalSalesToday,
    transactions_today: demoSalesHistory.length,
    low_stock_count: lowStockCount,
    total_products: products.length,
    recent_sales: demoSalesHistory.slice(0, 5)
  };
}

// Demo Simulated Checkout
function handleDemoCheckout(body) {
  const items = Array.isArray(body.items) ? body.items : [];
  if (items.length === 0) {
    return { success: false, statusCode: 422, message: 'Cart items cannot be empty.' };
  }

  let subtotal = 0;
  const processedItems = [];

  for (const item of items) {
    const prod = DEMO_PRODUCTS.find(p => p.id === Number(item.id || item.product_id));
    const qty = Number(item.quantity || 1);
    const unitPrice = prod ? prod.selling_price : Number(item.unit_price || 0);
    const lineTotal = Math.round(qty * unitPrice * 100) / 100;
    subtotal += lineTotal;

    if (prod) {
      demoStockState[prod.id] = Math.max(0, (demoStockState[prod.id] || prod.stock_quantity) - qty);
    }

    processedItems.push({
      product_id: prod ? prod.id : 0,
      product_name: prod ? prod.name : (item.name || 'Demo Item'),
      quantity: qty,
      unit_price: unitPrice,
      subtotal: lineTotal
    });
  }

  const discount = Number(body.discount || 0);
  const total = Math.max(0, subtotal - discount);
  const newId = 9000 + demoSalesHistory.length + 1;
  const ticketNumber = 'D-' + String(newId).slice(-3);
  const reference = 'DEMO-SALE-' + newId;

  const demoSale = {
    id: newId,
    reference,
    ticket_number: ticketNumber,
    customer_id: null,
    customer_name: body.customer_name || 'Walk-in Customer (Demo)',
    subtotal,
    discount,
    tax: 0,
    total,
    payment_method: body.payment_method || 'cash',
    payment_status: 'completed',
    cashier_id: 999999,
    created_at: new Date().toISOString(),
    is_demo: true,
    items: processedItems
  };

  demoSalesHistory.unshift(demoSale);

  return {
    success: true,
    message: 'Demo sale processed successfully (SIMULATED).',
    sale_id: newId,
    sale: demoSale,
    is_demo: true
  };
}

// Demo Simulated Receipt
function getDemoReceipt(saleId) {
  const queryStr = String(saleId || '').trim();
  const queryNum = Number(queryStr);
  const isNum = !isNaN(queryNum) && queryNum > 0;

  const sale = demoSalesHistory.find(s => {
    if (isNum && s.id === queryNum) return true;
    if (s.ticket_number === queryStr || s.reference === queryStr) return true;
    return false;
  }) || demoSalesHistory[0];

  const business = {
    name: 'BizzFlow POS Demo Store',
    branch: 'Kenyan Retail Interactive Demo',
    address: 'Tom Mboya Street, Nairobi',
    phone: '+254712052104',
    email: 'info@bizzflowpos.com',
    kra_pin: 'P051234567Z',
    logo_url: '',
    footer_message: 'DEMO SIMULATION — Goods once sold are not returnable.'
  };

  const saleObj = {
    id: Number(sale.id),
    reference: String(sale.reference),
    ticket_number: sale.ticket_number || sale.reference,
    created_at: String(sale.created_at),
    cashier_name: 'BizzFlow Demo Cashier',
    customer_name: sale.customer_name || 'Walk-in Customer (Demo)',
    payment_method: String(sale.payment_method || 'cash'),
    payment_status: String(sale.payment_status || 'completed'),
    subtotal: Number(sale.subtotal || sale.total || 0),
    discount: Number(sale.discount || 0),
    tax: Number(sale.tax || 0),
    total: Number(sale.total || 0),
    mpesa_receipt: sale.payment_method === 'mpesa' ? 'QKX79DEMO8' : null,
    mpesa_phone: sale.payment_method === 'mpesa' ? '254712052104' : null,
    mpesa_date: sale.created_at
  };

  const itemsList = (sale.items || []).map((it, idx) => ({
    id: Number(it.product_id || idx + 1),
    name: String(it.product_name || it.name || 'Demo Retail Item'),
    sku: String(it.sku || `SKU-${it.product_id || idx + 1}`),
    unit: String(it.unit || 'pcs'),
    quantity: Number(it.quantity || 1),
    unit_price: Number(it.unit_price || 0),
    line_total: Number(it.subtotal !== undefined ? it.subtotal : ((it.quantity || 1) * (it.unit_price || 0)))
  }));

  return {
    success: true,
    is_demo: true,
    business,
    sale: saleObj,
    items: itemsList,
    receipt: {
      sale_id: saleObj.id,
      reference: saleObj.reference,
      ticket_number: saleObj.ticket_number,
      created_at: saleObj.created_at,
      payment_method: saleObj.payment_method,
      cashier_name: saleObj.cashier_name,
      customer_name: saleObj.customer_name,
      subtotal: saleObj.subtotal,
      discount: saleObj.discount,
      total: saleObj.total,
      items: itemsList,
      store: {
        name: business.name,
        branch: business.branch,
        phone: business.phone,
        footer: business.footer_message
      }
    }
  };
}

module.exports = {
  DEMO_PRODUCTS,
  getDemoProducts,
  getDemoDashboardMetrics,
  handleDemoCheckout,
  getDemoReceipt,
  demoSalesHistory
};
