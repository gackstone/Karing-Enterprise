const { getSupabaseClient, jsonResponse } = require('./db');
const { verifyTokenFromHeader } = require('./auth');

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return jsonResponse(200, { success: true });
  }

  const path = String(event.path || '').split('?')[0];
  const params = event.queryStringParameters || {};
  const headers = event.headers || {};
  const matchedPath = String(headers['x-matched-path'] || headers['x-invoke-path'] || '').toLowerCase();

  // Delegate Reports generation
  if (params.route === 'reports' || params.action === 'report' || path.includes('/reports') || matchedPath.includes('/reports')) {
    const reports = require('./reports');
    return reports.handler(event);
  }

  const user = verifyTokenFromHeader(event.headers);
  if (!user) {
    return jsonResponse(401, { success: false, message: 'Unauthorized session.' });
  }

  // Intercept Demo Session
  if (user.is_demo) {
    const { getDemoDashboardMetrics } = require('./demo');
    return jsonResponse(200, getDemoDashboardMetrics());
  }

  if (!['super_admin', 'admin'].includes(user.role)) {
    return jsonResponse(403, { success: false, message: 'Permission denied.' });
  }

  const client = getSupabaseClient();

  try {
    const today = new Date().toISOString().split('T')[0];

    const { data: salesData, error: salesError } = await client
      .from('sales')
      .select('total')
      .gte('created_at', `${today}T00:00:00`)
      .lte('created_at', `${today}T23:59:59`);

    if (salesError) {
      throw new Error(salesError.message);
    }

    const salesToday = (salesData || []).reduce((sum, sale) => sum + Number(sale.total), 0);
    const transactionsToday = (salesData || []).length;

    const { data: productsData, error: productsError } = await client
      .from('products')
      .select('stock_quantity, reorder_level')
      .is('deleted_at', null)
      .eq('is_active', true);

    if (productsError) {
      throw new Error(productsError.message);
    }

    const lowStockCount = (productsData || []).filter(
      p => Number(p.stock_quantity) <= Number(p.reorder_level ?? 5)
    ).length;

    const { data: expensesData, error: expensesError } = await client
      .from('expenses')
      .select('amount')
      .is('deleted_at', null)
      .eq('expense_date', today);

    if (expensesError) {
      throw new Error(expensesError.message);
    }

    const expensesToday = (expensesData || []).reduce((sum, exp) => sum + Number(exp.amount), 0);

    const { data: recentSalesData } = await client
      .from('sales')
      .select('id, reference, ticket_number, total, payment_method, payment_status, created_at, customer_name')
      .order('created_at', { ascending: false })
      .limit(5);

    return jsonResponse(200, {
      success: true,
      data: {
        salesToday,
        transactionsToday,
        lowStockCount: lowStockCount || 0,
        expensesToday,
        recentSales: recentSalesData || []
      }
    });
  } catch (error) {
    return jsonResponse(500, { success: false, message: error.message || 'Error fetching dashboard metrics.' });
  }
};
