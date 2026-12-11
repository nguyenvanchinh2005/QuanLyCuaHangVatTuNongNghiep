<?php
declare(strict_types=1);

// =============================================================================
// LUỒNG KẾT NỐI CƠ SỞ DỮ LIỆU (DATABASE CONNECTION)
// =============================================================================
// Hàm factory trả về một đối tượng PDO đã được cấu hình bảo vệ và chuẩn hóa truy vấn.
return static function (): PDO {

    // 1. Xác định đường dẫn file .env tại thư mục gốc dự án
    $tepCauHinh = dirname(__DIR__, 3) . '/.env';
    $cauHinh = [];

    // 2. Kiểm tra file cấu hình tồn tại
    if (!is_file($tepCauHinh)) {
        throw new RuntimeException(
            'Không tìm thấy file .env tại thư mục gốc dự án: ' . $tepCauHinh
        );
    }

    // 3. Đọc file cấu hình
    $cauHinh = parse_ini_file($tepCauHinh, false, INI_SCANNER_RAW);

    if ($cauHinh === false) {
        throw new RuntimeException(
            'Không thể đọc cấu hình trong file .env.'
        );
    }

    // 4. Hàm lấy cấu hình
    // Ưu tiên biến môi trường hệ thống, sau đó đến .env.
    $docCauHinh = static function (
        string $ten,
        string $macDinh = ''
    ) use ($cauHinh): string {
        $giaTriMoiTruong = getenv($ten);

        return $giaTriMoiTruong !== false
            ? $giaTriMoiTruong
            : (string) ($cauHinh[$ten] ?? $macDinh);
    };

    // 5. Lấy thông tin kết nối MySQL
    $mayChu = $docCauHinh('DB_HOST', '127.0.0.1');
    $cong = $docCauHinh('DB_PORT', '3306');
    $tenCoSoDuLieu = $docCauHinh(
        'DB_NAME',
        'quanlycuahangvattunongnghiep'
    );
    $nguoiDung = $docCauHinh('DB_USER', 'root');
    $matKhau = $docCauHinh('DB_PASSWORD');

    // 6. Kiểm tra cấu hình bắt buộc
    if (
        $mayChu === ''
        || $cong === ''
        || $tenCoSoDuLieu === ''
        || $nguoiDung === ''
    ) {
        throw new RuntimeException(
            'Thiếu thông tin kết nối MySQL trong file .env.'
        );
    }

    // 7. Kết nối cơ sở dữ liệu bằng PDO
    try {
        return new PDO(
            "mysql:host={$mayChu};port={$cong};dbname={$tenCoSoDuLieu};charset=utf8mb4",
            $nguoiDung,
            $matKhau,
            [
                // Ném ngoại lệ khi truy vấn SQL gặp lỗi
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,

                // Trả kết quả dưới dạng mảng kết hợp
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,

                // Sử dụng native prepared statements
                PDO::ATTR_EMULATE_PREPARES => false,
            ]
        );
    } catch (PDOException $loi) {
        error_log(
            'DATABASE CONNECTION ERROR: ' . $loi->getMessage()
        );

        throw new RuntimeException(
            'Không thể kết nối cơ sở dữ liệu. Vui lòng kiểm tra cấu hình MySQL.',
            0,
            $loi
        );
    }
};
