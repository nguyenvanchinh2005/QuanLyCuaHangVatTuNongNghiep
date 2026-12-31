<?php
declare(strict_types=1);

final class Product
{
    public function __construct(private PDO $database)
    {
    }

    public function danhSach(bool $kemDaAn = false): array
    {
        $cauTruyVan = $this->database->query(
            'SELECT s.MaSP, s.TenSP, s.Giaban, s.Soluong, n.TenNCC, s.DviTinh, s.DaAn,
                    EXISTS (
                        SELECT 1 FROM hinhanhsanpham i WHERE i.MaSP = s.MaSP
                    ) AS CoHinhAnh
             FROM sanpham s
             LEFT JOIN ncc n ON n.MaNCC = s.MaNCC
             ' . ($kemDaAn ? '' : 'WHERE s.DaAn = 0') . '
             ORDER BY s.TenSP, s.MaSP'
        );

        return array_map([$this, 'chuanHoaSanPham'], $cauTruyVan->fetchAll());
    }

    public function timTheoMa(string $maSP, bool $kemDaAn = true): ?array
    {
        $cauTruyVan = $this->database->prepare(
            'SELECT s.MaSP, s.TenSP, s.Giaban, s.Soluong, n.TenNCC, s.DviTinh, s.DaAn,
                    EXISTS (
                        SELECT 1 FROM hinhanhsanpham i WHERE i.MaSP = s.MaSP
                    ) AS CoHinhAnh
             FROM sanpham s
             LEFT JOIN ncc n ON n.MaNCC = s.MaNCC
             WHERE s.MaSP = :maSP' . ($kemDaAn ? '' : ' AND s.DaAn = 0') . '
             LIMIT 1'
        );
        $cauTruyVan->execute(['maSP' => $maSP]);
        $sanPham = $cauTruyVan->fetch();

        return $sanPham === false ? null : $this->chuanHoaSanPham($sanPham);
    }

    public function timHinhAnhTheoMa(string $maSP): ?string
    {
        $cauTruyVan = $this->database->prepare(
            'SELECT DuongDan
             FROM hinhanhsanpham
             WHERE MaSP = :maSP
             ORDER BY MaAnh ASC
             LIMIT 1'
        );
        $cauTruyVan->execute(['maSP' => $maSP]);
        $duongDan = $cauTruyVan->fetchColumn();

        return $duongDan === false || $duongDan === null || $duongDan === '' ? null : $duongDan;
    }

    public function danhSachNhaCungCap(): array
    {
        $cauTruyVan = $this->database->query(
            'SELECT n.MaNCC, n.TenNCC, n.Diachi, n.SDT,
                    COUNT(s.MaSP) AS SoSanPham
             FROM ncc n
             LEFT JOIN sanpham s ON s.MaNCC = n.MaNCC
             GROUP BY n.MaNCC, n.TenNCC, n.Diachi, n.SDT
             ORDER BY n.MaNCC ASC, n.TenNCC ASC'
        );

        return array_map(static function (array $dong): array {
            $dong['SoSanPham'] = (int) ($dong['SoSanPham'] ?? 0);
            return $dong;
        }, $cauTruyVan->fetchAll());
    }

    public function timNhaCungCapTheoMa(string $maNCC): ?array
    {
        $cauTruyVan = $this->database->prepare(
            'SELECT n.MaNCC, n.TenNCC, n.Diachi, n.SDT,
                    COUNT(s.MaSP) AS SoSanPham
             FROM ncc n
             LEFT JOIN sanpham s ON s.MaNCC = n.MaNCC
             WHERE n.MaNCC = :maNCC
             GROUP BY n.MaNCC, n.TenNCC, n.Diachi, n.SDT
             LIMIT 1'
        );
        $cauTruyVan->execute(['maNCC' => $maNCC]);
        $dong = $cauTruyVan->fetch();
        if ($dong === false) {
            return null;
        }
        $dong['SoSanPham'] = (int) ($dong['SoSanPham'] ?? 0);
        return $dong;
    }

