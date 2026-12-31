<?php
declare(strict_types=1);

final class AdminData
{
    public const NGUONG_BOM_HANG_KHOA = 3;

    public function __construct(private readonly PDO $database)
    {
    }

    public function danhSachDonHang(): array
    {
        $cauTruyVan = $this->database->query(
            "SELECT h.MaHD, h.Ngaylap, h.NgayTao,
                   COALESCE(h.TenNguoiNhan, k.TenKH, h.MaKH, 'Khách lẻ') AS khach,
                   h.SDTNhan AS soDienThoai,
                   h.DiaChiGiao AS diaChiGiao,
                   h.PhuongThucThanhToan AS phuongThuc,
                   h.TrangThai AS trangThai,
                   h.TrangThaiThanhToan AS trangThaiThanhToan,
                   h.NgayThanhToan AS ngayThanhToan,
                   h.NgayHoanTien AS ngayHoanTien,
                   COALESCE(ct.tong, 0) AS tong
             FROM hoadon h
             LEFT JOIN khachhang k ON k.MaKH = h.MaKH
             LEFT JOIN (
                 SELECT MaHD, SUM(ThanhTien) AS tong
                 FROM cthoadon
                 GROUP BY MaHD
             ) ct ON ct.MaHD = h.MaHD
             ORDER BY COALESCE(h.NgayTao, h.Ngaylap) DESC, h.MaHD DESC"
        );

        return $cauTruyVan->fetchAll();
    }

    public function danhSachTaiKhoan(): array
    {
        $cauTruyVan = $this->database->query(
            "SELECT t.MaTK, t.TenTK, t.VaiTro, t.Email, t.TrangThai,
                    t.LyDoKhoa, t.KhoaLuc,
                    COALESCE(bh.SoLanKhongNhan, 0) AS SoLanKhongNhan
             FROM taikhoan t
             LEFT JOIN (
                 SELECT MaKH, COUNT(*) AS SoLanKhongNhan
                 FROM hoadon
                 WHERE TrangThai = 'giao_that_bai' AND MaKH IS NOT NULL
                 GROUP BY MaKH
             ) bh ON bh.MaKH = t.MaKH
             ORDER BY t.TenTK, t.MaTK"
        );

        return array_map(static function (array $taiKhoan): array {
            $vaiTro = Auth::chuanHoaVaiTro((string) $taiKhoan['VaiTro']);
            $soLanKhongNhan = (int) ($taiKhoan['SoLanKhongNhan'] ?? 0);

            $taiKhoan['VaiTro'] = $vaiTro;
            $taiKhoan['TrangThai'] = (int) ($taiKhoan['TrangThai'] ?? 1) === 1;
            $taiKhoan['LyDoKhoa'] = $taiKhoan['LyDoKhoa'] !== null ? (string) $taiKhoan['LyDoKhoa'] : null;
            $taiKhoan['KhoaLuc'] = $taiKhoan['KhoaLuc'] !== null ? (string) $taiKhoan['KhoaLuc'] : null;
            $taiKhoan['SoLanKhongNhan'] = $soLanKhongNhan;
            $taiKhoan['NguongKhoaBomHang'] = self::NGUONG_BOM_HANG_KHOA;
            $taiKhoan['DuDieuKienKhoa'] = $vaiTro === Auth::KHACH_HANG
                && $soLanKhongNhan >= self::NGUONG_BOM_HANG_KHOA;

            return $taiKhoan;
        }, $cauTruyVan->fetchAll());
    }
}
