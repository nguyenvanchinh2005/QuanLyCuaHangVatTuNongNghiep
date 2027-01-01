<?php
declare(strict_types=1);

final class OrderController
{
    public function __construct(private OrderData $orderData, private ?ActivityLog $nhatKy = null)
    {
    }

    /**
     * Phạm vi xem đơn hàng theo QUYỀN (không so sánh tên vai trò):
     *  - có don_hang.xem_tat_ca  -> null  (xem mọi đơn)
     *  - còn lại                 -> mã TK (chỉ đơn của chính mình; mã rỗng => không có đơn nào)
     * Mặc định là phạm vi HẸP nhất nên nếu quên kiểm tra ở route cũng không lộ đơn của người khác.
     */
    private function maTaiKhoanGioiHan(array $nguoiDung): ?string
    {
        return Auth::coQuyen('don_hang.xem_tat_ca')
            ? null
            : (string) ($nguoiDung['id'] ?? '');
    }

    /**
     * Quyền cần có để thực hiện một yêu cầu PATCH đơn hàng, suy ra từ nội dung yêu cầu.
     * Route gọi hàm này rồi kiểm tra từng quyền.
     *
     * @return string[]
     */
    public static function quyenCanChoCapNhat(array $duLieu): array
    {
        $quyen = [];
        if (($duLieu['trangThai'] ?? null) !== null) {
            $quyen[] = 'don_hang.cap_nhat';
        }

        $thanhToan = $duLieu['trangThaiThanhToan'] ?? null;
        if ($thanhToan === 'da_thanh_toan') {
            $quyen[] = 'thanh_toan.xac_nhan';
        } elseif ($thanhToan === 'da_hoan_tien') {
            $quyen[] = 'thanh_toan.hoan_tien';
        } elseif ($thanhToan !== null) {
            $quyen[] = 'don_hang.cap_nhat'; // giá trị lạ: để hàm kiểm tra dữ liệu trả 422
        }

        return $quyen;
    }

    public function hienThiDanhSach(array $nguoiDung): void
    {
        $maTK = $nguoiDung['vaiTro'] === 'khach_hang'
            ? (string) $nguoiDung['id']
            : null;

        JsonResponse::gui([
            'donHang' => $this->orderData->danhSachDonHang($maTK),
        ]);
    }

    public function hienThiChiTiet(string $maHD, array $nguoiDung): void
    {
        if (!preg_match('/\A[A-Za-z0-9_-]{3,20}\z/', $maHD)) {
            $this->guiLoi('invalid_order_code', 'Mã đơn hàng không hợp lệ.', 400);
            return;
        }

        $maTK = $this->maTaiKhoanGioiHan($nguoiDung);
        $donHang = $this->orderData->chiTietDonHang($maHD, $maTK);
        if ($donHang === null) {
            $this->guiLoi('order_not_found', 'Không tìm thấy đơn hàng.', 404);
            return;
        }

        JsonResponse::gui(['donHang' => $donHang]);
    }

    /** Thông tin tài khoản ngân hàng chỉ gửi cho người có quyền đặt hàng (don_hang.tao). */
        public function hienThiPhuongThucThanhToan(): void
    {
        JsonResponse::gui([
            'phuongThuc' => [
                ['ma' => 'cod', 'ten' => 'Thanh toán khi nhận hàng'],
                ['ma' => 'vnpay', 'ten' => 'Thanh toán trực tuyến qua VNPay'],
            ],
            'toaDoCuaHang' => ShippingService::toaDoCuaHang(),
        ]);
    }

