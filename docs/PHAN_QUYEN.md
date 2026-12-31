# Phân quyền giỏ hàng & thanh toán – Vườn Phố

## 1. Dự án đã có phân quyền tài khoản chưa?

**Đã có** (mô hình RBAC – phân quyền theo vai trò), nằm ở `server/src/middlewares/Auth.php`:

- 3 vai trò: `khach_hang`, `nhan_vien`, `admin` (cột `taikhoan.VaiTro`).
- Ma trận quyền `QUYEN_THEO_VAI_TRO`: vai trò → danh sách quyền (ví dụ `san_pham.them`).
- Hàm kiểm tra ở máy chủ: `yeuCauDangNhap()` (401), `yeuCauQuyen()` (403), `coQuyen()`.
- Bảo mật phiên: cookie httponly + SameSite, CSRF token, `session_regenerate_id` khi đăng nhập,
  `dongBoPhien()` đọc lại vai trò từ CSDL mỗi request, tài khoản bị khóa thì hủy phiên.
- Người dùng tự đăng ký chỉ ra tài khoản `khach_hang`; nhân viên/admin tạo qua CLI hoặc admin.

**Nhưng** quyền mới phủ *sản phẩm, hồ sơ, tài khoản, nhật ký*. Giỏ hàng, đơn hàng, thanh toán
chưa nằm trong ma trận: route dùng `yeuCauDangNhap()` / `yeuCauVaiTro()` rời rạc, controller tự so
`vaiTro === 'khach_hang'`. Phần đã làm là đưa chúng vào cùng một ma trận.

## 2. Quyền mới thêm

| Quyền | Ý nghĩa | Khách hàng | Nhân viên | Admin |
|---|---|:-:|:-:|:-:|
| `gio_hang.dung` | Dùng giỏ hàng mua sắm | ✔ | | |
| `don_hang.tao` | Đặt hàng (checkout) | ✔ | | |
| `don_hang.xem_cua_minh` | Xem đơn của chính mình | ✔ | | |
| `don_hang.xem_tat_ca` | Xem mọi đơn hàng | | ✔ | ✔ |
| `don_hang.cap_nhat` | Đẩy đơn qua các bước giao hàng, hủy, hoàn hàng (việc *xác nhận đơn* đã tự động) | | | ✔ |
| `thanh_toan.tao` | Tạo giao dịch thanh toán VNPay | ✔ | | |
| `thanh_toan.xac_nhan` | Xác nhận đã nhận tiền chuyển khoản (đơn tự được xác nhận theo) | | | ✔ |
| `thanh_toan.hoan_tien` | Xác nhận đã hoàn tiền | | | ✔ |

Muốn đổi quyền chỉ cần sửa ma trận trong `Auth.php`.

## 3. Phân quyền ở từng route (`server/src/routes/api.php`)

| Route | Trước | Sau |
|---|---|---|
| `GET /api/don-hang/phuong-thuc` | công khai | công khai, **thông tin ngân hàng chỉ gửi cho người có `don_hang.tao`** |
| `GET /api/don-hang` | đăng nhập | `don_hang.xem_cua_minh` **hoặc** `don_hang.xem_tat_ca` |
| `GET /api/don-hang/{mã}` | đăng nhập | như trên (khách chỉ thấy đơn của mình) |
| `POST /api/don-hang` | đăng nhập + CSRF | `don_hang.tao` + CSRF |
| `PATCH /api/don-hang/{mã}` | vai trò nhân viên/admin + CSRF | 2 lớp: có ít nhất 1 quyền xử lý đơn + CSRF, rồi đúng quyền của từng thao tác |
| `POST /api/payment/vnpay/create` | đăng nhập + CSRF | `thanh_toan.tao` + CSRF (+ `PaymentData` ép đơn phải của chính khách) |
| `GET /api/payment/vnpay/ipn`, `/return` | công khai | **giữ nguyên**: VNPay gọi vào, bảo vệ bằng chữ ký HMAC-SHA512 |
| `GET /api/quan-tri` | `quan_tri.xem` | thêm: danh sách đơn chỉ trả khi có `don_hang.xem_tat_ca` |

