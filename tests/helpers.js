const { expect } = require('@playwright/test');

const MOCK_PRODUCTS = [
  { MaSP: 'SP001', TenSP: 'Phân bón NPK Đầu Trâu', DanhMuc: 'Phân Bón', NhomDanhMuc: 'Phân NPK', TenNCC: 'Bình Điền', DviTinh: 'Bao 5kg', Giaban: 25000, Soluong: 15, anh: '', DaAn: 0 },
  { MaSP: 'SP002', TenSP: 'Phân bón hữu cơ vi sinh', DanhMuc: 'Phân Bón', NhomDanhMuc: 'Phân hữu cơ', TenNCC: 'Vườn Xanh', DviTinh: 'Bao 5kg', Giaban: 75000, Soluong: 0, anh: '', DaAn: 0 },
  { MaSP: 'SP003', TenSP: 'Hạt giống Rau Cải', DanhMuc: 'Hạt Giống', NhomDanhMuc: 'Hạt giống rau', TenNCC: 'Hạt Việt', DviTinh: 'Gói', Giaban: 12000, Soluong: 3, anh: '', DaAn: 0 },
  { MaSP: 'SP004', TenSP: 'Đất sạch trồng rau', DanhMuc: 'Đất Sạch & Giá Thể', NhomDanhMuc: 'Đất sạch trồng rau', TenNCC: 'Vườn Xanh', DviTinh: 'Túi 10L', Giaban: 45000, Soluong: 20, anh: '', DaAn: 0 },
  { MaSP: 'SP005', TenSP: 'Bình tưới cây 2L', DanhMuc: 'Dụng Cụ Làm Vườn', NhomDanhMuc: 'Bình tưới', TenNCC: 'Nông Cụ', DviTinh: 'Cái', Giaban: 100000, Soluong: 8, anh: '', DaAn: 0 },
  ...Array.from({ length: 4 }, (_, i) => ({
    MaSP: `SP00${i + 6}`,
    TenSP: `Vật tư làm vườn ${i + 6}`,
    DanhMuc: 'Dụng Cụ Làm Vườn',
    NhomDanhMuc: 'Dụng cụ chăm sóc',
    TenNCC: 'Nông Cụ',
    DviTinh: 'Cái',
    Giaban: 150000 + i * 10000,
    Soluong: 10,
    anh: '',
    DaAn: 0,
  })),
];

const MOCK_ARTICLES = [
  {
    ma: 'BAI-DAO-ON',
    loai: 'Bệnh hại lúa',
    ten: 'Nhận biết bệnh đạo ôn trên lá lúa',
    moTa: 'Vết bệnh hình thoi màu nâu xám ở giữa, cần theo dõi độ ẩm ruộng và cân đối đạm.',
    anh: '',
    sanPham: ['SP001', 'SP003'],
  },
  {
    ma: 'BAI-SUONG-MAI',
    loai: 'Bệnh hại rau màu',
    ten: 'Phòng ngừa sương mai trên cà chua',
    moTa: 'Giữ tán lá thông thoáng, hạn chế tưới phun vào chiều tối để giảm ẩm độ bề mặt lá.',
    anh: '',
    sanPham: ['SP004'],
  },
];

const TEST_USER = {
  id: 'KH-TEST-01',
  ten: 'Khách kiểm thử',
  tenTaiKhoan: 'khach_test',
  vaiTro: 'khach_hang',
  email: 'khach@example.test',
  quyen: [
    'san_pham.xem',
    'ho_so.xem',
    'ho_so.sua',
    'gio_hang.dung',
    'don_hang.tao',
    'don_hang.xem_cua_minh',
    'don_hang.huy_cua_minh',
    'thanh_toan.tao',
  ],
};

const STAFF_USER = {
  id: 'NV-TEST-01',
  ten: 'Nhân viên kiểm thử',
  tenTaiKhoan: 'nhanvien_test',
  vaiTro: 'nhan_vien',
  email: 'nhanvien@example.test',
  quyen: [
    'san_pham.xem',
    'quan_tri.xem',
    'san_pham.them',
    'san_pham.sua',
    'san_pham.an',
    'don_hang.xem_tat_ca',
  ],
};

const ADMIN_USER = {
  id: 'AD-TEST-01',
  ten: 'Quản trị viên kiểm thử',
  tenTaiKhoan: 'admin_test',
  vaiTro: 'admin',
  email: 'admin@example.test',
  quyen: [
    ...STAFF_USER.quyen,
    'san_pham.xoa',
    'san_pham.khoi_phuc',
    'don_hang.cap_nhat',
    'thanh_toan.xac_nhan',
    'thanh_toan.hoan_tien',
    'tai_khoan.xem',
    'tai_khoan.tao',
    'tai_khoan.khoa',
    'tai_khoan.doi_vai_tro',
    'nhat_ky.xem',
  ],
};

function cloneProducts(products = MOCK_PRODUCTS) {
  return products.map((item) => ({ ...item }));
}

