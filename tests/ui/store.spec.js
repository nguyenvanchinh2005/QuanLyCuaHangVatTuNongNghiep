const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { test, expect } = require('@playwright/test');
const { MOCK_PRODUCTS, MOCK_ARTICLES, openStore } = require('../helpers');

const cards = (page) => page.locator('#sanPhamNoiBat article[data-chi-tiet]');
const productCard = (page, id) => page.locator(`#sanPhamNoiBat article[data-chi-tiet="${id}"]`);

test.describe('Cửa hàng, tìm kiếm, lọc và chi tiết sản phẩm (UI Mock)', () => {
  test('TC_01 Cửa hàng tải qua HTTP, phân trang biên 8 vs 9 SP không reload và chặn file://', async ({ page, context }) => {
    // 1. Trường hợp đúng 8 sản phẩm -> chỉ 1 trang, ẩn thanh phân trang.
    await openStore(page, { products: MOCK_PRODUCTS.slice(0, 8) });
    await expect(cards(page)).toHaveCount(8);
    await expect(page.locator('nav[aria-label="Phân trang sản phẩm"]')).toHaveCount(0);

    // 2. Trường hợp 9 sản phẩm -> trang 1 có 8 SP, trang 2 có 1 SP, chuyển trang không reload.
    await openStore(page, { products: MOCK_PRODUCTS });
    await expect(page.getByRole('heading', { name: 'Bắt đầu khu vườn khỏe từ đất tốt.' })).toBeVisible();
    await expect(productCard(page, 'SP001')).toContainText('Phân bón NPK Đầu Trâu');
    await expect(page.locator('#formTimKiem')).toHaveCount(1);

    const navigationRequests = [];
    page.on('request', (req) => {
      if (req.isNavigationRequest()) navigationRequests.push(req.url());
    });

    await expect(cards(page)).toHaveCount(8);
    await page.getByRole('button', { name: 'Trang 2' }).click();
    await expect(cards(page)).toHaveCount(1);
    await expect(productCard(page, 'SP009')).toBeVisible();
    expect(navigationRequests).toHaveLength(0);

    // 3. Mở trực tiếp qua file:// không tải được API sản phẩm (đúng kiến trúc).
    const filePage = await context.newPage();
    try {
      const fileUrl = pathToFileURL(path.resolve(__dirname, '..', '..', 'public', 'index.html')).href;
      await filePage.goto(fileUrl);
      await expect(filePage.locator('#sanPhamNoiBat article[data-chi-tiet]')).toHaveCount(0);
    } finally {
      await filePage.close();
    }
  });

  test('TC_02 Tìm kiếm từ khóa không phân biệt dấu và lọc RAM dưới 50ms', async ({ page }) => {
    await openStore(page);
    await page.locator('#oTimKiem').fill('phan bon npk');
    await page.locator('#oTimKiem').press('Enter');

    await expect(cards(page)).toHaveCount(1);
    await expect(productCard(page, 'SP001')).toBeVisible();

    const perf = await page.evaluate(() => {
      if (typeof window.locSanPham !== 'function') {
        throw new Error('Hàm window.locSanPham không khả dụng.');
      }
      let result = [];
      const t0 = performance.now();
      for (let i = 0; i < 20; i += 1) {
        result = window.locSanPham();
      }
      return { count: result.length, avgMs: (performance.now() - t0) / 20 };
    });
    expect(perf.count).toBe(1);
    expect(perf.avgMs).toBeLessThan(50);
  });

  test('TC_03 Từ khóa không có kết quả hiển thị empty state, ẩn phân trang và khôi phục khi đặt lại', async ({ page }) => {
    await openStore(page);
    await page.locator('#oTimKiem').fill('xyz_khong_ton_tai_999');
    await page.locator('#oTimKiem').press('Enter');

    await expect(page.getByText('Không tìm thấy sản phẩm phù hợp')).toBeVisible();
    await expect(page.locator('[data-xoa-bo-loc]').first()).toBeVisible();
    await expect(page.locator('nav[aria-label="Phân trang sản phẩm"]')).toHaveCount(0);

    await page.locator('[data-xoa-bo-loc]').first().click();
    await expect(cards(page)).toHaveCount(8);
    await page.getByRole('button', { name: 'Trang 2' }).click();
    await expect(cards(page)).toHaveCount(1);
  });

  test('TC_04 Lọc lần lượt theo các danh mục vật tư và reset về toàn bộ', async ({ page }) => {
    await openStore(page);

    const checks = [
      { category: 'Phân Bón', expectedIds: ['SP001', 'SP002'] },
      { category: 'Hạt Giống', expectedIds: ['SP003'] },
      { category: 'Đất Sạch & Giá Thể', expectedIds: ['SP004'] },
      { category: 'Dụng Cụ Làm Vườn', expectedIds: ['SP005', 'SP006', 'SP007', 'SP008', 'SP009'] },
    ];

    for (const item of checks) {
      await page.locator(`[data-cua-hang-danh-muc] [data-chon-danh-muc="${item.category}"]`).first().click();
      await expect(cards(page)).toHaveCount(item.expectedIds.length);
      for (const id of item.expectedIds) {
        await expect(productCard(page, id)).toBeVisible();
      }
      await page.locator('[data-cua-hang-danh-muc] [data-xoa-loc-danh-muc]').click();
      await expect(cards(page)).toHaveCount(8);
    }
  });

  test('TC_05 Kết hợp đa điều kiện lọc khi đang ở Trang 2, sắp xếp giá tăng dần và xóa bộ lọc', async ({ page }) => {
    await openStore(page);

    // Đứng ở Trang 2 trước khi lọc.
    await page.getByRole('button', { name: 'Trang 2' }).click();
    await expect(cards(page)).toHaveCount(1);
    await expect(productCard(page, 'SP009')).toBeVisible();

    // Kết hợp khoảng giá dưới 50k + chỉ còn hàng + sắp xếp giá tăng dần -> tự reset về Trang 1.
    await page.locator('#locKhoangGiaCuaHang').selectOption('duoi-50');
    await page.locator('#locChiConHangCuaHang').check();
    await page.locator('#sapXepSanPham').selectOption('gia-tang');

    await expect(cards(page)).toHaveCount(3);
    const names = await cards(page).locator('h3').allTextContents();
    expect(names).toEqual([
      'Hạt giống Rau Cải',      // 12.000đ
      'Phân bón NPK Đầu Trâu',  // 25.000đ
      'Đất sạch trồng rau',     // 45.000đ
    ]);
    await expect(productCard(page, 'SP002')).toHaveCount(0);
    await expect(page.locator('nav[aria-label="Phân trang sản phẩm"]')).toHaveCount(0);

    // Xóa bộ lọc -> khôi phục toàn bộ danh sách 8 SP trang 1 và sang được trang 2.
    await page.locator('[data-xoa-bo-loc]').first().click();
    await expect(cards(page)).toHaveCount(8);
    await expect(page.locator('nav[aria-label="Phân trang sản phẩm"]')).toBeVisible();
    await page.getByRole('button', { name: 'Trang 2' }).click();
    await expect(cards(page)).toHaveCount(1);
  });

  test('TC_06 Chi tiết sản phẩm lấy từ API, hiển thị fallback ảnh và mở Cẩm nang', async ({ page }) => {
    await openStore(page);
    await productCard(page, 'SP001').click();

    const dialog = page.locator('#hopChiTietSanPham');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Phân bón NPK Đầu Trâu');
    await expect(dialog).toContainText('Còn 15');
    await expect(dialog).toContainText('Sản phẩm cùng danh mục');
    await expect(dialog.getByRole('img', { name: 'Chưa có ảnh sản phẩm' })).toBeVisible();

    await dialog.getByRole('button', { name: 'Mở cẩm nang' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Cẩm nang bệnh cây' })).toBeVisible();
  });

  test('TC_50 Xem danh sách bài viết cẩm nang, chi tiết bài viết và mã bài không tồn tại', async ({ page }) => {
    await openStore(page);
    await page.locator('[data-xem="cam-nang"]:visible').first().click();
    await expect(page.getByRole('heading', { name: 'Cẩm nang bệnh cây' })).toBeVisible();

    // Khi chưa có bài viết.
    await expect(page.getByText('Chưa có bài viết')).toBeVisible();

    // Seed through the page's global lexical binding, not window.duLieuLuu.
    await page.evaluate((articles) => {
      if (typeof duLieuLuu === 'undefined' || !duLieuLuu) {
        throw new Error('TC_50 setup: global duLieuLuu binding is unavailable.');
      }
      duLieuLuu.benhCay = articles;
      veTrang();
      veIcon();
    }, MOCK_ARTICLES);

    await expect(page.getByText('Nhận biết bệnh đạo ôn trên lá lúa')).toBeVisible();
    await expect(page.getByText('Phòng ngừa sương mai trên cà chua')).toBeVisible();

    await page.locator('[data-doc-bai="BAI-DAO-ON"]').click();
    const articleDialog = page.locator('#hopBaiViet');
    await expect(articleDialog).toBeVisible();
    await expect(articleDialog).toContainText('Nhận biết bệnh đạo ôn trên lá lúa');
    await expect(articleDialog).toContainText('Vật tư có thể tham khảo');
    await articleDialog.locator('[data-dong-hop]').click();
    await expect(articleDialog).toBeHidden();

    // Mã bài không tồn tại -> không mở modal, không vỡ trang.
    await page.evaluate(() => window.hienBaiViet('BAI_KHONG_TON_TAI'));
    await expect(articleDialog).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Cẩm nang bệnh cây' })).toBeVisible();
  });

  test('UI Yêu thích giữ trạng thái qua tải lại trang và lọc đúng sản phẩm đã thích', async ({ page }) => {
    await openStore(page);
    await productCard(page, 'SP001').locator('[data-thich]').click();
    await page.reload();
    await expect(cards(page)).toHaveCount(8);

    await page.locator('#nutLocYeuThich').click();
    await expect(cards(page)).toHaveCount(1);
    await expect(productCard(page, 'SP001')).toBeVisible();
  });
});