Cách `PATCH` xác định quyền cần có (`OrderController::quyenCanChoCapNhat`):

- có `trangThai` → cần `don_hang.cap_nhat`
- `trangThaiThanhToan = da_thanh_toan` → cần `thanh_toan.xac_nhan`
- `trangThaiThanhToan = da_hoan_tien` → cần `thanh_toan.hoan_tien`

## 4. Thay đổi ở từng file

- `Auth.php`: thêm 8 quyền, thêm `yeuCauMotTrongCacQuyen()`.
- `api.php` (bản có route gợi ý của thành viên): gắn quyền vào các route đơn hàng/thanh toán, dựng `OrderController` kèm `ActivityLog`.
- `OrderController.php`: lọc đơn theo **quyền** (`don_hang.xem_tat_ca`) thay vì so tên vai trò; mặc định
  là phạm vi hẹp nhất (chỉ đơn của mình) nên nếu quên kiểm tra ở route cũng không lộ đơn người khác;
  ghi nhật ký `don_hang.tao`, `don_hang.cap_nhat`, `thanh_toan.xac_nhan`, `thanh_toan.hoan_tien`.
- `AdminController.php`: chỉ trả danh sách đơn khi có quyền xem tất cả.
- `app.js` (giao diện): nút giỏ hàng/thêm vào giỏ/đặt hàng/lịch sử đơn/nút xử lý đơn bật tắt theo
  `taiKhoan.quyen` do máy chủ trả về; bảng đơn quản trị hiển thị từng nút theo đúng quyền của nút đó;
  không gộp giỏ khách vào tài khoản nhân viên/admin.

## 4b. Tính năng gợi ý sản phẩm (thành viên mới thêm) – liên quan thế nào?

- `GET /api/goi-y` và `POST /api/tuong-tac` **cố ý để công khai**: khách chưa đăng nhập vẫn được gợi ý
  nhờ cookie `ma_khach`; người đã đăng nhập dùng `MaKH` lấy từ phiên (không nhận từ request).
  Hai route này chỉ đọc/ghi lịch sử xem của chính người gọi, không đụng tới giỏ hàng hay thanh toán,
  nên không đưa vào ma trận quyền.
- Đã sửa: `LichSuTuongTac.php` và `LichSuTuongTacController.php` có dòng trống trước `<?php`.
  Dòng trống này bị in ra trước JSON và có thể làm `setcookie('ma_khach', ...)` báo "headers already sent",
  khiến mỗi lần xem sản phẩm khách bị coi là một người mới.
- Đề xuất cho nhóm (chưa áp dụng vì ngoài phạm vi): thêm kiểm tra CSRF và kiểm tra `MaSP`
  (tồn tại, đúng định dạng) cho `/api/tuong-tac`, kiểm tra định dạng cookie `ma_khach` (độ dài ≤ 36).

## 4c. Tự động xác nhận đơn hàng (không cần admin bấm từng đơn)

Đơn tự chuyển từ "Chờ xác nhận" sang **"Đã xác nhận"** (mã `dang_xu_ly`) ngay khi thanh toán được kiểm tra:

| Phương thức | Khi nào đơn tự được xác nhận | Ai/cái gì kiểm tra thanh toán |
|---|---|---|
| COD | Ngay khi khách đặt hàng | Không có tiền trả trước |
| VNPay | Khi VNPay báo thành công (IPN hoặc return) | Cổng VNPay: đúng chữ ký, đúng số tiền, mã phản hồi `00` |
| Chuyển khoản | Khi admin bấm "Xác nhận đã nhận tiền" | Admin kiểm tra tiền về tài khoản |

