const { test, expect } = require('@playwright/test');

const ngrokHeaders = { 'ngrok-skip-browser-warning': '1' };

async function fetchCsrfToken(request) {
  const sessionRes = await request.get('/api/auth/session', { headers: ngrokHeaders });
  expect(sessionRes.ok()).toBeTruthy();
  const session = await sessionRes.json();
  expect(session.csrfToken).toMatch(/^[a-f0-9]{64}$/);
  return session.csrfToken;
}

test.describe('Bảo mật API, biên dữ liệu đầu vào và chặn lộ cấu hình (không ghi DB)', () => {
  test('TC_20 Biên độ dài tên tài khoản 2 và 33 ký tự bị API từ chối (422)', async ({ request }) => {
    const csrfToken = await fetchCsrfToken(request);

    for (const invalidUsername of ['ab', 'a'.repeat(33), 'ten co dau cach']) {
      const response = await request.post('/api/auth/register', {
        data: {
          tenTaiKhoan: invalidUsername,
          email: 'qa_boundary@example.test',
          maXacNhan: '123456',
          matKhau: 'MatKhauHopLe123',
          xacNhanMatKhau: 'MatKhauHopLe123',
        },
        headers: { ...ngrokHeaders, 'X-CSRF-Token': csrfToken },
      });
      expect(response.status()).toBe(422);
      await expect(response.json()).resolves.toMatchObject({ error: { code: 'invalid_input' } });
    }
  });

  test('TC_43 API xác thực từ chối khi thiếu hoặc sai X-CSRF-Token', async ({ request }) => {
    await fetchCsrfToken(request);

    for (const endpoint of ['/api/auth/login', '/api/auth/register', '/api/auth/reset-password']) {
      const missingRes = await request.post(endpoint, {
        data: { tenTaiKhoan: 'nobody', matKhau: '12345678' },
        headers: ngrokHeaders,
      });
      expect(missingRes.status()).toBe(403);
      await expect(missingRes.json()).resolves.toMatchObject({ error: { code: 'invalid_csrf_token' } });

      const invalidRes = await request.post(endpoint, {
        data: { tenTaiKhoan: 'nobody', matKhau: '12345678' },
        headers: { ...ngrokHeaders, 'X-CSRF-Token': '0'.repeat(64) },
      });
      expect(invalidRes.status()).toBe(403);
      await expect(invalidRes.json()).resolves.toMatchObject({ error: { code: 'invalid_csrf_token' } });
    }
  });

  test('TC_44 Payload SQL injection qua URL sản phẩm và đăng nhập không vượt xác thực hoặc trả bảng', async ({ request }) => {
    const csrfToken = await fetchCsrfToken(request);
    const sqliPayload = "VT01' OR '1'='1";

    const productRes = await request.get(`/api/san-pham/${encodeURIComponent(sqliPayload)}`, {
      headers: ngrokHeaders,
    });
    expect(productRes.status()).toBe(404);
    await expect(productRes.json()).resolves.toMatchObject({ error: { code: 'product_not_found' } });

    const loginRes = await request.post('/api/auth/login', {
      data: { tenTaiKhoan: "' OR '1'='1", matKhau: "' OR '1'='1" },
      headers: { ...ngrokHeaders, 'X-CSRF-Token': csrfToken },
    });
    expect([401, 422]).toContain(loginRes.status());
    const loginBody = await loginRes.json();
    expect(loginBody.nguoiDung).toBeUndefined();
  });

  test('TC_58 Các tệp cấu hình nhạy cảm (.env, database.php) bị chặn truy cập qua HTTP', async ({ request }) => {
    for (const sensitivePath of ['/.env', '/.env.example', '/server/src/config/database.php', '/server/.env']) {
      const res = await request.get(sensitivePath, { headers: ngrokHeaders });
      expect([403, 404]).toContain(res.status());
      const text = await res.text();
      expect(text).not.toContain('DB_PASSWORD=');
      expect(text).not.toContain('VNPAY_HASH_SECRET=');
    }
  });
});
