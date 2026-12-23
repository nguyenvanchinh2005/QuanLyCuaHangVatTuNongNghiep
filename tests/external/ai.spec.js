const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const { openStore } = require('../helpers');
const { isQaE2eEnabled } = require('../support/qa-database');
const { expectJsonStatus } = require('../support/response-diagnostics');

const aiEnabled = process.env.QA_ENABLE_AI === '1';
const aiDatasetRoot = path.resolve(__dirname, '..', '..', 'AI_NongNghiep', 'duLieu', 'nhanDienBenh');

async function getCsrfToken(request) {
  const response = await request.get('/api/auth/session');
  expect(response.ok(), 'GET /api/auth/session must return a CSRF token').toBeTruthy();
  return (await response.json()).csrfToken;
}

async function analyzeImage(request, imagePath) {
  const extension = path.extname(imagePath).toLowerCase();
  const mimeType = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
  }[extension];
  if (!mimeType) {
    throw new Error(`Unsupported QA AI fixture extension: ${extension || '(none)'}`);
  }

  const startedAt = Date.now();
  const response = await request.post('/api/nhan-dien', {
    headers: { 'X-CSRF-Token': await getCsrfToken(request) },
    multipart: {
      anh: {
        name: path.basename(imagePath),
        mimeType,
        buffer: fs.readFileSync(imagePath),
      },
    },
  });
  const body = await expectJsonStatus(response, 200, `POST /api/nhan-dien with ${path.basename(imagePath)}`);
  return { body, durationMs: Date.now() - startedAt };
}

function requireAiQa() {
  test.skip(!aiEnabled, 'Bật QA_ENABLE_AI=1 khi dịch vụ FastAPI AI đang chạy.');
  test.skip(!isQaE2eEnabled(), 'AI inference chỉ chạy với server local và DB vuonphotest_qa.');
}