    public function goiYMaSanPham(): string
    {
        $soTiepTheo = (int) $this->database->query(
            "SELECT COALESCE(MAX(CAST(SUBSTRING(MaSP, 3) AS UNSIGNED)), 0) + 1
             FROM sanpham
             WHERE MaSP REGEXP '^SP[0-9]+$'"
        )->fetchColumn();

        $kiemTra = $this->database->prepare('SELECT 1 FROM sanpham WHERE MaSP = :maSP LIMIT 1');
        for ($i = 0; $i < 100; $i++) {
            $maGoiY = 'SP' . str_pad((string) ($soTiepTheo + $i), 3, '0', STR_PAD_LEFT);
            if (strlen($maGoiY) > 6) {
                break;
            }
            $kiemTra->execute(['maSP' => $maGoiY]);
            if ($kiemTra->fetchColumn() === false) {
                return $maGoiY;
            }
        }

        return 'SP' . str_pad((string) $soTiepTheo, 3, '0', STR_PAD_LEFT);
    }

    public function goiYMaNhaCungCap(): string
    {
        $soTiepTheo = (int) $this->database->query(
            "SELECT COALESCE(MAX(CAST(SUBSTRING(MaNCC, 4) AS UNSIGNED)), 0) + 1
             FROM ncc
             WHERE MaNCC REGEXP '^NCC[0-9]+$'"
        )->fetchColumn();

        $kiemTra = $this->database->prepare('SELECT 1 FROM ncc WHERE MaNCC = :maNCC LIMIT 1');
        for ($i = 0; $i < 100; $i++) {
            $so = $soTiepTheo + $i;
            $maGoiY = 'NCC' . ($so < 100 ? str_pad((string) $so, 2, '0', STR_PAD_LEFT) : (string) $so);
            if (strlen($maGoiY) > 6) {
                break;
            }
            $kiemTra->execute(['maNCC' => $maGoiY]);
            if ($kiemTra->fetchColumn() === false) {
                return $maGoiY;
            }
        }

        return 'NCC' . str_pad((string) $soTiepTheo, 2, '0', STR_PAD_LEFT);
    }

    public function taoNhaCungCap(array $ncc): void
    {
        $cauTruyVan = $this->database->prepare(
            'INSERT INTO ncc (MaNCC, TenNCC, Diachi, SDT)
             VALUES (:maNCC, :tenNCC, :diaChi, :sdt)'
        );
        $cauTruyVan->execute([
            'maNCC' => $ncc['MaNCC'],
            'tenNCC' => $ncc['TenNCC'],
            'diaChi' => $ncc['Diachi'],
            'sdt' => $ncc['SDT'],
        ]);
    }

    public function capNhatNhaCungCap(string $maNCC, array $ncc): bool
    {
        $cauTruyVan = $this->database->prepare(
            'UPDATE ncc
             SET TenNCC = :tenNCC, Diachi = :diaChi, SDT = :sdt
             WHERE MaNCC = :maNCC'
        );
        $cauTruyVan->execute([
            'tenNCC' => $ncc['TenNCC'],
            'diaChi' => $ncc['Diachi'],
            'sdt' => $ncc['SDT'],
            'maNCC' => $maNCC,
        ]);

        return $cauTruyVan->rowCount() > 0 || $this->timMaNhaCungCapTheoMa($maNCC) !== null;
    }

