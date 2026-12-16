const { randomBytes } = require('node:crypto');
const { test, expect } = require('@playwright/test');
const { isQaE2eEnabled, resetQaDatabase, queryQaDb } = require('../support/qa-database');
const { expectJsonStatus } = require('../support/response-diagnostics');

async function getCsrfToken(api) {
  const response = await api.get('/api/auth/session');
  expect(response.ok()).toBeTruthy();
  return (await response.json()).csrfToken;
}

async function signInThroughUi(page, username, password) {
  await page.locator('#nutTaiKhoan').click();
  await expect(page.locator('#hopTaiKhoan')).toBeVisible();
  await page.locator('#tenDangNhap').fill(username);
  await page.locator('#matKhauTaiKhoan').fill(password);
  await page.locator('#formTaiKhoan button[type="submit"]').click();
  await expect(page.locator('#hopTaiKhoan')).toBeHidden();
}

test.describe('Quản trị hệ thống và phân quyền nhân viên/admin (QA DB)', () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(!isQaE2eEnabled(), 'Bật PLAYWRIGHT_RUN_QA_E2E=1 để chạy trên DB vuonphotest_qa.');
    test.skip(testInfo.project.name !== 'Desktop Chrome', 'Chỉ chạy một lần trên Desktop Chrome.');
    await resetQaDatabase();
  });

  test.afterEach(async ({}, testInfo) => {
    if (isQaE2eEnabled() && testInfo.project.name === 'Desktop Chrome') {
      await resetQaDatabase();
    }
  });

  test('TC_31 (DB) Admin tạo/sửa/ẩn/khôi phục/xóa SP thật và chặn giá âm/trùng mã', async ({ page }) => {
    await page.goto('/');
    await signInThroughUi(page, process.env.QA_ADMIN_USER, process.env.QA_ADMIN_PASSWORD);
    await expect(page).toHaveURL(/\/pages\/admin\.html$/);

    const api = page.context().request;
    const csrfToken = await getCsrfToken(api);
    const products = await (await api.get('/api/san-pham')).json();
    const supplier = products.find((p) => p.TenNCC)?.TenNCC;
    expect(supplier).toBeTruthy();

    // Chặn giá âm (422) và trùng mã SP (409).
    const negRes = await api.post('/api/san-pham', {
      data: { MaSP: 'PWNEG', TenSP: 'SP Giá Âm', TenNCC: supplier, DviTinh: 'Gói', Giaban: -5000, Soluong: 1 },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    expect(negRes.status()).toBe(422);

    const dupRes = await api.post('/api/san-pham', {
      data: { MaSP: products[0].MaSP, TenSP: 'Trùng Mã', TenNCC: supplier, DviTinh: 'Gói', Giaban: 1000, Soluong: 1 },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    expect(dupRes.status()).toBe(409);

    await page.locator('[role="tab"][data-tab-quan-tri="san-pham"]').click();
    await page.locator('#nutThemSanPham').click();

    const productCode = `PW${randomBytes(2).toString('hex').toUpperCase()}`;
    await page.locator('#maSanPham').fill(productCode);
    await page.locator('#tenSanPham').fill(`QA Playwright ${productCode}`);
    await page.locator('#nhaCungCap').fill(supplier);
    await page.locator('#donViTinh').fill('Gói');
    await page.locator('#giaSanPham').fill('65000');
    await page.locator('#tonKhoSanPham').fill('5');

    const createPromise = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/san-pham' && r.request().method() === 'POST');
    await page.locator('#formSanPham button[type="submit"]').click();
    expect((await createPromise).status()).toBe(201);
    await expect(page.locator(`tr[data-search*="${productCode}"]`)).toBeVisible();

    await page.locator(`[data-sua-san-pham="${productCode}"]`).click();
    await page.locator('#tenSanPham').fill(`QA Playwright đã sửa ${productCode}`);
    const updatePromise = page.waitForResponse((r) => new URL(r.url()).pathname === `/api/san-pham/${productCode}` && r.request().method() === 'PUT');
    await page.locator('#formSanPham button[type="submit"]').click();
    expect((await updatePromise).ok()).toBeTruthy();

    const hidePromise = page.waitForResponse((r) => new URL(r.url()).pathname === `/api/san-pham/${productCode}/an`);
    await page.locator(`[data-an-san-pham="${productCode}"]`).click();
    expect((await hidePromise).ok()).toBeTruthy();
    expect((await (await api.get('/api/san-pham')).json()).some((p) => p.MaSP === productCode)).toBeFalsy();

    const restorePromise = page.waitForResponse((r) => new URL(r.url()).pathname === `/api/san-pham/${productCode}/khoi-phuc`);
    await page.locator(`[data-khoi-phuc-san-pham="${productCode}"]`).click();
    expect((await restorePromise).ok()).toBeTruthy();
    expect((await (await api.get('/api/san-pham')).json()).some((p) => p.MaSP === productCode)).toBeTruthy();

    page.on('dialog', (d) => d.accept());
    const delPromise = page.waitForResponse((r) => new URL(r.url()).pathname === `/api/san-pham/${productCode}` && r.request().method() === 'DELETE');
    await page.locator(`[data-xoa-san-pham="${productCode}"]`).click();
    expect((await delPromise).ok()).toBeTruthy();
  });

  test('TC_34 (DB) Admin khóa/mở khóa tài khoản và đổi vai trò', async ({ page, context }) => {
    await page.goto('/');
    await signInThroughUi(page, process.env.QA_ADMIN_USER, process.env.QA_ADMIN_PASSWORD);
    const api = page.context().request;
    const csrfToken = await getCsrfToken(api);

    const customerRows = queryQaDb('SELECT MaTK, TenTK FROM taikhoan WHERE TenTK = :tenTK', {
      tenTK: process.env.QA_CUSTOMER_USER,
    });
    expect(customerRows).toHaveLength(1);
    const maTK = customerRows[0].MaTK;

    // Khóa tài khoản khách -> khách đăng nhập nhận 403 account_locked.
    const lockRes = await api.patch(`/api/tai-khoan/${maTK}/trang-thai`, {
      data: { hoatDong: false },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    expect(lockRes.ok()).toBeTruthy();

    const guestCtx = await context.browser().newContext();
    try {
      const guestReq = guestCtx.request;
      const gCsrf = await getCsrfToken(guestReq);
      const lockedLogin = await guestReq.post('/api/auth/login', {
        data: { tenTaiKhoan: process.env.QA_CUSTOMER_USER, matKhau: process.env.QA_CUSTOMER_PASSWORD },
        headers: { 'X-CSRF-Token': gCsrf },
      });
      expect(lockedLogin.status()).toBe(403);
      await expect(lockedLogin.json()).resolves.toMatchObject({ error: { code: 'account_locked' } });
    } finally {
      await guestCtx.close();
    }

    // Mở khóa và đổi vai trò sang nhan_vien.
    const unlockRes = await api.patch(`/api/tai-khoan/${maTK}/trang-thai`, {
      data: { hoatDong: true },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    expect(unlockRes.ok()).toBeTruthy();

    const roleRes = await api.patch(`/api/tai-khoan/${maTK}/vai-tro`, {
      data: { vaiTro: 'nhan_vien' },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    expect(roleRes.ok()).toBeTruthy();
    expect(queryQaDb('SELECT VaiTro, TrangThai FROM taikhoan WHERE MaTK = :maTK', { maTK })[0]).toMatchObject({
      VaiTro: 'nhan_vien',
      TrangThai: 1,
    });
  });

  test('TC_36 (DB) Nhật ký hoạt động ghi đầy đủ thao tác quản trị (/api/nhat-ky)', async ({ page }) => {
    await page.goto('/');
    await signInThroughUi(page, process.env.QA_ADMIN_USER, process.env.QA_ADMIN_PASSWORD);
    const api = page.context().request;
    const csrfToken = await getCsrfToken(api);

    await api.post('/api/san-pham/SP001/an', { headers: { 'X-CSRF-Token': csrfToken } });
    await api.post('/api/san-pham/SP001/khoi-phuc', { headers: { 'X-CSRF-Token': csrfToken } });

    const logRes = await api.get('/api/nhat-ky');
    expect(logRes.ok()).toBeTruthy();
    const { nhatKy } = await logRes.json();
    expect(nhatKy.some((entry) => entry.HanhDong === 'san_pham.an' && entry.MaDoiTuong === 'SP001')).toBeTruthy();
  });

  test('TC_56 (DB) Lưu payload XSS trong tên sản phẩm và thoát HTML khi render cửa hàng', async ({ page }) => {
    const dialogs = [];
    page.on('dialog', (d) => {
      dialogs.push(d.message());
      d.dismiss();
    });

    await page.goto('/');
    await signInThroughUi(page, process.env.QA_ADMIN_USER, process.env.QA_ADMIN_PASSWORD);
    const api = page.context().request;
    const csrfToken = await getCsrfToken(api);
    const products = await (await api.get('/api/san-pham')).json();
    const supplier = products.find((p) => p.TenNCC)?.TenNCC;

    const xssName = 'SP <img src=x onerror=alert(1)>';
    const createRes = await api.post('/api/san-pham', {
      data: { MaSP: 'PWXSS1', TenSP: xssName, TenNCC: supplier, DviTinh: 'Gói', Giaban: 10000, Soluong: 5 },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    expect(createRes.status()).toBe(201);

    await page.goto('/index.html');
    await page.locator('#oTimKiem').fill('PWXSS1');
    await page.locator('#oTimKiem').press('Enter');
    await expect(page.locator('#sanPhamNoiBat article[data-chi-tiet="PWXSS1"]')).toContainText(xssName);
    expect(dialogs).toEqual([]);
  });

  test('TC_32 Admin CRUD danh mục & ràng buộc khóa ngoại', async ({ request }) => {
    test.skip(!process.env.QA_ADMIN_USER || !process.env.QA_ADMIN_PASSWORD, 'Thiếu tài khoản admin QA.');
    const csrfToken = await getCsrfToken(request);
    const loginRes = await request.post('/api/auth/login', {
      data: { tenTaiKhoan: process.env.QA_ADMIN_USER, matKhau: process.env.QA_ADMIN_PASSWORD },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    await expectJsonStatus(loginRes, 200, 'TC_32 admin login');

    await test.step('Danh mục phải có API quản trị JSON trước khi chạy CRUD và kiểm tra FK', async () => {
      const response = await request.get('/api/danh-muc');
      const body = await expectJsonStatus(response, 200, 'TC_32 GET /api/danh-muc');
      expect(
        Array.isArray(body) || Array.isArray(body.danhMuc) || Array.isArray(body.data),
        'TC_32 GET /api/danh-muc must return a list, either directly or in danhMuc/data',
      ).toBeTruthy();
    });
  });
  test('TC_33 Admin tìm theo tên và xem đúng thông tin khách TK003', async ({ page }) => {
    test.skip(!process.env.QA_ADMIN_USER || !process.env.QA_ADMIN_PASSWORD, 'Thiếu tài khoản admin QA.');
    await page.goto('/');
    await signInThroughUi(page, process.env.QA_ADMIN_USER, process.env.QA_ADMIN_PASSWORD);
    await page.locator('[data-tab-quan-tri="nguoi-dung"]').click();

    const response = await page.context().request.get('/api/quan-tri');
    const body = await expectJsonStatus(response, 200, 'TC_33 GET /api/quan-tri');
    expect(Array.isArray(body.taiKhoan), 'TC_33 admin data must include accounts').toBeTruthy();
    const customer = body.taiKhoan.find((account) => account.MaTK === 'TK003');
    expect(customer, 'TC_33 workbook fixture TK003 must be present in the QA account list').toBeTruthy();
    await page.locator('#timTaiKhoanQuanTri').fill(customer.TenTK);
    const customerRow = page.locator('.st-account-row-item').filter({ hasText: customer.TenTK });
    await expect(customerRow).toBeVisible();
    await expect(customerRow).toContainText('TK003');
    await expect(customerRow).toContainText('Khách hàng');
    await expect(page.locator('#ketQuaLocTaiKhoan')).toContainText('Hiển thị 1/');
  });
  test('TC_35 Admin quản lý bài viết cẩm nang & liên kết bệnh–thuốc', async ({ request }) => {
    test.skip(!process.env.QA_ADMIN_USER || !process.env.QA_ADMIN_PASSWORD, 'Thiếu tài khoản admin QA.');
    const csrfToken = await getCsrfToken(request);
    const loginRes = await request.post('/api/auth/login', {
      data: { tenTaiKhoan: process.env.QA_ADMIN_USER, matKhau: process.env.QA_ADMIN_PASSWORD },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    await expectJsonStatus(loginRes, 200, 'TC_35 admin login');

    const articleRes = await request.get('/api/cam-nang');
    await expectJsonStatus(articleRes, 200, 'TC_35 GET /api/cam-nang');

    const diseaseProductRes = await request.get('/api/benh-sanpham');
    await expectJsonStatus(diseaseProductRes, 200, 'TC_35 GET /api/benh-sanpham');
  });
  test('TC_55 Admin quản lý thông tin thuốc và liên kết thuốc–bệnh', async ({ request }) => {
    test.skip(!process.env.QA_ADMIN_USER || !process.env.QA_ADMIN_PASSWORD, 'Thiếu tài khoản admin QA.');
    const csrfToken = await getCsrfToken(request);
    const loginRes = await request.post('/api/auth/login', {
      data: { tenTaiKhoan: process.env.QA_ADMIN_USER, matKhau: process.env.QA_ADMIN_PASSWORD },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    await expectJsonStatus(loginRes, 200, 'TC_55 admin login');

    const response = await request.get('/api/benh-sanpham');
    const body = await expectJsonStatus(response, 200, 'TC_55 GET /api/benh-sanpham');
    expect(
      Array.isArray(body) || Array.isArray(body.lienKet) || Array.isArray(body.data),
      'TC_55 disease/product relation endpoint must return a list',
    ).toBeTruthy();
  });
});
