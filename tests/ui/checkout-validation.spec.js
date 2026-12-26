const { test, expect } = require('@playwright/test');
const { TEST_USER, installApiMocks, openStore, openCartPage } = require('../helpers');

const productCard = (page, id) => page.locator(`#sanPhamNoiBat article[data-chi-tiet="${id}"]`);

test.describe('Đặt hàng, validation, chống bấm đúp và an toàn giao diện (UI Mock)', () => {
  test('Tải lịch sử đơn hàng và hiển thị thao tác hủy theo trạng thái', async ({ page }) => {
    await installApiMocks(page, {
      user: TEST_USER,
      orders: [
        { MaHD: 'HD-WAIT', Ngaylap: '2026-12-12', trangThai: 'cho_xac_nhan', tong: 25000, dongHang: [] },
        { MaHD: 'HD-SHIP', Ngaylap: '2026-12-12', trangThai: 'dang_giao', tong: 25000, dongHang: [] },
        { MaHD: 'HD-DONE', Ngaylap: '2026-12-12', trangThai: 'hoan_thanh', tong: 25000, dongHang: [] },
      ],
    });
    await page.goto('/');
    await page.locator('[data-xem="don-hang"]:visible').first().click();

    const donCho = page.locator('[data-ma-don-hang="HD-WAIT"]');
    const donDangGiao = page.locator('[data-ma-don-hang="HD-SHIP"]');
    const donHoanThanh = page.locator('[data-ma-don-hang="HD-DONE"]');
    await expect(donCho).toBeVisible();
    await expect(donDangGiao).toBeVisible();
    await expect(donHoanThanh).toBeVisible();
    await expect(donCho.locator('[data-huy-don-hang]')).toBeEnabled();
    await expect(donDangGiao.locator('[data-huy-don-hang]')).toBeDisabled();
    await expect(donHoanThanh.locator('[data-huy-don-hang]')).toHaveCount(0);
  });

  test('TC_13 Chặn đặt hàng khi chưa đăng nhập và từ chối form nhận hàng sai định dạng', async ({ page }) => {
    await openStore(page);
    await openCartPage(page);
    await expect(page.getByRole('heading', { name: 'Giỏ hàng đang trống' })).toBeVisible();
    await page.getByRole('button', { name: 'Tiếp tục mua sắm' }).click();

    await productCard(page, 'SP001').locator('[data-them-gio]').click();
    await openCartPage(page);
    await expect(page.locator('#nutMoDangNhap')).toBeVisible();
    await page.locator('#nutMoDangNhap').click();
    await expect(page.locator('#hopTaiKhoan')).toBeVisible();

    // Khi đã đăng nhập khách: kiểm tra HTML5 validation và không gửi POST khi SĐT sai.
    const state = await openStore(page, { user: TEST_USER });
    await productCard(page, 'SP001').locator('[data-them-gio]').click();
    await openCartPage(page);

    await expect(page.locator('#tenNhanHang')).toHaveAttribute('required', '');
    await expect(page.locator('#dienThoaiNhanHang')).toHaveAttribute('pattern', '[0-9]{8,15}');
    await expect(page.locator('#diaChiNhanHang')).toHaveAttribute('required', '');

    await page.locator('#tenNhanHang').fill('Khách kiểm thử');
    await page.locator('#dienThoaiNhanHang').fill('abc123');
    await page.locator('#diaChiNhanHang').fill('12 Đường Xanh');

    const valid = await page.locator('#formThanhToan').evaluate((form) => form.checkValidity());
    expect(valid).toBeFalsy();
    await page.locator('#formThanhToan').evaluate((form) => form.requestSubmit());
    expect(state.orderPostCount).toBe(0);
  });

  test('TC_14 (UI) Hiển thị tùy chọn VNPay và chống bấm đúp khi đặt đơn COD', async ({ page }) => {
    const state = await openStore(page, {
      user: TEST_USER,
      orderDelayMs: 1_000,
      paymentMethods: [
        { ma: 'cod', ten: 'Thanh toán khi nhận hàng (COD)' },
        { ma: 'vnpay', ten: 'Thanh toán trực tuyến qua VNPay' },
      ],
    });

    await productCard(page, 'SP001').locator('[data-them-gio]').click();
    await openCartPage(page);

    await expect(page.locator('#formThanhToan input[value="vnpay"]')).toBeVisible();
    await page.locator('#formThanhToan input[value="cod"]').check();
    await page.locator('#tenNhanHang').fill('Nguyễn An');
    await page.locator('#dienThoaiNhanHang').fill('0912345678');
    await page.locator('#diaChiNhanHang').fill('12 Đường Xanh, TP. Hồ Chí Minh');

    const submitBtn = page.locator('button[form="formThanhToan"]');
    const orderRequest = page.waitForRequest((request) => (
      new URL(request.url()).pathname === '/api/don-hang' && request.method() === 'POST'
    ));
    await submitBtn.click();
    await orderRequest;
    // Kiểm tra nút chuyển sang trạng thái disabled ngay trong lúc đang gửi, sau đó bấm thêm không gửi trùng.
    await expect(submitBtn).toBeDisabled();
    await submitBtn.click({ force: true });
    await submitBtn.click({ force: true });

    await expect(page.getByRole('heading', { name: 'Đơn hàng của tôi' })).toBeVisible();
    expect(state.orderPostCount).toBe(1);
    expect(state.lastOrderPayload).toMatchObject({
      tenNguoiNhan: 'Nguyễn An',
      soDienThoai: '0912345678',
      diaChiGiao: '12 Đường Xanh, TP. Hồ Chí Minh',
      phuongThucThanhToan: 'cod',
      dongHang: [{ MaSP: 'SP001', SlBan: 1 }],
    });
    await expect(page.locator('#soLuongGio')).toHaveText('0');
  });

  test('TC_15 (UI) Phản hồi lỗi tồn kho từ máy chủ giữ nguyên giỏ hàng', async ({ page }) => {
    const state = await installApiMocks(page, {
      user: TEST_USER,
      orderResponse: {
        status: 422,
        body: { error: { code: 'insufficient_stock', message: 'Một sản phẩm trong giỏ hàng không đủ số lượng tồn kho.' } },
      },
    });
    await page.goto('/');
    await page.evaluate((id) => {
      localStorage.setItem(`vuon_pho_gio_hang_v1_${id}`, JSON.stringify([{ MaSP: 'SP003', soLuong: 3 }]));
    }, TEST_USER.id);
    await page.reload();

    await openCartPage(page);
    await expect(page.locator('#soLuongGio')).toHaveText('3');
    await page.locator('#tenNhanHang').fill('Nguyễn An');
    await page.locator('#dienThoaiNhanHang').fill('0912345678');
    await page.locator('#diaChiNhanHang').fill('12 Đường Xanh');
    await page.locator('#formThanhToan').evaluate((form) => form.requestSubmit());

    await expect(page.locator('#thongBao').first()).toContainText('không đủ số lượng tồn');
    expect(state.orderPostCount).toBe(1);
    await expect(page.locator('#soLuongGio')).toHaveText('3');
  });

  test('TC_56 (UI) Payload XSS qua tìm kiếm và checkout không chạy script, dữ liệu checkout được giữ nguyên', async ({ page }) => {
    const dialogs = [];
    page.on('dialog', (dialog) => {
      dialogs.push(dialog.message());
      dialog.dismiss();
    });

    const xssPayload = '<img src=x onerror=alert(1)>';
    const state = await openStore(page, { user: TEST_USER });

    await page.locator('#oTimKiem').fill(xssPayload);
    await page.locator('#oTimKiem').press('Enter');
    await expect(page.locator('#tieuDeSanPham')).toContainText(xssPayload);
    await page.locator('[data-xoa-bo-loc]').first().click();

    await productCard(page, 'SP001').locator('[data-them-gio]').click();
    await openCartPage(page);
    await page.locator('#tenNhanHang').fill('Khách XSS');
    await page.locator('#dienThoaiNhanHang').fill('0912345678');
    await page.locator('#diaChiNhanHang').fill(xssPayload);
    await page.locator('#formThanhToan').evaluate((form) => form.requestSubmit());

    await expect(page.getByRole('heading', { name: 'Đơn hàng của tôi' })).toBeVisible();
    expect(state.lastOrderPayload.diaChiGiao).toBe(xssPayload);
    expect(dialogs).toEqual([]);
  });

  test('TC_57 (UI) Phiên đăng nhập hết hạn khi đặt hàng (401) không làm mất giỏ hàng', async ({ page }) => {
    await openStore(page, {
      user: TEST_USER,
      orderResponse: {
        status: 401,
        body: { error: { code: 'unauthorized', message: 'Vui lòng đăng nhập để tiếp tục.' } },
      },
    });

    await productCard(page, 'SP001').locator('[data-them-gio]').click();
    await openCartPage(page);
    await page.locator('#tenNhanHang').fill('Nguyễn An');
    await page.locator('#dienThoaiNhanHang').fill('0912345678');
    await page.locator('#diaChiNhanHang').fill('12 Đường Xanh');
    await page.locator('#formThanhToan').evaluate((form) => form.requestSubmit());

    await expect(page.locator('#thongBao').first()).toContainText('Vui lòng đăng nhập');
    await expect(page.locator('#soLuongGio')).toHaveText('1');
  });
});
