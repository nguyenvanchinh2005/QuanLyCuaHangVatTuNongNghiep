const { test, expect } = require('@playwright/test');
const { isQaE2eEnabled, resetQaDatabase, queryQaDb } = require('../support/qa-database');
const { expectJsonStatus } = require('../support/response-diagnostics');

const QA_WAREHOUSE_PRODUCT = process.env.QA_WAREHOUSE_PRODUCT || 'SP001';

async function signIn(api, username, password) {
  const sessionRes = await api.get('/api/auth/session');
  const session = await expectJsonStatus(sessionRes, 200, 'GET /api/auth/session');
  const loginRes = await api.post('/api/auth/login', {
    data: { tenTaiKhoan: username, matKhau: password },
    headers: { 'X-CSRF-Token': session.csrfToken },
  });
  const login = await expectJsonStatus(loginRes, 200, 'POST /api/auth/login');
  return login.csrfToken;
}

function getQaProduct() {
  const rows = queryQaDb(
    'SELECT MaSP, MaNCC, Soluong FROM sanpham WHERE MaSP = :maSP AND DaAn = 0',
    { maSP: QA_WAREHOUSE_PRODUCT },
  );
  expect(rows, `QA warehouse product ${QA_WAREHOUSE_PRODUCT} must exist and be visible`).toHaveLength(1);
  return rows[0];
}

function getCurrentMonthStock(productCode) {
  return queryQaDb(
    `SELECT SlBandau, SlNhap, SlBan, SlConlai
     FROM tonkho
     WHERE MaSP = :maSP
       AND Namthang = DATE_SUB(CURDATE(), INTERVAL DAYOFMONTH(CURDATE()) - 1 DAY)`,
    { maSP: productCode },
  );
}

