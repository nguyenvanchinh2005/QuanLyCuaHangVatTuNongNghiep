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

    public function hienThiDanhSachNhaCungCap(): void
    {
        JsonResponse::gui($this->products->danhSachNhaCungCap());
    }

    public function goiYMaSanPham(): void
    {
        if (!Auth::yeuCauQuyen('san_pham.them')) {
            return;
        }

        JsonResponse::gui(['maSP' => $this->products->goiYMaSanPham()]);
    }

    public function goiYMaNhaCungCap(): void
    {
        if (!Auth::yeuCauQuyen('nha_cung_cap.them')) {
            return;
        }

        JsonResponse::gui(['maNCC' => $this->products->goiYMaNhaCungCap()]);
    }

    public function taoNhaCungCap(array $duLieu): void
    {
        if (!Auth::yeuCauQuyen('nha_cung_cap.them')) {
            return;
        }

        $ncc = $this->kiemTraNhaCungCap($duLieu, true);
        if ($ncc === null) {
            return;
        }

        if ($this->products->timMaNhaCungCapTheoMa($ncc['MaNCC']) !== null) {
            JsonResponse::gui([
                'error' => ['code' => 'supplier_code_exists', 'message' => 'Mã nhà cung cấp đã tồn tại. Hãy chọn mã khác.'],
            ], 409);
            return;
        }

        try {
            $this->products->taoNhaCungCap($ncc);
        } catch (PDOException $error) {
            if ((int) ($error->errorInfo[1] ?? 0) === 1062) {
                JsonResponse::gui([
                    'error' => ['code' => 'supplier_code_exists', 'message' => 'Mã nhà cung cấp đã tồn tại. Hãy chọn mã khác.'],
                ], 409);
                return;
            }
            throw $error;
        }

        $this->nhatKy?->ghi('nha_cung_cap.them', 'ncc', $ncc['MaNCC'], ['TenNCC' => $ncc['TenNCC']]);
        JsonResponse::gui($this->products->timNhaCungCapTheoMa($ncc['MaNCC']), 201);
    }

    public function capNhatNhaCungCap(string $maNCC, array $duLieu): void
    {
        if (!Auth::yeuCauQuyen('nha_cung_cap.sua')) {
            return;
        }

        if (preg_match('/\A[A-Za-z0-9_-]{1,6}\z/', $maNCC) !== 1) {
            JsonResponse::gui([
                'error' => ['code' => 'invalid_supplier', 'message' => 'Mã nhà cung cấp không hợp lệ.'],
            ], 400);
            return;
        }

        $duLieu['MaNCC'] = $maNCC;
        $ncc = $this->kiemTraNhaCungCap($duLieu, false);
        if ($ncc === null) {
            return;
        }

        if (!$this->products->capNhatNhaCungCap($maNCC, $ncc)) {
            JsonResponse::gui([
                'error' => ['code' => 'supplier_not_found', 'message' => 'Không tìm thấy nhà cung cấp cần cập nhật.'],
            ], 404);
            return;
        }

        $this->nhatKy?->ghi('nha_cung_cap.sua', 'ncc', $maNCC, ['TenNCC' => $ncc['TenNCC']]);
        JsonResponse::gui($this->products->timNhaCungCapTheoMa($maNCC));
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
        header('Cache-Control: public, max-age=60, must-revalidate');
        header('X-Content-Type-Options: nosniff');
        echo $hinhAnh;
    }

    public function taiLenHinhAnh(string $maSP, ?array $tepAnh): void
    {
        if (!Auth::yeuCauMotTrongCacQuyen(['san_pham.them', 'san_pham.sua'])) {
            return;
        }

        if (preg_match('/\A[A-Za-z0-9_-]{1,6}\z/', $maSP) !== 1
            || $this->products->timTheoMa($maSP, true) === null) {
            JsonResponse::gui([
                'error' => ['code' => 'product_not_found', 'message' => 'Không tìm thấy sản phẩm để gắn hình ảnh.'],
            ], 404);
            return;
        }

        if (!is_array($tepAnh) || ($tepAnh['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
            JsonResponse::gui([
                'error' => ['code' => 'invalid_image', 'message' => 'Vui lòng chọn tệp ảnh hợp lệ để tải lên.'],
            ], 400);
            return;
        }

        $duongDanTam = (string) ($tepAnh['tmp_name'] ?? '');
        if ($duongDanTam === '' || !is_uploaded_file($duongDanTam)) {
            JsonResponse::gui([
                'error' => ['code' => 'invalid_image', 'message' => 'Tệp ảnh tải lên không hợp lệ.'],
            ], 400);
            return;
        }

        if ((int) ($tepAnh['size'] ?? 0) > 5 * 1024 * 1024) {
            JsonResponse::gui([
                'error' => ['code' => 'image_too_large', 'message' => 'Ảnh sản phẩm vượt quá dung lượng tối đa 5 MB.'],
            ], 413);
            return;
        }

        $noiDung = file_get_contents($duongDanTam);
        if ($noiDung === false || $noiDung === '') {
            JsonResponse::gui([
                'error' => ['code' => 'invalid_image', 'message' => 'Không thể đọc nội dung tệp ảnh.'],
            ], 400);
            return;
        }

        $loaiAnh = $this->xacDinhLoaiHinhAnh($noiDung);
        $duoiTheoLoai = [
            'image/jpeg' => 'jpg',
            'image/png' => 'png',
            'image/webp' => 'webp',
            'image/gif' => 'gif',
        ];
        if ($loaiAnh === null || !isset($duoiTheoLoai[$loaiAnh])) {
            JsonResponse::gui([
                'error' => ['code' => 'unsupported_image', 'message' => 'Chỉ hỗ trợ ảnh JPG, PNG, WEBP hoặc GIF hợp lệ.'],
            ], 415);
            return;
        }

        $thuMucDuAn = dirname(__DIR__, 3);
        $thuMucDich = $thuMucDuAn . DIRECTORY_SEPARATOR . 'images' . DIRECTORY_SEPARATOR . 'products';
        if (!is_dir($thuMucDich) && !mkdir($thuMucDich, 0755, true) && !is_dir($thuMucDich)) {
            throw new RuntimeException('Không thể tạo thư mục lưu ảnh sản phẩm.');
        }

        $tenTep = $maSP . '_' . bin2hex(random_bytes(4)) . '.' . $duoiTheoLoai[$loaiAnh];
        $duongDanTuyetDoi = $thuMucDich . DIRECTORY_SEPARATOR . $tenTep;
        if (file_put_contents($duongDanTuyetDoi, $noiDung, LOCK_EX) === false) {
            throw new RuntimeException('Không thể lưu tệp ảnh sản phẩm.');
        }

        $duongDanTuongDoi = 'images/products/' . $tenTep;
        try {
            $ketQua = $this->products->luuHinhAnh($maSP, $duongDanTuongDoi, 'Ảnh sản phẩm ' . $maSP);
        } catch (Throwable $loi) {
            @unlink($duongDanTuyetDoi);
            throw $loi;
        }

        $this->nhatKy?->ghi('san_pham.anh', 'sanpham', $maSP, ['duongDan' => $duongDanTuongDoi]);
        JsonResponse::gui([
            'MaAnh' => $ketQua['MaAnh'],
            'MaSP' => $maSP,
            'duongDan' => $duongDanTuongDoi,
            'anh' => '/api/san-pham/' . rawurlencode($maSP) . '/hinh-anh?v=' . time(),
        ], 201);
    }

    public function taoSanPham(array $duLieu): void
    {
        if (!Auth::yeuCauQuyen('san_pham.them')) {
            return;
        }

        $sanPham = $this->kiemTraSanPham($duLieu);
        if ($sanPham === null) {
            return;
        }

        if ($this->products->timTheoMa($sanPham['MaSP']) !== null) {
            JsonResponse::gui([
                'error' => ['code' => 'product_code_exists', 'message' => 'Mã sản phẩm đã tồn tại. Hãy chọn mã khác.'],
            ], 409);
            return;
        }

        $maNCC = $this->timMaNhaCungCap($sanPham);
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
            'TenSP' => $sanPham['TenSP'],
            'MaNCC' => $sanPham['MaNCC'],
            'Giaban' => $sanPham['Giaban'],
            'Soluong' => $sanPham['Soluong'],
        ]);
        JsonResponse::gui($this->products->timTheoMa($sanPham['MaSP']), 201);
    }

    public function capNhatSanPham(string $maSP, array $duLieu): void
    {
        if (!Auth::yeuCauQuyen('san_pham.sua')) {
            return;
        }

        $sanPham = $this->kiemTraSanPham($duLieu);
        if ($sanPham === null) {
            return;
        }

        $maNCC = $this->timMaNhaCungCap($sanPham);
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

        $this->nhatKy?->ghi('san_pham.sua', 'sanpham', $maSP);
        JsonResponse::gui($this->products->timTheoMa($maSP));
    }

    public function xoaSanPham(string $maSP): void
    {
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
        if (!$this->products->datDaAn($maSP, $daAn)) {
            JsonResponse::gui([
                'error' => ['code' => 'product_not_found', 'message' => 'Không tìm thấy sản phẩm.'],
            ], 404);
            return;
        }

        $this->nhatKy?->ghi($daAn ? 'san_pham.an' : 'san_pham.khoi_phuc', 'sanpham', $maSP);
        JsonResponse::gui(['daAn' => $daAn]);
    }

    private function timMaNhaCungCap(array $sanPham): ?string
    {
        if ($sanPham['MaNCC'] !== '') {
            return $this->products->timMaNhaCungCapTheoMa($sanPham['MaNCC']);
        }

        return $this->products->timMaNhaCungCapTheoTen($sanPham['TenNCC']);
    }

    private function kiemTraSanPham(array $duLieu): ?array
    {
        $maSPNhap = $duLieu['MaSP'] ?? null;
        $tenSPNhap = $duLieu['TenSP'] ?? null;
        $maNCCNhap = $duLieu['MaNCC'] ?? '';
        $tenNCCNhap = $duLieu['TenNCC'] ?? '';
        $donViTinhNhap = $duLieu['DviTinh'] ?? null;
        if (!is_string($maSPNhap) || !is_string($tenSPNhap)
            || !is_string($maNCCNhap) || !is_string($tenNCCNhap)
            || !is_string($donViTinhNhap)) {
            JsonResponse::gui([
                'error' => ['code' => 'invalid_product', 'message' => 'Thông tin sản phẩm không hợp lệ.'],
            ], 422);
            return null;
        }

        $maSP = trim($maSPNhap);
        $tenSP = trim($tenSPNhap);
        $maNCC = trim($maNCCNhap);
        $tenNCC = trim($tenNCCNhap);
        $donViTinh = trim($donViTinhNhap);

        if (preg_match('/\A[A-Za-z0-9_-]{1,6}\z/', $maSP) !== 1) {
            JsonResponse::gui([
                'error' => [
                    'code' => 'invalid_product',
                    'message' => 'Mã sản phẩm phải dài 1–6 ký tự và chỉ gồm chữ không dấu, số, gạch dưới hoặc gạch ngang.',
                ],
            ], 422);
            return null;
        }

        $doDaiTenSP = preg_match_all('/./us', $tenSP);
        $doDaiTenNCC = preg_match_all('/./us', $tenNCC);
        $doDaiDonViTinh = preg_match_all('/./us', $donViTinh);
        $giaBan = filter_var($duLieu['Giaban'] ?? null, FILTER_VALIDATE_INT);
        $soLuong = filter_var($duLieu['Soluong'] ?? null, FILTER_VALIDATE_INT);

        $nhaCungCapHopLe = ($maNCC !== '' && preg_match('/\A[A-Za-z0-9_-]{1,6}\z/', $maNCC) === 1)
            || ($tenNCC !== '' && $doDaiTenNCC !== false && $doDaiTenNCC <= 255);

        if ($tenSP === '' || $doDaiTenSP === false || $doDaiTenSP > 200
            || !$nhaCungCapHopLe
            || $donViTinh === '' || $doDaiDonViTinh === false || $doDaiDonViTinh > 20
            || $giaBan === false || $giaBan < 0 || $giaBan > 999999999999
            || $soLuong === false || $soLuong < 0 || $soLuong > 2147483647) {
            JsonResponse::gui([
                'error' => [
                    'code' => 'invalid_product',
                    'message' => 'Kiểm tra mã, tên, nhà cung cấp, đơn vị, giá bán (0–999.999.999.999) và tồn kho (0–2.147.483.647).',
                ],
            ], 422);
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

    private function kiemTraNhaCungCap(array $duLieu, bool $batBuocMa): ?array
    {
        $maNCCNhap = $duLieu['MaNCC'] ?? '';
        $tenNCCNhap = $duLieu['TenNCC'] ?? null;
        $diaChiNhap = $duLieu['Diachi'] ?? '';
        $sdtNhap = $duLieu['SDT'] ?? '';

        if (!is_string($maNCCNhap) || !is_string($tenNCCNhap)
            || !is_string($diaChiNhap) || !is_string($sdtNhap)) {
            JsonResponse::gui([
                'error' => ['code' => 'invalid_supplier', 'message' => 'Thông tin nhà cung cấp không hợp lệ.'],
            ], 422);
            return null;
        }

        $maNCC = trim($maNCCNhap);
        $tenNCC = trim($tenNCCNhap);
        $diaChi = trim($diaChiNhap);
        $sdt = trim($sdtNhap);

        if ($batBuocMa && preg_match('/\A[A-Za-z0-9_-]{1,6}\z/', $maNCC) !== 1) {
            JsonResponse::gui([
                'error' => [
                    'code' => 'invalid_supplier',
                    'message' => 'Mã nhà cung cấp phải dài 1–6 ký tự gồm chữ không dấu, số, gạch dưới hoặc gạch ngang (VD: NCC31).',
                ],
            ], 422);
            return null;
        }

        $doDaiTen = preg_match_all('/./us', $tenNCC);
        $doDaiDiaChi = preg_match_all('/./us', $diaChi);
        if ($tenNCC === '' || $doDaiTen === false || $doDaiTen > 255
            || $doDaiDiaChi === false || $doDaiDiaChi > 255
            || ($sdt !== '' && preg_match('/\A[0-9]{8,15}\z/', $sdt) !== 1)) {
            JsonResponse::gui([
                'error' => [
                    'code' => 'invalid_supplier',
                    'message' => 'Tên nhà cung cấp bắt buộc (≤255 ký tự), địa chỉ ≤255 ký tự, SĐT gồm 8–15 chữ số.',
                ],
            ], 422);
            return null;
        }

        return [
            'MaNCC' => $maNCC,
            'TenNCC' => $tenNCC,
            'Diachi' => $diaChi === '' ? null : $diaChi,
            'SDT' => $sdt === '' ? null : $sdt,
        ];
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
