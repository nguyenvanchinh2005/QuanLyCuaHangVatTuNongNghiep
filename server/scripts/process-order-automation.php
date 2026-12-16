<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit;
}

require_once __DIR__ . '/../src/models/OrderException.php';
require_once __DIR__ . '/../src/models/OrderData.php';

try {
    $taoKetNoi = require __DIR__ . '/../src/config/database.php';
    $ketQua = (new OrderData($taoKetNoi()))->xuLyDonTuDong();
    printf(
        "Đơn COD tự xác nhận: %d; đơn VNPay quá hạn tự hủy: %d.\n",
        $ketQua['da_xac_nhan'],
        $ketQua['da_huy']
    );
} catch (Throwable $loi) {
    fwrite(STDERR, 'Không xử lý được đơn tự động: ' . $loi->getMessage() . PHP_EOL);
    exit(1);
}
