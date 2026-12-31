<?php
declare(strict_types=1);

require_once __DIR__ . '/../http/JsonResponse.php';
require_once __DIR__ . '/../middlewares/Auth.php';
require_once __DIR__ . '/../models/Product.php';
require_once __DIR__ . '/../models/AdminData.php';
require_once __DIR__ . '/../models/OrderException.php';
require_once __DIR__ . '/../models/OrderData.php';
require_once __DIR__ . '/../models/AuthData.php';
require_once __DIR__ . '/../models/ActivityLog.php';
require_once __DIR__ . '/../models/ProfileData.php';
require_once __DIR__ . '/../controllers/ProductController.php';
require_once __DIR__ . '/../controllers/AdminController.php';
require_once __DIR__ . '/../controllers/OrderController.php';
require_once __DIR__ . '/../models/PaymentData.php';
require_once __DIR__ . '/../controllers/PaymentController.php';
require_once __DIR__ . '/../services/VnPayService.php';
require_once __DIR__ . '/../controllers/AuthController.php';
require_once __DIR__ . '/../controllers/TaiKhoanController.php';
require_once __DIR__ . '/../controllers/ProfileController.php';
require_once __DIR__ . '/../services/ShippingService.php';

// Dùng lại kết nối chung do public/index.php tạo; nếu file này được gọi riêng thì tự tạo.
if (!isset($ketNoi) || !is_callable($ketNoi)) {
    $taoKetNoiGoc = require __DIR__ . '/../config/database.php';
    $pdoDungChung = null;
    $ketNoi = static function () use (&$pdoDungChung, $taoKetNoiGoc): PDO {
        return $pdoDungChung ??= $taoKetNoiGoc();
    };
}

$phuongThuc = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$duongDan = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);

if (!is_string($duongDan)) {
    JsonResponse::gui(['error' => ['code' => 'bad_request', 'message' => 'Đường dẫn không hợp lệ.']], 400);
    return;
}

$docDuLieuJson = static function (): ?array {
    $duLieu = json_decode((string) file_get_contents('php://input'), true);
    if (!is_array($duLieu)) {
        JsonResponse::gui([
            'error' => ['code' => 'invalid_json', 'message' => 'Nội dung yêu cầu phải là JSON hợp lệ.'],
        ], 400);
        return null;
    }

    return $duLieu;
};

$tuChoiPhuongThuc = static function (string $choPhep): void {
    header('Allow: ' . $choPhep);
    JsonResponse::gui([
        'error' => ['code' => 'method_not_allowed', 'message' => 'Phương thức không được hỗ trợ.'],
    ], 405);
};

