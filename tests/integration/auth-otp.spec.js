const { createHash } = require('node:crypto');
const { test, expect } = require('@playwright/test');
const { isQaE2eEnabled, resetQaDatabase, queryQaDb } = require('../support/qa-database');

async function getCsrfToken(api) {
  const response = await api.get('/api/auth/session');
  expect(response.ok()).toBeTruthy();
  return (await response.json()).csrfToken;
}

test.describe('Đăng ký, OTP email và chống leo thang đặc quyền (QA DB)', () => {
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

  test('TC_21 & TC_22 (DB) Từ chối OTP sai/hết hạn, OTP đúng tạo tài khoản khach_hang (bỏ qua vaiTro=admin)', async ({ request }) => {
    const csrfToken = await getCsrfToken(request);
    const email = `qa_otp_${Date.now()}@example.test`;
    const validOtp = '654321';
    const otpHash = createHash('sha256').update(validOtp).digest('hex');

    // Chèn bản ghi OTP đã hết hạn (phút 10:01) trực tiếp trên DB QA để kiểm tra biên thời gian.
    queryQaDb('DELETE FROM xacnhan_email WHERE Email = :email', { email });
    queryQaDb(
      'INSERT INTO xacnhan_email (Email, token_hash, tao_luc, het_han_luc) VALUES (:email, :hash, NOW(), DATE_SUB(NOW(), INTERVAL 1 MINUTE))',
      { email, hash: otpHash },
    );

    const expiredRes = await request.post('/api/auth/register', {
      data: {
        tenTaiKhoan: 'hacker01',
        email,
        maXacNhan: validOtp,
        matKhau: 'MatKhauHopLe123',
        xacNhanMatKhau: 'MatKhauHopLe123',
        vaiTro: 'admin',
      },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    expect(expiredRes.status()).toBe(422);
    await expect(expiredRes.json()).resolves.toMatchObject({ error: { code: 'invalid_otp' } });

    // Cập nhật OTP còn hạn (còn 10 giây) -> thử OTP sai trước, sau đó dùng OTP đúng + vaiTro='admin'.
    queryQaDb(
      'UPDATE xacnhan_email SET het_han_luc = DATE_ADD(NOW(), INTERVAL 10 SECOND) WHERE Email = :email',
      { email },
    );

    const wrongOtpRes = await request.post('/api/auth/register', {
      data: {
        tenTaiKhoan: 'hacker01',
        email,
        maXacNhan: '000000',
        matKhau: 'MatKhauHopLe123',
        xacNhanMatKhau: 'MatKhauHopLe123',
      },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    expect(wrongOtpRes.status()).toBe(422);

    const registerRes = await request.post('/api/auth/register', {
      data: {
        tenTaiKhoan: 'hacker01',
        email,
        maXacNhan: validOtp,
        matKhau: 'MatKhauHopLe123',
        xacNhanMatKhau: 'MatKhauHopLe123',
        vaiTro: 'admin',
      },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    expect(registerRes.status()).toBe(201);
    const body = await registerRes.json();
    expect(body.nguoiDung.vaiTro).toBe('khach_hang');

    const dbUser = queryQaDb('SELECT VaiTro, EmailDaXacMinh FROM taikhoan WHERE TenTK = :tenTK', {
      tenTK: 'hacker01',
    });
    expect(dbUser).toHaveLength(1);
    expect(dbUser[0].VaiTro).toBe('khach_hang');
    expect(Number(dbUser[0].EmailDaXacMinh)).toBe(1);
  });
});