    public function luuHinhAnh(string $maSP, string $duongDan, string $moTa): array
    {
        $this->database->beginTransaction();
        try {
            $timCu = $this->database->prepare(
                'SELECT MaAnh, DuongDan
                 FROM hinhanhsanpham
                 WHERE MaSP = :maSP
                 ORDER BY MaAnh ASC
                 LIMIT 1
                 FOR UPDATE'
            );
            $timCu->execute(['maSP' => $maSP]);
            $anhCu = $timCu->fetch();

            if ($anhCu !== false) {
                $maAnh = (string) $anhCu['MaAnh'];
                $capNhat = $this->database->prepare(
                    'UPDATE hinhanhsanpham
                     SET DuongDan = :duongDan, MoTa = :moTa
                     WHERE MaAnh = :maAnh'
                );
                $capNhat->execute([
                    'duongDan' => $duongDan,
                    'moTa' => $moTa,
                    'maAnh' => $maAnh,
                ]);
                $this->database->commit();

                return [
                    'MaAnh' => $maAnh,
                    'MaSP' => $maSP,
                    'DuongDan' => $duongDan,
                    'DuongDanCu' => (string) ($anhCu['DuongDan'] ?? ''),
                ];
            }

            $soTiepTheo = (int) $this->database->query(
                "SELECT COALESCE(MAX(CAST(SUBSTRING(MaAnh, 3) AS UNSIGNED)), 0) + 1
                 FROM hinhanhsanpham
                 WHERE MaAnh REGEXP '^HA[0-9]+$'
                 FOR UPDATE"
            )->fetchColumn();
            $maAnh = 'HA' . str_pad((string) $soTiepTheo, 3, '0', STR_PAD_LEFT);

            $them = $this->database->prepare(
                'INSERT INTO hinhanhsanpham (MaAnh, MaSP, DuongDan, MoTa)
                 VALUES (:maAnh, :maSP, :duongDan, :moTa)'
            );
            $them->execute([
                'maAnh' => $maAnh,
                'maSP' => $maSP,
                'duongDan' => $duongDan,
                'moTa' => $moTa,
            ]);
            $this->database->commit();

            return [
                'MaAnh' => $maAnh,
                'MaSP' => $maSP,
                'DuongDan' => $duongDan,
                'DuongDanCu' => '',
            ];
        } catch (Throwable $loi) {
            if ($this->database->inTransaction()) {
                $this->database->rollBack();
            }
            throw $loi;
        }
    }

    public function timMaNhaCungCapTheoMa(string $maNCC): ?string
    {
        $cauTruyVan = $this->database->prepare(
            'SELECT MaNCC
             FROM ncc
             WHERE MaNCC = :maNCC
             LIMIT 1'
        );
        $cauTruyVan->execute(['maNCC' => $maNCC]);
        $ketQua = $cauTruyVan->fetchColumn();

        return $ketQua === false ? null : (string) $ketQua;
    }

    public function timMaNhaCungCapTheoTen(string $tenNCC): ?string
    {
        $cauTruyVan = $this->database->prepare(
            'SELECT MaNCC
             FROM ncc
             WHERE TenNCC = :tenNCC
             LIMIT 1'
        );
        $cauTruyVan->execute(['tenNCC' => $tenNCC]);
        $maNCC = $cauTruyVan->fetchColumn();

        return $maNCC === false ? null : (string) $maNCC;
    }

    public function tao(array $sanPham): void
    {
        $cauTruyVan = $this->database->prepare(
            'INSERT INTO sanpham (MaSP, TenSP, MaNCC, DviTinh, Giaban, Soluong)
             VALUES (:maSP, :tenSP, :maNCC, :donViTinh, :giaBan, :soLuong)'
        );
        $cauTruyVan->execute($this->thamSoSanPham($sanPham));
    }

    public function capNhat(string $maSP, array $sanPham): bool
    {
        $thamSo = $this->thamSoSanPham($sanPham);
        unset($thamSo['maSP']);
        $thamSo['maSP'] = $maSP;
        $cauTruyVan = $this->database->prepare(
            'UPDATE sanpham
             SET TenSP = :tenSP, MaNCC = :maNCC, DviTinh = :donViTinh,
                 Giaban = :giaBan, Soluong = :soLuong
             WHERE MaSP = :maSP'
        );
        $cauTruyVan->execute($thamSo);

        return $cauTruyVan->rowCount() > 0 || $this->timTheoMa($maSP) !== null;
    }

    /** sản phẩm đã ẩn không hiện ở cửa hàng nhưng giữ nguyên lịch sử hóa đơn. */
    public function datDaAn(string $maSP, bool $daAn): bool
    {
        $cauTruyVan = $this->database->prepare('UPDATE sanpham SET DaAn = :daAn WHERE MaSP = :maSP');
        $cauTruyVan->execute(['daAn' => $daAn ? 1 : 0, 'maSP' => $maSP]);

        return $cauTruyVan->rowCount() > 0 || $this->timTheoMa($maSP) !== null;
    }

    public function xoa(string $maSP): bool
    {
        $cauTruyVan = $this->database->prepare('DELETE FROM sanpham WHERE MaSP = :maSP');
        $cauTruyVan->execute(['maSP' => $maSP]);

        return $cauTruyVan->rowCount() > 0;
    }

