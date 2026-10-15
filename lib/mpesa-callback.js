require('dotenv').config();
const { getSupabaseClient, jsonResponse } = require('./db');
const { parsePayheroCallback } = require('./payhero');
const { finalizePaidSale, markSaleFailed } = require('./sale-finalizer');

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return jsonResponse(200, { ResultCode: 0, ResultDesc: 'OK', success: true });
  }

  let payload = {};
  try {
    payload = JSON.parse(event.body || '{}');
  } catch (e) {
    return jsonResponse(400, { ResultCode: 1, ResultDesc: 'Invalid JSON callback payload', success: false });
  }

  // Log incoming callback payload completely
  console.log('[M-PESA Callback] Received incoming payload:', JSON.stringify(payload, null, 2));

  // Determine provider format (PayHero or Daraja)
  const payheroData = parsePayheroCallback(payload);

  let merchantRequestId = '';
  let checkoutRequestId = '';
  let externalReference = '';
  let resultCode = -1;
  let resultDescription = 'No description';
  let receipt = null;
  let phone = null;
  let amount = null;
  let transactionDate = null;
  let status = 'failed';

  if (payheroData) {
    status = payheroData.status;
    merchantRequestId = payheroData.reference;
    checkoutRequestId = payheroData.reference;
    externalReference = payheroData.external_reference;
    resultCode = payheroData.result_code;
    resultDescription = payheroData.result_description;
    receipt = payheroData.receipt_number;
    amount = payheroData.amount;
    phone = payheroData.phone;
    transactionDate = payheroData.transaction_date;
  } else if (payload.Body?.stkCallback) {
    const callback = payload.Body.stkCallback;
    merchantRequestId = String(callback.MerchantRequestID || '');
    checkoutRequestId = String(callback.CheckoutRequestID || '');
    resultCode = Number(callback.ResultCode ?? -1);
    resultDescription = String(callback.ResultDesc || 'No result description');
    const metadataItems = callback.CallbackMetadata?.Item || [];

    const metadata = {};
    if (Array.isArray(metadataItems)) {
      metadataItems.forEach((item) => {
        if (item && item.Name) {
          metadata[String(item.Name)] = item.Value ?? null;
        }
      });
    }

    receipt = metadata.MpesaReceiptNumber ? String(metadata.MpesaReceiptNumber) : null;
    phone = metadata.PhoneNumber ? String(metadata.PhoneNumber) : null;
    amount = metadata.Amount ? Number(metadata.Amount) : null;
    transactionDate = metadata.TransactionDate ? String(metadata.TransactionDate) : null;

    if (transactionDate && /^\d{14}$/.test(transactionDate)) {
      transactionDate = `${transactionDate.slice(0, 4)}-${transactionDate.slice(4, 6)}-${transactionDate.slice(6, 8)} ${transactionDate.slice(8, 10)}:${transactionDate.slice(10, 12)}:${transactionDate.slice(12, 14)}`;
    }

    if (resultCode === 0) {
      status = 'success';
    } else if (resultCode === 1032) {
      status = 'cancelled';
    } else if (resultCode === 1037 || resultCode === 1025) {
      status = 'timeout';
    } else {
      status = 'failed';
    }
  } else {
    return jsonResponse(400, { ResultCode: 1, ResultDesc: 'Unrecognized callback schema', success: false });
  }

  const client = getSupabaseClient();

  try {
    // 1. Resolve saleId from externalReference if available
    let matchedSaleId = 0;
    if (externalReference) {
      if (externalReference.startsWith('SALE-')) {
        matchedSaleId = Number(externalReference.replace('SALE-', ''));
      } else {
        const { data: matchedSales } = await client
          .from('sales')
          .select('id')
          .eq('reference', externalReference)
          .limit(1);
        if (matchedSales && matchedSales.length > 0) {
          matchedSaleId = matchedSales[0].id;
        }
      }
    }

    // 2. Locate existing transaction attempt in mpesa_transactions
    let query = client.from('mpesa_transactions').select('*');
    if (checkoutRequestId && merchantRequestId) {
      query = query.or(`checkout_request_id.eq.${checkoutRequestId},merchant_request_id.eq.${merchantRequestId}`);
    } else if (checkoutRequestId) {
      query = query.eq('checkout_request_id', checkoutRequestId);
    } else if (merchantRequestId) {
      query = query.eq('merchant_request_id', merchantRequestId);
    }

    let { data: existingTx, error: txError } = await query.order('id', { ascending: false }).limit(1);

    let transaction = existingTx && existingTx.length > 0 ? existingTx[0] : null;

    // Fallback: If not found by IDs, look up by saleId
    if (!transaction && matchedSaleId > 0) {
      const { data: txBySale } = await client
        .from('mpesa_transactions')
        .select('*')
        .eq('sale_id', matchedSaleId)
        .order('id', { ascending: false })
        .limit(1);
      if (txBySale && txBySale.length > 0) {
        transaction = txBySale[0];
      }
    }

    const effectiveSaleId = Number((transaction && transaction.sale_id) || matchedSaleId);

    // If still no transaction record found, insert a record for audit trail
    if (!transaction) {
      const { error: insertError } = await client
        .from('mpesa_transactions')
        .insert({
          sale_id: effectiveSaleId > 0 ? effectiveSaleId : null,
          merchant_request_id: merchantRequestId || null,
          checkout_request_id: checkoutRequestId || null,
          receipt_number: receipt,
          phone_number: phone,
          amount: amount || 0,
          status,
          result_code: resultCode,
          result_description: resultDescription,
          transaction_date: transactionDate,
          raw_callback: payload
        });

      if (insertError) {
        console.error('[M-PESA Callback] Error inserting new transaction record:', insertError.message);
      }

      // Finalize or fail the sale if matched
      if (effectiveSaleId > 0) {
        if (status === 'success') {
          console.log(`[M-PESA Callback] Finalizing paid sale ID ${effectiveSaleId} (matched by external_reference: ${externalReference})`);
          await finalizePaidSale(client, effectiveSaleId);
        } else {
          console.log(`[M-PESA Callback] Marking sale ID ${effectiveSaleId} as failed (status: ${status})`);
          await markSaleFailed(client, effectiveSaleId);
        }
      }

      return jsonResponse(200, {
        ResultCode: 0,
        ResultDesc: 'Callback stored and sale updated',
        success: true
      });
    }

    // 3. Idempotency Check: Prevent duplicate processing if already successful
    const alreadySuccessful = (transaction.status === 'success');
    if (alreadySuccessful) {
      return jsonResponse(200, {
        ResultCode: 0,
        ResultDesc: 'Transaction already completed (duplicate callback acknowledged)',
        success: true
      });
    }

    // 3. Update mpesa_transactions record
    const { error: updateError } = await client
      .from('mpesa_transactions')
      .update({
        merchant_request_id: merchantRequestId || transaction.merchant_request_id,
        receipt_number: receipt || transaction.receipt_number,
        phone_number: phone || transaction.phone_number,
        amount: amount || transaction.amount,
        status,
        result_code: resultCode,
        result_description: resultDescription,
        transaction_date: transactionDate || transaction.transaction_date,
        raw_callback: payload
      })
      .eq('id', transaction.id);

    if (updateError) {
      throw new Error(updateError.message);
    }

    // 4. If payment succeeded, finalize the sale and deduct inventory safely
    if (status === 'success') {
      const saleId = Number(transaction.sale_id);
      if (saleId > 0) {
        await finalizePaidSale(client, saleId);
      }
    } else if (status !== 'success' && transaction.sale_id) {
      await markSaleFailed(client, transaction.sale_id);
    }

    return jsonResponse(200, {
      ResultCode: 0,
      ResultDesc: 'Callback processed successfully',
      success: true
    });
  } catch (error) {
    return jsonResponse(200, {
      ResultCode: 1,
      ResultDesc: error.message || 'Callback error',
      success: false
    });
  }
};
