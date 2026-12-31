# Cảnh báo và khóa tài khoản khi khách không nhận hàng

## Cài đặt

Dùng bản sao dữ liệu MySQL. Kiểm tra các biến DB trong môi trường và tệp `.env` đặt cùng cấp với `composer.json`. Chạy từ thư mục gốc. Lệnh đầu chỉ in tên CSDL đang kết nối. Kiểm tra đúng tên trước khi tiếp tục.

```powershell
php server/scripts/migrate-vi-pham.php --check
```

Sao lưu CSDL. Dự án cần có bảng taikhoan và hoadon. Nếu bản cũ thiếu hoadon.NgayTao, chạy `php server/scripts/order-auto-confirm-migration.php` của nhóm. Lệnh này tạo mốc tự xác nhận cho cả đơn cũ đang chờ.

```powershell
php server/scripts/migrate-vi-pham.php
```

Script chỉ thêm cột còn thiếu. Bảng taikhoan dùng LyDoKhoa, KhoaLuc, SoLanKhongNhan, MaLanKhoa và TrangThaiThuKhoa. Bảng hoadon lưu LyDoGiaoThatBai. Triển khai thay đổi CSDL trước khi mở phiên bản mới cho người dùng. Dữ liệu cũ chưa phân biệt nguyên nhân nên không tự tính vi phạm.

## Quy tắc

- Chỉ admin có quyền cập nhật đơn. Khi chuyển từ `dang_giao` sang `giao_that_bai`, PATCH /api/don-hang/{maHD} cần trường `lyDoGiaoThatBai` là `khach_khong_nhan` hoặc `khac`. Chỉ lựa chọn đầu cộng một lần. Khách tự hủy không tính. Hoàn hàng giữ bộ đếm.
- Hóa đơn và tài khoản được cập nhật cùng giao dịch. Không tính lặp khi lưu cùng trạng thái. Cần đúng một tài khoản khách liên kết với MaKH để ghi nhận vi phạm.
- Lần 1–2 vẫn đăng nhập bình thường. Lần 3–4, mỗi lần đăng nhập đúng sẽ thấy cấp cảnh cáo tương ứng. Lần 5 khóa ngay. Phiên cũ bị hủy ở yêu cầu API kế tiếp. Chỉ trả lý do khóa sau khi kiểm tra đúng mật khẩu.
- Admin khóa thủ công cũng gửi email. Lý do nhập sẽ hiển thị cho chủ tài khoản. Khi mở khóa, bộ đếm về 0 và hủy thư đang chờ của lần khóa đó. Lịch sử lý do giao thất bại trên từng hóa đơn vẫn còn.

## Email

Dùng PHPMailer và cấu hình Gmail SMTP sẵn có của OTP. Đặt MAIL_HOST, MAIL_PORT, MAIL_USERNAME, MAIL_PASSWORD, MAIL_FROM_ADDRESS và MAIL_FROM_NAME trong `.env` riêng. Không commit mật khẩu. Dùng `LOCK_MAIL_ENABLED=0` khi thử mà chưa cần thư thật. Đặt `LOCK_MAIL_ENABLED=1` để gửi sau khi lưu khóa thành công. Biến này chỉ áp dụng cho email thông báo khóa, không tắt OTP.

Lỗi SMTP giữ nguyên kết quả khóa. Đăng nhập không gửi thêm thư. Với trạng thái `cho_gui`, `loi` hoặc `thieu_email`, sau khi kiểm tra hộp thư, địa chỉ người nhận và cấu hình, thay MA_TAI_KHOAN bằng MaTK của tài khoản đang khóa rồi chạy một lần.

```powershell
php server/scripts/gui-lai-thu-khoa.php MA_TAI_KHOAN
```

Không có tác vụ tự động gửi lại. Trạng thái `da_gui` cho biết SMTP đã nhận thư. Nếu tiến trình dừng ở `dang_gui` hoặc kết quả chưa rõ, kiểm tra nhật ký gửi thư trước khi xử lý để tránh trùng.

## Kiểm thử

`php tests/vi-pham-nhan-hang.php` dùng PDO SQLite trong bộ nhớ và giả lập PHPMailer. Có một tình huống chủ động gây lỗi SMTP, cần xem kết quả cuối. Kiểm thử này không kiểm tra khóa dòng của MySQL hay chuyển phát email thật.

Trên MySQL thử 5 đơn COD của một khách thử, thêm một đơn với nguyên nhân khác và một trường hợp hoàn kho. Kiểm tra 2 quản trị viên cùng cập nhật một hóa đơn chỉ tạo một lần vi phạm. Thử khóa bằng tay và mở lại. Dùng hộp thư thử do nhóm kiểm soát để xác nhận thư thực tế.
