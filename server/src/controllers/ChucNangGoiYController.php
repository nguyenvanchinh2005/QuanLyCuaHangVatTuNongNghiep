<?php

final class ChucNangGoiYController
{
    public function __construct(
        private ChucNangGoiY $goiY,
        private PDO $db
    ) {
    }

    public function layDanhSachGoiY(): array
    {
        $maKH = null;
        $maKhach = null;

        $nguoiDung = Auth::nguoiDungHienTai();

        if ($nguoiDung !== null) {
            $maTK = $nguoiDung['id'] ?? null;

            if ($maTK !== null) {
                $sql = "
                    SELECT MaKH
                    FROM taikhoan
                    WHERE MaTK = :maTK
                ";

                $stmt = $this->db->prepare($sql);
                $stmt->execute([
                    ':maTK' => $maTK
                ]);

                $maKH = $stmt->fetchColumn() ?: null;
            }
        }

        if ($maKH === null) {
            $maKhach = $_COOKIE['ma_khach'] ?? null;
        }

        return $this->goiY->layGoiY(
            $maKH,
            $maKhach,
            8
        );
    }
}