        public function tinhPhiShip(array $duLieu): void
    {
        $viDoRaw = $duLieu['viDo'] ?? null;
        $kinhDoRaw = $duLieu['kinhDo'] ?? null;
        if (!is_numeric($viDoRaw) || !is_numeric($kinhDoRaw)) {
            $this->guiLoi('invalid_coordinates', 'Vui lòng chọn vị trí giao hàng hợp lệ trên bản đồ.', 422);
            return;
        }

        $viDo = (float) $viDoRaw;
        $kinhDo = (float) $kinhDoRaw;
        if (!ShippingService::toaDoHopLe($viDo, $kinhDo)) {
            $this->guiLoi('invalid_coordinates', 'Vị trí giao hàng nằm ngoài phạm vi phục vụ.', 422);
            return;
        }

        $dongHang = $this->kiemTraDongHang($duLieu['dongHang'] ?? null);
        if ($dongHang === null) {
            return;
        }

        try {
            $tienHang = $this->orderData->tinhTamTinhDongHang($dongHang);
            $ketQua = ShippingService::tinhPhiTheoToaDo($viDo, $kinhDo, $tienHang);
        } catch (OrderException $loi) {
            $this->guiLoi($loi->errorCode, $loi->getMessage(), $loi->httpStatus);
            return;
        } catch (InvalidArgumentException $loi) {
            $this->guiLoi('invalid_coordinates', $loi->getMessage(), 422);
            return;
        }

        JsonResponse::gui([
            'khoangCachKm' => $ketQua['khoangCachKm'],
            'loaiGiao' => $ketQua['loaiGiao'],
            'tamTinh' => $tienHang,
            'phiGoc' => $ketQua['phiGoc'],
            'troGia' => $ketQua['troGia'],
            'phiVanChuyen' => $ketQua['phiShip'],
            'tongCong' => $tienHang + $ketQua['phiShip'],
        ]);
    }

    public function taoDonHang(array $duLieu, array|string $nguoiDung): void
    {
        $maTK = is_array($nguoiDung) ? (string) ($nguoiDung['id'] ?? '') : (string) $nguoiDung;
        if ($maTK === '') {
            $this->guiLoi('unauthorized', 'Vui lòng đăng nhập để tiếp tục.', 401);
            return;
        }

        $donHang = $this->kiemTraDonHang($duLieu);
        if ($donHang === null) {
            return;
        }
        
        if ($donHang['phuongThucThanhToan'] === 'vnpay') {
            // Chỉ cho phép tạo đơn VNPay khi đã có cấu hình cổng thanh toán.
            try {
                new VnPayService();
            } catch (RuntimeException $loi) {
                $this->guiLoi(
                    'payment_method_unavailable',
                    'VNPay chưa được cấu hình. Vui lòng thử lại sau.',
                    503
                );
                return;
            }
        }

        try {
            $donDaTao = $this->orderData->taoDonHang($maTK, $donHang);
        } catch (OrderException $loi) {
            $this->guiLoi($loi->errorCode, $loi->getMessage(), $loi->httpStatus);
            return;
        }

        $this->nhatKy?->ghi('don_hang.tao', 'hoadon', (string) ($donDaTao['MaHD'] ?? ''), [
            'phuongThuc' => $donHang['phuongThucThanhToan'],
        ]);

        JsonResponse::gui([
            'donHang' => $donDaTao,
        ], 201);
    }

