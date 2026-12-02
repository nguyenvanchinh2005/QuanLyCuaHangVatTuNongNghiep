
<?php

final class LichSuTuongTacController
{
    public function __construct(
        private Interaction $tuongTac,
        private PDO $db
    ) {
    }

    public function ghiNhan(array $duLieu): void
    {
        $maSP = trim((string) ($duLieu['MaSP'] ?? ''));

        if ($maSP === '') {
            JsonResponse::gui([
                'error' => [
                    'code' => 'invalid_product',
                    'message' => 'Mã sản phẩm không hợp lệ.'
                ]
            ], 400);

            return;
        }

        $maKH = null;
        $maKhach = null;

        $nguoiDung = Auth::nguoiDungHienTai();

        if ($nguoiDung !== null) {
            $maTK = $nguoiDung['id'] ?? null;

            if ($maTK !== null) {
                $stmt = $this->db->prepare(
                    'SELECT MaKH FROM taikhoan WHERE MaTK = :maTK'
                );

                $stmt->execute([
                    ':maTK' => $maTK
                ]);

                $maKH = $stmt->fetchColumn() ?: null;
            }
        }

        if ($maKH === null) {
            $maKhach = $_COOKIE['ma_khach'] ?? null;

            if ($maKhach === null) {
                $maKhach = sprintf(
                    '%s-%s-%s-%s-%s',
                    bin2hex(random_bytes(4)),
                    bin2hex(random_bytes(2)),
                    bin2hex(random_bytes(2)),
                    bin2hex(random_bytes(2)),
                    bin2hex(random_bytes(6))
                );

                setcookie('ma_khach', $maKhach, [
                    'expires' => time() + 31536000,
                    'path' => '/',
                    'httponly' => true,
                    'samesite' => 'Lax',
                    'secure' => isset($_SERVER['HTTPS'])
                        && $_SERVER['HTTPS'] !== 'off'
                ]);
            }
        }

        $thanhCong = $this->tuongTac->ghiNhan(
            $maSP,
            'xem',
            $maKH,
            $maKhach
        );

        JsonResponse::gui([
            'data' => [
                'ghiNhan' => $thanhCong
            ]
        ]);
    }
}