// Nhận diện cây và bệnh cây bằng dịch vụ AI FastAPI
if ($duongDan === '/api/nhan-dien') {
    if ($phuongThuc !== 'POST') {
        $tuChoiPhuongThuc('POST');
        return;
    }

    if (!Auth::kiemTraTokenCsrf()) {
        return;
    }

    if (!isset($_FILES['anh']) || $_FILES['anh']['error'] !== UPLOAD_ERR_OK) {
        JsonResponse::gui([
            'thanhCong' => false,
            'thongBao' => 'Chưa có ảnh hợp lệ.',
        ], 400);
        return;
    }

    $tepAnh = $_FILES['anh'];
    $tenAnh = basename((string) $tepAnh['name']);
    $duoiAnh = strtolower(pathinfo($tenAnh, PATHINFO_EXTENSION));

    if (!in_array($duoiAnh, ['jpg', 'jpeg', 'png', 'webp'], true)) {
        JsonResponse::gui([
            'thanhCong' => false,
            'thongBao' => 'Chỉ hỗ trợ JPG, JPEG, PNG hoặc WEBP.',
        ], 400);
        return;
    }

    if (!is_uploaded_file((string) $tepAnh['tmp_name'])) {
        JsonResponse::gui([
            'thanhCong' => false,
            'thongBao' => 'Ảnh tải lên không hợp lệ.',
        ], 400);
        return;
    }

    if ((int) $tepAnh['size'] > 10 * 1024 * 1024) {
        JsonResponse::gui([
            'thanhCong' => false,
            'thongBao' => 'Ảnh vượt quá dung lượng tối đa 10 MB.',
        ], 413);
        return;
    }

    $mimeType = strtolower((string) ($tepAnh['type'] ?? ''));

    if (!in_array($mimeType, ['image/jpeg', 'image/png', 'image/webp'], true)) {
        JsonResponse::gui([
            'thanhCong' => false,
            'thongBao' => 'Nội dung tải lên không phải ảnh hợp lệ.',
        ], 400);
        return;
    }

    $curl = curl_init('http://127.0.0.1:8001/nhan-dien');
    curl_setopt_array($curl, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => [
            'anh' => new CURLFile(
                (string) $tepAnh['tmp_name'],
                is_string($mimeType) ? $mimeType : 'application/octet-stream',
                $tenAnh
            ),
        ],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => 30,
    ]);

    $phanHoi = curl_exec($curl);
    $maHttp = (int) curl_getinfo($curl, CURLINFO_HTTP_CODE);
    $loiCurl = curl_error($curl);

    if (!is_string($phanHoi) || $loiCurl !== '') {
        error_log('[Nhan dien AI] curl: ' . ($loiCurl !== '' ? $loiCurl : 'khong co phan hoi'));
        JsonResponse::gui([
            'thanhCong' => false,
            'thongBao' => 'Không thể kết nối tới dịch vụ AI.',
        ], 503);
        return;
    }

    $duLieuAi = json_decode($phanHoi, true);

    if (!is_array($duLieuAi) || $maHttp >= 400) {
        error_log(sprintf(
            '[Nhan dien AI] HTTP %d: %s',
            $maHttp,
            is_string($phanHoi) ? substr($phanHoi, 0, 1000) : 'khong co phan hoi'
        ));
        JsonResponse::gui([
            'thanhCong' => false,
            'thongBao' => 'Dịch vụ AI không trả kết quả hợp lệ.',
        ], 502);
        return;
    }

    $maBenh = (string) ($duLieuAi['tinhTrang'] ?? '');
    $sanPhamGoiY = [];
    $thongTinBenh = null;

    if ($maBenh !== '') {
        $cauTruyVan = $ketNoi()->prepare(
            'SELECT bs.MaBenh, bs.TenBenh,
                    s.MaSP, s.TenSP, s.Giaban, s.Soluong, s.DviTinh,
                    s.DaAn,
                    EXISTS (
                        SELECT 1 FROM hinhanhsanpham i WHERE i.MaSP = s.MaSP
                    ) AS CoHinhAnh
             FROM benh_sanpham bs
             INNER JOIN sanpham s
               ON s.MaSP COLLATE utf8mb4_unicode_ci
                = bs.MaSP COLLATE utf8mb4_unicode_ci
             WHERE bs.MaBenh COLLATE utf8mb4_unicode_ci
               = :maBenh COLLATE utf8mb4_unicode_ci
               AND s.DaAn = 0
             ORDER BY s.TenSP, s.MaSP'
        );
        $cauTruyVan->execute([':maBenh' => $maBenh]);
        $cacDong = $cauTruyVan->fetchAll();

        foreach ($cacDong as $dong) {
            if ($thongTinBenh === null) {
                $thongTinBenh = [
                    'MaBenh' => (string) $dong['MaBenh'],
                    'TenBenh' => (string) $dong['TenBenh'],
                ];
            }

            $sanPhamGoiY[] = [
                'MaSP' => (string) $dong['MaSP'],
                'TenSP' => (string) $dong['TenSP'],
                'Giaban' => $dong['Giaban'] === null ? null : (int) $dong['Giaban'],
                'Soluong' => $dong['Soluong'] === null ? null : (int) $dong['Soluong'],
                'DviTinh' => (string) ($dong['DviTinh'] ?? ''),
                'anh' => (bool) $dong['CoHinhAnh']
                    ? '/api/san-pham/' . rawurlencode((string) $dong['MaSP']) . '/hinh-anh'
                    : null,
            ];
        }
    }

    $duLieuAi['thongTinBenh'] = $thongTinBenh;
    $duLieuAi['sanPhamGoiY'] = $sanPhamGoiY;

    JsonResponse::gui($duLieuAi);
    return;
}

