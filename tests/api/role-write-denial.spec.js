const { test, expect } = require('@playwright/test');
const { isQaE2eEnabled } = require('../support/qa-database');

async function signInAsQaStaff(request) {
  const sessionResponse = await request.get('/api/auth/session');
  expect(sessionResponse.ok()).toBeTruthy();
  const session = await sessionResponse.json();

  const loginResponse = await request.post('/api/auth/login', {
    data: {
      tenTaiKhoan: process.env.QA_STAFF_USER,
      matKhau: process.env.QA_STAFF_PASSWORD,
    },
    headers: { 'X-CSRF-Token': session.csrfToken },
  });
  expect(loginResponse.status()).toBe(200);
  const login = await loginResponse.json();
  expect(login.nguoiDung.vaiTro).toBe('nhan_vien');
  return login.csrfToken;
}

test('TC_30 (Security) Nhân viên bị từ chối các API ghi/xem dữ liệu admin', async ({ request }) => {
  test.skip(!isQaE2eEnabled(), 'Chỉ chạy với cấu hình DB QA local.');
  test.skip(!process.env.QA_STAFF_USER || !process.env.QA_STAFF_PASSWORD, 'Thiếu tài khoản nhân viên QA.');

  const csrfToken = await signInAsQaStaff(request);
  const adminDataResponse = await request.get('/api/quan-tri');
  expect(adminDataResponse.ok()).toBeTruthy();
  const adminData = await adminDataResponse.json();
  expect(Array.isArray(adminData.donHang)).toBeTruthy();
  expect(adminData.taiKhoan).toEqual([]);

  const deleteProductResponse = await request.delete('/api/san-pham/SP001', {
    headers: { 'X-CSRF-Token': csrfToken },
  });
  expect(deleteProductResponse.status()).toBe(403);

  const logsResponse = await request.get('/api/nhat-ky');
  expect(logsResponse.status()).toBe(403);

  const createAccountResponse = await request.post('/api/tai-khoan', {
    data: { tenTaiKhoan: 'qa_blocked_staff', matKhau: 'MatKhauHopLe123' },
    headers: { 'X-CSRF-Token': csrfToken },
  });
  expect(createAccountResponse.status()).toBe(403);

  const updateOrderResponse = await request.patch('/api/don-hang/HD001', {
    data: { trangThai: 'dang_xu_ly' },
    headers: { 'X-CSRF-Token': csrfToken },
  });
  expect(updateOrderResponse.status()).toBe(403);
});