    public function capNhatDonHang(string $maHD, array $duLieu, ?array $nguoiDung = null): void
    {
        if (!preg_match('/\A[A-Za-z0-9_-]{3,20}\z/', $maHD)) {
            $this->guiLoi('invalid_order_code', 'Mã đơn hàng không hợp lệ.', 400);
            return;
        }

        $trangThai = $duLieu['trangThai'] ?? null;
        $thanhToan = $duLieu['trangThaiThanhToan'] ?? null;
        if ($trangThai !== null
            && (!is_string($trangThai) || !in_array($trangThai, [
                'cho_xac_nhan',
                'dang_xu_ly',
                'dang_giao',
                'giao_that_bai',
                'hoan_thanh',
                'da_huy',
                'da_hoan_hang',
            ], true))) {
            $this->guiLoi('invalid_order_status', 'Trạng thái đơn hàng không hợp lệ.', 422);
            return;
        }
        if ($thanhToan !== null
            && (!is_string($thanhToan) || !in_array($thanhToan, [
                'da_thanh_toan',
                'da_hoan_tien',
            ], true))) {
            $this->guiLoi('invalid_payment_status', 'Trạng thái thanh toán không hợp lệ.', 422);
            return;
        }
        if ($trangThai === null && $thanhToan === null) {
            $this->guiLoi('empty_order_update', 'Hãy cung cấp trạng thái cần cập nhật.', 422);
            return;
        }

        $chiHuyCuaMinh = !Auth::coQuyen('don_hang.cap_nhat')
            && $trangThai === 'da_huy'
            && $thanhToan === null;
        $maTK = $chiHuyCuaMinh
            ? (string) ($nguoiDung['id'] ?? Auth::idNguoiDung() ?? '')
            : null;

        $lyDo = $duLieu['lyDoGiaoThatBai'] ?? null;
        if ($lyDo !== null && ($trangThai !== 'giao_that_bai'
            || !in_array($lyDo, ['khach_khong_nhan', 'khac'], true))) {
            $this->guiLoi('invalid_delivery_reason', 'Nguyên nhân giao thất bại không hợp lệ.', 422);
            return;
        }
        $viPham = null;
        try {
            $donHang = $this->orderData->capNhatDonHang(
                $maHD, $trangThai, $thanhToan, $maTK, $lyDo, $viPham
            );
        } catch (OrderException $loi) {
            $this->guiLoi($loi->errorCode, $loi->getMessage(), $loi->httpStatus);
            return;
        }

        if ($trangThai !== null) {
            $this->nhatKy?->ghi(
                $chiHuyCuaMinh ? 'don_hang.huy_cua_minh' : 'don_hang.cap_nhat',
                'hoadon',
                $maHD,
                ['trangThai' => $trangThai, 'viPham' => $viPham]
            );
        }
        if ($thanhToan === 'da_thanh_toan') {
            $this->nhatKy?->ghi('thanh_toan.xac_nhan', 'hoadon', $maHD);
        } elseif ($thanhToan === 'da_hoan_tien') {
            $this->nhatKy?->ghi('thanh_toan.hoan_tien', 'hoadon', $maHD);
        }

        if (!empty($viPham['daKhoa'])) {
            $this->nhatKy?->ghi('tai_khoan.khoa_tu_dong', 'taikhoan', $viPham['maTK'], [
                'maHD' => $maHD, 'soLan' => $viPham['soLan'], 'trangThaiThu' => $viPham['trangThaiThu']
            ]);
        }
        JsonResponse::gui(['donHang' => $donHang, 'viPham' => $viPham]);
    }