    private function thamSoSanPham(array $sanPham): array
    {
        return [
            'maSP' => $sanPham['MaSP'],
            'tenSP' => $sanPham['TenSP'],
            'maNCC' => $sanPham['MaNCC'],
            'donViTinh' => $sanPham['DviTinh'],
            'giaBan' => $sanPham['Giaban'],
            'soLuong' => $sanPham['Soluong'],
        ];
    }

    private function chuanHoaSanPham(array $sanPham): array
    {
        $sanPham['Giaban'] = $sanPham['Giaban'] === null ? null : (int) $sanPham['Giaban'];
        $sanPham['Soluong'] = $sanPham['Soluong'] === null ? null : (int) $sanPham['Soluong'];
        $sanPham['DaAn'] = (bool) ($sanPham['DaAn'] ?? false);
        $sanPham['DanhMuc'] = $this->xacDinhDanhMuc((string) ($sanPham['TenSP'] ?? ''));
        $sanPham['NhomDanhMuc'] = $this->xacDinhNhomDanhMuc((string) ($sanPham['TenSP'] ?? ''));
        $sanPham['anh'] = (bool) $sanPham['CoHinhAnh']
            ? '/api/san-pham/' . rawurlencode((string) $sanPham['MaSP']) . '/hinh-anh'
            : null;
        unset($sanPham['CoHinhAnh']);

        return $sanPham;
    }

    private function xacDinhDanhMuc(string $tenSanPham): string
    {
        $cacNhomTuKhoa = [
            'Thuốc Bảo Vệ Thực Vật' => '/thuốc|trừ sâu|trừ bệnh|trừ nấm|sâu bệnh|antracol|neemnim|nấm 3 màu/iu',
            'Vật Tư Trồng Lan' => '/hoa lan|trồng lan|giá thể lan|chậu lan|phân bón lan/iu',
            'Vật Tư Trồng Hoa Hồng' => '/hoa hồng|trồng hồng|phân bón hoa hồng/iu',
            'Vật Tư Trồng Bonsai' => '/bonsai/iu',
            'Vật Tư Kiểng Lá' => '/kiểng lá/iu',
            'Vật Tư Trồng Rau' => '/trồng rau|rau sạch|khay trồng rau|phân bón rau|đất.*rau/iu',
            'Vật Tư Trồng Hoa Kiểng' => '/hoa kiểng|hoa hồng|bonsai|kiểng lá|cây cảnh|phân bón hoa/iu',
            'Vật Tư Aquaponics' => '/aquaponics|thủy canh|thuỷ canh|bơm nước|máy bơm/iu',
            'Kích Thích Sinh Trưởng' => '/kích rễ|kích chồi|kích thích sinh trưởng|điều hòa sinh trưởng|điều hoà sinh trưởng|dưỡng hoa|dưỡng trái|comcat|dek[a]?mon/iu',
            'Phân Bón' => '/phân bón|phân hữu cơ|phân vi sinh|phân npk|kali|dưỡng cây/iu',
            'Hạt Giống' => '/hạt giống|hạt gieo|hạt rau|hạt hoa/iu',
            'Đất Sạch & Giá Thể' => '/đất|giá thể|xơ dừa|mụn dừa|perlite|vermiculite|potting soil/iu',
            'Mẫu Chậu Mới 2026' => '/chậu|khay trồng|bầu ươm/iu',
            'Dụng Cụ Làm Vườn' => '/bình tưới|bình xịt|dụng cụ|kéo cắt|máy phun/iu',
        ];

        foreach ($cacNhomTuKhoa as $danhMuc => $tuKhoa) {
            if (preg_match($tuKhoa, $tenSanPham) === 1) {
                return $danhMuc;
            }
        }

        return 'Vật Tư Khác';
    }

