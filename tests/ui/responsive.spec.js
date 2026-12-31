const { test, expect } = require('@playwright/test');
const { openStore } = require('../helpers');

test.describe('Giao diện Sáng/Tối và Responsive Mobile (UI Mock)', () => {
  test('TC_45 Chuyển đổi giao diện Sáng/Tối và giữ nguyên trạng thái sau F5', async ({ page }) => {
    await openStore(page);
    const toggle = page.locator('[data-doi-giao-dien]').first();
    const initialTheme = (await page.locator('html').getAttribute('data-theme')) || 'dark';
    const nextTheme = initialTheme === 'light' ? 'dark' : 'light';

    await toggle.click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', nextTheme);

    // Kiểm tra F5 vẫn giữ đúng theme vừa chọn từ localStorage.
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', nextTheme);
  });

  test('TC_45 Không tràn ngang ở viewport mobile 375x812', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openStore(page);
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
  });
});
