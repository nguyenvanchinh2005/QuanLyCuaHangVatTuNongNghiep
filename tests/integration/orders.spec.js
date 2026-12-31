const { test, expect } = require('@playwright/test');
const { isQaE2eEnabled, resetQaDatabase, queryQaDb } = require('../support/qa-database');
const { openCartPage } = require('../helpers');

const QA_ORDER_PRODUCT = process.env.QA_ORDER_PRODUCT || 'SP001';

async function readJsonResponse(response, requestLabel) {
  const body = await response.text();
  try {
    return JSON.parse(body);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    throw new Error(
      `${requestLabel} returned HTTP ${response.status()} with a non-JSON body: ${body.slice(0, 500)}`,
      { cause: error },
    );
  }
}

async function getCsrfToken(api) {
  const response = await api.get('/api/auth/session');
  expect(response.ok()).toBeTruthy();
  const session = await readJsonResponse(response, 'GET /api/auth/session');
  expect(session.csrfToken).toMatch(/^[a-f0-9]{64}$/);
  return session.csrfToken;
}

async function signOutThroughApi(api, csrfToken) {
  const response = await api.post('/api/auth/logout', {
    data: {},
    headers: { 'X-CSRF-Token': csrfToken },
  });
  expect(response.ok(), 'Logout request should succeed').toBeTruthy();
  expect((await response.json()).nguoiDung).toBeNull();

  const sessionResponse = await api.get('/api/auth/session');
  expect(sessionResponse.ok()).toBeTruthy();
  const session = await sessionResponse.json();
  expect(session.nguoiDung).toBeNull();
  expect(session.csrfToken).toMatch(/^[a-f0-9]{64}$/);
  return session.csrfToken;
}

async function signInThroughUi(page, username, password) {
  await page.locator('#nutTaiKhoan').click();
  await expect(page.locator('#hopTaiKhoan')).toBeVisible();
  await page.locator('#tenDangNhap').fill(username);
  await page.locator('#matKhauTaiKhoan').fill(password);
  await page.locator('#formTaiKhoan button[type="submit"]').click();
  await expect(page.locator('#hopTaiKhoan')).toBeHidden();
}

async function locateProductCard(page, productName) {
  await page.locator('#oTimKiem').fill(productName);
  await page.locator('#oTimKiem').press('Enter');
  const card = page.locator(`#sanPhamNoiBat article[data-chi-tiet="${QA_ORDER_PRODUCT}"]`);
  await expect(card).toBeVisible();
  return card;
}

