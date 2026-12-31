<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit;
}

$taoKetNoi = require __DIR__ . '/../src/config/database.php';
$database = $taoKetNoi();

$kiemTraCot = $database->prepare(
    'SELECT COUNT(*)
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = :bang
       AND COLUMN_NAME = :cot'
);
$kiemTraCot->execute(['bang' => 'hoadon', 'cot' => 'NgayTao']);

if ((int) $kiemTraCot->fetchColumn() === 0) {
    $database->exec(
        'ALTER TABLE hoadon
         ADD COLUMN NgayTao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP AFTER Ngaylap'
    );
    echo "Đã thêm hoadon.NgayTao; các hóa đơn cũ bắt đầu tính hạn tự động từ thời điểm migration.\n";
} else {
    echo "hoadon.NgayTao đã tồn tại, không cần thay đổi schema.\n";
}

$kiemTraChiMuc = $database->prepare(
    'SELECT COUNT(*)
     FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = :bang
       AND INDEX_NAME = :chiMuc'
);
$kiemTraChiMuc->execute(['bang' => 'hoadon', 'chiMuc' => 'IX_hoadon_tu_dong']);

if ((int) $kiemTraChiMuc->fetchColumn() === 0) {
    $database->exec(
        'CREATE INDEX IX_hoadon_tu_dong
         ON hoadon (PhuongThucThanhToan, TrangThai, TrangThaiThanhToan, NgayTao)'
    );
    echo "Đã tạo chỉ mục phục vụ quét đơn đến hạn.\n";
}
