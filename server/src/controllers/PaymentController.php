<?php
declare(strict_types=1);

final class PaymentController
{
    public function __construct(
        private PaymentData $paymentData,
        private VnPayService $vnPay
    ) {
    }

    /**
     * POST /api/payment/vnpay/create
     */
    public function taoThanhToan(array $duLieu, array $nguoiDung): void
    {
        $maHD = $duLieu['MaHD'] ?? null;
        $maTK = (string) ($nguoiDung['id'] ?? '');

        if (
            !is_string($maHD)
            || preg_match('/\A[A-Za-z0-9_-]{3,20}\z/', $maHD) !== 1
            || $maTK === ''
        ) {
            JsonResponse::gui([
                'error' => [
                    'code' => 'invalid_payment_request',
                    'message' => 'Mã hóa đơn không hợp lệ.',
                ],
            ], 422);
            return;
        }

        try {
            $giaoDich = $this->paymentData->taoGiaoDich($maHD, $maTK);

            $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? '127.0.0.1');
            $urlThanhToan = $this->vnPay->taoUrlThanhToan(
                $giaoDich['MaGiaoDichVNPay'],
                $giaoDich['SoTien'],
                'Thanh toan hoa don ' . $giaoDich['MaHD'],
                $ip
            );

            JsonResponse::gui([
                'thanhToan' => [
                    'MaHD' => $giaoDich['MaHD'],
                    'MaGiaoDich' => $giaoDich['MaGiaoDich'],
                    'SoTien' => $giaoDich['SoTien'],
                    'urlThanhToan' => $urlThanhToan,
                ],
            ], 201);
        } catch (OrderException $loi) {
            JsonResponse::gui([
                'error' => [
                    'code' => $loi->errorCode,
                    'message' => $loi->getMessage(),
                ],
            ], $loi->httpStatus);
        } catch (Throwable $loi) {
            error_log('VNPay create error: ' . $loi->getMessage());
            JsonResponse::gui([
                'error' => [
                    'code' => 'payment_unavailable',
                    'message' => 'Không thể tạo thanh toán lúc này. Vui lòng thử lại sau.',
                ],
            ], 503);
        }
    }

    /**
     * GET /api/payment/vnpay/ipn
     * Endpoint server-to-server do VNPay gọi.
     */
    public function ipn(array $thamSo): void
    {
        error_log('VNPay IPN: ' . json_encode($thamSo, JSON_UNESCAPED_UNICODE));

        if (!$this->vnPay->kiemTraChuKy($thamSo)) {
            JsonResponse::gui([
                'RspCode' => '97',
                'Message' => 'Invalid signature',
            ]);
            return;
        }

        JsonResponse::gui($this->paymentData->xuLyIpn($thamSo));
    }

    /**
     * GET /api/payment/vnpay/return
     * Xử lý kết quả VNPay khi trình duyệt khách hàng quay về.
     */
    public function ketQua(array $thamSo): void
    {
        if (!$this->vnPay->kiemTraChuKy($thamSo)) {
            $this->chuyenVeWebsite(['payment_status' => 'invalid']);
            return;
        }

        $maGiaoDich = (string) ($thamSo['vnp_TxnRef'] ?? '');
        if ($maGiaoDich === '') {
            $this->chuyenVeWebsite(['payment_status' => 'invalid']);
            return;
        }

        // Cập nhật DB (phòng trường hợp IPN chưa tới, ví dụ chạy localhost)
        $ketQuaXuLy = $this->paymentData->xuLyIpn($thamSo);
        error_log('VNPay return: ' . $maGiaoDich . ' -> ' . ($ketQuaXuLy['RspCode'] ?? '?'));

        // 00 = vừa xử lý xong, 02 = đã được xử lý trước đó
        if (!in_array($ketQuaXuLy['RspCode'] ?? '', ['00', '02'], true)) {
            $this->chuyenVeWebsite([
                'payment_status' => 'failed',
                'response_code' => (string) ($thamSo['vnp_ResponseCode'] ?? ''),
            ]);
            return;
        }

        // Đọc trạng thái thật trong DB để hiển thị
        $giaoDich = $this->paymentData->layThongTinGiaoDich($maGiaoDich);
        if ($giaoDich === null) {
            $this->chuyenVeWebsite(['payment_status' => 'invalid']);
            return;
        }

        $maPhanHoi = (string) ($giaoDich['MaPhanHoi'] ?? '');

        $trangThai = match ((string) $giaoDich['TrangThai']) {
            'da_thanh_toan' => 'success',
            'cho_thanh_toan' => 'pending',
            default => $maPhanHoi === '24' ? 'cancelled' : 'failed',
        };

        $this->chuyenVeWebsite([
            'payment_status' => $trangThai,
            'maHD' => (string) $giaoDich['MaHD'],
            'response_code' => $maPhanHoi,
        ]);
    }

    /**
    * Chuyển trình duyệt về giao diện website.
    */
    private function chuyenVeWebsite(array $thamSo): void
    {
        $query = http_build_query($thamSo, '', '&', PHP_QUERY_RFC3986);

        $goc = $this->vnPay->urlWebsite();
        $dauNoi = str_contains($goc, '?') ? '&' : '?';

        header('Location: ' . $goc . $dauNoi . $query, true, 302);
        exit;
    }
}