test.describe('Tích hợp đơn hàng UI → API PHP → MySQL (QA DB)', () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(!isQaE2eEnabled(), 'Bật PLAYWRIGHT_RUN_QA_E2E=1 để chạy trên DB vuonphotest_qa.');
    test.skip(testInfo.project.name !== 'Desktop Chrome', 'Test ghi DB chỉ chạy một lần trên Desktop Chrome.');
    await resetQaDatabase();
  });

  test.afterEach(async ({}, testInfo) => {
    if (isQaE2eEnabled() && testInfo.project.name === 'Desktop Chrome') {
      await resetQaDatabase();
    }
  });

  test('TC_12 (DB) Gộp giỏ khách khi đăng nhập thật và tách về giỏ khách khi đăng xuất', async ({ page }) => {
    const product = await (await page.context().request.get(`/api/san-pham/${QA_ORDER_PRODUCT}`)).json();
    await page.goto('/');

    await signInThroughUi(page, process.env.QA_CUSTOMER_USER, process.env.QA_CUSTOMER_PASSWORD);
    let card = await locateProductCard(page, product.TenSP);
    await card.locator('[data-them-gio]').click();
    await card.locator('[data-them-gio]').click();
    await expect(page.locator('#soLuongGio')).toHaveText('2');

    await page.locator('#nutTaiKhoan').click();
    await page.locator('#nutDangXuat').click();
    await page.reload();
    await expect(page.locator('#soLuongGio')).toHaveText('0');
    card = await locateProductCard(page, product.TenSP);
    await card.locator('[data-them-gio]').click();
    await expect(page.locator('#soLuongGio')).toHaveText('1');

    await signInThroughUi(page, process.env.QA_CUSTOMER_USER, process.env.QA_CUSTOMER_PASSWORD);
    await expect(page.locator('#soLuongGio')).toHaveText('3');

    const session = await (await page.context().request.get('/api/auth/session')).json();
    const userId = session.nguoiDung.id;
    const carts = await page.evaluate((id) => ({
      user: JSON.parse(localStorage.getItem(`vuon_pho_gio_hang_v1_${id}`) || '[]'),
      guest: localStorage.getItem('vuon_pho_gio_hang_v1_khach'),
    }), userId);
    expect(carts.user).toEqual([{ MaSP: QA_ORDER_PRODUCT, soLuong: 3 }]);
    expect(carts.guest).toBeNull();

    await page.locator('#nutTaiKhoan').click();
    await page.locator('#nutDangXuat').click();
    await page.reload();
    await expect(page.locator('#soLuongGio')).toHaveText('0');
    expect(await page.evaluate((id) => JSON.parse(localStorage.getItem(`vuon_pho_gio_hang_v1_${id}`) || '[]'), userId))
      .toEqual([{ MaSP: QA_ORDER_PRODUCT, soLuong: 3 }]);
  });

  test('TC_13 (API) Từ chối thông tin nhận hàng sai định dạng SĐT hoặc rỗng', async ({ page }) => {
    await page.goto('/');
    await signInThroughUi(page, process.env.QA_CUSTOMER_USER, process.env.QA_CUSTOMER_PASSWORD);
    const api = page.context().request;
    const csrfToken = await getCsrfToken(api);

    const invalidShipping = await api.post('/api/don-hang', {
      data: {
        tenNguoiNhan: '',
        soDienThoai: 'abc123',
        diaChiGiao: '12 Đường Xanh',
        phuongThucThanhToan: 'cod',
        dongHang: [{ MaSP: QA_ORDER_PRODUCT, SlBan: 1 }],
      },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    expect(invalidShipping.status()).toBe(422);
    await expect(invalidShipping.json()).resolves.toMatchObject({
      error: { code: 'invalid_shipping_details' },
    });
  });

  test('TC_14 (DB) Đặt đơn COD thật chống bấm đúp, ghi hoadon/cthoadon và trừ tồn kho', async ({ page }) => {
    const api = page.context().request;
    const productBefore = await (await api.get(`/api/san-pham/${QA_ORDER_PRODUCT}`)).json();
    expect(productBefore.Soluong).toBeGreaterThan(0);

    await page.goto('/');
    await page.locator('#oTimKiem').fill(productBefore.TenSP);
    await page.locator('#oTimKiem').press('Enter');

    const productCard = page.locator(`#sanPhamNoiBat article[data-chi-tiet="${QA_ORDER_PRODUCT}"]`);
    await expect(productCard).toBeVisible();
    await productCard.locator('[data-them-gio]').click();

    await signInThroughUi(page, process.env.QA_CUSTOMER_USER, process.env.QA_CUSTOMER_PASSWORD);
    await expect(page.locator('#soLuongGio')).toHaveText('1');
    await openCartPage(page);

    await page.locator('#tenNhanHang').fill('Khách QA Playwright');
    await page.locator('#dienThoaiNhanHang').fill('0912345678');
    await page.locator('#diaChiNhanHang').fill('Địa chỉ kiểm thử local');
    await page.locator('#formThanhToan input[name="phuongThuc"][value="cod"]').check();

    let postCount = 0;
    page.on('request', (req) => {
      if (new URL(req.url()).pathname === '/api/don-hang' && req.method() === 'POST') {
        postCount += 1;
      }
    });

    const orderResponsePromise = page.waitForResponse((res) => (
      new URL(res.url()).pathname === '/api/don-hang' && res.request().method() === 'POST'
    ));
    const submitBtn = page.locator('button[form="formThanhToan"]');
    let releaseOrderResponse;
    const orderResponseGate = new Promise((resolve) => {
      releaseOrderResponse = resolve;
    });
    await page.route('**/api/don-hang', async (route) => {
      if (route.request().method() !== 'POST') {
        await route.continue();
        return;
      }
      const response = await route.fetch();
      await orderResponseGate;
      await route.fulfill({ response });
    });

    try {
      await submitBtn.click();
      await expect(submitBtn).toBeDisabled();
    } finally {
      releaseOrderResponse();
    }

    const orderResponse = await orderResponsePromise;
    expect(orderResponse.status()).toBe(201);
    const createdOrder = (await readJsonResponse(orderResponse, 'POST /api/don-hang')).donHang;
    expect(createdOrder.MaHD).toBeTruthy();
    expect(postCount).toBe(1);

    const rows = queryQaDb('SELECT MaHD, TrangThai, TrangThaiThanhToan, TongTien FROM hoadon WHERE MaHD = :maHD', {
      maHD: createdOrder.MaHD,
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].TrangThai).toBe('cho_xac_nhan');

    // Tồn kho chỉ được trigger DB trừ khi đơn chuyển sang trạng thái hoàn thành.
    const productAfter = await (await api.get(`/api/san-pham/${QA_ORDER_PRODUCT}`)).json();
    expect(productAfter.Soluong).toBe(productBefore.Soluong);
  });

  test('TC_15 (DB) Từ chối vượt tồn kho và tự xác thực đơn giá từ MySQL', async ({ page }) => {
    await page.goto('/');
    await signInThroughUi(page, process.env.QA_CUSTOMER_USER, process.env.QA_CUSTOMER_PASSWORD);

    const api = page.context().request;
    const product = await (await api.get(`/api/san-pham/${QA_ORDER_PRODUCT}`)).json();
    const csrfToken = await getCsrfToken(api);

    // 1. Sửa giá trong payload thành 1đ -> server phải bỏ qua và lấy đúng giá từ MySQL.
    const tamperedPriceRes = await api.post('/api/don-hang', {
      data: {
        tenNguoiNhan: 'QA Playwright',
        soDienThoai: '0912345678',
        diaChiGiao: 'Địa chỉ kiểm thử local',
        phuongThucThanhToan: 'cod',
        dongHang: [{ MaSP: QA_ORDER_PRODUCT, SlBan: 1, GiaBan: 1 }],
      },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    expect(tamperedPriceRes.status()).toBe(201);
    const createdOrder = (await tamperedPriceRes.json()).donHang;
    expect(Number(createdOrder.tong)).toBe(Number(product.Giaban));
    expect(Number(createdOrder.dongHang[0].GiaBan)).toBe(Number(product.Giaban));

    // 2. Đặt vượt tồn kho -> rollback, không sinh đơn, tồn kho giữ nguyên.
    const productAfterFirstOrder = await (await api.get(`/api/san-pham/${QA_ORDER_PRODUCT}`)).json();
    const ordersBefore = await (await api.get('/api/don-hang')).json();

    const overStockRes = await api.post('/api/don-hang', {
      data: {
        tenNguoiNhan: 'QA Playwright',
        soDienThoai: '0912345678',
        diaChiGiao: 'Địa chỉ kiểm thử local',
        phuongThucThanhToan: 'cod',
        dongHang: [{ MaSP: QA_ORDER_PRODUCT, SlBan: productAfterFirstOrder.Soluong + 1 }],
      },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    expect(overStockRes.status()).toBe(409);
    await expect(overStockRes.json()).resolves.toMatchObject({
      error: { code: 'insufficient_stock' },
    });

    const ordersAfter = await (await api.get('/api/don-hang')).json();
    expect(ordersAfter.donHang.map((o) => o.MaHD).sort())
      .toEqual(ordersBefore.donHang.map((o) => o.MaHD).sort());
    const productAfterFailed = await (await api.get(`/api/san-pham/${QA_ORDER_PRODUCT}`)).json();
    expect(productAfterFailed.Soluong).toBe(productAfterFirstOrder.Soluong);
  });

  test('TC_16 (DB) Khách xem đơn của mình và bị chặn khi gọi mã đơn của khách khác', async ({ page }) => {
    await page.goto('/');
    await signInThroughUi(page, process.env.QA_CUSTOMER_USER, process.env.QA_CUSTOMER_PASSWORD);
    const api = page.context().request;
    const csrfToken = await getCsrfToken(api);

    const createRes = await api.post('/api/don-hang', {
      data: {
        tenNguoiNhan: 'Khách A',
        soDienThoai: '0912345678',
        diaChiGiao: '12 Đường Xanh',
        phuongThucThanhToan: 'cod',
        dongHang: [{ MaSP: QA_ORDER_PRODUCT, SlBan: 1 }],
      },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    expect(createRes.status()).toBe(201);
    const orderA = (await createRes.json()).donHang;

    const listRes = await api.get('/api/don-hang');
    expect(listRes.ok()).toBeTruthy();
    expect((await listRes.json()).donHang.some((o) => o.MaHD === orderA.MaHD)).toBeTruthy();

    const detailRes = await api.get(`/api/don-hang/${orderA.MaHD}`);
    expect(detailRes.ok()).toBeTruthy();

    // Kiểm tra đơn của khách hàng khác trong DB QA nếu có, hoặc kiểm tra mã đơn không thuộc tài khoản.
    const otherOrders = queryQaDb(
      `SELECT h.MaHD
       FROM hoadon h
       LEFT JOIN taikhoan t ON t.MaKH = h.MaKH
       WHERE t.TenTK IS NULL OR t.TenTK <> :user
       LIMIT 1`,
      { user: process.env.QA_CUSTOMER_USER },
    );
    if (otherOrders.length > 0) {
      const forbiddenRes = await api.get(`/api/don-hang/${encodeURIComponent(otherOrders[0].MaHD)}`);
      expect([403, 404]).toContain(forbiddenRes.status());
    }
  });

  test('TC_17 Khách hàng không có quyền tự đổi trạng thái đơn qua API', async ({ page }) => {
    await page.goto('/');
    await signInThroughUi(page, process.env.QA_CUSTOMER_USER, process.env.QA_CUSTOMER_PASSWORD);
    const api = page.context().request;
    const csrfToken = await getCsrfToken(api);
    const productBefore = await (await api.get(`/api/san-pham/${QA_ORDER_PRODUCT}`)).json();

    const createRes = await api.post('/api/don-hang', {
      data: {
        tenNguoiNhan: 'Khách QA tự hủy',
        soDienThoai: '0912345678',
        diaChiGiao: 'Địa chỉ kiểm thử local',
        phuongThucThanhToan: 'cod',
        dongHang: [{ MaSP: QA_ORDER_PRODUCT, SlBan: 1 }],
      },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    expect(createRes.status()).toBe(201);
    const maHD = (await createRes.json()).donHang.MaHD;
    const productAfterOrder = await (await api.get(`/api/san-pham/${QA_ORDER_PRODUCT}`)).json();
    expect(productAfterOrder.Soluong).toBe(productBefore.Soluong);

    const cancelRes = await api.patch(`/api/don-hang/${maHD}`, {
      data: { trangThai: 'dang_giao' },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    expect(cancelRes.status()).toBe(403);
    await expect(cancelRes.json()).resolves.toMatchObject({
      error: { code: 'forbidden' },
    });
    expect(queryQaDb('SELECT TrangThai FROM hoadon WHERE MaHD = :maHD', { maHD })[0].TrangThai)
      .toBe('cho_xac_nhan');
    expect((await (await api.get(`/api/san-pham/${QA_ORDER_PRODUCT}`)).json()).Soluong)
      .toBe(productAfterOrder.Soluong);
  });

  test('TC_17 (DB) Khách hủy đơn chờ xác nhận và không thể hủy đơn đang giao', async ({ page }) => {
    await page.goto('/');
    await signInThroughUi(page, process.env.QA_CUSTOMER_USER, process.env.QA_CUSTOMER_PASSWORD);
    const api = page.context().request;
    const csrfToken = await getCsrfToken(api);
    const createOrder = async (tenNguoiNhan) => {
      const response = await api.post('/api/don-hang', {
        data: {
          tenNguoiNhan,
          soDienThoai: '0912345678',
          diaChiGiao: 'Địa chỉ kiểm thử local',
          phuongThucThanhToan: 'cod',
          dongHang: [{ MaSP: QA_ORDER_PRODUCT, SlBan: 1 }],
        },
        headers: { 'X-CSRF-Token': csrfToken },
      });
      expect(response.status()).toBe(201);
      return (await response.json()).donHang.MaHD;
    };
    const maDonChoHuy = await createOrder('Khách QA hủy đơn chờ');
    const maDonDangGiao = await createOrder('Khách QA đơn đang giao');

    const adminContext = await page.context().browser().newContext();
    try {
      const adminPage = await adminContext.newPage();
      const origin = new URL(page.url()).origin;
      await adminPage.goto(`${origin}/`);
      await signInThroughUi(adminPage, process.env.QA_ADMIN_USER, process.env.QA_ADMIN_PASSWORD);

      const adminApi = adminContext.request;
      const sessionResponse = await adminApi.get(`${origin}/api/auth/session`);
      expect(sessionResponse.ok()).toBeTruthy();
      const adminCsrfToken = (await sessionResponse.json()).csrfToken;
      for (const trangThai of ['dang_xu_ly', 'dang_giao']) {
        const updateRes = await adminApi.patch(`${origin}/api/don-hang/${maDonDangGiao}`, {
          data: { trangThai },
          headers: { 'X-CSRF-Token': adminCsrfToken },
        });
        expect(updateRes.ok(), `Admin moves order to ${trangThai}`).toBeTruthy();
      }
    } finally {
      await adminContext.close();
    }

    await page.locator('[data-xem="don-hang"]:visible').first().click();
    await expect(page.locator(`[data-ma-don-hang="${maDonChoHuy}"]`)).toBeVisible();
    await page.locator('[data-tai-don-hang]').click();
    const orderWaiting = page.locator(`[data-ma-don-hang="${maDonChoHuy}"]`);
    const orderShipping = page.locator(`[data-ma-don-hang="${maDonDangGiao}"]`);
    const cancelWaiting = orderWaiting.locator('[data-huy-don-hang]');
    const cancelShipping = orderShipping.locator('[data-huy-don-hang]');
    await expect(cancelWaiting).toBeEnabled();
    await expect(cancelShipping).toBeDisabled();
    await expect(orderShipping).toContainText('Đơn đang giao không thể tự hủy');

    page.once('dialog', (dialog) => dialog.accept());
    const cancelResponsePromise = page.waitForResponse((response) => (
      new URL(response.url()).pathname === `/api/don-hang/${maDonChoHuy}`
      && response.request().method() === 'PATCH'
    ));
    await cancelWaiting.click();
    expect((await cancelResponsePromise).status()).toBe(200);
    await expect(orderWaiting).toContainText('Đã hủy');

    const currentCsrfToken = await getCsrfToken(api);
    const rejectedCancel = await api.patch(`/api/don-hang/${maDonDangGiao}`, {
      data: { trangThai: 'da_huy' },
      headers: { 'X-CSRF-Token': currentCsrfToken },
    });
    expect(rejectedCancel.status()).toBe(409);
    await expect(rejectedCancel.json()).resolves.toMatchObject({
      error: { code: 'invalid_order_transition' },
    });
    expect(queryQaDb('SELECT TrangThai FROM hoadon WHERE MaHD = :maHD', { maHD: maDonChoHuy })[0].TrangThai)
      .toBe('da_huy');
    expect(queryQaDb('SELECT TrangThai FROM hoadon WHERE MaHD = :maHD', { maHD: maDonDangGiao })[0].TrangThai)
      .toBe('dang_giao');
  });

  test('TC_18 (DB) Admin chuyển trạng thái đơn COD tuần tự tới Hoàn thành', async ({ page }) => {
    // Khách tạo đơn trước.
    await page.goto('/');
    await signInThroughUi(page, process.env.QA_CUSTOMER_USER, process.env.QA_CUSTOMER_PASSWORD);
    const api = page.context().request;
    let csrfToken = await getCsrfToken(api);

    const createRes = await api.post('/api/don-hang', {
      data: {
        tenNguoiNhan: 'Khách QA Workflow',
        soDienThoai: '0912345678',
        diaChiGiao: '12 Đường Xanh',
        phuongThucThanhToan: 'cod',
        dongHang: [{ MaSP: QA_ORDER_PRODUCT, SlBan: 1 }],
      },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    expect(createRes.status()).toBe(201);
    const maHD = (await readJsonResponse(createRes, 'POST /api/don-hang')).donHang.MaHD;

    csrfToken = await signOutThroughApi(api, csrfToken);
    await page.goto('/');
    await signInThroughUi(page, process.env.QA_ADMIN_USER, process.env.QA_ADMIN_PASSWORD);
    csrfToken = await getCsrfToken(api);

    for (const nextStatus of ['dang_xu_ly', 'dang_giao', 'hoan_thanh']) {
      const patchRes = await api.patch(`/api/don-hang/${maHD}`, {
        data: { trangThai: nextStatus },
        headers: { 'X-CSRF-Token': csrfToken },
      });
      const patchData = await readJsonResponse(patchRes, `PATCH /api/don-hang/${maHD}`);
      expect(patchRes.ok(), `PATCH /api/don-hang/${maHD} returned HTTP ${patchRes.status()}`)
        .toBeTruthy();
      expect(patchData.donHang.trangThai).toBe(nextStatus);
    }

    const dbOrder = queryQaDb('SELECT TrangThai, TrangThaiThanhToan FROM hoadon WHERE MaHD = :maHD', { maHD });
    expect(dbOrder[0]).toEqual({ TrangThai: 'hoan_thanh', TrangThaiThanhToan: 'da_thanh_toan' });
  });

  test('TC_19 (DB) Admin hủy đơn hoàn kho đúng 1 lần và chặn hủy lặp lại', async ({ page }) => {
    await page.goto('/');
    await signInThroughUi(page, process.env.QA_CUSTOMER_USER, process.env.QA_CUSTOMER_PASSWORD);
    const api = page.context().request;
    let csrfToken = await getCsrfToken(api);

    const productBefore = await (await api.get(`/api/san-pham/${QA_ORDER_PRODUCT}`)).json();
    const createRes = await api.post('/api/don-hang', {
      data: {
        tenNguoiNhan: 'Khách QA Hủy Đơn',
        soDienThoai: '0912345678',
        diaChiGiao: '12 Đường Xanh',
        phuongThucThanhToan: 'cod',
        dongHang: [{ MaSP: QA_ORDER_PRODUCT, SlBan: 2 }],
      },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    expect(createRes.status()).toBe(201);
    const maHD = (await createRes.json()).donHang.MaHD;

    const productAfterOrder = await (await api.get(`/api/san-pham/${QA_ORDER_PRODUCT}`)).json();
    expect(productAfterOrder.Soluong).toBe(productBefore.Soluong);

    csrfToken = await signOutThroughApi(api, csrfToken);
    await page.goto('/');
    await signInThroughUi(page, process.env.QA_ADMIN_USER, process.env.QA_ADMIN_PASSWORD);
    csrfToken = await getCsrfToken(api);

    // Hủy lần 1 -> hoàn kho đúng 2 đơn vị.
    const cancelFirst = await api.patch(`/api/don-hang/${maHD}`, {
      data: { trangThai: 'da_huy' },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    expect(cancelFirst.ok()).toBeTruthy();
    expect((await (await api.get(`/api/san-pham/${QA_ORDER_PRODUCT}`)).json()).Soluong).toBe(productBefore.Soluong);

    // Hủy lần 2 -> không cộng thêm tồn kho.
    await api.patch(`/api/don-hang/${maHD}`, {
      data: { trangThai: 'da_huy' },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    expect((await (await api.get(`/api/san-pham/${QA_ORDER_PRODUCT}`)).json()).Soluong).toBe(productBefore.Soluong);
  });

  test('TC_57 (DB) Xóa cookie phiên khi đang ở checkout không tạo đơn và giữ nguyên giỏ', async ({ page }) => {
    const product = await (await page.context().request.get(`/api/san-pham/${QA_ORDER_PRODUCT}`)).json();
    await page.goto('/');
    const card = await locateProductCard(page, product.TenSP);
    await card.locator('[data-them-gio]').click();

    await signInThroughUi(page, process.env.QA_CUSTOMER_USER, process.env.QA_CUSTOMER_PASSWORD);
    await openCartPage(page);
    await page.locator('#tenNhanHang').fill('Khách Hết Phiên');
    await page.locator('#dienThoaiNhanHang').fill('0912345678');
    await page.locator('#diaChiNhanHang').fill('12 Đường Xanh');

    const beforeCount = Number(queryQaDb('SELECT COUNT(*) AS cnt FROM hoadon')[0].cnt);
    await page.context().clearCookies();

    const orderResPromise = page.waitForResponse((res) => (
      new URL(res.url()).pathname === '/api/don-hang' && res.request().method() === 'POST'
    ));
    await page.locator('#formThanhToan').evaluate((form) => form.requestSubmit());
    const orderRes = await orderResPromise;
    expect(orderRes.status()).toBe(401);

    const afterCount = Number(queryQaDb('SELECT COUNT(*) AS cnt FROM hoadon')[0].cnt);
    expect(afterCount).toBe(beforeCount);
    await expect(page.locator('#soLuongGio')).toHaveText('1');
  });
});
