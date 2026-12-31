const { test, expect } = require('@playwright/test');
const { TEST_USER, openStore, openCartPage } = require('../helpers');

const productCard = (page, id) => page.locator(`#sanPhamNoiBat article[data-chi-tiet="${id}"]`);

test.describe('Giỏ hàng localStorage (UI Mock)', () => {
  test('TC_07 Thêm 2 SKU, tính tổng 235.000đ và cập nhật đúng khi tăng/giảm số lượng', async ({ page }) => {
    await openStore(page);
    // SP004: 45.000đ x 3 = 135.000đ; SP005: 100.000đ x 1 = 100.000đ -> tổng 235.000đ.
    for (let i = 0; i < 3; i += 1) {
      await productCard(page, 'SP004').locator('[data-them-gio]').click();
    }
    await productCard(page, 'SP005').locator('[data-them-gio]').click();
    await expect(page.locator('#soLuongGio')).toHaveText('4');

    await openCartPage(page);
    const sp4Row = page.locator('#noi-dung article', { hasText: 'Đất sạch trồng rau' });
    const sp5Row = page.locator('#noi-dung article', { hasText: 'Bình tưới cây 2L' });
    const summaryAside = page.locator('#noi-dung aside');

    await expect(sp4Row).toContainText('135.000');
    await expect(sp5Row).toContainText('100.000');
    await expect(summaryAside).toContainText('235.000');

    await page.locator('[data-tang-gio="SP004"]').click();
    await expect(sp4Row).toContainText('180.000');
    await expect(summaryAside).toContainText('280.000');

    await page.locator('[data-giam-gio="SP004"]').click();
    await expect(page.locator('#soLuongGio')).toHaveText('4');
    await expect(summaryAside).toContainText('235.000');
  });

  test('TC_08 Giảm số lượng về 0 xóa sản phẩm khỏi giỏ', async ({ page }) => {
    await openStore(page);
    await productCard(page, 'SP001').locator('[data-them-gio]').click();
    await openCartPage(page);

    const decrement = page.locator('[data-giam-gio="SP001"]');
    await expect(decrement).toBeEnabled();
    await decrement.click();
    await expect(page.getByRole('heading', { name: 'Giỏ hàng đang trống' })).toBeVisible();
  });

  test('TC_09 Sản phẩm hết hàng bị vô hiệu hóa; SKU tồn 3 không tăng quá 3', async ({ page }) => {
    await openStore(page);
    await expect(productCard(page, 'SP002').locator('[data-them-gio]')).toBeDisabled();

    await productCard(page, 'SP003').locator('[data-them-gio]').click();
    await expect(page.locator('#soLuongGio')).toHaveText('1');
    await expect(page.locator('#thongBao').first()).toContainText('Đã thêm sản phẩm');

    await openCartPage(page);
    await page.locator('[data-tang-gio="SP003"]').click();
    await page.locator('[data-tang-gio="SP003"]').click();
    await expect(page.locator('#soLuongGio')).toHaveText('3');
    await expect(page.locator('[data-tang-gio="SP003"]')).toBeDisabled();

    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('vuon_pho_gio_hang_v1_khach')));
    expect(stored).toEqual([{ MaSP: 'SP003', soLuong: 3 }]);
  });

  test('TC_10 Xóa từng mặt hàng đưa giỏ về trạng thái rỗng và làm sạch localStorage', async ({ page }) => {
    await openStore(page);
    await productCard(page, 'SP001').locator('[data-them-gio]').click();
    await productCard(page, 'SP003').locator('[data-them-gio]').click();

    await openCartPage(page);
    await page.locator('[data-bo-gio="SP001"]').click();
    await expect(page.locator('#soLuongGio')).toHaveText('1');
    await page.locator('[data-bo-gio="SP003"]').click();

    await expect(page.getByRole('heading', { name: 'Giỏ hàng đang trống' })).toBeVisible();
    await expect(page.locator('#soLuongGio')).toHaveText('0');
    await expect(page.locator('#formThanhToan')).toHaveCount(0);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('vuon_pho_gio_hang_v1_khach')))).toEqual([]);
  });

  test('TC_11 Giỏ khách được khôi phục nguyên vẹn sau F5 và khi mở tab mới cùng ngữ cảnh', async ({ page, context }) => {
    await openStore(page);
    await productCard(page, 'SP001').locator('[data-them-gio]').click();
    await productCard(page, 'SP003').locator('[data-them-gio]').click();

    await page.reload();
    await expect(page.locator('#soLuongGio')).toHaveText('2');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('vuon_pho_gio_hang_v1_khach'))))
      .toEqual([{ MaSP: 'SP001', soLuong: 1 }, { MaSP: 'SP003', soLuong: 1 }]);

    // Kiểm tra mở tab mới trong cùng browser context.
    const secondTab = await context.newPage();
    try {
      await openStore(secondTab);
      await expect(secondTab.locator('#soLuongGio')).toHaveText('2');
      await openCartPage(secondTab);
      await expect(secondTab.locator('#noi-dung')).toContainText('Phân bón NPK Đầu Trâu');
      await expect(secondTab.locator('#noi-dung')).toContainText('Hạt giống Rau Cải');
    } finally {
      await secondTab.close();
    }
  });

  test('TC_12 (UI) Gộp giỏ hàng khách khi đăng nhập và tách về giỏ khách khi đăng xuất', async ({ page }) => {
    await openStore(page);

    // Tạo giỏ tài khoản qua giao diện trước, sau đó đăng xuất để tạo giỏ khách.
    await page.locator('#nutTaiKhoan').click();
    await expect(page.locator('#hopTaiKhoan')).toBeVisible();
    await page.locator('#tenDangNhap').fill(TEST_USER.tenTaiKhoan);
    await page.locator('#matKhauTaiKhoan').fill('MatKhauTest123!');
    await page.locator('#formTaiKhoan button[type="submit"]').click();
    await expect(page.locator('#hopTaiKhoan')).toBeHidden();
    await productCard(page, 'SP003').locator('[data-them-gio]').click();
    await productCard(page, 'SP003').locator('[data-them-gio]').click();
    await expect(page.locator('#soLuongGio')).toHaveText('2');

    await page.locator('#nutTaiKhoan').click();
    await page.locator('#nutDangXuat').click();
    await page.reload();
    await expect(page.locator('#soLuongGio')).toHaveText('0');
    await productCard(page, 'SP001').locator('[data-them-gio]').click();
    await expect(page.locator('#soLuongGio')).toHaveText('1');

    await page.locator('#nutTaiKhoan').click();
    await page.locator('#tenDangNhap').fill(TEST_USER.tenTaiKhoan);
    await page.locator('#matKhauTaiKhoan').fill('MatKhauTest123!');
    await page.locator('#formTaiKhoan button[type="submit"]').click();
    await expect(page.locator('#hopTaiKhoan')).toBeHidden();
    // Giỏ hàng đã gộp: SP003 (2) + SP001 (1) = 3, và giỏ khách tạm được dọn.
    await expect(page.locator('#soLuongGio')).toHaveText('3');
    const storageAfterLogin = await page.evaluate((userId) => ({
      userCart: JSON.parse(localStorage.getItem(`vuon_pho_gio_hang_v1_${userId}`) || '[]'),
      guestCart: localStorage.getItem('vuon_pho_gio_hang_v1_khach'),
    }), TEST_USER.id);
    expect(storageAfterLogin.userCart).toEqual([
      { MaSP: 'SP003', soLuong: 2 },
      { MaSP: 'SP001', soLuong: 1 },
    ]);
    expect(storageAfterLogin.guestCart).toBeNull();

    // Đăng xuất: UI chuyển về giỏ khách (0), không lộ giỏ của tài khoản.
    await page.locator('#nutTaiKhoan').click();
    await page.locator('#nutDangXuat').click();
    await page.reload();
    await expect(page.locator('#soLuongGio')).toHaveText('0');

    const userCartPreserved = await page.evaluate((userId) => JSON.parse(localStorage.getItem(`vuon_pho_gio_hang_v1_${userId}`) || '[]'), TEST_USER.id);
    expect(userCartPreserved).toHaveLength(2);
  });
});
