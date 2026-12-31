<?php

final class ChucNangGoiY
{
    public function __construct(
        private PDO $db
    ) {
    }

    public function layGoiY(
        ?string $maKH,
        ?string $maKhach,
        int $soLuong = 8
    ): array {
        if ($maKH === null && $maKhach === null) {
            return [];
        }

        $soLuong = max(1, min($soLuong, 20));

        if ($maKH !== null) {
            $dieuKienKhach = 'MaKH = :maKH';
            $thamSo = [':maKH' => $maKH];
        } else {
            $dieuKienKhach = 'MaKhach = :maKhach';
            $thamSo = [':maKhach' => $maKhach];
        }

        $sql = "
            SELECT MaSP, SUM(SoLan) AS SoLuotXem
            FROM lichsu_tuongtac
            WHERE {$dieuKienKhach}
              AND LoaiTuongTac = 'xem'
            GROUP BY MaSP
            ORDER BY SoLuotXem DESC, MaSP ASC
            LIMIT {$soLuong}
        ";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($thamSo);

        $lichSu = $stmt->fetchAll(PDO::FETCH_ASSOC);

        if (empty($lichSu)) {
            return [];
        }

        $danhSachMaSP = array_column($lichSu, 'MaSP');

        $dauHoi = implode(
            ',',
            array_fill(0, count($danhSachMaSP), '?')
        );

        $sqlSanPham = "
            SELECT *
            FROM sanpham
            WHERE DaAn = 0
              AND MaSP IN ({$dauHoi})
        ";

        $stmtSanPham = $this->db->prepare($sqlSanPham);
        $stmtSanPham->execute($danhSachMaSP);

        $sanPham = $stmtSanPham->fetchAll(PDO::FETCH_ASSOC);

        $sanPhamTheoMa = [];

        foreach ($sanPham as $item) {
            $sanPhamTheoMa[$item['MaSP']] = $item;
        }

        $ketQua = [];

        foreach ($lichSu as $item) {
            $maSP = $item['MaSP'];

            if (isset($sanPhamTheoMa[$maSP])) {
                $ketQua[] = $sanPhamTheoMa[$maSP];
            }
        }

        return $ketQua;
    }
}