- Đơn VNPay/chuyển khoản **chưa thanh toán** không thể đẩy sang xử lý/giao/hoàn thành, kể cả admin; chỉ hủy được.
- Admin và nhân viên đều **xem** được trạng thái mọi đơn (`don_hang.xem_tat_ca`); khách xem đơn của mình.
- Các bước sau xác nhận (đang giao → hoàn thành, hủy, hoàn hàng, hoàn tiền) vẫn do admin (`don_hang.cap_nhat`, `thanh_toan.hoan_tien`).
- Công tắc COD: hằng số `TU_XAC_NHAN_COD` trong `OrderData.php` (đặt `false` để đơn COD cũng chờ xử lý tay).
- Dữ liệu cũ còn kẹt "Chờ xác nhận": chạy `server/database/auto_xac_nhan_don_hang.sql` một lần (sao lưu trước).

Code ở: `OrderData::taoDonHang` (COD), `PaymentData::xuLyIpn` (VNPay), `OrderData::capNhatDonHang` (chuyển khoản).

## 5. Nguyên tắc cần nhớ khi trình bày

1. **Máy chủ mới là nơi chặn thật.** Giao diện chỉ ẩn/hiện nút cho gọn; ai gọi API trực tiếp vẫn bị route chặn.
2. **Giỏ hàng lưu ở trình duyệt (localStorage)**, máy chủ không thấy giỏ. Vì vậy điểm bắt buộc phải kiểm quyền
   là lúc **tạo đơn** (`POST /api/don-hang`), nơi giá và tồn kho cũng được kiểm tra lại.
3. **Nhiều lớp phòng thủ:** route (quyền) → controller (phạm vi dữ liệu) → model (`OrderData` vẫn kiểm
   vai trò khách hàng khi tạo đơn; `PaymentData` ép đơn thuộc tài khoản đang đăng nhập → chống IDOR).
4. **Nguyên tắc quyền tối thiểu:** nhân viên chỉ xem đơn; việc đổi trạng thái và động chạm tiền do admin làm.
5. **Có dấu vết:** mọi thao tác trên đơn/thanh toán ghi vào `nhatky_hoatdong`, admin xem ở tab nhật ký.

## 6. Kiểm thử gợi ý

| Tài khoản | Thao tác | Kết quả mong đợi |
|---|---|---|
| Chưa đăng nhập | `POST /api/don-hang` | 401 |
| Khách A | `GET /api/don-hang/{mã đơn của B}` | 404 |
| Khách | `PATCH /api/don-hang/{mã}` | 403 |
| Nhân viên | `POST /api/don-hang` | 403 |
| Nhân viên | `PATCH /api/don-hang/{mã}` | 403 |
| Nhân viên | `GET /api/don-hang` | 200, thấy mọi đơn |
| Admin | `PATCH` đổi trạng thái / xác nhận tiền / hoàn tiền | 200, có dòng trong nhật ký |
| Nhân viên | bấm "thêm vào giỏ" trên trang cửa hàng | thông báo từ chối, nút giỏ hàng bị ẩn |
| Chưa đăng nhập | `GET /api/don-hang/phuong-thuc` | 200, không có số tài khoản ngân hàng |
| Khách | Đặt đơn COD | Đơn hiện ngay "Đã xác nhận" |
| Khách | Thanh toán VNPay thành công | Thanh toán "Đã thanh toán" và đơn tự "Đã xác nhận" |
| Khách | Hủy trên trang VNPay | Đơn vẫn "Chờ xác nhận" + "Chờ thanh toán", có nút "Thanh toán lại" |
| Admin | Đơn chuyển khoản: bấm "Xác nhận đã nhận tiền" | Đơn tự "Đã xác nhận" |
| Admin | Đơn VNPay chưa trả tiền: ô chọn trạng thái | Chỉ còn "Đã hủy" (API trả 409 nếu cố đẩy sang xử lý) |
| Nhân viên | Mở trang quản lý đơn | Xem được trạng thái mọi đơn, không có cột "Thao tác" |