async function installApiMocks(page, options = {}) {
  const products = cloneProducts(options.products || MOCK_PRODUCTS);
  const state = {
    user: options.user || null,
    products,
    orders: options.orders ? [...options.orders] : [],
    accounts: options.accounts ? [...options.accounts] : [
      { MaTK: TEST_USER.id, TenTK: TEST_USER.tenTaiKhoan, VaiTro: 'khach_hang', TrangThai: true },
      { MaTK: STAFF_USER.id, TenTK: STAFF_USER.tenTaiKhoan, VaiTro: 'nhan_vien', TrangThai: true },
      { MaTK: ADMIN_USER.id, TenTK: ADMIN_USER.tenTaiKhoan, VaiTro: 'admin', TrangThai: true },
    ],
    logs: options.logs ? [...options.logs] : [],
    profile: {
      hoTen: (options.user || TEST_USER).ten,
      soDienThoai: '0912345678',
      diaChi: '12 Đường Xanh',
      ...(options.profile || {}),
    },
    lastOrderPayload: null,
    orderPostCount: 0,
    interactions: [],
    paymentMethods: options.paymentMethods || [{ ma: 'cod', ten: 'Thanh toán khi nhận hàng (COD)' }],
    orderResponse: options.orderResponse || null,
    aiResponse: options.aiResponse || null,
    recommendations: options.recommendations || [],
    csrfToken: 'a'.repeat(64),
  };

  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const pathname = url.pathname;
    const method = request.method();

    const json = (data, status = 200) => route.fulfill({
      status,
      contentType: 'application/json; charset=utf-8',
      body: JSON.stringify(data),
    });

    if (pathname === '/api/auth/session' && method === 'GET') {
      return json({ nguoiDung: state.user, csrfToken: state.csrfToken });
    }
    if (pathname === '/api/auth/login' && method === 'POST') {
      state.user = options.loginUser || TEST_USER;
      return json({
        nguoiDung: state.user,
        csrfToken: state.csrfToken,
        message: 'Đăng nhập thành công.',
      });
    }
    if (pathname === '/api/auth/logout' && method === 'POST') {
      state.user = null;
      return json({ nguoiDung: null, csrfToken: state.csrfToken, message: 'Đã đăng xuất.' });
    }
    if (pathname === '/api/ho-so') {
      if (!state.user) {
        return json({ error: { code: 'unauthorized', message: 'Vui lòng đăng nhập để tiếp tục.' } }, 401);
      }
      if (method === 'GET') return json(state.profile);
      if (method === 'PUT' || method === 'PATCH') {
        const body = request.postDataJSON() || {};
        state.profile = { ...state.profile, ...body };
        return json(state.profile);
      }
    }
    if (pathname === '/api/goi-y' && method === 'GET') {
      return json({ data: state.recommendations });
    }
    if (pathname === '/api/tuong-tac' && method === 'POST') {
      try {
        state.interactions.push(request.postDataJSON());
      } catch {
        // Bỏ qua body rỗng nếu có.
      }
      return json({ data: { ghiNhan: true } });
    }
    if (pathname === '/api/don-hang/phuong-thuc' && method === 'GET') {
      return json({ phuongThuc: state.paymentMethods });
    }
    if (pathname === '/api/san-pham' && method === 'GET') {
      const includeHidden = url.searchParams.get('tatca') === '1'
        && Array.isArray(state.user?.quyen)
        && state.user.quyen.includes('quan_tri.xem');
      const list = includeHidden ? state.products : state.products.filter((item) => !item.DaAn);
      return json(list);
    }
    if (pathname === '/api/san-pham' && method === 'POST') {
      if (!state.user) return json({ error: { code: 'unauthorized', message: 'Chưa đăng nhập.' } }, 401);
      const body = request.postDataJSON() || {};
      if (Number(body.Giaban) < 0 || Number(body.Soluong) < 0) {
        return json({ error: { code: 'invalid_product', message: 'Giá và tồn kho không được âm.' } }, 422);
      }
      if (state.products.some((item) => item.MaSP === body.MaSP)) {
        return json({ error: { code: 'product_code_exists', message: 'Mã sản phẩm đã tồn tại.' } }, 409);
      }
      const created = {
        MaSP: String(body.MaSP || ''),
        TenSP: String(body.TenSP || ''),
        TenNCC: String(body.TenNCC || ''),
        DviTinh: String(body.DviTinh || ''),
        Giaban: Number(body.Giaban || 0),
        Soluong: Number(body.Soluong || 0),
        DanhMuc: body.DanhMuc || 'Vật Tư Khác',
        NhomDanhMuc: body.NhomDanhMuc || 'Vật tư khác',
        anh: '',
        DaAn: 0,
      };
      state.products.push(created);
      return json(created, 201);
    }

    const productActionMatch = pathname.match(/^\/api\/san-pham\/([^/]+)\/(an|khoi-phuc|hinh-anh)$/);
    if (productActionMatch) {
      const maSP = decodeURIComponent(productActionMatch[1]);
      const action = productActionMatch[2];
      const product = state.products.find((item) => item.MaSP === maSP);
      if (action === 'hinh-anh') {
        return route.fulfill({ status: 404, body: '' });
      }
      if (!product) return json({ error: { code: 'product_not_found', message: 'Không tìm thấy sản phẩm.' } }, 404);
      product.DaAn = action === 'an' ? 1 : 0;
      return json({ daAn: Boolean(product.DaAn) });
    }

    const productMatch = pathname.match(/^\/api\/san-pham\/([^/]+)$/);
    if (productMatch) {
      const maSP = decodeURIComponent(productMatch[1]);
      const idx = state.products.findIndex((item) => item.MaSP === maSP);
      if (method === 'GET') {
        const product = state.products[idx];
        return product ? json(product) : json({ error: { code: 'product_not_found', message: 'Không tìm thấy sản phẩm.' } }, 404);
      }
      if (method === 'PUT' || method === 'PATCH') {
        if (idx === -1) return json({ error: { code: 'product_not_found', message: 'Không tìm thấy sản phẩm.' } }, 404);
        const body = request.postDataJSON() || {};
        state.products[idx] = {
          ...state.products[idx],
          ...body,
          Giaban: Number(body.Giaban ?? state.products[idx].Giaban),
          Soluong: Number(body.Soluong ?? state.products[idx].Soluong),
        };
        return json(state.products[idx]);
      }
      if (method === 'DELETE') {
        if (idx === -1) return json({ error: { code: 'product_not_found', message: 'Không tìm thấy sản phẩm.' } }, 404);
        state.products.splice(idx, 1);
        return json({ daXoa: true });
      }
    }

    if (pathname === '/api/don-hang' && method === 'POST') {
      state.orderPostCount += 1;
      state.lastOrderPayload = request.postDataJSON();
      if (typeof options.orderDelayMs === 'number' && options.orderDelayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, options.orderDelayMs));
      }
      if (state.orderResponse) {
        return json(state.orderResponse.body, state.orderResponse.status);
      }
      if (!state.user) {
        return json({ error: { code: 'unauthorized', message: 'Vui lòng đăng nhập để tiếp tục.' } }, 401);
      }
      const order = {
        MaHD: `HD-TEST-${String(state.orders.length + 1).padStart(3, '0')}`,
        Ngaylap: '2026-12-12',
        trangThai: 'cho_xac_nhan',
        TrangThai: 'cho_xac_nhan',
        phuongThuc: state.lastOrderPayload?.phuongThucThanhToan || 'cod',
        trangThaiThanhToan: 'cho_thanh_toan',
        diaChiGiao: state.lastOrderPayload?.diaChiGiao || '',
        tong: (state.lastOrderPayload?.dongHang || []).reduce((sum, item) => {
          const found = state.products.find((p) => p.MaSP === item.MaSP);
          return sum + Number(found?.Giaban || 0) * Number(item.SlBan || 0);
        }, 0),
        dongHang: (state.lastOrderPayload?.dongHang || []).map((item) => {
          const found = state.products.find((p) => p.MaSP === item.MaSP);
          return {
            MaSP: item.MaSP,
            TenSP: found?.TenSP || item.MaSP,
            SlBan: item.SlBan,
            ThanhTien: Number(found?.Giaban || 0) * Number(item.SlBan || 0),
          };
        }),
      };
      state.orders.unshift(order);
      return json({ donHang: order }, 201);
    }

    if (pathname === '/api/don-hang' && method === 'GET') {
      if (!state.user) {
        return json({ error: { code: 'unauthorized', message: 'Vui lòng đăng nhập để tiếp tục.' } }, 401);
      }
      return json({ donHang: state.orders });
    }

    if (pathname === '/api/quan-tri' && method === 'GET') {
      if (!state.user) return json({ error: { code: 'unauthorized', message: 'Chưa đăng nhập.' } }, 401);
      return json({ donHang: state.orders, taiKhoan: state.accounts });
    }
    if (pathname === '/api/nhat-ky' && method === 'GET') {
      return json({ nhatKy: state.logs });
    }
    if (pathname === '/api/nhan-dien' && method === 'POST') {
      if (state.aiResponse) return json(state.aiResponse.body, state.aiResponse.status);
      return json({
        thanhCong: false,
        thongBao: 'Dịch vụ AI chưa được bật trong chế độ mock.',
      }, 503);
    }

    return json({ error: { message: `Mock chưa cấu hình: ${method} ${pathname}` } }, 404);
  });

  return state;
}

async function openStore(page, options = {}) {
  const state = await installApiMocks(page, options);
  await page.goto('/');
  const productGrid = page.locator('#sanPhamNoiBat');
  await expect(productGrid.locator('article[data-chi-tiet]')).not.toHaveCount(0);
  await productGrid.scrollIntoViewIfNeeded();
  return state;
}

async function openCartPage(page) {
  await page.locator('#nutMoGio').click();
  await expect(page.locator('#noi-dung')).toHaveAttribute('data-trang', 'gio-hang');
}

module.exports = {
  MOCK_PRODUCTS,
  MOCK_ARTICLES,
  TEST_USER,
  STAFF_USER,
  ADMIN_USER,
  installApiMocks,
  openStore,
  openCartPage,
};
