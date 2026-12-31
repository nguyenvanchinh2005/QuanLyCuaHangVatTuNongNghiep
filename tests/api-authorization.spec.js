const { test, expect } = require('@playwright/test');
const ngrokHeaders = { 'ngrok-skip-browser-warning': '1' };

test.describe('Vườn Phố — phân quyền và API không cần dữ liệu ghi', () => {
  test('API quản trị từ chối khách chưa đăng nhập', async ({ request }) => {
    const response = await request.get('/api/quan-tri', { headers: ngrokHeaders });
    expect(response.status()).toBe(401);
    await expect(response.json()).resolves.toMatchObject({ error: { code: 'unauthorized' } });
  });

  test('API tạo sản phẩm từ chối yêu cầu ẩn danh', async ({ request }) => {
    const response = await request.post('/api/san-pham', {
      data: { MaSP: 'TEST01', TenSP: 'Sản phẩm kiểm thử', Giaban: 1000, Soluong: 1 },
      headers: ngrokHeaders,
    });
    expect([401, 403]).toContain(response.status());
  });

  test('Phiên API cấp CSRF token và cookie phiên có thuộc tính bảo vệ', async ({ request }) => {
    const response = await request.get('/api/auth/session', { headers: ngrokHeaders });
    expect(response.ok()).toBeTruthy();
    const body = await response.json();
    expect(body.nguoiDung).toBeNull();
    expect(body.csrfToken).toMatch(/^[a-f0-9]{64}$/);
    const cookie = response.headers()['set-cookie'] || '';
    expect(cookie).toContain('HttpOnly');
    expect(cookie.toLowerCase()).toContain('samesite=lax');
  });

  test('API gửi OTP từ chối request thiếu CSRF token', async ({ request }) => {
    await request.get('/api/auth/session', { headers: ngrokHeaders });
    const response = await request.post('/api/auth/send-otp', {
      data: { email: 'student@example.test', mucDich: 'dang_ky' },
      headers: ngrokHeaders,
    });
    expect(response.status()).toBe(403);
    await expect(response.json()).resolves.toMatchObject({ error: { code: 'invalid_csrf_token' } });
  });

  test('TC_43 API gửi OTP từ chối CSRF token không hợp lệ trước khi gửi thư', async ({ request }) => {
    await request.get('/api/auth/session', { headers: ngrokHeaders });
    const response = await request.post('/api/auth/send-otp', {
      data: { email: 'student@example.test', mucDich: 'dang_ky' },
      headers: { ...ngrokHeaders, 'X-CSRF-Token': 'invalid-test-token' },
    });
    expect(response.status()).toBe(403);
    await expect(response.json()).resolves.toMatchObject({ error: { code: 'invalid_csrf_token' } });
  });

  test('API đơn hàng và hồ sơ từ chối truy cập khi chưa đăng nhập', async ({ request }) => {
    const [orders, profile] = await Promise.all([
      request.get('/api/don-hang', { headers: ngrokHeaders }),
      request.get('/api/ho-so', { headers: ngrokHeaders }),
    ]);
    expect(orders.status()).toBe(401);
    expect(profile.status()).toBe(401);
  });

  test('Sai phương thức HTTP được trả về 405 có Allow header', async ({ request }) => {
    const response = await request.put('/api/auth/session', { headers: ngrokHeaders });
    expect(response.status()).toBe(405);
    expect(response.headers().allow).toBe('GET');
  });
});