$taoDieuKhienSanPham = static fn (): ProductController => new ProductController(
    new Product($ketNoi()),
    new ActivityLog($ketNoi())
);

$taoDieuKhienDonHang = static fn (): OrderController => new OrderController(
    new OrderData($ketNoi()),
    new ActivityLog($ketNoi())
);

// Gợi ý sản phẩm 
if ($duongDan === '/api/goi-y') {
    if ($phuongThuc !== 'GET') {
        $tuChoiPhuongThuc('GET');
        return;
    }

    require_once __DIR__ . '/../models/ChucNangGoiY.php';
    require_once __DIR__ . '/../controllers/ChucNangGoiYController.php';

    $dieuKhienGoiY = new ChucNangGoiYController(
        new ChucNangGoiY($ketNoi()),
        $ketNoi()
    );

    $sanPhamGoiY = $dieuKhienGoiY->layDanhSachGoiY();

    JsonResponse::gui([
        'data' => $sanPhamGoiY
    ]);

    return;
}

// Ghi nhận tương tác
if ($duongDan === '/api/tuong-tac') {
    if ($phuongThuc !== 'POST') {
        $tuChoiPhuongThuc('POST');
        return;
    }

    $duLieu = $docDuLieuJson();

    if ($duLieu === null) {
        return;
    }

    require_once __DIR__ . '/../models/LichSuTuongTac.php';
    require_once __DIR__ . '/../controllers/LichSuTuongTacController.php';

    $dieuKhienTuongTac = new LichSuTuongTacController(
        new Interaction($ketNoi()),
        $ketNoi()
    );

    $dieuKhienTuongTac->ghiNhan($duLieu);

    return;
}

// Xác thực 
if ($duongDan === '/api/auth/session') {
    if ($phuongThuc !== 'GET') {
        $tuChoiPhuongThuc('GET');
        return;
    }

    (new AuthController())->hienThiPhien();
    return;
}

if (in_array($duongDan, [
    '/api/auth/login',
    '/api/auth/register',
    '/api/auth/logout',
    '/api/auth/send-otp',
    '/api/auth/reset-password',
    '/api/auth/change-password',
], true)) {
    if ($phuongThuc !== 'POST') {
        $tuChoiPhuongThuc('POST');
        return;
    }

    $duLieu = $docDuLieuJson();
    if ($duLieu === null) {
        return;
    }

    if ($duongDan === '/api/auth/logout') {
        (new AuthController())->dangXuat();
        return;
    }

    if (!Auth::kiemTraTokenCsrf()) {
        return;
    }

    $dieuKhienAuth = new AuthController(new AuthData($ketNoi()));

    match ($duongDan) {
        '/api/auth/send-otp' => $dieuKhienAuth->guiMaXacNhan($duLieu),
        '/api/auth/login' => $dieuKhienAuth->dangNhap($duLieu),
        '/api/auth/register' => $dieuKhienAuth->dangKy($duLieu),
        '/api/auth/reset-password' => $dieuKhienAuth->quenMatKhau($duLieu),
        '/api/auth/change-password' => $dieuKhienAuth->doiMatKhau($duLieu),
    };
    return;
}

// ---------- Hồ sơ cá nhân (khách hàng) ----------
if ($duongDan === '/api/ho-so') {
    if ($phuongThuc === 'GET') {
        if (Auth::yeuCauQuyen('ho_so.xem')) {
            (new ProfileController(new ProfileData($ketNoi())))->hienThi();
        }
        return;
    }
    if (!in_array($phuongThuc, ['PUT', 'PATCH'], true)) {
        $tuChoiPhuongThuc('GET, PUT, PATCH');
        return;
    }
    if (!Auth::yeuCauQuyen('ho_so.sua') || !Auth::kiemTraTokenCsrf()) {
        return;
    }
    $duLieu = $docDuLieuJson();
    if ($duLieu !== null) {
        (new ProfileController(new ProfileData($ketNoi())))->capNhat($duLieu);
    }
    return;
}

