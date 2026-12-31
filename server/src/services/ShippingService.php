<?php
declare(strict_types=1);

final class ShippingService
{
    private const BAN_KINH_TRAI_DAT_KM = 6371.0;
    private const HE_SO_DUONG_BO = 1.25;

    private const VI_DO_MAC_DINH = 21.010753;
    private const KINH_DO_MAC_DINH = 105.932203;

    public const NGUONG_TRO_GIA = 500000.0;
    public const MUC_TRO_GIA_TOI_DA = 30000;

    /** @return array{viDo: float, kinhDo: float} */
    public static function toaDoCuaHang(): array
    {
        $cauHinhEnv = [];
        $tepCauHinh = dirname(__DIR__, 3) . '/.env';
        if (is_file($tepCauHinh)) {
            $parsed = @parse_ini_file($tepCauHinh, false, INI_SCANNER_RAW);
            if (is_array($parsed)) {
                $cauHinhEnv = $parsed;
            }
        }

        $doc = static function (string $ten) use ($cauHinhEnv): mixed {
            if (isset($_ENV[$ten]) && $_ENV[$ten] !== '') {
                return $_ENV[$ten];
            }
            $env = getenv($ten);
            if ($env !== false && $env !== '') {
                return $env;
            }
            return isset($cauHinhEnv[$ten]) ? trim((string) $cauHinhEnv[$ten]) : null;
        };

        $latRaw = $doc('SHOP_LAT');
        $lngRaw = $doc('SHOP_LNG');

        $viDo = is_numeric($latRaw) ? (float) $latRaw : self::VI_DO_MAC_DINH;
        $kinhDo = is_numeric($lngRaw) ? (float) $lngRaw : self::KINH_DO_MAC_DINH;

        return [
            'viDo' => $viDo,
            'kinhDo' => $kinhDo,
        ];
    }

    public static function toaDoHopLe(float $viDo, float $kinhDo): bool
    {
        return is_finite($viDo) && is_finite($kinhDo)
            && $viDo >= 8.0 && $viDo <= 24.0
            && $kinhDo >= 102.0 && $kinhDo <= 110.0;
    }

    public static function tinhKhoangCachKm(
        float $viDoCuaHang,
        float $kinhDoCuaHang,
        float $viDoKhach,
        float $kinhDoKhach
    ): float {
        $dLat = deg2rad($viDoKhach - $viDoCuaHang);
        $dLng = deg2rad($kinhDoKhach - $kinhDoCuaHang);

        $a = sin($dLat / 2) ** 2
            + cos(deg2rad($viDoCuaHang)) * cos(deg2rad($viDoKhach)) * sin($dLng / 2) ** 2;
        $c = 2 * atan2(sqrt($a), sqrt(max(0.0, 1.0 - $a)));

        return round(self::BAN_KINH_TRAI_DAT_KM * $c * self::HE_SO_DUONG_BO, 2);
    }

    /**
     * @return array{
     *   khoangCachKm: float,
     *   loaiGiao: string,
     *   phiGoc: int,
     *   troGia: int,
     *   phiShip: int
     * }
     */
    public static function tinhPhiTheoToaDo(float $viDoKhach, float $kinhDoKhach, float $tienHang): array
    {
        if (!self::toaDoHopLe($viDoKhach, $kinhDoKhach)) {
            throw new InvalidArgumentException('Tọa độ giao hàng không hợp lệ hoặc nằm ngoài phạm vi phục vụ.');
        }

        $cuaHang = self::toaDoCuaHang();
        $km = self::tinhKhoangCachKm($cuaHang['viDo'], $cuaHang['kinhDo'], $viDoKhach, $kinhDoKhach);

        if ($km <= 3.0) {
            $phiGoc = 15000;
            $loaiGiao = 'can_ke';
        } elseif ($km <= 15.0) {
            $phiGoc = 15000 + (int) round($km - 3.0) * 1000;
            $loaiGiao = 'noi_vung';
        } elseif ($km <= 30.0) {
            $phiGoc = 39000 + (int) round($km - 15.0) * 1000;
            $loaiGiao = 'ngoai_vung';
        } else {
            $phiGoc = 55000;
            $loaiGiao = 'lien_tinh';
        }

        $troGia = ($tienHang >= self::NGUONG_TRO_GIA)
            ? min($phiGoc, self::MUC_TRO_GIA_TOI_DA)
            : 0;

        return [
            'khoangCachKm' => $km,
            'loaiGiao' => $loaiGiao,
            'phiGoc' => $phiGoc,
            'troGia' => $troGia,
            'phiShip' => max(0, $phiGoc - $troGia),
        ];
    }
}