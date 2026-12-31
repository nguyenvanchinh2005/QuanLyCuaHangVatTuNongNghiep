<?php
declare(strict_types=1);

final class VnPayService
{
    private array $config;

    public function __construct()
    {
        // 1. Đọc cấu hình từ .env tại thư mục gốc dự án
        $tepCauHinh = dirname(__DIR__, 3) . '/.env';

        if (!is_file($tepCauHinh)) {
            throw new RuntimeException(
                'Không tìm thấy file .env'
            );
        }

        $cauHinh = parse_ini_file(
            $tepCauHinh,
            false,
            INI_SCANNER_RAW
        );

        if ($cauHinh === false) {
            throw new RuntimeException(
                'Không thể đọc file .env'
            );
        }

        // 2. Hàm lấy cấu hình
        $doc = static function (
            string $ten,
            string $macDinh = ''
        ) use ($cauHinh): string {
            $env = getenv($ten);

            return trim(
                (string) ($env !== false
                    ? $env
                    : ($cauHinh[$ten] ?? $macDinh))
            );
        };

        // 3. Khởi tạo cấu hình VNPay
        $this->config = [
            'tmn_code' => $doc('VNPAY_TMN_CODE'),
            'hash_secret' => $doc('VNPAY_HASH_SECRET'),
            'payment_url' => $doc(
                'VNPAY_PAYMENT_URL',
                'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html'
            ),
            'return_url' => $doc('VNPAY_RETURN_URL'),
            'ipn_url' => $doc('VNPAY_IPN_URL'),
            'frontend_url' => $doc('VNPAY_FRONTEND_URL', '/'),
        ];

        // 4. Kiểm tra cấu hình bắt buộc
        if (
            $this->config['tmn_code'] === ''
            || $this->config['hash_secret'] === ''
            || $this->config['return_url'] === ''
            || $this->config['ipn_url'] === ''
        ) {
            throw new RuntimeException(
                'Thiếu cấu hình VNPay trong file .env'
            );
        }

        // 5. Kiểm tra tính hợp lệ của URL
        if (
            filter_var(
                $this->config['payment_url'],
                FILTER_VALIDATE_URL
            ) === false
            || filter_var(
                $this->config['return_url'],
                FILTER_VALIDATE_URL
            ) === false
            || filter_var(
                $this->config['ipn_url'],
                FILTER_VALIDATE_URL
            ) === false
        ) {
            throw new RuntimeException(
                'URL cấu hình VNPay không hợp lệ.'
            );
        }
    }

    /**
     * Đường dẫn giao diện website để chuyển về sau khi thanh toán.
     */
    public function urlWebsite(): string
    {
        return $this->config['frontend_url'];
    }

    /**
     * Tạo URL chuyển khách hàng sang cổng thanh toán VNPay.
     */
    public function taoUrlThanhToan(
        string $maGiaoDich,
        int $soTien,
        string $moTa,
        string $ipAddress
    ): string {
        if ($soTien < 1) {
            throw new InvalidArgumentException(
                'Số tiền thanh toán không hợp lệ.'
            );
        }

        // 1. Thiết lập thời gian GMT+7
        $ngayTao = new DateTimeImmutable(
            'now',
            new DateTimeZone('Asia/Ho_Chi_Minh')
        );

        $ngayHetHan = $ngayTao->modify('+15 minutes');

        // 2. Khởi tạo các tham số thanh toán
        $thamSo = [
            'vnp_Version' => '2.1.0',
            'vnp_Command' => 'pay',
            'vnp_TmnCode' => $this->config['tmn_code'],
            'vnp_Amount' => (string) ($soTien * 100),
            'vnp_CurrCode' => 'VND',
            'vnp_TxnRef' => $maGiaoDich,
            'vnp_OrderInfo' => $this->rutGon($moTa, 255),
            'vnp_OrderType' => 'other',
            'vnp_Locale' => 'vn',
            'vnp_ReturnUrl' => $this->config['return_url'],
            'vnp_IpAddr' => $this->chuanHoaIp($ipAddress),
            'vnp_CreateDate' => $ngayTao->format('YmdHis'),
            'vnp_ExpireDate' => $ngayHetHan->format('YmdHis'),
        ];

        // 3. Sắp xếp tham số theo thứ tự tên tăng dần
        ksort($thamSo);

        // 4. Tạo chữ ký HMAC-SHA512
        $secureHash = $this->taoChuKy($thamSo);

        // 5. Tạo URL thanh toán
        // Sử dụng RFC1738 thống nhất với urlencode() trong hàm ký.
        $query = http_build_query(
            $thamSo,
            '',
            '&',
            PHP_QUERY_RFC1738
        );

        return $this->config['payment_url']
            . '?'
            . $query
            . '&vnp_SecureHash='
            . $secureHash;
    }

    /**
     * Kiểm tra chữ ký VNPay gửi về.
     */
    public function kiemTraChuKy(array $thamSo): bool
{
    // Chỉ giữ các tham số của VNPay, bỏ tham số do router/rewrite thêm vào
    $thamSo = array_filter(
        $thamSo,
        static fn ($khoa): bool => str_starts_with((string) $khoa, 'vnp_'),
        ARRAY_FILTER_USE_KEY
    );

    $chuKyNhan = (string) ($thamSo['vnp_SecureHash'] ?? '');
    if ($chuKyNhan === '') {
        return false;
    }

    // Phải đúng merchant của mình
    if (($thamSo['vnp_TmnCode'] ?? '') !== $this->config['tmn_code']) {
        return false;
    }

    unset($thamSo['vnp_SecureHash'], $thamSo['vnp_SecureHashType']);

    $chuKyDung = $this->taoChuKy($thamSo);

    return hash_equals(
        strtolower($chuKyDung),
        strtolower($chuKyNhan)
    );
}

    /**
     * Tạo chữ ký theo chuẩn VNPay HMAC-SHA512.
     */
    private function taoChuKy(array $thamSo): string
    {
        // Không đưa chữ ký cũ vào dữ liệu ký
        unset(
            $thamSo['vnp_SecureHash'],
            $thamSo['vnp_SecureHashType']
        );

        // Sắp xếp tham số theo tên tăng dần
        ksort($thamSo);

        // Tạo chuỗi dữ liệu ký bằng urlencode()
        $duLieuKy = [];

        foreach ($thamSo as $key => $value) {
            if ($value === null || $value === '') {
                continue;
            }

            $duLieuKy[] = urlencode((string) $key)
                . '='
                . urlencode((string) $value);
        }

        $chuoiKy = implode('&', $duLieuKy);

        // Tạo chữ ký HMAC-SHA512
        return hash_hmac(
            'sha512',
            $chuoiKy,
            $this->config['hash_secret']
        );
    }

    /**
     * Chuẩn hóa địa chỉ IP khách hàng.
     */
    private function chuanHoaIp(string $ip): string
    {
        if ($ip === '::1' || filter_var($ip, FILTER_VALIDATE_IP) === false) {
            return '127.0.0.1';
        }

        return $ip;
    }

    /**
     * Rút gọn nội dung mô tả đơn hàng.
     */
    private function rutGon(
        string $chuoi,
        int $doDaiToiDa
    ): string {
        $chuoi = trim(
            preg_replace('/\s+/u', ' ', $chuoi) ?? ''
        );

        if (function_exists('mb_substr')) {
            return mb_substr(
                $chuoi,
                0,
                $doDaiToiDa,
                'UTF-8'
            );
        }

        return substr($chuoi, 0, $doDaiToiDa);
    }
}
