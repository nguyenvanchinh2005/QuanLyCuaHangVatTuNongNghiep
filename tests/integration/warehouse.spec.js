const { test, expect } = require('@playwright/test');
const { isQaE2eEnabled, resetQaDatabase, queryQaDb } = require('../support/qa-database');
const { expectJsonStatus } = require('../support/response-diagnostics');

const QA_WAREHOUSE_PRODUCT = process.env.QA_WAREHOUSE_PRODUCT || 'SP01';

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
    test.skip(/^TC_2[678]\b/.test(testInfo.title), 'Chưa có chức năng tạo phiếu nhập trên web; API /api/phieu-nhap chưa được hỗ trợ.');
    await resetQaDatabase();
  });

  test.afterEach(async ({}, testInfo) => {
    if (isQaE2eEnabled()
      && testInfo.project.name === 'Desktop Chrome'
      && !/^TC_2[678]\b/.test(testInfo.title)) {
      await resetQaDatabase();
    }
  });

  test('TC_26 Tạo phiếu nhập và lưu chi tiết pnhap/ctpnhap', async ({ request }) => {
    const csrfToken = await signIn(request, process.env.QA_ADMIN_USER, process.env.QA_ADMIN_PASSWORD);
    const product = getQaProduct();
    expect(product.MaNCC, `Product ${product.MaSP} needs a supplier for TC_26`).toBeTruthy();

    const response = await request.post('/api/phieu-nhap', {
      data: {
        MaNCC: product.MaNCC,
        Ngaynhap: new Date().toISOString().slice(0, 10),
        chiTiet: [{ MaSP: product.MaSP, SlNhap: 30, Gianhap: 50000 }],
      },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    const body = await expectJsonStatus(response, 201, 'TC_26 POST /api/phieu-nhap with one item');
    const maPN = body.phieuNhap?.MaPN || body.MaPN;
    expect(maPN, 'POST /api/phieu-nhap must return the created MaPN').toBeTruthy();

    const rows = queryQaDb(
      `SELECT p.TongGT, c.SlNhap, c.Gianhap, c.ThanhTien
       FROM pnhap p
       INNER JOIN ctpnhap c ON c.MaPN = p.MaPN
       WHERE p.MaPN = :maPN AND c.MaSP = :maSP`,
      { maPN, maSP: product.MaSP },
    );
    expect(rows, `TC_26 expected a persisted ctpnhap row for ${maPN}`).toHaveLength(1);
    expect(Number(rows[0].SlNhap)).toBe(30);
    expect(Number(rows[0].Gianhap)).toBe(50000);
    expect(Number(rows[0].ThanhTien)).toBe(1500000);
    expect(Number(rows[0].TongGT)).toBe(1500000);
  });

  test('TC_27 Từ chối SlNhap hoặc Gianhap bằng 0/âm và không tạo phiếu', async ({ request }) => {
    const csrfToken = await signIn(request, process.env.QA_ADMIN_USER, process.env.QA_ADMIN_PASSWORD);
    const product = getQaProduct();
    const beforeCount = Number(queryQaDb('SELECT COUNT(*) AS total FROM pnhap')[0].total);
    const cases = [
      { SlNhap: 0, Gianhap: 50000 },
      { SlNhap: -5, Gianhap: 50000 },
      { SlNhap: 1, Gianhap: 0 },
      { SlNhap: 1, Gianhap: -10000 },
    ];

    for (const [index, item] of cases.entries()) {
      const response = await request.post('/api/phieu-nhap', {
        data: {
          MaNCC: product.MaNCC,
          Ngaynhap: new Date().toISOString().slice(0, 10),
          chiTiet: [{ MaSP: product.MaSP, ...item }],
        },
        headers: { 'X-CSRF-Token': csrfToken },
      });
      await expectJsonStatus(response, 422, `TC_27 invalid case ${index + 1} POST /api/phieu-nhap`);
    }

    expect(Number(queryQaDb('SELECT COUNT(*) AS total FROM pnhap')[0].total))
      .toBe(beforeCount);
  });

  test('TC_28 Nhập 30 cập nhật sanpham.Soluong và sổ tonkho trong cùng giao dịch', async ({ request }) => {
    const csrfToken = await signIn(request, process.env.QA_ADMIN_USER, process.env.QA_ADMIN_PASSWORD);
    const product = getQaProduct();
    const beforeQuantity = Number(product.Soluong);
    const beforeLedger = getCurrentMonthStock(product.MaSP)[0] || null;

    const response = await request.post('/api/phieu-nhap', {
      data: {
        MaNCC: product.MaNCC,
        Ngaynhap: new Date().toISOString().slice(0, 10),
        chiTiet: [{ MaSP: product.MaSP, SlNhap: 30, Gianhap: 50000 }],
      },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    await expectJsonStatus(response, 201, 'TC_28 POST /api/phieu-nhap with 30 units');

    const productAfter = queryQaDb(
      'SELECT Soluong FROM sanpham WHERE MaSP = :maSP',
      { maSP: product.MaSP },
    );
    expect(Number(productAfter[0].Soluong)).toBe(beforeQuantity + 30);

    const ledgerAfter = getCurrentMonthStock(product.MaSP);
    expect(ledgerAfter, `TC_28 expected a current-month tonkho row for ${product.MaSP}`).toHaveLength(1);
    const ledger = ledgerAfter[0];
    expect(Number(ledger.SlNhap)).toBe(Number(beforeLedger?.SlNhap || 0) + 30);
    expect(Number(ledger.SlConlai)).toBe(
      Number(ledger.SlBandau) + Number(ledger.SlNhap) - Number(ledger.SlBan),
    );
    expect(Number(ledger.SlConlai)).toBe(beforeQuantity + 30);
  });

  test('TC_29 Bán 12 đơn vị và đối soát 100% sanpham với sổ tonkho', async ({ request }) => {
    const product = getQaProduct();
    const beforeQuantity = Number(product.Soluong);
    expect(beforeQuantity, `TC_29 workbook fixture requires ${product.MaSP} to start at 148`).toBe(148);
    const beforeLedger = getCurrentMonthStock(product.MaSP)[0] || null;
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

    const productAfter = queryQaDb(
      'SELECT Soluong FROM sanpham WHERE MaSP = :maSP',
      { maSP: product.MaSP },
    );
    expect(Number(productAfter[0].Soluong)).toBe(beforeQuantity - 12);
    expect(Number(productAfter[0].Soluong)).toBe(136);

    const ledgerAfter = getCurrentMonthStock(product.MaSP);
    expect(ledgerAfter, `TC_29 expected a current-month tonkho row for ${product.MaSP}`).toHaveLength(1);
    expect(Number(ledgerAfter[0].SlBan)).toBe(Number(beforeLedger?.SlBan || 0) + 12);

    const auditRows = queryQaDb(
      `SELECT s.MaSP, s.Soluong, t.SlBandau, t.SlNhap, t.SlBan, t.SlConlai
       FROM sanpham s
       LEFT JOIN tonkho t
         ON t.MaSP = s.MaSP
        AND t.Namthang = DATE_SUB(CURDATE(), INTERVAL DAYOFMONTH(CURDATE()) - 1 DAY)
       WHERE s.DaAn = 0`,
    );
    const mismatches = auditRows.filter((row) => (
      row.SlConlai === null
      || Number(row.SlConlai) !== Number(row.SlBandau) + Number(row.SlNhap) - Number(row.SlBan)
      || Number(row.Soluong) !== Number(row.SlConlai)
    ));
    expect(mismatches, 'TC_29 every visible product must reconcile against current-month tonkho').toEqual([]);
  });

  test('TC_54 Xuất 3 còn 145; từ chối vượt tồn, 0 và số âm mà không đổi kho', async ({ request }) => {
    const csrfToken = await signIn(request, process.env.QA_ADMIN_USER, process.env.QA_ADMIN_PASSWORD);
    const product = getQaProduct();
    const beforeQuantity = Number(product.Soluong);
    expect(beforeQuantity, `TC_54 workbook fixture requires ${product.MaSP} to start at 148`).toBe(148);

    const exportRes = await request.post('/api/xuat-kho', {
      data: { MaSP: product.MaSP, SlXuat: 3, LyDo: 'TC_54 QA export' },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    await expectJsonStatus(exportRes, 201, 'TC_54 POST /api/xuat-kho for 3 units');
    expect(Number(queryQaDb(
      'SELECT Soluong FROM sanpham WHERE MaSP = :maSP',
      { maSP: product.MaSP },
    )[0].Soluong)).toBe(145);

    for (const [quantity, expectedStatuses] of [
      [146, [409, 422]],
      [0, [422]],
      [-1, [422]],
    ]) {
      const response = await request.post('/api/xuat-kho', {
        data: { MaSP: product.MaSP, SlXuat: quantity, LyDo: 'TC_54 invalid boundary' },
        headers: { 'X-CSRF-Token': csrfToken },
      });
      const text = await response.text();
      expect(
        expectedStatuses,
        `TC_54 SlXuat=${quantity}: expected ${expectedStatuses.join('/')} but received ${response.status()}: ${text.slice(0, 300)}`,
      ).toContain(response.status());
    }

    const stockAfter = queryQaDb(
      `SELECT s.Soluong, t.SlBandau, t.SlNhap, t.SlBan, t.SlConlai
       FROM sanpham s
       LEFT JOIN tonkho t
         ON t.MaSP = s.MaSP
        AND t.Namthang = DATE_SUB(CURDATE(), INTERVAL DAYOFMONTH(CURDATE()) - 1 DAY)
       WHERE s.MaSP = :maSP`,
      { maSP: product.MaSP },
    )[0];
    expect(Number(stockAfter.Soluong)).toBe(145);
    expect(stockAfter.SlConlai).not.toBeNull();
    expect(Number(stockAfter.SlConlai)).toBe(
      Number(stockAfter.SlBandau) + Number(stockAfter.SlNhap) - Number(stockAfter.SlBan),
    );
    expect(Number(stockAfter.SlConlai)).toBe(145);
  });
});