test.describe('Nhận diện bệnh cây AI, camera và kiểm tra tệp tải lên', () => {
  test('TC_37 Chấp nhận tệp image/png đúng ngưỡng 5MB và từ chối PDF/EXE', async ({ page }) => {
    await openStore(page);
    await page.locator('[data-xem="cam-nang"]:visible').first().click();
    await expect(page.getByRole('heading', { name: 'Cẩm nang bệnh cây' })).toBeVisible();

    // 1. Từ chối PDF.
    await page.locator('#tepAnhCay').setInputFiles({
      name: 'tai-lieu.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.7'),
    });
    await expect(page.getByText('tai-lieu.pdf')).toHaveCount(0);
    await expect(page.locator('#thongBao').first()).toContainText('Chọn ảnh hợp lệ');

    // 2. Từ chối EXE.
    await page.locator('#tepAnhCay').setInputFiles({
      name: 'app.exe',
      mimeType: 'application/x-msdownload',
      buffer: Buffer.from('MZ'),
    });
    await expect(page.getByText('app.exe')).toHaveCount(0);

    // 3. Chấp nhận ảnh đúng ngưỡng 5 MB.
    await page.locator('#tepAnhCay').setInputFiles({
      name: 'anh-dung-nguong.png',
      mimeType: 'image/png',
      buffer: Buffer.alloc(5 * 1024 * 1024),
    });
    await expect(page.getByText('anh-dung-nguong.png')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Phân tích ảnh' })).toBeVisible();
  });

  test('TC_37 Tệp ảnh lớn hơn 10 MB (10.1 MB) phải bị từ chối', async ({ page }) => {
    await openStore(page);
    await page.locator('[data-xem="cam-nang"]:visible').first().click();

    await page.locator('#tepAnhCay').setInputFiles({
      name: 'anh-vuot-nguong.png',
      mimeType: 'image/png',
      buffer: Buffer.alloc(10 * 1024 * 1024 + 1),
    });
    await expect(page.getByText('anh-vuot-nguong.png')).toHaveCount(0);
    await expect(page.locator('#thongBao').first()).toContainText('10 MB');
  });

  test('TC_51 File input hỗ trợ chụp ảnh từ camera thiết bị', async ({ page }) => {
    await openStore(page);
    await page.locator('[data-xem="cam-nang"]:visible').first().click();

    const fileInput = page.locator('#tepAnhCay');
    await expect(fileInput).toHaveAttribute('accept', 'image/*');
    await expect(fileInput).toHaveAttribute('capture', 'environment');

    await fileInput.setInputFiles({
      name: 'chup-tu-thiet-bi.png',
      mimeType: 'image/png',
      buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jv1sAAAAASUVORK5CYII=', 'base64'),
    });
    await expect(page.getByText('chup-tu-thiet-bi.png')).toBeVisible();
  });

  test('TC_52 Từ chối quyền camera không làm treo luồng chọn ảnh từ thư mục', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: {
          getUserMedia: async () => {
            throw new DOMException('Permission denied', 'NotAllowedError');
          },
        },
      });
    });

    await openStore(page);
    await page.locator('[data-xem="cam-nang"]:visible').first().click();
    await expect(page.getByRole('heading', { name: 'Cẩm nang bệnh cây' })).toBeVisible();

    // Ứng dụng chọn ảnh từ thư mục/thiết bị qua input #tepAnhCay thay vì mở camera trực tiếp.
    const fileInput = page.locator('#tepAnhCay');
    await expect(fileInput).toBeAttached();
    await expect(fileInput).toHaveAttribute('accept', /image\//);
    await fileInput.setInputFiles({
      name: 'anh-thu-muc.png',
      mimeType: 'image/png',
      buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jv1sAAAAASUVORK5CYII=', 'base64'),
    });
    await expect(page.getByText('anh-thu-muc.png')).toBeVisible();
  });

  test('TC_53 Từ chối tệp giả đuôi .jpg có MIME type không phải ảnh', async ({ request }) => {
    const sessionRes = await request.get('/api/auth/session');
    if (!sessionRes.ok()) test.skip(true, 'Server cục bộ chưa sẵn sàng.');
    const { csrfToken } = await sessionRes.json();

    const res = await request.post('/api/nhan-dien', {
      headers: { 'X-CSRF-Token': csrfToken },
      multipart: {
        anh: {
          name: 'gia_mao.jpg',
          mimeType: 'application/x-msdownload',
          buffer: Buffer.from('MZ_FAKE_EXECUTABLE'),
        },
      },
    });
    expect(res.status()).toBe(400);
    await expect(res.json()).resolves.toMatchObject({ thanhCong: false });
  });

  test('TC_41 (UI Mock) Hiển thị kết quả nhận diện, gợi ý thuốc và nhãn cảnh báo tham khảo', async ({ page }) => {
    await openStore(page, {
      aiResponse: {
        status: 200,
        body: {
          thanhCong: true,
          loaiCay: 'lua',
          loaiCayHienThi: 'Cây lúa',
          tinhTrang: 'luaDaoOn',
          tinhTrangHienThi: 'Bệnh đạo ôn',
          thongTinBenh: { MaBenh: 'luaDaoOn', TenBenh: 'Bệnh đạo ôn' },
          sanPhamGoiY: [
            { MaSP: 'SP001', TenSP: 'Phân bón NPK Đầu Trâu', Giaban: 25000, Soluong: 15, DviTinh: 'Bao 5kg', anh: null },
          ],
        },
      },
    });

    await page.locator('[data-xem="cam-nang"]:visible').first().click();
    await expect(page.getByText('Gợi ý mang tính tham khảo')).toBeVisible();
    await page.locator('#tepAnhCay').setInputFiles({
      name: 'lua_dao_on.png',
      mimeType: 'image/png',
      buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jv1sAAAAASUVORK5CYII=', 'base64'),
    });
    await page.locator('#nutNhanDienCay').click();
    await expect(page.locator('#ketQuaNhanDienCay')).toContainText('Cây lúa');
    await expect(page.locator('#ketQuaNhanDienCay')).toContainText('Bệnh đạo ôn');
    await expect(page.locator('#sanPhamGoiYTuAI')).toContainText('Phân bón NPK Đầu Trâu');
  });

  test('TC_40 & TC_41 (AI thật) Xác nhận nhãn cây khỏe, bệnh đạo ôn và gợi ý thuốc', async ({ request }, testInfo) => {
    requireAiQa(testInfo);

    const healthyImg = path.join(aiDatasetRoot, 'luaKhoe', 'anh1.jpg');
    const diseasedImg = path.join(aiDatasetRoot, 'luaDaoOn', 'anh3.jpg');
    test.skip(!fs.existsSync(healthyImg) || !fs.existsSync(diseasedImg), 'Không tìm thấy ảnh mẫu trong AI_NongNghiep/duLieu/nhanDienBenh.');

    const healthy = await analyzeImage(request, healthyImg);
    expect(healthy.body.thanhCong).toBe(true);
    expect(healthy.body.loaiCay).toBe('lua');
    expect(healthy.body.tinhTrang).toBe('luaKhoe');

    const diseased = await analyzeImage(request, diseasedImg);
    expect(diseased.body.thanhCong).toBe(true);
    expect(diseased.body.loaiCay).toBe('lua');
    expect(diseased.body.tinhTrang).toBe('luaDaoOn');
    expect(diseased.body.thongTinBenh?.MaBenh).toBe('luaDaoOn');
    expect(
      diseased.body.sanPhamGoiY?.length,
      'TC_41 needs at least one product linked to luaDaoOn in the QA database',
    ).toBeGreaterThan(0);
  });

  test('TC_38 (AI thật) Từ chối ảnh ngoài miền và không gợi ý thuốc', async ({ request }, testInfo) => {
    requireAiQa(testInfo);
    const imagePath = process.env.QA_AI_OUT_OF_DOMAIN_IMAGE
      ? path.resolve(process.env.QA_AI_OUT_OF_DOMAIN_IMAGE)
      : '';
    expect(
      Boolean(imagePath) && fs.existsSync(imagePath),
      'TC_38 chưa đáp ứng: thiếu QA_AI_OUT_OF_DOMAIN_IMAGE hợp lệ và mô hình AI hiện chưa hỗ trợ từ chối ảnh ngoài miền.',
    ).toBeTruthy();

    const result = await analyzeImage(request, imagePath);
    expect(result.body.thanhCong).toBe(false);
    expect(result.body.sanPhamGoiY || []).toEqual([]);
    expect(result.body.thongBao || '').toMatch(/cây|lá|thân/i);
  });

  test('TC_39 (AI thật) Từ chối ảnh mờ/không chắc chắn và không gợi ý thuốc', async ({ request }, testInfo) => {
    requireAiQa(testInfo);
    const imagePath = process.env.QA_AI_BLURRED_IMAGE
      ? path.resolve(process.env.QA_AI_BLURRED_IMAGE)
      : '';
    expect(
      Boolean(imagePath) && fs.existsSync(imagePath),
      'TC_39 chưa đáp ứng: thiếu QA_AI_BLURRED_IMAGE hợp lệ và mô hình AI hiện chưa hỗ trợ từ chối ảnh mờ/không chắc chắn.',
    ).toBeTruthy();

    const result = await analyzeImage(request, imagePath);
    expect(result.body.thanhCong).toBe(false);
    expect(result.body.sanPhamGoiY || []).toEqual([]);
    expect(result.body.thongBao || '').toMatch(/chưa thể nhận diện chính xác/i);
  });

  test('TC_42 (AI thật) Benchmark 20 ảnh: 10 bệnh, 5 khỏe, 5 ảnh nhiễu; chính xác tối thiểu 80%', async ({ request }, testInfo) => {
    requireAiQa(testInfo);
    const manifestPath = process.env.QA_AI_BENCHMARK_MANIFEST
      ? path.resolve(process.env.QA_AI_BENCHMARK_MANIFEST)
      : '';
    expect(
      Boolean(manifestPath) && fs.existsSync(manifestPath),
      'TC_42 chưa đáp ứng: thiếu QA_AI_BENCHMARK_MANIFEST hợp lệ và mô hình AI hiện chưa hỗ trợ lọc 5 ảnh nhiễu.',
    ).toBeTruthy();

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    expect(manifest).toHaveLength(20);
    expect(manifest.filter((item) => item.nhom === 'benh')).toHaveLength(10);
    expect(manifest.filter((item) => item.nhom === 'khoe')).toHaveLength(5);
    expect(manifest.filter((item) => item.nhom === 'nhieu')).toHaveLength(5);

    test.setTimeout(180_000);
    let correct = 0;
    const durations = [];
    for (const [index, item] of manifest.entries()) {
      const imagePath = path.resolve(path.dirname(manifestPath), item.file);
      expect(fs.existsSync(imagePath), `TC_42 fixture ${index + 1} is missing: ${imagePath}`).toBeTruthy();
      const result = await analyzeImage(request, imagePath);
      durations.push(result.durationMs);

      const isCorrect = item.nhom === 'nhieu'
        ? result.body.thanhCong === false
        : result.body.thanhCong === true
          && result.body.loaiCay === item.loaiCay
          && result.body.tinhTrang === item.tinhTrang;
      if (isCorrect) correct += 1;
    }

    const accuracy = correct / manifest.length;
    const averageResponseMs = durations.reduce((sum, duration) => sum + duration, 0) / durations.length;
    testInfo.annotations.push({
      type: 'AI benchmark',
      description: `${correct}/20 correct (${(accuracy * 100).toFixed(1)}%); avg response ${averageResponseMs.toFixed(0)}ms`,
    });
    expect(accuracy, `TC_42 achieved ${(accuracy * 100).toFixed(1)}%; required >= 80%`).toBeGreaterThanOrEqual(0.8);
  });
});
