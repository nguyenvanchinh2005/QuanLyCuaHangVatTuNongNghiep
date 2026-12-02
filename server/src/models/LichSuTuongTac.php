
<?php

final class Interaction
{
    public function __construct(
        private PDO $db
    ) {
    }

    public function ghiNhan(
        string $maSP,
        string $loaiTuongTac,
        ?string $maKH,
        ?string $maKhach
    ): bool {
        $cacLoaiTuongTac = [
            'xem',
            'tim_kiem',
            'them_gio',
            'mua'
        ];

        if (!in_array($loaiTuongTac, $cacLoaiTuongTac, true)) {
            return false;
        }

        if ($maKH === null && $maKhach === null) {
            return false;
        }

        $sql = "
            INSERT INTO lichsu_tuongtac
                (MaKH, MaKhach, MaSP, LoaiTuongTac, SoLan)
            VALUES
                (:maKH, :maKhach, :maSP, :loaiTuongTac, 1)
        ";

        $stmt = $this->db->prepare($sql);

        $stmt->execute([
            ':maKH' => $maKH,
            ':maKhach' => $maKhach,
            ':maSP' => $maSP,
            ':loaiTuongTac' => $loaiTuongTac
        ]);

        return true;
    }
}
