<?php
declare(strict_types=1);

require_once __DIR__ . '/KhoaTaiKhoan.php';

final class ViPhamNhanHang
{
    public const LAN_CANH_CAO = 3;
    public const LAN_KHOA = 5;

    public static function canhCao(int $soLan): ?array
    {
        if ($soLan < self::LAN_CANH_CAO || $soLan >= self::LAN_KHOA) {
            return null;
        }
        return [
            'lanCanhCao' => $soLan - self::LAN_CANH_CAO + 1,
            'soLanKhongNhan' => $soLan,
            'nguongKhoa' => self::LAN_KHOA,
        ];
    }

    /** Chỉ chạy cho bước đang giao -> giao thất bại đã xác nhận lỗi khách.
     * OrderData giữ khóa hóa đơn và transaction cho đến khi lưu xong cả hai bảng.
     */
    public static function ghiNhan(PDO $db, string $maKH): array
    {
        $tim = $db->prepare(
            "SELECT MaTK, SoLanKhongNhan, TrangThai FROM taikhoan
             WHERE MaKH = ? AND VaiTro = 'khach_hang' FOR UPDATE"
        );
        $tim->execute([$maKH]);
        $ds = $tim->fetchAll(PDO::FETCH_ASSOC);
        if ($maKH === '' || count($ds) !== 1) {
            throw new OrderException('customer_account_ambiguous', 409,
                'Cần đúng một tài khoản khách hàng liên kết với đơn trước khi ghi nhận vi phạm.');
        }
        $tk = $ds[0];
        $maTK = (string) $tk['MaTK'];
        $soLan = (int) $tk['SoLanKhongNhan'] + 1;
        $db->prepare('UPDATE taikhoan SET SoLanKhongNhan = ? WHERE MaTK = ?')
            ->execute([$soLan, $maTK]);

        $maLanKhoa = null;
        if ($soLan >= self::LAN_KHOA && (int) $tk['TrangThai'] === 1) {
            $maLanKhoa = KhoaTaiKhoan::khoa($db, $maTK,
                "Bạn đã không nhận hàng $soLan lần theo xác nhận của cửa hàng.");
        }
        return [
            'maTK' => $maTK, 'soLan' => $soLan, 'maLanKhoa' => $maLanKhoa,
            'canhCao' => self::canhCao($soLan),
        ];
    }
}
