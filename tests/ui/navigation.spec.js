const { test, expect } = require('@playwright/test');
const { TEST_USER, STAFF_USER, ADMIN_USER, installApiMocks } = require('../helpers');

test.describe('Điều hướng theo vai trò và màn hình quản trị (UI Mock)', () => {
  test('TC_25 (UI) Nhân viên và Admin mở đúng trang quản trị; Admin F5 ở store vẫn ở lại store', async ({ page }) => {
    await installApiMocks(page, { user: STAFF_USER });
    await page.goto('/pages/nhan-vien.html');
    await expect(page.locator('body')).toHaveAttribute('data-vai-tro-yeu-cau', 'nhan_vien');
    await expect(page.locator('#noi-dung')).toContainText('Staff Workspace');

    await installApiMocks(page, { user: ADMIN_USER });
    await page.goto('/pages/admin.html');
    await expect(page.locator('body')).toHaveAttribute('data-vai-tro-yeu-cau', 'admin');
    await expect(page.locator('#noi-dung')).toContainText('Admin Workspace');

    // Admin chuyển về cửa hàng và nhấn F5 -> không bị đẩy ngược về admin.html.
    await page.goto('/index.html');
    await expect(page.locator('#sanPhamNoiBat')).toBeVisible();
    await page.reload();
    await expect(page).toHaveURL(/\/index\.html$/);
    await expect(page.locator('#sanPhamNoiBat')).toBeVisible();
  });

  test('TC_25 (UI) Khách vãng lai và khách hàng mở trang quản trị bị chặn chuyển về cửa hàng', async ({ page }) => {
    await installApiMocks(page);
    await page.goto('/pages/admin.html');
    await expect(page).toHaveURL(/\/index\.html$/);
    await expect(page.locator('#sanPhamNoiBat')).toBeVisible();

    await installApiMocks(page, { user: TEST_USER });
    await page.goto('/pages/admin.html');
    await expect(page).toHaveURL(/\/index\.html$/);
    await expect(page.locator('#sanPhamNoiBat')).toBeVisible();
  });

  test('TC_30 (UI) Giao diện nhân viên ẩn tab Tài khoản/Nhật ký, nút xóa SP và thao tác cập nhật đơn', async ({ page }) => {
    await installApiMocks(page, {
      user: STAFF_USER,
      orders: [
        {
          MaHD: 'HD001',
          khach: 'Khách A',
          Ngaylap: '2026-12-12',
          phuongThuc: 'cod',
          tong: 50000,
          trangThai: 'cho_xac_nhan',
          trangThaiThanhToan: 'cho_thanh_toan',
        },
      ],
    });
    await page.goto('/pages/nhan-vien.html');

    await expect(page.locator('[data-tab-quan-tri="nguoi-dung"]')).toHaveCount(0);
    await expect(page.locator('[data-tab-quan-tri="nhat-ky"]')).toHaveCount(0);

    await page.locator('[role="tab"][data-tab-quan-tri="san-pham"]').click();
    await expect(page.locator('[data-xoa-san-pham]')).toHaveCount(0);

    await page.locator('[role="tab"][data-tab-quan-tri="don-hang"]').click();
    await expect(page.locator('.st-order-row')).toHaveCount(1);
    await expect(page.locator('[data-cap-nhat-trang-thai]')).toHaveCount(0);
  });

  test('TC_31 (UI) Admin thêm, sửa, ẩn, khôi phục và xóa sản phẩm trên modal', async ({ page }) => {
    await installApiMocks(page, { user: ADMIN_USER });
    await page.goto('/pages/admin.html');

    await page.locator('[role="tab"][data-tab-quan-tri="san-pham"]').click();
    await page.locator('#nutThemSanPham').click();
    await expect(page.locator('#hopSanPham')).toBeVisible();

    await page.locator('#maSanPham').fill('SPUI1');
    await page.locator('#tenSanPham').fill('Phân bón UI Test');
    await page.locator('#nhaCungCap').fill('Bình Điền');
    await page.locator('#donViTinh').fill('Gói');
    await page.locator('#giaSanPham').fill('35000');
    await page.locator('#tonKhoSanPham').fill('10');
    await page.locator('#formSanPham button[type="submit"]').click();

    await expect(page.locator('tr[data-search*="SPUI1"]')).toBeVisible();

    await page.locator('[data-sua-san-pham="SPUI1"]').click();
    await page.locator('#tenSanPham').fill('Phân bón UI Test Đã Sửa');
    await page.locator('#formSanPham button[type="submit"]').click();
    await expect(page.locator('tr[data-search*="SPUI1"]')).toContainText('Phân bón UI Test Đã Sửa');

    await page.locator('[data-an-san-pham="SPUI1"]').click();
    await expect(page.locator('tr[data-search*="SPUI1"]')).toContainText('Đã ẩn');

    await page.locator('[data-khoi-phuc-san-pham="SPUI1"]').click();
    await expect(page.locator('[data-an-san-pham="SPUI1"]')).toBeVisible();

    page.on('dialog', (dialog) => dialog.accept());
    await page.locator('[data-xoa-san-pham="SPUI1"]').click();
    await expect(page.locator('tr[data-search*="SPUI1"]')).toHaveCount(0);
  });
});
