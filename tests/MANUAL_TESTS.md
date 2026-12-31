# Checklist thao tác tay: Gmail thật và VNPay sandbox

Các bước cần Gmail thật và VNPay sandbox được thực hiện thủ công; không chạy IPN tự ký hoặc mở giao dịch từ test tự động. Dùng checklist này để ghi nhận kết quả tích hợp thật.

Dùng DB QA kể cả khi mở qua ngrok. Chỉ dùng email QA và thông tin thẻ sandbox. Không nhập thẻ thật.

## 1. OTP qua Gmail thật (TC_20–TC_22)

| # | Thao tác | Kết quả mong đợi | Kết quả / bằng chứng |
|---|---|---|---|
| 1 | Thử username 2/33 ký tự, email trùng; sau đó thử username 3/32 ký tự và email QA mới | Giá trị không hợp lệ/email trùng bị từ chối; Gmail nhận OTP 6 số cho email mới | |
| 2 | Nhập OTP sai hoặc OTP đã quá 10 phút | Không tạo tài khoản | |
| 3 | Nhập OTP đúng trong hạn; gửi thêm request có `vaiTro: "admin"` | Tạo tài khoản quyền `khach_hang`, đăng nhập được; không thể tự nâng quyền | |

## 2. VNPay sandbox (TC_14, TC_46–TC_48)

Trước khi chạy: URL return/IPN trỏ đúng hostname ngrok hiện tại.

| # | Thao tác | Kết quả mong đợi | Kết quả / bằng chứng |
|---|---|---|---|
| 1 | Thêm sản phẩm còn tồn, checkout, chọn VNPay | Chuyển tới `sandbox.vnpayment.vn`, đúng số tiền | |
| 2 | Hoàn tất bằng thẻ sandbox | Trang kết quả thành công; đơn đã thanh toán; tồn kho trừ 1 lần | |
| 3 | Kiểm tra log ngrok | Có request IPN, server trả `RspCode` `00` | |
| 4 | Tạo đơn khác rồi hủy tại sandbox | Đơn không hiển thị là đã thanh toán | |
| 5 | Kiểm tra callback sai chữ ký, sai số tiền và gửi IPN lặp bằng luồng QA được phê duyệt | Callback bị từ chối/không xử lý trùng; không sửa DB thủ công | |

Không sửa trạng thái DB bằng tay để giao dịch có vẻ thành công.

## 3. Các ca bị tạm dừng tự động

- TC_26–TC_28: chưa có chức năng tạo phiếu nhập trên web; ghi nhận Blocked/Skipped, không tính là pass hay lỗi kiểm thử.
- TC_QA_01/TC_QA_02: không thuộc workbook hiện hành nên tạm không chạy.
- AI inference/benchmark: bỏ qua đến khi dịch vụ AI và fixture QA được cấu hình; test AI thật chỉ chạy với DB QA local.
- TC_46–TC_48: test tự động đang tắt theo yêu cầu; chỉ thực hiện thủ công trên sandbox đã xác nhận.

## Ghi nhận kết quả

Mỗi dòng ghi Pass/Fail/Blocked, người test, ngày, ảnh chụp. Che OTP, token và query thanh toán trong ảnh. Xóa tài khoản thử theo quy trình của nhóm.
