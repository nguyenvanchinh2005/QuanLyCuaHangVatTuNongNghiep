<?php
declare(strict_types=1);

// Chạy một lần sau khi nhập SQL của nhóm. Chạy lại không xóa hay đặt lại dữ liệu.
if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit;
}

$ketNoi = require __DIR__ . '/../src/config/database.php';
$db = $ketNoi();
echo 'Cơ sở dữ liệu: ' . $db->query('SELECT DATABASE()')->fetchColumn() . PHP_EOL;
if (in_array('--check', $argv, true)) {
    echo "Chỉ kiểm tra kết nối. Chưa thay đổi dữ liệu.\n";
    exit(0);
}
$bang = [
    'taikhoan' => [
        'LyDoKhoa' => 'VARCHAR(255) NULL',
        'KhoaLuc' => 'DATETIME NULL',
        'SoLanKhongNhan' => 'INT UNSIGNED NOT NULL DEFAULT 0',
        'MaLanKhoa' => 'CHAR(32) NULL',
        'TrangThaiThuKhoa' => 'VARCHAR(24) NULL',
    ],
    'hoadon' => [
        'LyDoGiaoThatBai' => 'VARCHAR(32) NULL',
    ],
];
$kiemTra = $db->prepare(
    'SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?'
);
foreach ($bang as $tenBang => $cot) {
    $them = [];
    foreach ($cot as $tenCot => $dinhNghia) {
        $kiemTra->execute([$tenBang, $tenCot]);
        if (!(int) $kiemTra->fetchColumn()) {
            $them[] = "ADD COLUMN `$tenCot` $dinhNghia";
        }
    }
    if ($them) {
        $db->exec("ALTER TABLE `$tenBang` " . implode(', ', $them));
    }
    echo $tenBang . ': ' . count($them) . " cột mới.\n";
}
$kiemTra->execute(['hoadon', 'NgayTao']);
if (!(int) $kiemTra->fetchColumn()) {
    echo "Lưu ý: bản main này cần thêm hoadon.NgayTao. Chạy php server/scripts/order-auto-confirm-migration.php trên CSDL thử.\n";
}
echo "Hoàn tất cập nhật cảnh báo và khóa tài khoản.\n";
