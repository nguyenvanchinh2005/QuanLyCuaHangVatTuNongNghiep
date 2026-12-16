-- =============================================================================
-- Tự động xác nhận đơn hàng: xử lý DỮ LIỆU CŨ (chạy MỘT LẦN, sau khi đã cập nhật code)
-- HÃY SAO LƯU CSDL TRƯỚC KHI CHẠY.
--
-- Quy tắc mới: đơn COD tự xác nhận khi đặt; đơn VNPay/chuyển khoản tự xác nhận khi
-- thanh toán được kiểm tra. Các đơn tạo TRƯỚC khi có quy tắc này có thể còn kẹt ở
-- "Chờ xác nhận" (cho_xac_nhan) dù đã thanh toán. Script này chuyển chúng sang
-- "Đã xác nhận" (dang_xu_ly). Đơn VNPay/chuyển khoản CHƯA thanh toán được giữ nguyên.
-- =============================================================================

-- Bước 0 (xem trước, không thay đổi dữ liệu): các đơn sẽ bị ảnh hưởng
SELECT MaHD, PhuongThucThanhToan, TrangThai, TrangThaiThanhToan
FROM hoadon
WHERE TrangThai = 'cho_xac_nhan'
  AND (
        (TrangThaiThanhToan = 'da_thanh_toan' AND PhuongThucThanhToan IN ('vnpay', 'bank_transfer'))
        OR PhuongThucThanhToan = 'cod'
      );

-- Bước 1: đơn VNPay/chuyển khoản đã thanh toán nhưng còn "Chờ xác nhận"
UPDATE hoadon
SET TrangThai = 'dang_xu_ly'
WHERE TrangThai = 'cho_xac_nhan'
  AND TrangThaiThanhToan = 'da_thanh_toan'
  AND PhuongThucThanhToan IN ('vnpay', 'bank_transfer');

-- Bước 2: đơn COD còn "Chờ xác nhận"
UPDATE hoadon
SET TrangThai = 'dang_xu_ly'
WHERE TrangThai = 'cho_xac_nhan'
  AND PhuongThucThanhToan = 'cod';
