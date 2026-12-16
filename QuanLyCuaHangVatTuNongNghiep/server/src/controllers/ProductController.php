<?php
declare(strict_types=1);

final class ProductController
{
    public function __construct(private Product $products, private ?ActivityLog $nhatKy = null)
    {
    }

    public function hienThiDanhSach(bool $kemDaAn = false): void
    {
        JsonResponse::gui($this->products->danhSach($kemDaAn));
    }

    public function hienThiChiTiet(string $maSP, bool $kemDaAn = false): void
    {
        $sanPham = $this->products->timTheoMa($maSP, $kemDaAn);

        if ($sanPham === null) {
            JsonResponse::gui([
                'error' => [
                    'code' => 'product_not_found',
                    'message' => 'Không tìm thấy sản phẩm.',
                ],
            ], 404);
            return;
        }

        JsonResponse::gui($sanPham);
    }

    public function hienThiHinhAnh(string $maSP): void
    {
        $duongDanTuDatabase = $this->products->timHinhAnhTheoMa($maSP);

        if ($duongDanTuDatabase === null) {
            JsonResponse::gui([
                'error' => [
                    'code' => 'image_not_found',
                    'message' => 'Sản phẩm chưa có hình ảnh.',
                ],
            ], 404);
            return;
        }

        $thuMucDuAn = dirname(__DIR__, 3);
        $thuMucAnh = realpath($thuMucDuAn . DIRECTORY_SEPARATOR . 'images');
        $duongDanAnh = realpath(
            $thuMucDuAn . DIRECTORY_SEPARATOR
            . str_replace(['/', '\\'], DIRECTORY_SEPARATOR, $duongDanTuDatabase)
        );

        if ($thuMucAnh === false || $duongDanAnh === false
            || !str_starts_with($duongDanAnh, $thuMucAnh . DIRECTORY_SEPARATOR)
            || !is_file($duongDanAnh) || !is_readable($duongDanAnh)) {
            JsonResponse::gui([
                'error' => [
                    'code' => 'image_file_not_found',
                    'message' => 'Không tìm thấy tệp hình ảnh sản phẩm.',
                ],
            ], 404);
            return;
        }

        $hinhAnh = file_get_contents($duongDanAnh);
        if ($hinhAnh === false) {
            throw new RuntimeException('Không thể đọc tệp hình ảnh sản phẩm.');
        }

        $loaiAnh = $this->xacDinhLoaiHinhAnh($hinhAnh);
        if ($loaiAnh === null) {
            JsonResponse::gui([
                'error' => [
                    'code' => 'unsupported_image',
                    'message' => 'Định dạng ảnh sản phẩm không được hỗ trợ.',
                ],
            ], 415);
            return;
        }

        header('Content-Type: ' . $loaiAnh);
        header('Cache-Control: no-cache');
        header('X-Content-Type-Options: nosniff');
        echo $hinhAnh;
    }

