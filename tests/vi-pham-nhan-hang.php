<?php
declare(strict_types=1);

// Kiểm thử độc lập. Không mở MySQL, không kết nối SMTP hay ghi dữ liệu vào dự án.
namespace PHPMailer\PHPMailer {
    #[\AllowDynamicProperties]
    final class PHPMailer
    {
        public const ENCRYPTION_STARTTLS = 'tls';
        public static array $thu = [];
        public static bool $baoLoi = false;
        public function isSMTP(): void {}
        public function setFrom(string $email, string $ten): void {}
        public function addAddress(string $email): void { $this->nhan = $email; }
        public function isHTML(bool $bat): void {}
        public function send(): bool
        {
            if (self::$baoLoi) {
                throw new \RuntimeException('SMTP giả lập đang tắt');
            }
            self::$thu[] = [$this->nhan, $this->AltBody, $this->Body];
            return true;
        }
    }
}

namespace {
    use PHPMailer\PHPMailer\PHPMailer;
    if (!in_array(PHP_SAPI, ['cli', 'wasm'], true)) {
        http_response_code(403);
        exit;
    }
    if (!in_array('sqlite', PDO::getAvailableDrivers(), true)) {
        throw new RuntimeException('Bật pdo_sqlite trong PHP CLI để chạy bài kiểm thử này.');
    }
    session_start();
    foreach (['http/JsonResponse', 'middlewares/Auth', 'models/AuthData', 'models/AdminData',
        'models/OrderException', 'models/OrderData', 'controllers/OrderController', 'controllers/AuthController'] as $lop) {
        require_once __DIR__ . '/../server/src/' . $lop . '.php';
    }
    putenv('MAIL_USERNAME=gia-lap@example.test');
    putenv('MAIL_PASSWORD=gia-lap');
    putenv('LOCK_MAIL_ENABLED=1');

