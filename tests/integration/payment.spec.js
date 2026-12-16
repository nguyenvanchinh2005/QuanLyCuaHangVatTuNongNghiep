const { test, expect } = require('@playwright/test');
const { isQaE2eEnabled, resetQaDatabase, queryQaDb } = require('../support/qa-database');
const { buildSignedParams, getVnPayTestConfig } = require('../support/vnpay');

const QA_ORDER_PRODUCT = process.env.QA_ORDER_PRODUCT || 'SP01';

async function loginCustomer(request) {
  const sessionRes = await request.get('/api/auth/session');
  expect(sessionRes.ok()).toBeTruthy();
  const { csrfToken } = await sessionRes.json();

  const loginRes = await request.post('/api/auth/login', {
    data: {
      tenTaiKhoan: process.env.QA_CUSTOMER_USER,
      matKhau: process.env.QA_CUSTOMER_PASSWORD,
    },
    headers: { 'X-CSRF-Token': csrfToken },
  });
  expect(loginRes.status()).toBe(200);
  return (await loginRes.json()).csrfToken;
}

async function createVnPayOrderAndPayment(request, csrfToken) {
  const orderRes = await request.post('/api/don-hang', {
    data: {
      tenNguoiNhan: 'Khách VNPay QA',
      soDienThoai: '0912345678',
      diaChiGiao: '12 Đường Xanh',
      phuongThucThanhToan: 'vnpay',
      dongHang: [{ MaSP: QA_ORDER_PRODUCT, SlBan: 1 }],
    },
    headers: { 'X-CSRF-Token': csrfToken },
  });
  expect(orderRes.status()).toBe(201);
  const order = (await orderRes.json()).donHang;

  const payRes = await request.post('/api/payment/vnpay/create', {
    data: { MaHD: order.MaHD },
    headers: { 'X-CSRF-Token': csrfToken },
  });
  expect(payRes.status()).toBe(201);
  const payment = (await payRes.json()).thanhToan;
  const parsedUrl = new URL(payment.urlThanhToan);
  expect(parsedUrl.hostname, 'Generated payment URL must target the VNPay sandbox host.')
    .toBe('sandbox.vnpayment.vn');
  return {
    order,
    payment,
    txnRef: parsedUrl.searchParams.get('vnp_TxnRef'),
    vnpAmount: parsedUrl.searchParams.get('vnp_Amount'),
    parsedUrl,
  };
}

