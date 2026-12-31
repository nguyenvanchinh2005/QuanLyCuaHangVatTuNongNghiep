<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit;
}
require_once __DIR__ . '/../src/services/KhoaTaiKhoan.php';
if (empty($argv[1])) {
    fwrite(STDERR, "Cách dùng: php server/scripts/gui-lai-thu-khoa.php MA_TAI_KHOAN\n");
    exit(1);
}
$ketNoi = require __DIR__ . '/../src/config/database.php';
$db = $ketNoi();
$tim = $db->prepare('SELECT MaLanKhoa FROM taikhoan WHERE MaTK = ? AND TrangThai = 0');
$tim->execute([$argv[1]]);
$ma = $tim->fetchColumn();
if (!$ma) {
    fwrite(STDERR, "Không có lần khóa hiện hành với mã tài khoản này.\n");
    exit(1);
}
$ketQua = KhoaTaiKhoan::guiThu($db, (string) $ma, true);
echo "Trạng thái thư: $ketQua\n";
exit($ketQua === 'da_gui' ? 0 : 1);
