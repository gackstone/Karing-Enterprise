// Isolated In-Memory & Persistent Sample Dataset for BizzFlow POS Interactive Demo
// Guarantees 100% zero reads and zero writes to real production tables

const DEMO_PRODUCTS = [
  // ==========================================
  // 1. RETAIL SHOPS (General Household & Merchandise)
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
    image_url: '/assets/img/demo/soap.svg',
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
    image_url: '/assets/img/demo/omo.svg',
    supplier: 'Unilever Kenya Ltd',
    price_source: 'Quickmart / Carrefour Kenya (Oct 2026)'
  },
  {
    id: 1003,
    business_type: 'retail',
    name: 'Rina Pure Vegetable Cooking Oil 2L',
    category: 'Pantry & Cooking',
    sku: 'RET-RINA-2L',
    barcode: '6161100001039',
    cost_price: 475.00,
    selling_price: 570.00,
    stock_quantity: 35,
    unit: 'bottle',
    reorder_level: 10,
    is_active: 1,
    image_url: '/assets/img/demo/oil.svg',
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
    image_url: '/assets/img/demo/flour.svg',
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
    image_url: '/assets/img/demo/sugar.svg',
    supplier: 'Mumias Sugar Company',
    price_source: 'Supermarket Retail Average (Oct 2026)'
  },
  {
    id: 1006,
    business_type: 'retail',
    name: 'Fay White Facial Tissues 2-Ply 4-Pack',
    category: 'Household & Cleaning',
    sku: 'RET-FAY-TIS4',
    barcode: '6161100001060',
    cost_price: 185.00,
    selling_price: 240.00,
    stock_quantity: 22,
    unit: 'packet',
    reorder_level: 6,
    is_active: 1,
    image_url: '/assets/img/demo/tissue.svg',
    supplier: 'Chandaria Industries Ltd',
    price_source: 'Naivas / Quickmart Retail Price (Oct 2026)'
  },
  {
    id: 1007,
    business_type: 'retail',
    name: 'Eveready Super Heavy Duty AA Batteries 4-Pack',
    category: 'Hardware & Electrical',
    sku: 'RET-EVR-AA4',
    barcode: '6161100001077',
    cost_price: 135.00,
    selling_price: 180.00,
    stock_quantity: 30,
    unit: 'packet',
    reorder_level: 10,
    is_active: 1,
    image_url: '/assets/img/demo/battery.svg',
    supplier: 'Eveready East Africa',
    price_source: 'Kenyan Hardware & Retail Benchmark (Oct 2026)'
  },
  {
    id: 1008,
    business_type: 'retail',
    name: 'Kasuku Exercise Book A4 200 Pages Single Line',
    category: 'Stationery & Office',
    sku: 'RET-KSK-A4200',
    barcode: '6161100001084',
    cost_price: 95.00,
    selling_price: 130.00,
    stock_quantity: 55,
    unit: 'pcs',
    reorder_level: 15,
    is_active: 1,
    image_url: '/assets/img/demo/notebook.svg',
    supplier: 'Kartasi Industries Ltd',
    price_source: 'Bookshop Average Nairobi (Oct 2026)'
  },
  {
    id: 1009,
    business_type: 'retail',
    name: 'Sunlight Lemon Dishwashing Liquid 750ml',
    category: 'Household & Cleaning',
    sku: 'RET-SUN-750ML',
    barcode: '6161100001091',
    cost_price: 175.00,
    selling_price: 225.00,
    stock_quantity: 4, // Intentionally low stock for alert demo
    unit: 'bottle',
    reorder_level: 8,
    is_active: 1,
    image_url: '/assets/img/demo/dishwash.svg',
    supplier: 'Unilever Kenya Ltd',
    price_source: 'Carrefour Kenya Online (Oct 2026)'
  },

  // ==========================================
  // 2. MINI-MARKETS & CONVENIENCE STORES
  // ==========================================
  {
    id: 2001,
    business_type: 'minimarket',
    name: 'Keringet Natural Mineral Water 500ml',
    category: 'Beverages & Drinks',
    sku: 'MIN-KRG-500ML',
    barcode: '6161100002012',
    cost_price: 35.00,
    selling_price: 50.00,
    stock_quantity: 80,
    unit: 'bottle',
    reorder_level: 24,
    is_active: 1,
    image_url: '/assets/img/demo/water.svg',
    supplier: 'Crown Beverages Ltd',
    price_source: 'Retail Convenience Benchmark (Oct 2026)'
  },
  {
    id: 2002,
    business_type: 'minimarket',
    name: 'Coca-Cola Original Taste 500ml PET',
    category: 'Beverages & Drinks',
    sku: 'MIN-COKE-500ML',
    barcode: '6161100002029',
    cost_price: 52.00,
    selling_price: 70.00,
    stock_quantity: 72,
    unit: 'bottle',
    reorder_level: 24,
    is_active: 1,
    image_url: '/assets/img/demo/soda.svg',
    supplier: 'Coca-Cola Beverages Africa',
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
    image_url: '/assets/img/demo/bread.svg',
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
    image_url: '/assets/img/demo/milk.svg',
    supplier: 'Brookside Dairy Ltd',
    price_source: 'Kenya Dairy Board Market Price (Oct 2026)'
  },
  {
    id: 2005,
    business_type: 'minimarket',
    name: 'Daawat Long Grain Aromatic Basmati Rice 2kg',
    category: 'Pantry & Grains',
    sku: 'MIN-DWT-2KG',
    barcode: '6161100002050',
    cost_price: 395.00,
    selling_price: 490.00,
    stock_quantity: 24,
    unit: 'packet',
    reorder_level: 8,
    is_active: 1,
    image_url: '/assets/img/demo/rice.svg',
    supplier: 'Capwell Industries Ltd',
    price_source: 'Naivas / Carrefour Kenya (Oct 2026)'
  },
  {
    id: 2006,
    business_type: 'minimarket',
    name: 'Golden Fry Vegetable Cooking Oil 1 Litre',
    category: 'Pantry & Cooking',
    sku: 'MIN-GFRY-1L',
    barcode: '6161100002067',
    cost_price: 255.00,
    selling_price: 310.00,
    stock_quantity: 18,
    unit: 'bottle',
    reorder_level: 6,
    is_active: 1,
    image_url: '/assets/img/demo/goldenfry.svg',
    supplier: 'Bidco Africa Ltd',
    price_source: 'Quickmart Retail Price (Oct 2026)'
  },
  {
    id: 2007,
    business_type: 'minimarket',
    name: 'Manji Pure Digestive Biscuits 400g',
    category: 'Snacks & Confectionery',
    sku: 'MIN-MNJ-400G',
    barcode: '6161100002074',
    cost_price: 150.00,
    selling_price: 195.00,
    stock_quantity: 20,
    unit: 'packet',
    reorder_level: 8,
    is_active: 1,
    image_url: '/assets/img/demo/biscuits.svg',
    supplier: 'Bake Overseas Kenya',
    price_source: 'Carrefour Kenya (Oct 2026)'
  },
  {
    id: 2008,
    business_type: 'minimarket',
    name: 'Weetabix Whole Grain Cereal 450g',
    category: 'Bakery & Breakfast',
    sku: 'MIN-WTB-450G',
    barcode: '6161100002081',
    cost_price: 270.00,
    selling_price: 340.00,
    stock_quantity: 15,
    unit: 'box',
    reorder_level: 5,
    is_active: 1,
    image_url: '/assets/img/demo/weetabix.svg',
    supplier: 'Weetabix East Africa Ltd',
    price_source: 'Supermarket Benchmark (Oct 2026)'
  },
  {
    id: 2009,
    business_type: 'minimarket',
    name: 'Tropical Heat Chilli Lemon Crisps 100g',
    category: 'Snacks & Confectionery',
    sku: 'MIN-TPH-100G',
    barcode: '6161100002098',
    cost_price: 85.00,
    selling_price: 110.00,
    stock_quantity: 5, // Low stock indicator
    unit: 'packet',
    reorder_level: 10,
    is_active: 1,
    image_url: '/assets/img/demo/crisps.svg',
    supplier: 'Deepa Industries Ltd',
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
  const sale = demoSalesHistory.find(s => s.id === Number(saleId)) || demoSalesHistory[0];

  return {
    success: true,
    is_demo: true,
    receipt: {
      sale_id: sale.id,
      reference: sale.reference,
      ticket_number: sale.ticket_number,
      created_at: sale.created_at,
      payment_method: sale.payment_method,
      cashier_name: 'BizzFlow Demo Cashier',
      customer_name: sale.customer_name,
      subtotal: sale.subtotal,
      discount: sale.discount,
      total: sale.total,
      items: sale.items,
      store: {
        name: 'BizzFlow POS Demo Store',
        branch: 'Kenyan Retail Interactive Demo',
        phone: '+254712052104',
        footer: 'DEMO SIMULATION — No real financial transaction occurred.'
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
