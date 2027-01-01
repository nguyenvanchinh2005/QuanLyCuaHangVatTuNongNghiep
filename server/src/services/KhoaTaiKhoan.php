<?php
declare(strict_types=1);

require_once __DIR__ . '/EmailService.php';

final class KhoaTaiKhoan
{
    /** Dùng chung cho admin khóa thủ công và hệ thống tự khóa. Gọi trong transaction. */
    public static function khoa(PDO $db, string $maTK, string $lyDo): ?string
    {
        $maLanKhoa = bin2hex(random_bytes(16));
        $stmt = $db->prepare(
            "UPDATE taikhoan SET TrangThai = 0, LyDoKhoa = ?, KhoaLuc = NOW(),
                    MaLanKhoa = ?, TrangThaiThuKhoa = 'cho_gui'
             WHERE MaTK = ? AND TrangThai = 1"
        );
        $stmt->execute([$lyDo, $maLanKhoa, $maTK]);
        return $stmt->rowCount() === 1 ? $maLanKhoa : null;
    }

    /** Chỉ gọi SAU commit. Đăng nhập không gọi hàm này. */
    public static function guiThu(PDO $db, string $maLanKhoa, bool $thuLai = false): string
    {
        $ketQua = 'loi';
        try {
            $dieuKien = $thuLai ? "IN ('cho_gui', 'loi', 'thieu_email')" : "= 'cho_gui'";
            // Chỉ một tiến trình được nhận việc, kể cả khi hai yêu cầu tới cùng lúc.
            $nhan = $db->prepare(
                "UPDATE taikhoan SET TrangThaiThuKhoa = 'dang_gui'
                 WHERE MaLanKhoa = ? AND TrangThai = 0 AND TrangThaiThuKhoa $dieuKien"
            );
            $nhan->execute([$maLanKhoa]);
            if ($nhan->rowCount() !== 1) {
                return 'bo_qua';
            }
            $doc = $db->prepare(
                'SELECT Email, TenTK, LyDoKhoa, KhoaLuc FROM taikhoan
                 WHERE MaLanKhoa = ? AND TrangThai = 0'
            );
            $doc->execute([$maLanKhoa]);
            $tk = $doc->fetch(PDO::FETCH_ASSOC);
            if (!$tk) {
                return 'bo_qua';
            }
            $email = trim((string) ($tk['Email'] ?? ''));
            if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
                $ketQua = 'thieu_email';
            } else {
                $daGui = (new EmailService())->guiThongBaoKhoa(
                    $email, (string) $tk['TenTK'], (string) $tk['LyDoKhoa'], (string) $tk['KhoaLuc']
                );
                $ketQua = $daGui ? 'da_gui' : 'cho_gui';
            }
        } catch (Throwable $loi) {
            error_log('Gửi thông báo khóa không thành công. Kiểm tra SMTP và trạng thái thư.');
        }
        try {
            $luu = $db->prepare(
                "UPDATE taikhoan SET TrangThaiThuKhoa = ?
                 WHERE MaLanKhoa = ? AND TrangThaiThuKhoa = 'dang_gui'"
            );
            $luu->execute([$ketQua, $maLanKhoa]);
        } catch (Throwable $loi) {
            error_log('Chưa ghi được kết quả gửi thư khóa. Cần kiểm tra trước khi gửi lại.');
            return 'chua_ro';
        }
        return $ketQua;
    }
}
