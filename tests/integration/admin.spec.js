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

  test('TC_32 Admin quản lý danh mục sản phẩm qua /api/san-pham và kiểm tra phân loại', async ({ request }) => {
    test.skip(!process.env.QA_ADMIN_USER || !process.env.QA_ADMIN_PASSWORD, 'Thiếu tài khoản admin QA.');
    const csrfToken = await getCsrfToken(request);
    const loginRes = await request.post('/api/auth/login', {
      data: { tenTaiKhoan: process.env.QA_ADMIN_USER, matKhau: process.env.QA_ADMIN_PASSWORD },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    const loginBody = await expectJsonStatus(loginRes, 200, 'TC_32 admin login');

    // Backend phân loại danh mục tự động theo sản phẩm qua /api/san-pham (không có bảng/API /api/danh-muc riêng).
    const listRes = await request.get('/api/san-pham?tatca=1');
    const products = await expectJsonStatus(listRes, 200, 'TC_32 GET /api/san-pham?tatca=1');
    expect(Array.isArray(products) && products.length > 0, 'TC_32 expected non-empty product list').toBeTruthy();
    expect(products.every((item) => typeof item.DanhMuc === 'string' && item.DanhMuc.length > 0)).toBeTruthy();

    const sampleSupplier = products.find((item) => item.TenNCC)?.TenNCC;
    expect(sampleSupplier, 'TC_32 requires at least one seeded supplier name').toBeTruthy();
    const maSP = 'PWDM01';
    const createRes = await request.post('/api/san-pham', {
      data: {
        MaSP: maSP,
        TenSP: 'Giá thể trồng lan QA',
        DviTinh: 'Bao',
        Giaban: 45000,
        Soluong: 10,
        TenNCC: sampleSupplier,
      },
      headers: { 'X-CSRF-Token': loginBody.csrfToken },
    });
    const created = await expectJsonStatus(createRes, 201, 'TC_32 POST /api/san-pham');
    expect(created.DanhMuc).toBeTruthy();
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
  });
  test('TC_35 Hiển thị Cẩm nang bệnh cây và kiểm tra dữ liệu liên kết bệnh–thuốc trong DB', async ({ page }) => {
    await page.goto('/');
    await page.locator('[data-xem="cam-nang"]:visible').first().click();
    await expect(page.getByRole('heading', { name: 'Cẩm nang bệnh cây' })).toBeVisible();

    // Liên kết bệnh–thuốc trong dự án được lưu tại bảng benh_sanpham và dùng trực tiếp bởi /api/nhan-dien.
    const relations = queryQaDb(
      `SELECT bs.MaBenh, bs.TenBenh, bs.MaSP, s.TenSP
       FROM benh_sanpham bs
       INNER JOIN sanpham s
         ON s.MaSP COLLATE utf8mb4_unicode_ci = bs.MaSP COLLATE utf8mb4_unicode_ci
       WHERE s.DaAn = 0`,
    );
    expect(relations.length, 'TC_35 expected active disease-to-product relations in benh_sanpham').toBeGreaterThan(0);
  });
  test('TC_55 Admin cập nhật thông tin sản phẩm thuốc và xác minh liên kết thuốc–bệnh không trùng', async ({ request }) => {
    test.skip(!process.env.QA_ADMIN_USER || !process.env.QA_ADMIN_PASSWORD, 'Thiếu tài khoản admin QA.');
    const csrfToken = await getCsrfToken(request);
    const loginRes = await request.post('/api/auth/login', {
      data: { tenTaiKhoan: process.env.QA_ADMIN_USER, matKhau: process.env.QA_ADMIN_PASSWORD },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    const loginBody = await expectJsonStatus(loginRes, 200, 'TC_55 admin login');

    const duplicates = queryQaDb(
      `SELECT MaBenh, MaSP, COUNT(*) AS soLan
       FROM benh_sanpham
       GROUP BY MaBenh, MaSP
       HAVING COUNT(*) > 1`,
    );
    expect(duplicates, 'TC_55 benh_sanpham must not contain duplicate (MaBenh, MaSP) pairs').toEqual([]);

    const linkedProducts = queryQaDb(
      `SELECT DISTINCT bs.MaSP
       FROM benh_sanpham bs
       INNER JOIN sanpham s
         ON s.MaSP COLLATE utf8mb4_unicode_ci = bs.MaSP COLLATE utf8mb4_unicode_ci
       WHERE s.DaAn = 0
       LIMIT 1`,
    );
    expect(linkedProducts.length, 'TC_55 requires at least one visible linked product').toBeGreaterThan(0);
    const targetMaSP = linkedProducts[0].MaSP;

    const detailRes = await request.get(`/api/san-pham/${encodeURIComponent(targetMaSP)}`);
    const product = await expectJsonStatus(detailRes, 200, `TC_55 GET /api/san-pham/${targetMaSP}`);

    const updateRes = await request.put(`/api/san-pham/${encodeURIComponent(targetMaSP)}`, {
      data: {
        MaSP: product.MaSP,
        TenSP: `${product.TenSP} (QA)`,
        DviTinh: product.DviTinh || 'Chai',
        Giaban: Number(product.Giaban),
        Soluong: Number(product.Soluong),
        TenNCC: product.TenNCC,
      },
      headers: { 'X-CSRF-Token': loginBody.csrfToken },
    });
    const updated = await expectJsonStatus(updateRes, 200, `TC_55 PUT /api/san-pham/${targetMaSP}`);
    expect(updated.TenSP).toContain('(QA)');
  });
});