    private function xacDinhNhomDanhMuc(string $tenSanPham): string
    {
        $cacNhomTuKhoa = [
            'Thuốc Bảo Vệ Thực Vật' => [
                'Trừ sâu' => '/trừ sâu|sâu hại/iu',
                'Trừ bệnh' => '/trừ bệnh|bệnh cây|trị thối|thối nhũn/iu',
                'Trừ nấm' => '/trừ nấm|nấm bệnh/iu',
                'Chế phẩm sinh học' => '/nấm 3 màu|bio-hk/iu',
            ],
            'Phân Bón' => [
                'Phân hữu cơ' => '/hữu cơ|organic|bio-humic/iu',
                'Phân NPK' => '/npk|đa lượng|kali/iu',
                'Phân vi sinh' => '/vi sinh|microbe/iu',
                'Phân bón lá' => '/bón lá|dưỡng lá/iu',
            ],
            'Hạt Giống' => [
                'Hạt giống rau' => '/hạt giống.*rau|rau.*hạt giống|cải xoăn|kale|mồng tơi/iu',
                'Hạt giống hoa' => '/hạt giống.*hoa|hoa.*hạt giống|mai địa thảo/iu',
            ],
            'Đất Sạch & Giá Thể' => [
                'Đất trồng cây' => '/đất trồng|potting soil/iu',
                'Giá thể trồng cây' => '/giá thể|xơ dừa|mụn dừa|perlite|vermiculite|đất nung|sỏi nhẹ/iu',
            ],
            'Vật Tư Aquaponics' => [
                'Máy bơm & sục khí' => '/bơm|sục khí/iu',
                'Dung dịch thủy canh' => '/dung dịch|thủy canh|thuỷ canh/iu',
            ],
            'Vật Tư Trồng Lan' => [
                'Giá thể trồng lan' => '/giá thể lan/iu',
                'Chậu trồng lan' => '/chậu lan/iu',
                'Phân bón cho lan' => '/phân bón lan/iu',
            ],
            'Vật Tư Trồng Hoa Hồng' => [
                'Đất trồng hoa hồng' => '/đất.*hoa hồng/iu',
                'Phân bón hoa hồng' => '/phân.*hoa hồng/iu',
                'Thuốc dưỡng hoa hồng' => '/dưỡng.*hoa hồng/iu',
                'Kéo cắt tỉa' => '/kéo cắt/iu',
            ],
            'Vật Tư Trồng Bonsai' => [
                'Đất trồng bonsai' => '/đất.*bonsai/iu',
                'Chậu bonsai' => '/chậu.*bonsai/iu',
                'Phân bón bonsai' => '/phân.*bonsai/iu',
                'Dụng cụ bonsai' => '/dụng cụ.*bonsai/iu',
            ],
            'Vật Tư Kiểng Lá' => [
                'Đất trộn kiểng lá' => '/đất.*kiểng lá/iu',
                'Chậu kiểng lá' => '/chậu.*kiểng lá/iu',
                'Phân bón kiểng lá' => '/phân.*kiểng lá/iu',
            ],
            'Vật Tư Trồng Rau' => [
                'Khay trồng rau' => '/khay.*rau|trồng rau/iu',
                'Đất trồng rau' => '/đất.*rau/iu',
                'Phân bón rau' => '/phân.*rau/iu',
            ],
            'Vật Tư Trồng Hoa Kiểng' => [
                'Chậu trồng hoa' => '/chậu.*hoa/iu',
                'Đất & giá thể' => '/đất|giá thể/iu',
                'Phân bón hoa' => '/phân.*hoa/iu',
                'Dụng cụ cắt tỉa' => '/kéo|cắt tỉa/iu',
            ],
            'Kích Thích Sinh Trưởng' => [
                'Kích rễ' => '/kích rễ/iu',
                'Kích chồi' => '/kích chồi/iu',
                'Dưỡng hoa & trái' => '/dưỡng hoa|dưỡng trái/iu',
            ],
            'Dụng Cụ Làm Vườn' => [
                'Bình tưới' => '/bình tưới/iu',
                'Kéo cắt tỉa' => '/kéo cắt/iu',
                'Dụng cụ chăm sóc' => '/dụng cụ|bình xịt|máy phun/iu',
            ],
            'Mẫu Chậu Mới 2026' => [
                'Chậu trồng' => '/chậu/iu',
                'Khay & kệ trồng rau' => '/khay|kệ/iu',
                'Bầu ươm' => '/bầu ươm/iu',
            ],
        ];
        $danhMuc = $this->xacDinhDanhMuc($tenSanPham);

        foreach ($cacNhomTuKhoa[$danhMuc] ?? [] as $nhom => $tuKhoa) {
            if (preg_match($tuKhoa, $tenSanPham) === 1) {
                return $nhom;
            }
        }

        if ($danhMuc === 'Hạt Giống') {
            return 'Hạt giống rau';
        }

        return $danhMuc;
    }
}