// ---------- Quản trị ----------
if ($duongDan === '/api/quan-tri') {
    if ($phuongThuc !== 'GET') {
        $tuChoiPhuongThuc('GET');
        return;
    }
    if (!Auth::yeuCauQuyen('quan_tri.xem')) {
        return;
    }

    // Danh sách tài khoản chỉ gửi cho người có quyền tai_khoan.xem (admin).
    // Đơn hàng chỉ gửi cho người có don_hang.xem_tat_ca (nhân viên, admin).
    (new AdminController(new AdminData($ketNoi())))->hienThiDuLieu(
        Auth::coQuyen('don_hang.xem_tat_ca'),
        Auth::coQuyen('tai_khoan.xem')
    );
    return;
}

if ($duongDan === '/api/nhat-ky') {
    if ($phuongThuc !== 'GET') {
        $tuChoiPhuongThuc('GET');
        return;
    }
    if (!Auth::yeuCauQuyen('nhat_ky.xem')) {
        return;
    }

    (new AdminController(new AdminData($ketNoi()), new ActivityLog($ketNoi())))->hienThiNhatKy();
    return;
}

// ---------- Quản lý tài khoản (admin) ----------
if ($duongDan === '/api/tai-khoan') {
    if ($phuongThuc !== 'POST') {
        $tuChoiPhuongThuc('POST');
        return;
    }
    if (!Auth::yeuCauQuyen('tai_khoan.tao') || !Auth::kiemTraTokenCsrf()) {
        return;
    }
    $duLieu = $docDuLieuJson();
    if ($duLieu !== null) {
        (new TaiKhoanController(new AuthData($ketNoi()), new ActivityLog($ketNoi())))->taoNhanVien($duLieu);
    }
    return;
}

if (preg_match('#^/api/tai-khoan/([^/]+)/(trang-thai|vai-tro)$#D', $duongDan, $khop) === 1) {
    if ($phuongThuc !== 'PATCH') {
        $tuChoiPhuongThuc('PATCH');
        return;
    }
    $quyenCan = $khop[2] === 'trang-thai' ? 'tai_khoan.khoa' : 'tai_khoan.doi_vai_tro';
    if (!Auth::yeuCauQuyen($quyenCan) || !Auth::kiemTraTokenCsrf()) {
        return;
    }
    $duLieu = $docDuLieuJson();
    if ($duLieu === null) {
        return;
    }

    $dieuKhienTaiKhoan = new TaiKhoanController(new AuthData($ketNoi()), new ActivityLog($ketNoi()));
    $maTK = rawurldecode($khop[1]);
    if ($khop[2] === 'trang-thai') {
        $dieuKhienTaiKhoan->datTrangThai($maTK, $duLieu);
    } else {
        $dieuKhienTaiKhoan->datVaiTro($maTK, $duLieu);
    }
    return;
}

