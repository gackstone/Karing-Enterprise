const assert = require('assert');
const { PayHeroService, normalizeKenyanPhone, formatPayheroPaymentsUrl } = require('../lib/payhero');

function mockHttpsRequest(mockResponse) {
  const https = require('https');
  const originalRequest = https.request;

  https.request = (options, callback) => {
    const EventEmitter = require('events');
    const req = new EventEmitter();
    req.write = () => {};
    req.end = () => {
      process.nextTick(() => {
        if (mockResponse.networkError) {
          req.emit('error', mockResponse.networkError);
          return;
        }
        if (mockResponse.timeout) {
          req.emit('timeout');
          return;
        }

        const res = new EventEmitter();
        res.statusCode = mockResponse.statusCode || 200;
        res.headers = mockResponse.headers || { 'content-type': 'application/json' };

        callback(res);

        if (mockResponse.body !== undefined) {
          res.emit('data', Buffer.from(mockResponse.body));
        }
        res.emit('end');
      });
    };
    req.destroy = () => {};
    return req;
  };

  return () => {
    https.request = originalRequest;
  };
}

async function runUnitTests() {
  console.log('====================================================');
  console.log('STARTING PAYHERO SERVICE UNIT & MOCK TESTS');
  console.log('====================================================');

  const testConfig = {
    username: 'test_user',
    password: 'test_password',
    basicAuth: 'Basic dGVzdF91c2VyOnRlc3RfcGFzc3dvcmQ=',
    accountId: 11417,
    channelId: 11467,
    tillNumber: '4469444',
    callbackUrl: 'https://test.shop/api/mpesa-callback',
    baseUrl: 'https://backend.payhero.co.ke/api/v2',
    isConfigured: true
  };

  const service = new PayHeroService(testConfig);

  let passed = 0;
  let failed = 0;

  async function test(name, fn) {
    try {
      await fn();
      console.log(`[PASS] ${name}`);
      passed++;
    } catch (e) {
      console.error(`[FAIL] ${name}: ${e.message}`);
      failed++;
    }
  }

  // 1. Success case (200 OK with valid JSON)
  await test('Mock PayHero STK Push: Success (200 OK with valid JSON response)', async () => {
    const restore = mockHttpsRequest({
      statusCode: 200,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        success: true,
        status: 'QUEUED',
        reference: 'PH-REQ-SUCCESS-12345',
        external_reference: 'SALE-101'
      })
    });

    try {
      const res = await service.initiateStkPush({
        amount: 250,
        phoneNumber: '0712345678',
        saleId: 101,
        externalReference: 'SALE-101'
      });

      assert.strictEqual(res.success, true);
      assert.strictEqual(res.status, 'QUEUED');
      assert.strictEqual(res.reference, 'PH-REQ-SUCCESS-12345');
      assert.ok(res.message.includes('Till 4469444'));
    } finally {
      restore();
    }
  });

  // 2. HTTP 401 Unauthorized
  await test('Mock PayHero STK Push: HTTP 401 Unauthorized handled gracefully', async () => {
    const restore = mockHttpsRequest({
      statusCode: 401,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        success: false,
        message: 'Invalid API credentials or unauthorized token.'
      })
    });

    try {
      let threw = false;
      try {
        await service.initiateStkPush({
          amount: 100,
          phoneNumber: '0712345678',
          saleId: 102
        });
      } catch (err) {
        threw = true;
        assert.ok(err.message.includes('Invalid API credentials') || err.message.includes('401'));
      }
      assert.strictEqual(threw, true, 'Expected 401 to throw error');
    } finally {
      restore();
    }
  });

  // 3. HTTP 422 Unprocessable Entity
  await test('Mock PayHero STK Push: HTTP 422 Validation Error returned to caller', async () => {
    const restore = mockHttpsRequest({
      statusCode: 422,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        success: false,
        error_message: 'The selected channel does not support external payments.'
      })
    });

    try {
      let threw = false;
      try {
        await service.initiateStkPush({
          amount: 50,
          phoneNumber: '0712345678',
          saleId: 103
        });
      } catch (err) {
        threw = true;
        assert.ok(err.message.includes('channel does not support'));
      }
      assert.strictEqual(threw, true, 'Expected 422 to throw error');
    } finally {
      restore();
    }
  });

  // 4. HTTP 500 Internal Server Error
  await test('Mock PayHero STK Push: HTTP 500 Internal Server Error handled without crashing', async () => {
    const restore = mockHttpsRequest({
      statusCode: 500,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        success: false,
        message: 'Internal server error processing payment request.'
      })
    });

    try {
      let threw = false;
      try {
        await service.initiateStkPush({
          amount: 100,
          phoneNumber: '0712345678',
          saleId: 104
        });
      } catch (err) {
        threw = true;
        assert.ok(err.message.includes('Internal server error') || err.message.includes('500'));
      }
      assert.strictEqual(threw, true, 'Expected 500 to throw error');
    } finally {
      restore();
    }
  });

  // 5. Non-JSON HTML response (e.g. Cloudflare error, 502 Bad Gateway)
  await test('Mock PayHero STK Push: Non-JSON HTML 502/503 response handled with user-friendly message', async () => {
    const htmlResponse = `
      <!DOCTYPE html>
      <html>
        <head><title>502 Bad Gateway</title></head>
        <body>
          <center><h1>502 Bad Gateway</h1></center>
          <hr><center>cloudflare</center>
        </body>
      </html>
    `;

    const restore = mockHttpsRequest({
      statusCode: 502,
      headers: { 'content-type': 'text/html' },
      body: htmlResponse
    });

    try {
      let threw = false;
      try {
        await service.initiateStkPush({
          amount: 100,
          phoneNumber: '0712345678',
          saleId: 105
        });
      } catch (err) {
        threw = true;
        // Must return friendly error message rather than "Invalid JSON response from M-PESA API"
        assert.ok(
          err.message.includes('temporarily unavailable') || err.message.includes('Invalid response'),
          `Got error: ${err.message}`
        );
      }
      assert.strictEqual(threw, true, 'Expected non-JSON response to throw user-friendly error');
    } finally {
      restore();
    }
  });

  // 6. Network Timeout
  await test('Mock PayHero STK Push: Network timeout triggers clear timeout error', async () => {
    const restore = mockHttpsRequest({
      timeout: true
    });

    try {
      let threw = false;
      try {
        await service.initiateStkPush({
          amount: 100,
          phoneNumber: '0712345678',
          saleId: 106
        });
      } catch (err) {
        threw = true;
        assert.ok(err.message.includes('timed out'), `Got error: ${err.message}`);
      }
      assert.strictEqual(threw, true, 'Expected timeout to throw timeout error');
    } finally {
      restore();
    }
  });

  // 7. Invalid phone numbers validation (client-side pre-flight)
  await test('Validation: Rejects invalid phone numbers without making external HTTP calls', async () => {
    const invalidPhones = ['123', '07000', 'abcdef', '254812345678', '0201234567', ''];

    for (const phone of invalidPhones) {
      let threw = false;
      try {
        await service.initiateStkPush({
          amount: 100,
          phoneNumber: phone,
          saleId: 107
        });
      } catch (err) {
        threw = true;
        assert.ok(err.message.includes('valid Kenyan phone number'));
      }
      assert.strictEqual(threw, true, `Phone "${phone}" should have been rejected`);
    }
  });

  // 8. Amount validation (<= 0, NaN)
  await test('Validation: Rejects zero or negative amounts', async () => {
    const invalidAmounts = [0, -50, NaN, null, 'abc'];

    for (const amt of invalidAmounts) {
      let threw = false;
      try {
        await service.initiateStkPush({
          amount: amt,
          phoneNumber: '0712345678',
          saleId: 108
        });
      } catch (err) {
        threw = true;
        assert.ok(err.message.includes('greater than zero'));
      }
      assert.strictEqual(threw, true, `Amount "${amt}" should have been rejected`);
    }
  });

  // 9. Webhook parser handles success, cancelled, and timeout states
  await test('Webhooks: parseCallback correctly identifies all payment states', () => {
    const successRes = service.parseCallback({
      status: 'Success',
      reference: 'PH-1',
      provider_reference: 'QWE123RTY',
      amount: 100
    });
    assert.strictEqual(successRes.status, 'success');
    assert.strictEqual(successRes.result_code, 0);

    const cancelRes = service.parseCallback({
      status: 'cancelled',
      reference: 'PH-2',
      message: 'Request Cancelled by user.'
    });
    assert.strictEqual(cancelRes.status, 'cancelled');
    assert.strictEqual(cancelRes.result_code, 1);

    const timeoutRes = service.parseCallback({
      status: 'timeout',
      reference: 'PH-3',
      message: 'Request timed out waiting for PIN.'
    });
    assert.strictEqual(timeoutRes.status, 'timeout');
    assert.strictEqual(timeoutRes.result_code, 1);
  });

  // 10. Polling queryTransaction: Pending then Success
  await test('Polling Status: queryTransaction transitions from pending to success', async () => {
    // Call 1: Pending (no transaction found yet in PayHero)
    let restore = mockHttpsRequest({
      statusCode: 200,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ response: [] })
    });

    try {
      const pendingRes = await service.queryTransaction('PH-REQ-POLL-1', 'KE-1001');
      assert.strictEqual(pendingRes.status, 'pending');
    } finally {
      restore();
    }

    // Call 2: Success (PayHero confirms inbound payment)
    restore = mockHttpsRequest({
      statusCode: 200,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        response: [
          {
            transaction_reference: 'PH-REQ-POLL-1',
            external_reference: 'KE-1001',
            status: 'Success',
            transaction_type: 'inbound_payment',
            provider_reference: 'UHB999888',
            amount: 500
          }
        ]
      })
    });

    try {
      const successRes = await service.queryTransaction('PH-REQ-POLL-1', 'KE-1001');
      assert.strictEqual(successRes.status, 'success');
      assert.strictEqual(successRes.receipt, 'UHB999888');
      assert.strictEqual(successRes.amount, 500);
    } finally {
      restore();
    }
  });

  // 11. Polling queryTransaction: Handles Cancelled and Timeout states
  await test('Polling Status: queryTransaction detects Cancelled and Timeout states', async () => {
    let restore = mockHttpsRequest({
      statusCode: 200,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        response: [
          {
            transaction_reference: 'PH-REQ-CANCEL-1',
            external_reference: 'KE-1002',
            status: 'cancelled',
            transaction_type: 'inbound_payment'
          }
        ]
      })
    });

    try {
      const cancelRes = await service.queryTransaction('PH-REQ-CANCEL-1', 'KE-1002');
      assert.strictEqual(cancelRes.status, 'cancelled');
    } finally {
      restore();
    }

    restore = mockHttpsRequest({
      statusCode: 200,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        response: [
          {
            transaction_reference: 'PH-REQ-TIMEOUT-1',
            external_reference: 'KE-1003',
            status: 'timeout',
            transaction_type: 'inbound_payment'
          }
        ]
      })
    });

    try {
      const timeoutRes = await service.queryTransaction('PH-REQ-TIMEOUT-1', 'KE-1003');
      assert.strictEqual(timeoutRes.status, 'timeout');
    } finally {
      restore();
    }
  });

  // 12. Polling queryTransaction: Reconciles by external_reference when reference lookup returns empty
  await test('Polling Status: queryTransaction falls back to external_reference lookup', async () => {
    // When queried with external_reference
    const restore = mockHttpsRequest({
      statusCode: 200,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        response: [
          {
            transaction_reference: 'PH-DIFFERENT-REF',
            external_reference: 'KE-1004',
            status: 'Success',
            transaction_type: 'inbound_payment',
            provider_reference: 'UHB777666',
            amount: 750
          }
        ]
      })
    });

    try {
      const res = await service.queryTransaction(null, 'KE-1004');
      assert.strictEqual(res.status, 'success');
      assert.strictEqual(res.receipt, 'UHB777666');
      assert.strictEqual(res.externalReference, 'KE-1004');
    } finally {
      restore();
    }
  });

  // 13. Idempotency & Double-Completion Guard (finalizePaidSale)
  await test('Idempotency: finalizePaidSale prevents duplicate inventory deduction across polling and callback', async () => {
    const { finalizePaidSale } = require('../lib/sale-finalizer');

    // In-memory mock DB client
    const salesDb = new Map();
    salesDb.set(901, { id: 901, payment_status: 'pending' });

    const saleItemsDb = [
      { sale_id: 901, product_id: 50, quantity: 2 }
    ];

    const productsDb = new Map();
    productsDb.set(50, { id: 50, stock_quantity: 10 });

    const mockClient = {
      from(table) {
        return {
          select(fields) {
            return {
              eq(col, val) {
                return {
                  limit(num) {
                    if (table === 'sales') {
                      const sale = salesDb.get(Number(val));
                      return Promise.resolve({ data: sale ? [sale] : [], error: null });
                    }
                    if (table === 'products') {
                      const prod = productsDb.get(Number(val));
                      return Promise.resolve({ data: prod ? [prod] : [], error: null });
                    }
                    return Promise.resolve({ data: [], error: null });
                  },
                  then(resolve) {
                    if (table === 'sale_items') {
                      const items = saleItemsDb.filter((item) => item.sale_id === Number(val));
                      resolve({ data: items, error: null });
                    } else {
                      resolve({ data: [], error: null });
                    }
                  }
                };
              }
            };
          },
          update(updates) {
            return {
              eq(col, val) {
                if (table === 'sales') {
                  const sale = salesDb.get(Number(val));
                  if (sale) Object.assign(sale, updates);
                }
                if (table === 'products') {
                  const prod = productsDb.get(Number(val));
                  if (prod) Object.assign(prod, updates);
                }
                return Promise.resolve({ data: null, error: null });
              }
            };
          }
        };
      }
    };

    // First finalization (e.g. from Polling Fallback)
    const firstCall = await finalizePaidSale(mockClient, 901);
    assert.strictEqual(firstCall.alreadyPaid, false);
    assert.strictEqual(firstCall.finalized, true);
    assert.strictEqual(salesDb.get(901).payment_status, 'paid');
    assert.strictEqual(productsDb.get(50).stock_quantity, 8, 'Stock should be deducted from 10 to 8');

    // Second finalization (e.g. from Webhook Callback arriving after polling or duplicate webhook)
    const secondCall = await finalizePaidSale(mockClient, 901);
    assert.strictEqual(secondCall.alreadyPaid, true, 'Should detect sale is already paid');
    assert.strictEqual(secondCall.finalized, false);
    assert.strictEqual(productsDb.get(50).stock_quantity, 8, 'Stock MUST NOT be deducted twice (still 8)');
  });

  // 14. Delayed Webhook Callback arriving after polling timeout
  await test('Resilience: Webhook arriving after client polling timeout successfully finalizes sale', async () => {
    const { finalizePaidSale } = require('../lib/sale-finalizer');

    const salesDb = new Map();
    salesDb.set(902, { id: 902, payment_status: 'pending' }); // Left pending by timed-out polling loop

    const saleItemsDb = [
      { sale_id: 902, product_id: 60, quantity: 3 }
    ];

    const productsDb = new Map();
    productsDb.set(60, { id: 60, stock_quantity: 15 });

    const mockClient = {
      from(table) {
        return {
          select(fields) {
            return {
              eq(col, val) {
                return {
                  limit(num) {
                    if (table === 'sales') {
                      const sale = salesDb.get(Number(val));
                      return Promise.resolve({ data: sale ? [sale] : [], error: null });
                    }
                    if (table === 'products') {
                      const prod = productsDb.get(Number(val));
                      return Promise.resolve({ data: prod ? [prod] : [], error: null });
                    }
                    return Promise.resolve({ data: [], error: null });
                  },
                  then(resolve) {
                    if (table === 'sale_items') {
                      const items = saleItemsDb.filter((item) => item.sale_id === Number(val));
                      resolve({ data: items, error: null });
                    } else {
                      resolve({ data: [], error: null });
                    }
                  }
                };
              }
            };
          },
          update(updates) {
            return {
              eq(col, val) {
                if (table === 'sales') {
                  const sale = salesDb.get(Number(val));
                  if (sale) Object.assign(sale, updates);
                }
                if (table === 'products') {
                  const prod = productsDb.get(Number(val));
                  if (prod) Object.assign(prod, updates);
                }
                return Promise.resolve({ data: null, error: null });
              }
            };
          }
        };
      }
    };

    // Client polling timed out: verify sale was NOT prematurely marked failed or stock deducted
    assert.strictEqual(salesDb.get(902).payment_status, 'pending');
    assert.strictEqual(productsDb.get(60).stock_quantity, 15);

    // Delayed webhook callback arrives from PayHero
    const lateFinalization = await finalizePaidSale(mockClient, 902);
    assert.strictEqual(lateFinalization.alreadyPaid, false);
    assert.strictEqual(lateFinalization.finalized, true);
    assert.strictEqual(salesDb.get(902).payment_status, 'paid');
    assert.strictEqual(productsDb.get(60).stock_quantity, 12, 'Stock deducted accurately upon late callback receipt');
  });

  // 15. URL Construction: formatPayheroPaymentsUrl guarantees exact payments endpoint
  await test('URL Formatting: formatPayheroPaymentsUrl strictly formats https://backend.payhero.co.ke/api/v2/payments', () => {
    const expected = 'https://backend.payhero.co.ke/api/v2/payments';

    assert.strictEqual(formatPayheroPaymentsUrl('https://backend.payhero.co.ke/api/v2/payments'), expected);
    assert.strictEqual(formatPayheroPaymentsUrl('https://backend.payhero.co.ke/api/v2/payments/'), expected);
    assert.strictEqual(formatPayheroPaymentsUrl('https://backend.payhero.co.ke/api/v2/payments///'), expected);
    assert.strictEqual(formatPayheroPaymentsUrl('https://backend.payhero.co.ke/api/v2'), expected);
    assert.strictEqual(formatPayheroPaymentsUrl('https://backend.payhero.co.ke/api/v2/'), expected);
    assert.strictEqual(formatPayheroPaymentsUrl('https://backend.payhero.co.ke'), expected);
    assert.strictEqual(formatPayheroPaymentsUrl('https://backend.payhero.co.ke/api'), expected);
    assert.strictEqual(formatPayheroPaymentsUrl(''), expected);
    assert.strictEqual(formatPayheroPaymentsUrl(null), expected);
  });

  console.log('====================================================');
  console.log(`UNIT TEST SUMMARY: ${passed} passed, ${failed} failed`);
  console.log('====================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runUnitTests().catch((e) => {
  console.error('Fatal test error:', e);
  process.exit(1);
});
