const { test, expect } = require('@playwright/test');
const { isQaE2eEnabled, resetQaDatabase, queryQaDb } = require('../support/qa-database');

async function getCsrfToken(api) {
  const response = await api.get('/api/auth/session');
  expect(response.ok()).toBeTruthy();
  const session = await response.json();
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

test.describe('Xác thực, khóa đăng nhập, RBAC và hồ sơ (QA DB)', () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(!isQaE2eEnabled(), 'Bật PLAYWRIGHT_RUN_QA_E2E=1 để chạy trên DB vuonphotest_qa.');
    test.skip(testInfo.project.name !== 'Desktop Chrome', 'Test QA DB chỉ chạy một lần trên Desktop Chrome.');
    await resetQaDatabase();
  });

  test.afterEach(async ({}, testInfo) => {
    if (isQaE2eEnabled() && testInfo.project.name === 'Desktop Chrome') {
      await resetQaDatabase();
    }
  });

  test('TC_23 (DB) Khóa đăng nhập tạm thời sau 5 lần nhập sai mật khẩu trên cùng phiên', async ({ page }) => {
    await page.goto('/');
    const api = page.context().request;
    const csrfToken = await getCsrfToken(api);
    const wrongPassword = `${process.env.QA_CUSTOMER_PASSWORD}-wrong`;

    for (let attempt = 1; attempt <= 4; attempt += 1) {
      const response = await api.post('/api/auth/login', {
        data: { tenTaiKhoan: process.env.QA_CUSTOMER_USER, matKhau: wrongPassword },
        headers: { 'X-CSRF-Token': csrfToken },
      });
      expect(response.status()).toBe(401);
    }

    const fifthAttempt = await api.post('/api/auth/login', {
      data: { tenTaiKhoan: process.env.QA_CUSTOMER_USER, matKhau: wrongPassword },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    expect(fifthAttempt.status()).toBe(429);

    const sixthCorrectAttempt = await api.post('/api/auth/login', {
      data: {
        tenTaiKhoan: process.env.QA_CUSTOMER_USER,
        matKhau: process.env.QA_CUSTOMER_PASSWORD,
      },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    expect(sixthCorrectAttempt.status()).toBe(429);
  });

  test('TC_24 (DB) Đăng nhập đúng xóa bộ đếm sai, đổi mật khẩu và đăng xuất thu hồi phiên', async ({ page }) => {
    await page.goto('/');
    const api = page.context().request;
    let csrfToken = await getCsrfToken(api);

    for (let attempt = 1; attempt <= 3; attempt += 1) {
      const res = await api.post('/api/auth/login', {
        data: {
          tenTaiKhoan: process.env.QA_CUSTOMER_USER,
          matKhau: `${process.env.QA_CUSTOMER_PASSWORD}-wrong`,
        },
        headers: { 'X-CSRF-Token': csrfToken },
      });
      expect(res.status()).toBe(401);
    }

    const loginRes = await api.post('/api/auth/login', {
      data: {
        tenTaiKhoan: process.env.QA_CUSTOMER_USER,
        matKhau: process.env.QA_CUSTOMER_PASSWORD,
      },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    expect(loginRes.ok()).toBeTruthy();
    csrfToken = (await loginRes.json()).csrfToken;

    const newPass = 'MatKhauMoiQA2026!';
    const changePassRes = await api.post('/api/auth/change-password', {
      data: {
        matKhauCu: process.env.QA_CUSTOMER_PASSWORD,
        matKhauMoi: newPass,
        xacNhanMatKhau: newPass,
      },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    expect(changePassRes.ok()).toBeTruthy();

    const logoutRes = await api.post('/api/auth/logout', {
      data: {},
      headers: { 'X-CSRF-Token': csrfToken },
    });
    expect(logoutRes.ok()).toBeTruthy();
    const sessionRes = await api.get('/api/auth/session');
    expect(sessionRes.ok()).toBeTruthy();
    const loggedOutSession = await sessionRes.json();
    expect(loggedOutSession.nguoiDung).toBeNull();
    csrfToken = loggedOutSession.csrfToken;

    // Sai 2 lần không bị khóa vì bộ đếm trước đó đã được reset.
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      const res = await api.post('/api/auth/login', {
        data: { tenTaiKhoan: process.env.QA_CUSTOMER_USER, matKhau: 'sai-lan-sau' },
        headers: { 'X-CSRF-Token': csrfToken },
      });
      expect(res.status()).toBe(401);
    }

    // Đăng nhập bằng mật khẩu mới thành công.
    const loginNewRes = await api.post('/api/auth/login', {
      data: { tenTaiKhoan: process.env.QA_CUSTOMER_USER, matKhau: newPass },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    expect(loginNewRes.status()).toBe(200);
  });

  test('TC_25 (DB) Điều hướng theo vai trò thật và giữ trang cửa hàng khi Admin F5', async ({ page }) => {
    await page.goto('/');
    await signInThroughUi(page, process.env.QA_ADMIN_USER, process.env.QA_ADMIN_PASSWORD);
    await expect(page).toHaveURL(/\/pages\/admin\.html$/);

    await page.goto('/index.html');
    await expect(page.locator('#sanPhamNoiBat')).toBeVisible();
    await page.reload();
    await expect(page).toHaveURL(/\/index\.html$/);

    if (process.env.QA_STAFF_USER && process.env.QA_STAFF_PASSWORD) {
      await page.locator('#nutTaiKhoan').click();
      await page.locator('#nutDangXuat').click();
      await signInThroughUi(page, process.env.QA_STAFF_USER, process.env.QA_STAFF_PASSWORD);
      await expect(page).toHaveURL(/\/pages\/nhan-vien\.html$/);
    }
  });

  test('TC_49 (DB) Xem và cập nhật hồ sơ cá nhân (/api/ho-so) lưu vào MySQL', async ({ page }) => {
    await page.goto('/');
    await signInThroughUi(page, process.env.QA_CUSTOMER_USER, process.env.QA_CUSTOMER_PASSWORD);
    const api = page.context().request;
    const csrfToken = await getCsrfToken(api);

    // SĐT sai bị từ chối 422.
    const invalidRes = await api.put('/api/ho-so', {
      data: { hoTen: 'Khách QA', soDienThoai: 'abc123', diaChi: '12 Đường Xanh' },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    expect(invalidRes.status()).toBe(422);

    // Cập nhật hợp lệ -> lưu vào bảng khachhang.
    const validRes = await api.put('/api/ho-so', {
      data: { hoTen: 'Nguyễn Văn QA', soDienThoai: '0987654321', diaChi: '99 Đường Nông Nghiệp' },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    expect(validRes.ok()).toBeTruthy();

    const profileRes = await api.get('/api/ho-so');
    expect(profileRes.ok()).toBeTruthy();
    await expect(profileRes.json()).resolves.toMatchObject({
      hoTen: 'Nguyễn Văn QA',
      soDienThoai: '0987654321',
      diaChi: '99 Đường Nông Nghiệp',
    });

    const dbRows = queryQaDb(
      `SELECT k.TenKH, k.SDT, k.DiaChi
       FROM taikhoan t
       INNER JOIN khachhang k ON k.MaKH = t.MaKH
       WHERE t.TenTK = :tenTK`,
      { tenTK: process.env.QA_CUSTOMER_USER },
    );
    expect(dbRows[0]).toMatchObject({
      TenKH: 'Nguyễn Văn QA',
      SDT: '0987654321',
      DiaChi: '99 Đường Nông Nghiệp',
    });
  });
});