    private function kiemTraDonHang(array $duLieu): ?array
    {
        $ten = $duLieu['tenNguoiNhan'] ?? null;
        $sdt = $duLieu['soDienThoai'] ?? null;
        $diaChi = $duLieu['diaChiGiao'] ?? null;
        $diaChiBanDo = $duLieu['diaChiBanDo'] ?? '';
        $viDoRaw = $duLieu['viDo'] ?? null;
        $kinhDoRaw = $duLieu['kinhDo'] ?? null;
        $phuongThuc = $duLieu['phuongThucThanhToan'] ?? null;

        if (!is_string($ten) || !is_string($sdt) || !is_string($diaChi)
            || !is_string($phuongThuc) || !is_string($diaChiBanDo)) {
            $this->guiLoi('invalid_order_data', 'Vui lòng cung cấp đầy đủ thông tin nhận hàng và sản phẩm.', 422);
            return null;
        }

        $ten = trim($ten);
        $sdt = trim($sdt);
        $diaChi = trim($diaChi);
        $diaChiBanDo = trim($diaChiBanDo);
        if (
            $ten === '' || preg_match_all('/./us', $ten) > 100
            || preg_match('/\A[0-9]{8,15}\z/', $sdt) !== 1
            || $diaChi === '' || preg_match_all('/./us', $diaChi) > 255
        ) {
            $this->guiLoi('invalid_shipping_details', 'Tên, số điện thoại hoặc địa chỉ nhận hàng không hợp lệ.', 422);
            return null;
        }

        if (!is_numeric($viDoRaw) || !is_numeric($kinhDoRaw)) {
            $this->guiLoi('invalid_coordinates', 'Vui lòng chọn vị trí giao hàng trên bản đồ.', 422);
            return null;
        }
        $viDo = (float) $viDoRaw;
        $kinhDo = (float) $kinhDoRaw;
        if (!ShippingService::toaDoHopLe($viDo, $kinhDo)) {
            $this->guiLoi('invalid_coordinates', 'Tọa độ giao hàng nằm ngoài phạm vi phục vụ.', 422);
            return null;
        }

        if (!in_array($phuongThuc, ['cod', 'vnpay'], true)) {
            $this->guiLoi('invalid_payment_method', 'Phương thức thanh toán không hợp lệ.', 422);
            return null;
        }

        $dongHang = $this->kiemTraDongHang($duLieu['dongHang'] ?? null);
        if ($dongHang === null) {
            return null;
        }

        // Ghép số nhà/ghi chú với tên đường từ ghim bản đồ, giới hạn 255 ký tự UTF-8 (không phụ thuộc ext-mbstring)
        $diaChiDayDu = $diaChiBanDo !== '' ? ($diaChi . ' — ' . $diaChiBanDo) : $diaChi;
        if (preg_match_all('/./us', $diaChiDayDu) > 255) {
            $diaChiDayDu = (string) preg_replace('/\A(.{255}).*\z/us', '$1', $diaChiDayDu);
        }

        return [
            'tenNguoiNhan' => $ten,
            'soDienThoai' => $sdt,
            'diaChiGiao' => $diaChiDayDu,
            'viDo' => round($viDo, 7),
            'kinhDo' => round($kinhDo, 7),
            'phuongThucThanhToan' => $phuongThuc,
            'dongHang' => $dongHang,
        ];
    }

    private function kiemTraDongHang(mixed $dongHangNhap): ?array
    {
        if (!is_array($dongHangNhap) || !array_is_list($dongHangNhap)
            || $dongHangNhap === [] || count($dongHangNhap) > 50) {
            $this->guiLoi('invalid_order_items', 'Đơn hàng phải có từ 1 đến 50 dòng sản phẩm.', 422);
            return null;
        }

        $dongHangDaGop = [];
        foreach ($dongHangNhap as $dong) {
            if (!is_array($dong)) {
                $this->guiLoi('invalid_order_items', 'Thông tin sản phẩm trong giỏ hàng không hợp lệ.', 422);
                return null;
            }

            $maSP = $dong['MaSP'] ?? null;
            $soLuong = $dong['SlBan'] ?? null;
            if (!is_string($maSP) || preg_match('/\A[A-Za-z0-9_-]{1,6}\z/', $maSP) !== 1
                || !is_int($soLuong) || $soLuong < 1 || $soLuong > 2147483647) {
                $this->guiLoi('invalid_order_items', 'Mã sản phẩm hoặc số lượng trong giỏ hàng không hợp lệ.', 422);
                return null;
            }

            $dongHangDaGop[$maSP] = ($dongHangDaGop[$maSP] ?? 0) + $soLuong;
            if ($dongHangDaGop[$maSP] > 2147483647) {
                $this->guiLoi('invalid_order_items', 'Số lượng sản phẩm vượt quá giới hạn cho phép.', 422);
                return null;
            }
        }

        $dongHang = [];
        foreach ($dongHangDaGop as $maSP => $soLuong) {
            $dongHang[] = ['MaSP' => $maSP, 'SlBan' => $soLuong];
        }

        return $dongHang;
    }

    private function guiLoi(string $ma, string $thongBao, int $maHttp): void
    {
        JsonResponse::gui([
            'error' => ['code' => $ma, 'message' => $thongBao],
        ], $maHttp);
    }
}