// ---------- Thanh toán VNPay ----------
if (in_array($duongDan, [
    '/api/payment/vnpay/create',
    '/api/payment/vnpay/ipn',
    '/api/payment/vnpay/return',
], true)) {
    $paymentController = static fn (): PaymentController => new PaymentController(
        new PaymentData($ketNoi()),
        new VnPayService()
    );

    if ($duongDan === '/api/payment/vnpay/create') {
        if ($phuongThuc !== 'POST') {
            $tuChoiPhuongThuc('POST');
            return;
        }

        // Chỉ khách hàng (thanh_toan.tao) được tạo giao dịch; PaymentData còn ép đơn phải của chính họ.
        if (!Auth::yeuCauQuyen('thanh_toan.tao') || !Auth::kiemTraTokenCsrf()) {
            return;
        }

        $duLieu = $docDuLieuJson();
        if ($duLieu === null) {
            return;
        }

        try {
            $paymentController()->taoThanhToan($duLieu, Auth::nguoiDungHienTai());
        } catch (Throwable $loi) {
            error_log('VNPay init error: ' . $loi->getMessage());
            JsonResponse::gui([
                'error' => [
                    'code' => 'payment_unavailable',
                    'message' => 'VNPay chưa sẵn sàng. Vui lòng thử lại sau.',
                ],
            ], 503);
        }
        return;
    }

    if ($phuongThuc !== 'GET') {
        $tuChoiPhuongThuc('GET');
        return;
    }

    try {
        if ($duongDan === '/api/payment/vnpay/ipn') {
            $paymentController()->ipn($_GET);
        } else {
            $paymentController()->ketQua($_GET);
        }
    } catch (Throwable $loi) {
        error_log('VNPay callback error: ' . $loi->getMessage());
        if ($duongDan === '/api/payment/vnpay/ipn') {
            JsonResponse::gui(['RspCode' => '99', 'Message' => 'Unknown error']);
        } else {
            header('Location: /?payment_status=failed', true, 302);
        }
    }
    return;
}

// ---------- Đơn hàng & Thanh toán (quy) ----------
if ($duongDan === '/api/don-hang/phuong-thuc') {
    if ($phuongThuc !== 'GET') {
        $tuChoiPhuongThuc('GET');
        return;
    }

    // Công khai danh sách phương thức; thông tin ngân hàng chỉ gửi cho người có quyền đặt hàng.
    $taoDieuKhienDonHang()->hienThiPhuongThucThanhToan(Auth::coQuyen('don_hang.tao'));
    return;
}

if ($duongDan === '/api/don-hang/tinh-phi-ship') {
    if ($phuongThuc !== 'POST') {
        $tuChoiPhuongThuc('POST');
        return;
    }

    // Cho phép cả khách chưa đăng nhập xem trước phí ship, nhưng vẫn bắt buộc CSRF token.
    if (!Auth::kiemTraTokenCsrf()) {
        return;
    }

    $duLieu = $docDuLieuJson();
    if ($duLieu !== null) {
        $taoDieuKhienDonHang()->tinhPhiShip($duLieu);
    }
    return;
}

if ($duongDan === '/api/don-hang') {
    if ($phuongThuc === 'GET') {
        // Khách: chỉ đơn của mình. Nhân viên/admin: mọi đơn (controller tự thu hẹp theo quyền).
        if (!Auth::yeuCauMotTrongCacQuyen(['don_hang.xem_cua_minh', 'don_hang.xem_tat_ca'])) {
            return;
        }
        
        
        $nguoiDung = Auth::nguoiDungHienTai();
        $taoDieuKhienDonHang()->hienThiDanhSach($nguoiDung);
        return;
    }

    if ($phuongThuc !== 'POST') {
        $tuChoiPhuongThuc('GET, POST');
        return;
    }

    // Đặt hàng: chỉ tài khoản có don_hang.tao (khách hàng).
    if (!Auth::yeuCauQuyen('don_hang.tao') || !Auth::kiemTraTokenCsrf()) {
        return;
    }

    $duLieu = $docDuLieuJson();
    if ($duLieu === null) {
        return;
    }
 
    // [THÊM] Chuẩn hóa và kiểm tra định dạng số điện thoại
        $soDienThoai = trim((string) ($duLieu['soDienThoai'] ?? ''));
        $soDienThoai = (string) preg_replace('/[\s.-]/', '', $soDienThoai);
        $soDienThoai = (string) preg_replace('/^\+84/', '0', $soDienThoai);

    if ($soDienThoai === '' || preg_match('/^0[35789]\d{8}$/', $soDienThoai) !== 1) {
        JsonResponse::gui([
            'error' => [
            'code' => 'invalid_phone',
            'message' => 'Số điện thoại không hợp lệ ',
        ],
        ], 422);
        return;
    }
    

    $nguoiDung = Auth::nguoiDungHienTai();
    $taoDieuKhienDonHang()->taoDonHang($duLieu, (string) ($nguoiDung['id'] ?? ''));
    return;
}