    // SQLite không hỗ trợ khóa dòng của MySQL. Kiểm thử đồng thời cần chạy riêng trên MySQL.
    final class DuLieuThu extends PDO
    {
        public function prepare(string $query, array $options = []): PDOStatement|false
        {
            return parent::prepare(str_replace('FOR UPDATE', '', $query), $options);
        }
    }
    $db = new DuLieuThu('sqlite::memory:');
    $db->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    $db->sqliteCreateFunction('NOW', fn() => '2026-01-01 10:00:00');
    $db->exec("CREATE TABLE taikhoan (MaTK TEXT PRIMARY KEY, TenTK, MatKhau, VaiTro, MaKH, MaNV,
        Email, EmailDaXacMinh, TrangThai INTEGER, LyDoKhoa, KhoaLuc, SoLanKhongNhan INTEGER DEFAULT 0,
        MaLanKhoa, TrangThaiThuKhoa);
        CREATE TABLE hoadon (MaHD TEXT PRIMARY KEY, Ngaylap, NgayTao, MaKH, MaNV, TenNguoiNhan,
        SDTNhan, DiaChiGiao, PhuongThucThanhToan, TrangThai, TrangThaiThanhToan,
        NgayThanhToan, NgayHoanTien, TongTien, LyDoGiaoThatBai);
        CREATE TABLE khachhang (MaKH, TenKH);
        CREATE TABLE cthoadon (MaHD, MaSP, SlBan, GiaBan, Giamgia, ThanhTien);
        CREATE TABLE sanpham (MaSP, TenSP, DviTinh, Soluong INTEGER);
        CREATE TABLE thanhtoan (MaHD, TrangThai, NgayCapNhat);
        INSERT INTO taikhoan (MaTK, TenTK, MatKhau, VaiTro, MaKH, Email, TrangThai)
        VALUES ('TK1','khachthu','matkhauthu','khach_hang','KH1','khach@example.test',1);
        INSERT INTO sanpham VALUES ('SP1','Hạt giống','gói',10);
        INSERT INTO cthoadon VALUES ('HD3','SP1',2,1000,0,2000)");
    for ($i = 0; $i <= 8; $i++) {
        $db->exec("INSERT INTO hoadon (MaHD, MaKH, PhuongThucThanhToan, TrangThai, TrangThaiThanhToan)
            VALUES ('HD$i','KH1','cod','dang_giao','cho_thanh_toan')");
    }
    $soKiemTra = 0;
    function dung(bool $dieuKien, string $ten): void
    {
        global $soKiemTra;
        if (!$dieuKien) {
            throw new RuntimeException('Chưa đạt: ' . $ten);
        }
        $soKiemTra++;
    }
    $tk = fn() => $db->query("SELECT * FROM taikhoan WHERE MaTK='TK1'")->fetch();
    $taiKhoan = new AuthData($db);
    $quanTri = new AdminData($db);
    $auth = new AuthController($taiKhoan);
    $don = new OrderData($db);
    $api = new OrderController($don);
    $dangNhap = static function (string $matKhau = 'matkhauthu') use ($auth): array {
        $_SERVER['HTTP_X_CSRF_TOKEN'] = Auth::taoTokenCsrf();
        ob_start();
        $auth->dangNhap(['tenTaiKhoan' => 'khachthu', 'matKhau' => $matKhau]);
        return json_decode(ob_get_clean(), true, 512, JSON_THROW_ON_ERROR);
    };
    $thatBai = static function (int $i, ?string $lyDo = 'khach_khong_nhan') use ($api): array {
        ob_start();
        $api->capNhatDonHang("HD$i", ['trangThai' => 'giao_that_bai', 'lyDoGiaoThatBai' => $lyDo]);
        return json_decode(ob_get_clean(), true, 512, JSON_THROW_ON_ERROR);
    };
    dung($thatBai(0, null)['error']['code'] === 'delivery_reason_required', 'bắt buộc chọn lý do');
    dung($thatBai(0, 'khac')['viPham'] === null && $tk()['SoLanKhongNhan'] === 0, 'lỗi giao hàng khác');
    dung($thatBai(0)['viPham'] === null, 'không đổi lý do bằng yêu cầu lặp');
    for ($i = 1; $i <= 5; $i++) {
        $vp = $thatBai($i)['viPham'];
        dung($vp['soLan'] === $i && !isset($vp['maLanKhoa']), "lưu đơn $i, ẩn mã gửi thư");
        dung($thatBai($i)['viPham'] === null && $tk()['SoLanKhongNhan'] === $i, "lưu lặp đơn $i");
        if ($i === 3) {
            $don->capNhatDonHang('HD3', 'da_hoan_hang', null);
            dung($db->query('SELECT Soluong FROM sanpham')->fetchColumn() === 12, 'hoàn đúng tồn kho');
            dung($tk()['SoLanKhongNhan'] === 3, 'hoàn hàng giữ số lần');
        }
        if ($i < 5) {
            $kq = $dangNhap();
            dung($kq['nguoiDung']['id'] === 'TK1' && count(PHPMailer::$thu) === 0, "vẫn đăng nhập lần $i");
            $canhCao = $i < 3 ? null : $i - 2;
            dung(($kq['canhCaoNhanHang']['lanCanhCao'] ?? null) === $canhCao, "cảnh cáo lần $i");
            dung($quanTri->danhSachTaiKhoan()[0]['LanCanhCao'] === $canhCao, "màn hình quản trị $i");
        }
    }
    dung($vp['daKhoa'] && $vp['trangThaiThu'] === 'da_gui' && $tk()['TrangThai'] === 0, 'lần 5 tự khóa');
    Auth::dongBoPhien([$taiKhoan, 'timTheoMaTaiKhoan']);
    dung(Auth::nguoiDungHienTai() === null, 'hủy phiên đã đăng nhập');
    $sai = $dangNhap('sai');
    dung($sai['error']['code'] === 'invalid_credentials' && !str_contains($sai['error']['message'], 'nhận hàng'), 'giấu lý do khi sai mật khẩu');
    $khoa = $dangNhap();
    dung($khoa['error']['code'] === 'account_locked' && str_contains($khoa['error']['message'], '5 lần'), 'hiện nguyên nhân khi đúng mật khẩu');
    $dangNhap();
    dung(count(PHPMailer::$thu) === 1 && PHPMailer::$thu[0][0] === 'khach@example.test'
        && str_contains(PHPMailer::$thu[0][1], $tk()['LyDoKhoa']), 'email đúng người và lý do, không lặp');
    dung(KhoaTaiKhoan::guiThu($db, $tk()['MaLanKhoa'], true) === 'bo_qua', 'chặn gửi lại thư đã gửi');
    $mo = static fn() => $taiKhoan->datTrangThaiAnToan('TK1', true, 'AD1');
    dung($mo() === 'ok' && $tk()['SoLanKhongNhan'] === 0 && $tk()['LyDoKhoa'] === null, 'mở khóa xóa lý do, đặt lại bộ đếm');
    $thatBai(6);
    $mo();
    dung($tk()['SoLanKhongNhan'] === 1, 'không xóa bộ đếm tài khoản đang mở');
    PHPMailer::$baoLoi = true;
    $taiKhoan->datTrangThaiAnToan('TK1', false, 'AD1', 'Test <b>hiển thị</b>', $tt);
    dung($tt === 'loi' && $tk()['TrangThai'] === 0, 'lỗi SMTP vẫn giữ khóa');
    PHPMailer::$baoLoi = false;
    dung(KhoaTaiKhoan::guiThu($db, $tk()['MaLanKhoa'], true) === 'da_gui'
        && str_contains(PHPMailer::$thu[1][2], '&lt;b&gt;'), 'gửi lại, mã hóa HTML');
    $mo();
    putenv('LOCK_MAIL_ENABLED=0');
    $taiKhoan->datTrangThaiAnToan('TK1', false, 'AD1', 'Kiểm thử', $tt);
    $maCu = $tk()['MaLanKhoa'];
    dung($tt === 'cho_gui' && count(PHPMailer::$thu) === 2, 'tắt gửi thư');
    $mo();
    putenv('LOCK_MAIL_ENABLED=1');
    dung(KhoaTaiKhoan::guiThu($db, $maCu, true) === 'bo_qua', 'không gửi sau mở khóa');
    $db->exec("UPDATE taikhoan SET Email=NULL, SoLanKhongNhan=4");
    dung($thatBai(7)['viPham']['trangThaiThu'] === 'thieu_email' && $tk()['TrangThai'] === 0, 'thiếu email vẫn khóa');
    $db->exec("UPDATE hoadon SET MaKH='KH2' WHERE MaHD='HD8'");
    dung($thatBai(8)['error']['code'] === 'customer_account_ambiguous'
        && $db->query("SELECT TrangThai FROM hoadon WHERE MaHD='HD8'")->fetchColumn() === 'dang_giao', 'không phạt nhầm tài khoản');
    // Ép thao tác cuối của đơn thứ 5 thất bại để kiểm tra tính nguyên tử.
    $mo();
    $db->exec("UPDATE taikhoan SET Email='khach@example.test', SoLanKhongNhan=4;
        UPDATE hoadon SET MaKH='KH1' WHERE MaHD='HD8';
        CREATE TRIGGER dung_luu BEFORE UPDATE OF TrangThai ON hoadon
        BEGIN SELECT RAISE(ABORT, 'Loi thu'); END");
    try {
        $don->capNhatDonHang('HD8', 'giao_that_bai', null, null, 'khach_khong_nhan');
        throw new RuntimeException('Thiếu lỗi khi lưu đơn');
    } catch (PDOException $e) {
        dung(str_contains($e->getMessage(), 'Loi thu') && $tk()['TrangThai'] === 1
            && $tk()['SoLanKhongNhan'] === 4 && count(PHPMailer::$thu) === 2, 'rollback không khóa, không gửi');
    }
    $db->exec('DROP TRIGGER dung_luu');
    $db->exec("INSERT INTO taikhoan (MaTK, VaiTro, MaKH, TrangThai) VALUES ('TK2','khach_hang','KH1',1)");
    dung($thatBai(8)['error']['code'] === 'customer_account_ambiguous'
        && $tk()['SoLanKhongNhan'] === 4, 'hai tài khoản cùng liên kết');
    $db->exec("DELETE FROM taikhoan WHERE MaTK='TK2'");
    $taiKhoan->datTrangThaiAnToan('TK1', false, 'AD1', 'Lý do khóa thủ công', $tt);
    $taiKhoan->datTrangThaiAnToan('TK1', false, 'AD1', 'Thử lại', $tt);
    dung(count(PHPMailer::$thu) === 3 && str_contains($dangNhap()['error']['message'], 'Lý do khóa thủ công'),
        'khóa tay hiện đúng lý do và không gửi lặp');
    (new EmailService())->guiMaOtp('otp@example.test', '123456');
    dung(count(PHPMailer::$thu) === 4 && str_contains(PHPMailer::$thu[3][1], '123456'), 'giữ chức năng OTP');
    echo "Đạt $soKiemTra kiểm tra. SQLite trong bộ nhớ, email giả lập.\n";
}