    public function taiLenHinhAnh(string $maSP): void
    {
        if (!Auth::yeuCauMotTrongCacQuyen(['san_pham.them', 'san_pham.sua'])) {
            return;
        }

        if (preg_match('/\A[A-Za-z0-9_-]{1,6}\z/', $maSP) !== 1) {
            $this->guiLoiDuLieu('Mã sản phẩm không hợp lệ.');
            return;
        }

        if ($this->products->timTheoMa($maSP, true) === null) {
            JsonResponse::gui([
                'error' => ['code' => 'product_not_found', 'message' => 'Không tìm thấy sản phẩm để gắn ảnh.'],
            ], 404);
            return;
        }

        if (!isset($_FILES['anh']) || !is_array($_FILES['anh'])) {
            $this->guiLoiDuLieu('Vui lòng chọn tệp ảnh sản phẩm.');
            return;
        }

        $tepAnh = $_FILES['anh'];
        if (($tepAnh['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
            $this->guiLoiDuLieu('Tải ảnh lên thất bại. Vui lòng thử lại.');
            return;
        }

        $tmpPath = (string) ($tepAnh['tmp_name'] ?? '');
        if ($tmpPath === '' || !is_uploaded_file($tmpPath)) {
            $this->guiLoiDuLieu('Tệp ảnh tải lên không hợp lệ.');
            return;
        }

        $kichThuoc = (int) ($tepAnh['size'] ?? 0);
        if ($kichThuoc <= 0 || $kichThuoc > 5 * 1024 * 1024) {
            JsonResponse::gui([
                'error' => ['code' => 'image_too_large', 'message' => 'Ảnh sản phẩm phải có dung lượng tối đa 5 MB.'],
            ], 413);
            return;
        }

        $noiDungAnh = file_get_contents($tmpPath);
        if ($noiDungAnh === false) {
            throw new RuntimeException('Không thể đọc tệp ảnh tải lên.');
        }

        $loaiAnh = $this->xacDinhLoaiHinhAnh($noiDungAnh);
        $duoiTep = match ($loaiAnh) {
            'image/jpeg' => 'jpg',
            'image/png' => 'png',
            'image/webp' => 'webp',
            'image/gif' => 'gif',
            default => null,
        };
        if ($duoiTep === null) {
            JsonResponse::gui([
                'error' => [
                    'code' => 'unsupported_image',
                    'message' => 'Chỉ hỗ trợ ảnh JPG, PNG, WEBP hoặc GIF hợp lệ.',
                ],
            ], 415);
            return;
        }

        $thuMucDuAn = dirname(__DIR__, 3);
        $thuMucSanPham = $thuMucDuAn . DIRECTORY_SEPARATOR . 'images' . DIRECTORY_SEPARATOR . 'products';
        if (!is_dir($thuMucSanPham) && !mkdir($thuMucSanPham, 0755, true) && !is_dir($thuMucSanPham)) {
            throw new RuntimeException('Không thể tạo thư mục lưu ảnh sản phẩm.');
        }

        $tenTepLuu = $maSP . '_1.' . $duoiTep;
        $duongDanTuongDoi = 'images/products/' . $tenTepLuu;
        $duongDanDich = $thuMucSanPham . DIRECTORY_SEPARATOR . $tenTepLuu;

        if (!move_uploaded_file($tmpPath, $duongDanDich)) {
            throw new RuntimeException('Không thể lưu tệp ảnh sản phẩm.');
        }

        $duongDanCu = $this->products->luuHinhAnh($maSP, $duongDanTuongDoi, 'Ảnh sản phẩm ' . $maSP);

        // Xóa tệp ảnh cũ nếu đổi đuôi tệp (ví dụ .jpg -> .png), đảm bảo nằm trong thư mục images/
        if ($duongDanCu !== null) {
            $thuMucAnhGoc = realpath($thuMucDuAn . DIRECTORY_SEPARATOR . 'images');
            $duongDanTepCu = realpath(
                $thuMucDuAn . DIRECTORY_SEPARATOR . str_replace(['/', '\\'], DIRECTORY_SEPARATOR, $duongDanCu)
            );
            if ($thuMucAnhGoc !== false && $duongDanTepCu !== false
                && str_starts_with($duongDanTepCu, $thuMucAnhGoc . DIRECTORY_SEPARATOR)
                && is_file($duongDanTepCu)) {
                @unlink($duongDanTepCu);
            }
        }

        $this->nhatKy?->ghi('san_pham.anh', 'sanpham', $maSP, ['duongDan' => $duongDanTuongDoi]);
        JsonResponse::gui([
            'sanPham' => $this->products->timTheoMa($maSP, true),
            'anh' => '/api/san-pham/' . rawurlencode($maSP) . '/hinh-anh?v=' . time(),
        ]);
    }

    public function goiYMaSanPham(): void
    {
        if (!Auth::yeuCauQuyen('san_pham.them')) {
            return;
        }

        JsonResponse::gui([
            'maGoiY' => $this->products->goiYMaSanPhamTiepTheo(),
        ]);
    }

    public function hienThiNhaCungCap(): void
    {
        if (!Auth::yeuCauMotTrongCacQuyen(['san_pham.them', 'san_pham.sua', 'quan_tri.xem'])) {
            return;
        }

        JsonResponse::gui([
            'nhaCungCap' => $this->products->danhSachNhaCungCap(),
        ]);
    }

    public function taoNhaCungCap(array $duLieu): void
    {
        if (!Auth::yeuCauMotTrongCacQuyen(['san_pham.them', 'san_pham.sua'])) {
            return;
        }

        $tenNhap = $duLieu['TenNCC'] ?? null;
        $diaChiNhap = $duLieu['Diachi'] ?? '';
        $sdtNhap = $duLieu['SDT'] ?? '';

        if (!is_string($tenNhap)
            || (!is_string($diaChiNhap) && $diaChiNhap !== null)
            || (!is_string($sdtNhap) && $sdtNhap !== null)) {
            $this->guiLoiDuLieu('Thông tin nhà cung cấp không hợp lệ.');
            return;
        }

        $tenNCC = trim($tenNhap);
        $diaChi = trim((string) ($diaChiNhap ?? ''));
        $sdt = trim((string) ($sdtNhap ?? ''));

        $doDaiTen = preg_match_all('/./us', $tenNCC);
        $doDaiDiaChi = preg_match_all('/./us', $diaChi);
        if ($tenNCC === '' || $doDaiTen === false || $doDaiTen > 255) {
            $this->guiLoiDuLieu('Tên nhà cung cấp bắt buộc và không vượt quá 255 ký tự.');
            return;
        }
        if ($doDaiDiaChi === false || $doDaiDiaChi > 255) {
            $this->guiLoiDuLieu('Địa chỉ nhà cung cấp không vượt quá 255 ký tự.');
            return;
        }
        if ($sdt !== '' && preg_match('/\A[0-9]{8,15}\z/', $sdt) !== 1) {
            $this->guiLoiDuLieu('Số điện thoại nhà cung cấp phải gồm 8–15 chữ số.');
            return;
        }

        if ($this->products->timMaNhaCungCapTheoTen($tenNCC) !== null) {
            JsonResponse::gui([
                'error' => [
                    'code' => 'supplier_exists',
                    'message' => 'Nhà cung cấp này đã tồn tại trong danh sách.',
                ],
            ], 409);
            return;
        }

        $nhaCungCap = $this->products->taoNhaCungCap(
            $tenNCC,
            $diaChi === '' ? null : $diaChi,
            $sdt === '' ? null : $sdt
        );

        $this->nhatKy?->ghi('ncc.them', 'ncc', $nhaCungCap['MaNCC'], ['tenNCC' => $tenNCC]);
        JsonResponse::gui(['nhaCungCap' => $nhaCungCap], 201);
    }

    public function taoSanPham(array $duLieu): void
    {
        // Phòng thủ tầng 2: chỉ nhân viên và admin (có quyền san_pham.them) được thêm sản phẩm.
        if (!Auth::yeuCauQuyen('san_pham.them')) {
            return;
        }

        $sanPham = $this->kiemTraSanPham($duLieu, true);
        if ($sanPham === null) {
            return;
        }

        if ($this->products->timTheoMa($sanPham['MaSP'], true) !== null) {
            JsonResponse::gui([
                'error' => ['code' => 'product_code_exists', 'message' => 'Mã sản phẩm đã tồn tại. Hãy chọn mã khác.'],
            ], 409);
            return;
        }

        $maNCC = $this->xacDinhMaNhaCungCap($sanPham);
        if ($maNCC === null) {
            JsonResponse::gui([
                'error' => ['code' => 'supplier_not_found', 'message' => 'Nhà cung cấp không tồn tại trong cơ sở dữ liệu.'],
            ], 422);
            return;
        }
        $sanPham['MaNCC'] = $maNCC;

        try {
            $this->products->tao($sanPham);
        } catch (PDOException $error) {
            if ((int) ($error->errorInfo[1] ?? 0) === 1062) {
                JsonResponse::gui([
                    'error' => ['code' => 'product_code_exists', 'message' => 'Mã sản phẩm đã tồn tại. Hãy chọn mã khác.'],
                ], 409);
                return;
            }
            throw $error;
        }

        $this->nhatKy?->ghi('san_pham.them', 'sanpham', $sanPham['MaSP'], [
            'tenSP' => $sanPham['TenSP'],
            'maNCC' => $maNCC,
            'dviTinh' => $sanPham['DviTinh'],
            'giaBan' => $sanPham['Giaban'],
            'soLuong' => $sanPham['Soluong'],
        ]);
        JsonResponse::gui($this->products->timTheoMa($sanPham['MaSP'], true), 201);
    }

    public function capNhatSanPham(string $maSP, array $duLieu): void
    {
        if (!Auth::yeuCauQuyen('san_pham.sua')) {
            return;
        }

        $duLieu['MaSP'] = $maSP;
        $sanPham = $this->kiemTraSanPham($duLieu, false);
        if ($sanPham === null) {
            return;
        }

        $maNCC = $this->xacDinhMaNhaCungCap($sanPham);
        if ($maNCC === null) {
            JsonResponse::gui([
                'error' => ['code' => 'supplier_not_found', 'message' => 'Nhà cung cấp không tồn tại trong cơ sở dữ liệu.'],
            ], 422);
            return;
        }
        $sanPham['MaNCC'] = $maNCC;

        if (!$this->products->capNhat($maSP, $sanPham)) {
            JsonResponse::gui([
                'error' => ['code' => 'product_not_found', 'message' => 'Không tìm thấy sản phẩm cần cập nhật.'],
            ], 404);
            return;
        }

        $this->nhatKy?->ghi('san_pham.sua', 'sanpham', $maSP, [
            'tenSP' => $sanPham['TenSP'],
            'maNCC' => $maNCC,
            'giaBan' => $sanPham['Giaban'],
            'soLuong' => $sanPham['Soluong'],
        ]);
        JsonResponse::gui($this->products->timTheoMa($maSP, true));
    }

    public function xoaSanPham(string $maSP): void
    {
        if (!Auth::yeuCauQuyen('san_pham.xoa')) {
            return;
        }

        try {
            $daXoa = $this->products->xoa($maSP);
        } catch (PDOException $error) {
            if ($error->getCode() !== '23000') {
                throw $error;
            }

            JsonResponse::gui([
                'error' => ['code' => 'product_in_use', 'message' => 'Không thể xóa sản phẩm đã được sử dụng trong hóa đơn.'],
            ], 409);
            return;
        }

        if (!$daXoa) {
            JsonResponse::gui([
                'error' => ['code' => 'product_not_found', 'message' => 'Không tìm thấy sản phẩm cần xóa.'],
            ], 404);
            return;
        }

        $this->nhatKy?->ghi('san_pham.xoa', 'sanpham', $maSP);
        JsonResponse::gui(['daXoa' => true]);
    }

    public function anSanPham(string $maSP, bool $daAn): void
    {
        if (!Auth::yeuCauQuyen($daAn ? 'san_pham.an' : 'san_pham.khoi_phuc')) {
            return;
        }

        if (!$this->products->datDaAn($maSP, $daAn)) {
            JsonResponse::gui([
                'error' => ['code' => 'product_not_found', 'message' => 'Không tìm thấy sản phẩm.'],
            ], 404);
            return;
        }

        $this->nhatKy?->ghi($daAn ? 'san_pham.an' : 'san_pham.khoi_phuc', 'sanpham', $maSP);
        JsonResponse::gui(['daAn' => $daAn]);
    }

    private function xacDinhMaNhaCungCap(array $sanPham): ?string
    {
        if ($sanPham['MaNCC'] !== '') {
            return $this->products->timMaNhaCungCapTheoMa($sanPham['MaNCC']);
        }

        return $this->products->timMaNhaCungCapTheoTen($sanPham['TenNCC']);
    }

    private function kiemTraSanPham(array $duLieu, bool $laTaoMoi = true): ?array
    {
        $maSPNhap = $duLieu['MaSP'] ?? null;
        $tenSPNhap = $duLieu['TenSP'] ?? null;
        $maNCCNhap = $duLieu['MaNCC'] ?? '';
        $tenNCCNhap = $duLieu['TenNCC'] ?? '';
        $donViTinhNhap = $duLieu['DviTinh'] ?? null;

        if (!is_string($maSPNhap) || !is_string($tenSPNhap) || !is_string($donViTinhNhap)
            || (!is_string($maNCCNhap) && $maNCCNhap !== null)
            || (!is_string($tenNCCNhap) && $tenNCCNhap !== null)) {
            $this->guiLoiDuLieu('Thông tin sản phẩm không hợp lệ.');
            return null;
        }

        $maSP = trim($maSPNhap);
        if ($laTaoMoi) {
            $maSP = strtoupper($maSP);
        }
        $tenSP = trim($tenSPNhap);
        $maNCC = trim((string) ($maNCCNhap ?? ''));
        $tenNCC = trim((string) ($tenNCCNhap ?? ''));
        $donViTinh = trim($donViTinhNhap);

        if (preg_match('/\A[A-Za-z0-9_-]{1,6}\z/', $maSP) !== 1) {
            $this->guiLoiDuLieu('Mã sản phẩm phải gồm 1–6 ký tự (chữ không dấu, số, gạch dưới hoặc gạch ngang, ví dụ: SP033).');
            return null;
        }

        $doDaiTenSP = preg_match_all('/./us', $tenSP);
        if ($tenSP === '' || $doDaiTenSP === false || $doDaiTenSP > 255) {
            $this->guiLoiDuLieu('Tên sản phẩm bắt buộc và không vượt quá 255 ký tự.');
            return null;
        }

        if ($maNCC !== '') {
            if (preg_match('/\A[A-Za-z0-9_-]{1,6}\z/', $maNCC) !== 1) {
                $this->guiLoiDuLieu('Mã nhà cung cấp không hợp lệ.');
                return null;
            }
        } else {
            $doDaiTenNCC = preg_match_all('/./us', $tenNCC);
            if ($tenNCC === '' || $doDaiTenNCC === false || $doDaiTenNCC > 255) {
                $this->guiLoiDuLieu('Vui lòng chọn nhà cung cấp hợp lệ.');
                return null;
            }
        }

        $doDaiDonViTinh = preg_match_all('/./us', $donViTinh);
        if ($donViTinh === '' || $doDaiDonViTinh === false || $doDaiDonViTinh > 50) {
            $this->guiLoiDuLieu('Đơn vị tính bắt buộc và không vượt quá 50 ký tự.');
            return null;
        }

        $giaBan = filter_var($duLieu['Giaban'] ?? null, FILTER_VALIDATE_INT);
        if ($giaBan === false || $giaBan < 0 || $giaBan > 999999999999) {
            $this->guiLoiDuLieu('Giá bán phải là số nguyên không âm hợp lệ.');
            return null;
        }

        $soLuong = filter_var($duLieu['Soluong'] ?? null, FILTER_VALIDATE_INT);
        if ($soLuong === false || $soLuong < 0 || $soLuong > 2147483647) {
            $this->guiLoiDuLieu('Số lượng tồn kho phải là số nguyên từ 0 đến 2.147.483.647.');
            return null;
        }

        return [
            'MaSP' => $maSP,
            'TenSP' => $tenSP,
            'Giaban' => $giaBan,
            'Soluong' => $soLuong,
            'MaNCC' => $maNCC,
            'TenNCC' => $tenNCC,
            'DviTinh' => $donViTinh,
        ];
    }

    private function guiLoiDuLieu(string $thongBao): void
    {
        JsonResponse::gui([
            'error' => [
                'code' => 'invalid_product',
                'message' => $thongBao,
            ],
        ], 422);
    }

    private function xacDinhLoaiHinhAnh(string $hinhAnh): ?string
    {
        if (str_starts_with($hinhAnh, "\x89PNG\r\n\x1a\n")) {
            return 'image/png';
        }

        if (str_starts_with($hinhAnh, "\xFF\xD8\xFF")) {
            return 'image/jpeg';
        }

        if (str_starts_with($hinhAnh, 'GIF87a') || str_starts_with($hinhAnh, 'GIF89a')) {
            return 'image/gif';
        }

        if (substr($hinhAnh, 0, 4) === 'RIFF' && substr($hinhAnh, 8, 4) === 'WEBP') {
            return 'image/webp';
        }

        return null;
    }
}