test.describe('Kho nhập/xuất và đối soát tồn (chỉ DB QA)', () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(!isQaE2eEnabled(), 'Cần PLAYWRIGHT_RUN_QA_E2E=1 và DB vuonphotest_qa.');
    test.skip(testInfo.project.name !== 'Desktop Chrome', 'Test ghi DB chỉ chạy trên Desktop Chrome.');
    await resetQaDatabase();
  });

  test.afterEach(async ({}, testInfo) => {
    if (isQaE2eEnabled() && testInfo.project.name === 'Desktop Chrome') {
      await resetQaDatabase();
    }
  });

  test('TC_26 Nhập hàng bằng chức năng thêm sản phẩm (/api/san-pham) và lưu vào DB', async ({ request }) => {
    const csrfToken = await signIn(request, process.env.QA_ADMIN_USER, process.env.QA_ADMIN_PASSWORD);
    const product = getQaProduct();
    const detailRes = await request.get(`/api/san-pham/${encodeURIComponent(product.MaSP)}`);
    const productDetail = await expectJsonStatus(detailRes, 200, `TC_26 GET /api/san-pham/${product.MaSP}`);
    expect(productDetail.TenNCC, `Product ${product.MaSP} needs a supplier for TC_26`).toBeTruthy();

    const maSP = 'PWNH01';
    const response = await request.post('/api/san-pham', {
      data: {
        MaSP: maSP,
        TenSP: 'Phân hữu cơ nhập kho QA',
        DviTinh: 'Bao',
        Giaban: 50000,
        Soluong: 30,
        TenNCC: productDetail.TenNCC,
      },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    const body = await expectJsonStatus(response, 201, 'TC_26 POST /api/san-pham');
    expect(body.MaSP).toBe(maSP);

    const rows = queryQaDb(
      'SELECT MaSP, MaNCC, Giaban, Soluong FROM sanpham WHERE MaSP = :maSP',
      { maSP },
    );
    expect(rows, `TC_26 expected a persisted sanpham row for ${maSP}`).toHaveLength(1);
    expect(Number(rows[0].Soluong)).toBe(30);
    expect(Number(rows[0].Giaban)).toBe(50000);
    expect(rows[0].MaNCC).toBe(product.MaNCC);
  });

  test('TC_27 Từ chối số lượng hoặc giá âm khi thêm sản phẩm và không tạo bản ghi', async ({ request }) => {
    const csrfToken = await signIn(request, process.env.QA_ADMIN_USER, process.env.QA_ADMIN_PASSWORD);
    const product = getQaProduct();
    const detailRes = await request.get(`/api/san-pham/${encodeURIComponent(product.MaSP)}`);
    const productDetail = await expectJsonStatus(detailRes, 200, `TC_27 GET /api/san-pham/${product.MaSP}`);
    const beforeCount = Number(queryQaDb('SELECT COUNT(*) AS total FROM sanpham')[0].total);
    const cases = [
      { MaSP: 'PWNV01', Soluong: -5, Giaban: 50000 },
      { MaSP: 'PWNV02', Soluong: 1, Giaban: -10000 },
    ];

    for (const [index, item] of cases.entries()) {
      const response = await request.post('/api/san-pham', {
        data: {
          MaSP: item.MaSP,
          TenSP: `Sản phẩm biên âm ${index + 1}`,
          DviTinh: 'Bao',
          Giaban: item.Giaban,
          Soluong: item.Soluong,
          TenNCC: productDetail.TenNCC,
        },
        headers: { 'X-CSRF-Token': csrfToken },
      });
      await expectJsonStatus(response, 422, `TC_27 invalid case ${index + 1} POST /api/san-pham`);
    }

    expect(Number(queryQaDb('SELECT COUNT(*) AS total FROM sanpham')[0].total))
      .toBe(beforeCount);
  });

  test('TC_28 Nhập thêm 30 đơn vị cập nhật sanpham.Soluong qua PUT /api/san-pham', async ({ request }) => {
    const csrfToken = await signIn(request, process.env.QA_ADMIN_USER, process.env.QA_ADMIN_PASSWORD);
    const product = getQaProduct();
    const beforeQuantity = Number(product.Soluong);
    const detailRes = await request.get(`/api/san-pham/${encodeURIComponent(product.MaSP)}`);
    const productDetail = await expectJsonStatus(detailRes, 200, `TC_28 GET /api/san-pham/${product.MaSP}`);

    const response = await request.put(`/api/san-pham/${encodeURIComponent(product.MaSP)}`, {
      data: {
        MaSP: productDetail.MaSP,
        TenSP: productDetail.TenSP,
        DviTinh: productDetail.DviTinh || 'Bao',
        Giaban: Number(productDetail.Giaban),
        Soluong: beforeQuantity + 30,
        TenNCC: productDetail.TenNCC,
      },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    await expectJsonStatus(response, 200, `TC_28 PUT /api/san-pham/${product.MaSP} (+30 units)`);

    const productAfter = queryQaDb(
      'SELECT Soluong FROM sanpham WHERE MaSP = :maSP',
      { maSP: product.MaSP },
    );
    expect(Number(productAfter[0].Soluong)).toBe(beforeQuantity + 30);
  });

async function completeOrderAsAdmin(api, maHD) {
  const adminCsrf = await signIn(api, process.env.QA_ADMIN_USER, process.env.QA_ADMIN_PASSWORD);
  for (const trangThai of ['dang_xu_ly', 'dang_giao', 'hoan_thanh']) {
    const patchRes = await api.patch(`/api/don-hang/${encodeURIComponent(maHD)}`, {
      data: { trangThai },
      headers: { 'X-CSRF-Token': adminCsrf },
    });
    await expectJsonStatus(patchRes, 200, `PATCH /api/don-hang/${maHD} -> ${trangThai}`);
  }
}

  test('TC_29 Bán 12 đơn vị và đối soát 100% sanpham với sổ tonkho', async ({ request }) => {
    const product = getQaProduct();
    const beforeQuantity = Number(product.Soluong);
    expect(beforeQuantity, `TC_29 workbook fixture requires ${product.MaSP} to start at 148`).toBe(148);
    const csrfToken = await signIn(request, process.env.QA_CUSTOMER_USER, process.env.QA_CUSTOMER_PASSWORD);

    const orderRes = await request.post('/api/don-hang', {
      data: {
        tenNguoiNhan: 'Khách QA đối soát kho',
        soDienThoai: '0912345678',
        diaChiGiao: 'Địa chỉ kiểm thử local',
        phuongThucThanhToan: 'cod',
        dongHang: [{ MaSP: product.MaSP, SlBan: 12 }],
      },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    const orderBody = await expectJsonStatus(orderRes, 201, 'TC_29 POST /api/don-hang for 12 units');
    expect(orderBody.donHang?.MaHD, 'TC_29 order response must include MaHD').toBeTruthy();

    // Chuyển đơn sang hoàn thành để kích hoạt trigger trừ tồn kho trên DB.
    await completeOrderAsAdmin(request, orderBody.donHang.MaHD);

    const productAfter = queryQaDb(
      'SELECT Soluong FROM sanpham WHERE MaSP = :maSP',
      { maSP: product.MaSP },
    );
    expect(Number(productAfter[0].Soluong)).toBe(beforeQuantity - 12);
    expect(Number(productAfter[0].Soluong)).toBe(136);

    const ledgerAfter = getCurrentMonthStock(product.MaSP);
    expect(ledgerAfter, `TC_29 expected a current-month tonkho row for ${product.MaSP}`).toHaveLength(1);
    expect(Number(ledgerAfter[0].SlConlai)).toBe(136);

    const auditRows = queryQaDb(
      `SELECT s.MaSP, s.Soluong, t.SlConlai
       FROM sanpham s
       LEFT JOIN tonkho t
         ON t.MaSP = s.MaSP
        AND t.Namthang = DATE_SUB(CURDATE(), INTERVAL DAYOFMONTH(CURDATE()) - 1 DAY)
       WHERE s.DaAn = 0`,
    );
    const mismatches = auditRows.filter((row) => (
      row.SlConlai === null
      || Number(row.Soluong) !== Number(row.SlConlai)
    ));
    expect(mismatches, 'TC_29 every visible product must reconcile sanpham.Soluong against tonkho.SlConlai').toEqual([]);
  });

  test('TC_54 Xuất 3 còn 145; từ chối vượt tồn, 0 và số âm mà không đổi kho', async ({ request }) => {
    // Dự án không có /api/xuat-kho riêng; xuất kho thực hiện khi hoàn thành đơn hàng (trigger DB trừ tồn).
    const product = getQaProduct();
    const beforeQuantity = Number(product.Soluong);
    expect(beforeQuantity, `TC_54 workbook fixture requires ${product.MaSP} to start at 148`).toBe(148);

    let customerCsrf = await signIn(request, process.env.QA_CUSTOMER_USER, process.env.QA_CUSTOMER_PASSWORD);
    const exportRes = await request.post('/api/don-hang', {
      data: {
        tenNguoiNhan: 'TC_54 QA export',
        soDienThoai: '0912345678',
        diaChiGiao: 'Địa chỉ kiểm thử local',
        phuongThucThanhToan: 'cod',
        dongHang: [{ MaSP: product.MaSP, SlBan: 3 }],
      },
      headers: { 'X-CSRF-Token': customerCsrf },
    });
    const exportBody = await expectJsonStatus(exportRes, 201, 'TC_54 POST /api/don-hang for 3 units');
    await completeOrderAsAdmin(request, exportBody.donHang.MaHD);

    expect(Number(queryQaDb(
      'SELECT Soluong FROM sanpham WHERE MaSP = :maSP',
      { maSP: product.MaSP },
    )[0].Soluong)).toBe(145);

    customerCsrf = await signIn(request, process.env.QA_CUSTOMER_USER, process.env.QA_CUSTOMER_PASSWORD);
    for (const [quantity, expectedStatuses] of [
      [146, [409, 422]],
      [0, [422]],
      [-1, [422]],
    ]) {
      const response = await request.post('/api/don-hang', {
        data: {
          tenNguoiNhan: 'TC_54 invalid boundary',
          soDienThoai: '0912345678',
          diaChiGiao: 'Địa chỉ kiểm thử local',
          phuongThucThanhToan: 'cod',
          dongHang: [{ MaSP: product.MaSP, SlBan: quantity }],
        },
        headers: { 'X-CSRF-Token': customerCsrf },
      });
      const text = await response.text();
      expect(
        expectedStatuses,
        `TC_54 SlBan=${quantity}: expected ${expectedStatuses.join('/')} but received ${response.status()}: ${text.slice(0, 300)}`,
      ).toContain(response.status());
    }

    const stockAfter = queryQaDb(
      `SELECT s.Soluong, t.SlConlai
       FROM sanpham s
       LEFT JOIN tonkho t
         ON t.MaSP = s.MaSP
        AND t.Namthang = DATE_SUB(CURDATE(), INTERVAL DAYOFMONTH(CURDATE()) - 1 DAY)
       WHERE s.MaSP = :maSP`,
      { maSP: product.MaSP },
    )[0];
    expect(Number(stockAfter.Soluong)).toBe(145);
    expect(stockAfter.SlConlai).not.toBeNull();
    expect(Number(stockAfter.SlConlai)).toBe(145);
  });
});
