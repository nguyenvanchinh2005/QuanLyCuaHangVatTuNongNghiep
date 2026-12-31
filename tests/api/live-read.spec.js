const { test, expect } = require('@playwright/test');
const { isQaApiEnabled } = require('../support/qa-database');

async function signInAsQaCustomer(request) {
  const sessionResponse = await request.get('/api/auth/session');
  expect(sessionResponse.ok()).toBeTruthy();
  const session = await sessionResponse.json();
  expect(session.csrfToken).toMatch(/^[a-f0-9]{64}$/);

  const loginResponse = await request.post('/api/auth/login', {
    data: {
      tenTaiKhoan: process.env.QA_CUSTOMER_USER,
      matKhau: process.env.QA_CUSTOMER_PASSWORD,
    },
    headers: { 'X-CSRF-Token': session.csrfToken },
  });
  expect(loginResponse.status()).toBe(200);
  const login = await loginResponse.json();
  expect(login.nguoiDung.vaiTro).toBe('khach_hang');
  return login.csrfToken;
}

test.describe.skip('TC_QA_01/02 không thuộc workbook nên tạm dừng', () => {
  test('TC_QA_01 Cửa hàng tải danh mục thật từ GET /api/san-pham', async ({ page }, testInfo) => {
    test.skip(!isQaApiEnabled(), 'Bật PLAYWRIGHT_RUN_QA_API=1 để gọi API/database QA thật.');
    test.skip(testInfo.project.name !== 'Desktop Chrome', 'Chỉ chạy một lần trên Desktop Chrome.');

    const catalogResponsePromise = page.waitForResponse((response) => (
      new URL(response.url()).pathname === '/api/san-pham'
      && response.request().method() === 'GET'
    ));
    await page.goto('/');
    const catalogResponse = await catalogResponsePromise;
    expect(catalogResponse.ok()).toBeTruthy();

    const products = await catalogResponse.json();
    expect(Array.isArray(products)).toBeTruthy();
    expect(products.length).toBeGreaterThan(0);
    expect(products[0]).toHaveProperty('MaSP');
    expect(products[0]).toHaveProperty('TenSP');
    await expect(page.locator('#sanPhamNoiBat article[data-chi-tiet]').first()).toBeVisible();
  });

  test('TC_QA_02 Đăng nhập khách QA, đọc đơn hàng và từ chối payload giỏ rỗng 422', async ({ request }, testInfo) => {
    test.skip(!isQaApiEnabled(), 'Bật PLAYWRIGHT_RUN_QA_API=1 để gọi API/database QA thật.');
    test.skip(testInfo.project.name !== 'Desktop Chrome', 'Chỉ chạy một lần trên Desktop Chrome.');
    test.skip(!process.env.QA_CUSTOMER_USER || !process.env.QA_CUSTOMER_PASSWORD, 'Thiếu QA_CUSTOMER_USER / QA_CUSTOMER_PASSWORD.');

    const csrfToken = await signInAsQaCustomer(request);
    const ordersBeforeRes = await request.get('/api/don-hang');
    expect(ordersBeforeRes.ok()).toBeTruthy();
    const ordersBefore = await ordersBeforeRes.json();
    expect(Array.isArray(ordersBefore.donHang)).toBeTruthy();

    const invalidOrderRes = await request.post('/api/don-hang', {
      data: {
        tenNguoiNhan: 'QA Playwright',
        soDienThoai: '0912345678',
        diaChiGiao: 'QA local test',
        phuongThucThanhToan: 'cod',
        dongHang: [],
      },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    expect(invalidOrderRes.status()).toBe(422);
    await expect(invalidOrderRes.json()).resolves.toMatchObject({
      error: { code: 'invalid_order_items' },
    });

    const ordersAfterRes = await request.get('/api/don-hang');
    expect(ordersAfterRes.ok()).toBeTruthy();
    const ordersAfter = await ordersAfterRes.json();
    expect(ordersAfter.donHang.map((item) => item.MaHD).sort())
      .toEqual(ordersBefore.donHang.map((item) => item.MaHD).sort());
  });
});