if (preg_match('#^/api/don-hang/([^/]+)$#D', $duongDan, $khop) === 1) {
    $maHD = rawurldecode($khop[1]);

    if ($phuongThuc === 'GET') {
        if (!Auth::yeuCauMotTrongCacQuyen(['don_hang.xem_cua_minh', 'don_hang.xem_tat_ca'])) {
            return;
        }

        $nguoiDung = Auth::nguoiDungHienTai();
        $taoDieuKhienDonHang()->hienThiChiTiet($maHD, $nguoiDung);
        return;
    }

    if ($phuongThuc !== 'PATCH') {
        $tuChoiPhuongThuc('GET, PATCH');
        return;
    }

    // Lớp 1: phải có ít nhất một quyền xử lý đơn/thanh toán (hoặc tự hủy đơn của mình), và CSRF hợp lệ.
    if (
        !Auth::yeuCauMotTrongCacQuyen(['don_hang.cap_nhat', 'don_hang.huy_cua_minh', 'thanh_toan.xac_nhan', 'thanh_toan.hoan_tien'])
        || !Auth::kiemTraTokenCsrf()
    ) {
        return;
    }

    $duLieu = $docDuLieuJson();
    if ($duLieu === null) {
        return;
    }

    // Lớp 2: từng thao tác cụ thể cần đúng quyền của nó (hủy đơn của mình / đổi trạng thái / xác nhận tiền / hoàn tiền).
    $laYeuCauTuHuy = ($duLieu['trangThai'] ?? null) === 'da_huy'
        && ($duLieu['trangThaiThanhToan'] ?? null) === null;
    if ($laYeuCauTuHuy) {
        if (!Auth::yeuCauMotTrongCacQuyen(['don_hang.cap_nhat', 'don_hang.huy_cua_minh'])) {
            return;
        }
    } else {
        foreach (OrderController::quyenCanChoCapNhat($duLieu) as $quyenCan) {
            if (!Auth::yeuCauQuyen($quyenCan)) {
                return;
            }
        }
    }

    $taoDieuKhienDonHang()->capNhatDonHang($maHD, $duLieu, Auth::nguoiDungHienTai());
    return;
}

// ---------- Nhà cung cấp (nhân viên & admin) ----------
if ($duongDan === '/api/nha-cung-cap/ma-goi-y') {
    if ($phuongThuc !== 'GET') {
        $tuChoiPhuongThuc('GET');
        return;
    }
    if (!Auth::yeuCauQuyen('nha_cung_cap.them')) {
        return;
    }

    $taoDieuKhienSanPham()->goiYMaNhaCungCap();
    return;
}

if ($duongDan === '/api/nha-cung-cap') {
    if ($phuongThuc === 'GET') {
        if (!Auth::yeuCauMotTrongCacQuyen(['nha_cung_cap.xem', 'san_pham.them', 'san_pham.sua', 'quan_tri.xem'])) {
            return;
        }
        $taoDieuKhienSanPham()->hienThiDanhSachNhaCungCap();
        return;
    }
    if ($phuongThuc !== 'POST') {
        $tuChoiPhuongThuc('GET, POST');
        return;
    }
    if (!Auth::yeuCauQuyen('nha_cung_cap.them') || !Auth::kiemTraTokenCsrf()) {
        return;
    }

    $duLieu = $docDuLieuJson();
    if ($duLieu !== null) {
        $taoDieuKhienSanPham()->taoNhaCungCap($duLieu);
    }
    return;
}

if (preg_match('#^/api/nha-cung-cap/([^/]+)$#D', $duongDan, $khop) === 1) {
    if (!in_array($phuongThuc, ['PUT', 'PATCH'], true)) {
        $tuChoiPhuongThuc('PUT, PATCH');
        return;
    }
    if (!Auth::yeuCauQuyen('nha_cung_cap.sua') || !Auth::kiemTraTokenCsrf()) {
        return;
    }

    $duLieu = $docDuLieuJson();
    if ($duLieu !== null) {
        $taoDieuKhienSanPham()->capNhatNhaCungCap(rawurldecode($khop[1]), $duLieu);
    }
    return;
}

