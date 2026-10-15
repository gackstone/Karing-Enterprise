/**
 * Shared helper to finalize a paid sale and deduct inventory stock.
 * Guaranteed idempotent: if sale.payment_status is already 'paid', no double deduction occurs.
 */
async function finalizePaidSale(client, saleId) {
  const numericSaleId = Number(saleId);
  if (!numericSaleId || numericSaleId <= 0) return { alreadyPaid: false, finalized: false };

  // Lock or check current payment status
  const { data: sales, error: saleError } = await client
    .from('sales')
    .select('id, payment_status')
    .eq('id', numericSaleId)
    .limit(1);

  if (saleError) {
    throw new Error(`Failed to fetch sale ${numericSaleId}: ${saleError.message}`);
  }

  const sale = sales && sales.length > 0 ? sales[0] : null;
  if (!sale) {
    throw new Error(`Sale ${numericSaleId} not found.`);
  }

  if (sale.payment_status === 'paid') {
    return { alreadyPaid: true, finalized: false };
  }

  // Deduct stock for each line item
  const { data: items, error: itemsError } = await client
    .from('sale_items')
    .select('product_id, quantity')
    .eq('sale_id', numericSaleId);

  if (!itemsError && Array.isArray(items)) {
    for (const item of items) {
      try {
        const { data: products } = await client
          .from('products')
          .select('stock_quantity')
          .eq('id', item.product_id)
          .limit(1);

        const prod = products && products.length > 0 ? products[0] : null;
        if (prod) {
          const currentStock = Number(prod.stock_quantity || 0);
          const deduction = Number(item.quantity || 1);
          const newStock = Math.max(0, Number((currentStock - deduction).toFixed(4)));

          await client
            .from('products')
            .update({ stock_quantity: newStock })
            .eq('id', item.product_id);
        }
      } catch (stockErr) {
        console.error(`[SaleFinalizer] Non-blocking stock deduction error for product ${item.product_id}:`, stockErr.message);
      }
    }
  }

  // Mark sale as paid
  await client
    .from('sales')
    .update({ payment_status: 'paid' })
    .eq('id', numericSaleId);

  return { alreadyPaid: false, finalized: true };
}

/**
 * Marks a sale as failed if it hasn't already been marked as paid.
 */
async function markSaleFailed(client, saleId) {
  const numericSaleId = Number(saleId);
  if (!numericSaleId || numericSaleId <= 0) return;

  await client
    .from('sales')
    .update({ payment_status: 'failed' })
    .eq('id', numericSaleId)
    .neq('payment_status', 'paid');
}

module.exports = {
  finalizePaidSale,
  markSaleFailed
};