test.describe.skip('Thanh toán VNPay (chạy thủ công theo tests/MANUAL_TESTS.md)', () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(!isQaE2eEnabled(), 'Bật PLAYWRIGHT_RUN_QA_E2E=1 để chạy trên DB vuonphotest_qa.');
    test.skip(testInfo.project.name !== 'Desktop Chrome', 'Chỉ chạy một lần trên Desktop Chrome.');
    const { tmnCode, hashSecret } = getVnPayTestConfig();
    test.skip(!tmnCode || !hashSecret, 'Thiếu QA_VNPAY_TMN_CODE hoặc QA_VNPAY_HASH_SECRET để ký IPN giả lập.');
    expect(process.env.VNPAY_TMN_CODE, 'App must use the explicitly supplied QA merchant code.')
      .toBe(tmnCode);
    expect(process.env.VNPAY_HASH_SECRET, 'App must use the explicitly supplied QA sandbox secret.')
      .toBe(hashSecret);
    expect(
      new URL(process.env.VNPAY_PAYMENT_URL || '').hostname,
      'Set VNPAY_PAYMENT_URL explicitly to the VNPay sandbox; this suite never uses a live payment page.',
    ).toBe('sandbox.vnpayment.vn');
    await resetQaDatabase();
  });

  test.afterEach(async ({}, testInfo) => {
    if (isQaE2eEnabled() && testInfo.project.name === 'Desktop Chrome') {
      await resetQaDatabase();
    }
  });

  test('TC_46 (IPN) Tạo URL VNPay đúng số tiền và IPN 00 cập nhật đơn đã thanh toán', async ({ request }) => {
    const csrfToken = await loginCustomer(request);
    const { tmnCode } = getVnPayTestConfig();
    const { order, txnRef, vnpAmount } = await createVnPayOrderAndPayment(request, csrfToken);

    expect(Number(vnpAmount)).toBe(Math.round(Number(order.tong) * 100));
    expect(txnRef).toBeTruthy();

    const query = buildSignedParams({
      vnp_TmnCode: tmnCode,
      vnp_TxnRef: txnRef,
      vnp_Amount: vnpAmount,
      vnp_ResponseCode: '00',
      vnp_TransactionStatus: '00',
      vnp_BankCode: 'NCB',
      vnp_TransactionNo: '14000001',
      vnp_PayDate: '20261212221500',
    });
    const ipnRes = await request.get(`/api/payment/vnpay/ipn?${query}`);
    expect(ipnRes.ok()).toBeTruthy();
    await expect(ipnRes.json()).resolves.toMatchObject({ RspCode: '00' });

    const dbOrder = queryQaDb('SELECT TrangThaiThanhToan, NgayThanhToan FROM hoadon WHERE MaHD = :maHD', {
      maHD: order.MaHD,
    });
    expect(dbOrder[0].TrangThaiThanhToan).toBe('da_thanh_toan');
    expect(dbOrder[0].NgayThanhToan).toBeTruthy();
  });

  test('TC_47 (IPN) Giao dịch VNPay bị hủy (mã 24) không đánh dấu đơn đã thanh toán', async ({ request }) => {
    const csrfToken = await loginCustomer(request);
    const { tmnCode } = getVnPayTestConfig();
    const { order, txnRef, vnpAmount } = await createVnPayOrderAndPayment(request, csrfToken);

    const query = buildSignedParams({
      vnp_TmnCode: tmnCode,
      vnp_TxnRef: txnRef,
      vnp_Amount: vnpAmount,
      vnp_ResponseCode: '24',
      vnp_TransactionStatus: '02',
    });
    const ipnRes = await request.get(`/api/payment/vnpay/ipn?${query}`);
    expect(ipnRes.ok()).toBeTruthy();

    const dbOrder = queryQaDb('SELECT TrangThaiThanhToan FROM hoadon WHERE MaHD = :maHD', { maHD: order.MaHD });
    expect(dbOrder[0].TrangThaiThanhToan).not.toBe('da_thanh_toan');
  });

  test('TC_48 (IPN) Từ chối sai chữ ký (97), sai số tiền (04) và chống xử lý lặp (02)', async ({ request }) => {
    const csrfToken = await loginCustomer(request);
    const { tmnCode } = getVnPayTestConfig();
    const productBefore = await (await request.get(`/api/san-pham/${QA_ORDER_PRODUCT}`)).json();
    const { order, txnRef, vnpAmount } = await createVnPayOrderAndPayment(request, csrfToken);

    // 1. Sai chữ ký -> 97.
    const badSig = await request.get(
      `/api/payment/vnpay/ipn?vnp_TmnCode=${tmnCode}&vnp_TxnRef=${txnRef}&vnp_Amount=${vnpAmount}&vnp_ResponseCode=00&vnp_TransactionStatus=00&vnp_SecureHash=${'0'.repeat(128)}`,
    );
    await expect(badSig.json()).resolves.toMatchObject({ RspCode: '97' });

    // 2. Sai số tiền -> 04.
    const wrongAmtQuery = buildSignedParams({
      vnp_TmnCode: tmnCode,
      vnp_TxnRef: txnRef,
      vnp_Amount: String(Number(vnpAmount) + 10000),
      vnp_ResponseCode: '00',
      vnp_TransactionStatus: '00',
    });
    const wrongAmtRes = await request.get(`/api/payment/vnpay/ipn?${wrongAmtQuery}`);
    await expect(wrongAmtRes.json()).resolves.toMatchObject({ RspCode: '04' });

    // 3. Hợp lệ lần 1 -> 00; gửi lặp lần 2 -> 02; tồn kho chỉ trừ 1 lần từ lúc tạo đơn.
    const validQuery = buildSignedParams({
      vnp_TmnCode: tmnCode,
      vnp_TxnRef: txnRef,
      vnp_Amount: vnpAmount,
      vnp_ResponseCode: '00',
      vnp_TransactionStatus: '00',
    });
    await expect((await request.get(`/api/payment/vnpay/ipn?${validQuery}`)).json()).resolves.toMatchObject({ RspCode: '00' });
    await expect((await request.get(`/api/payment/vnpay/ipn?${validQuery}`)).json()).resolves.toMatchObject({ RspCode: '02' });

    const productAfter = await (await request.get(`/api/san-pham/${QA_ORDER_PRODUCT}`)).json();
    expect(productAfter.Soluong).toBe(productBefore.Soluong - 1);
    const dbOrder = queryQaDb('SELECT TrangThaiThanhToan FROM hoadon WHERE MaHD = :maHD', { maHD: order.MaHD });
    expect(dbOrder[0].TrangThaiThanhToan).toBe('da_thanh_toan');
  });
});