// ---------- Sản phẩm ----------
if ($duongDan === '/api/san-pham/ma-goi-y') {
    if ($phuongThuc !== 'GET') {
        $tuChoiPhuongThuc('GET');
        return;
    }
    if (!Auth::yeuCauQuyen('san_pham.them')) {
        return;
    }

    $taoDieuKhienSanPham()->goiYMaSanPham();
    return;
}
if ($duongDan === '/api/san-pham') {
    if ($phuongThuc === 'GET') {
        // Chỉ nhân viên/admin mới được xem cả sản phẩm đã ẩn (?tatca=1).
        $kemDaAn = ($_GET['tatca'] ?? '') === '1' && Auth::coQuyen('quan_tri.xem');
        $taoDieuKhienSanPham()->hienThiDanhSach($kemDaAn);
        return;
    }
    if ($phuongThuc !== 'POST') {
        $tuChoiPhuongThuc('GET, POST');
        return;
    }
    if (!Auth::yeuCauQuyen('san_pham.them') || !Auth::kiemTraTokenCsrf()) {
        return;
    }

    $duLieu = $docDuLieuJson();
    if ($duLieu !== null) {
        $taoDieuKhienSanPham()->taoSanPham($duLieu);
    }
    return;
}

if (preg_match('#^/api/san-pham/([^/]+)(/hinh-anh|/an|/khoi-phuc)?$#D', $duongDan, $khop) === 1) {
    $maSP = rawurldecode($khop[1]);
    $hauTo = $khop[2] ?? '';

    if ($hauTo === '/hinh-anh') {
        if ($phuongThuc === 'GET') {
            $taoDieuKhienSanPham()->hienThiHinhAnh($maSP);
            return;
        }
        if ($phuongThuc !== 'POST') {
            $tuChoiPhuongThuc('GET, POST');
            return;
        }
        if (!Auth::yeuCauMotTrongCacQuyen(['san_pham.them', 'san_pham.sua']) || !Auth::kiemTraTokenCsrf()) {
            return;
        }
        $taoDieuKhienSanPham()->taiLenHinhAnh($maSP, $_FILES['anh'] ?? null);
        return;
    }

    if ($hauTo === '/an' || $hauTo === '/khoi-phuc') {
        if ($phuongThuc !== 'POST') {
            $tuChoiPhuongThuc('POST');
            return;
        }
        $quyenCan = $hauTo === '/an' ? 'san_pham.an' : 'san_pham.khoi_phuc';
        if (!Auth::yeuCauQuyen($quyenCan) || !Auth::kiemTraTokenCsrf()) {
            return;
        }
        $taoDieuKhienSanPham()->anSanPham($maSP, $hauTo === '/an');
        return;
    }

    if ($phuongThuc === 'GET') {
        $taoDieuKhienSanPham()->hienThiChiTiet($maSP, Auth::coQuyen('quan_tri.xem'));
        return;
    }
    if (!in_array($phuongThuc, ['PUT', 'PATCH', 'DELETE'], true)) {
        $tuChoiPhuongThuc('GET, PUT, PATCH, DELETE');
        return;
    }

    // Sửa: nhân viên + admin. Xóa vĩnh viễn: chỉ admin.
    $quyenCan = $phuongThuc === 'DELETE' ? 'san_pham.xoa' : 'san_pham.sua';
    if (!Auth::yeuCauQuyen($quyenCan) || !Auth::kiemTraTokenCsrf()) {
        return;
    }
    $dieuKhienSanPham = $taoDieuKhienSanPham();

    if ($phuongThuc === 'DELETE') {
        $dieuKhienSanPham->xoaSanPham($maSP);
        return;
    }

    $duLieu = $docDuLieuJson();
    if ($duLieu !== null) {
        $dieuKhienSanPham->capNhatSanPham($maSP, $duLieu);
    }
    return;
}

JsonResponse::gui(['error' => ['code' => 'not_found', 'message' => 'Không tìm thấy API.']], 404);
