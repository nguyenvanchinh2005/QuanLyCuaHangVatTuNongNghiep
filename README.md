# Vườn Phố – Website cửa hàng vật tư nông nghiệp
 **thanh toán demo qua VNPay Sandbox**.
> Dự án phục vụ học tập/demo. Không dùng trực tiếp cho môi trường thật khi chưa rà soát bảo mật (xem mục [Lưu ý bảo mật](#9-lưu-ý-bảo-mật)).

---

## 1. Tính năng

**Khách hàng**
- Đặt hàng với 3 phương thức: **COD**, **chuyển khoản thủ công**, **VNPay**.
- Xem lịch sử đơn hàng, **thanh toán lại** đơn VNPay đang chờ thanh toán.

**Nhân viên / Quản trị viên**
- Quản lý đơn hàng: chuyển trạng thái, xác nhận chuyển khoản, xác nhận hoàn tiền.

**Thanh toán VNPay**
- Ký HMAC-SHA512, kiểm tra chữ ký và `vnp_TmnCode` ở cả Return và IPN.
- Xử lý IPN lặp, kiểm tra số tiền, khóa dòng bằng transaction (`FOR UPDATE`).
- Mỗi lần thanh toán có mã giao dịch riêng, các giao dịch treo cũ của cùng đơn được đóng khi tạo giao dịch mới.

---

## 2. Công nghệ

| Thành phần | Công nghệ |
| Thanh toán | VNPay Sandbox (API 2.1.0) |
| Chạy demo công khai | ngrok |

---

## 3. Cấu trúc dự án (tham khảo)

> Tên thư mục có thể khác đôi chút, hãy đối chiếu với dự án của bạn.

```
<thư-mục-gốc>/
├── .env                     # Cấu hình thật (KHÔNG commit)
├── .env.example             # Mẫu cấu hình (không chứa giá trị thật)
├── .gitignore
├── quanlycuahangvattunongnghiep02.sql   # File tạo database + dữ liệu mẫu
└── ...
    ├── public/index.php     # Điểm vào, tạo kết nối PDO dùng chung
    ├── routes/api.php       # Định tuyến các API
    ├── config/database.php  # Cấu hình kết nối database
    ├── controllers/         # OrderController, PaymentController, ...
    ├── models/              # OrderData, PaymentData, AuthData, ...
    ├── services/            # VnPayService
    ├── middlewares/Auth.php # Xác thực, phân quyền, CSRF
    └── (frontend) index.html, pages/admin.html, pages/nhan-vien.html, app.js
```

---

## 4. Yêu cầu hệ thống

- Tài khoản ngrok (miễn phí): https://ngrok.com
- Tài khoản VNPay Sandbox (miễn phí): https://sandbox.vnpayment.vn/devreg/
- Trình duyệt hiện đại (Chrome, Edge, Firefox).

---

## 5. Cài đặt

### 5.1. Cấu hình kết nối database

Mở `config/database.php` và điền thông tin MySQL của bạn (host, tên database, user, mật khẩu) theo đúng cách file này đang đọc cấu hình (hằng số, biến môi trường hoặc `.env`).

### 5.2. Tạo file `.env`

Sao chép từ file mẫu rồi điền giá trị thật:

cp .env.example .env


Nội dung `.env` cho phần VNPay và chuyển khoản:

# ---- VNPay Sandbox ----
VNPAY_TMN_CODE=MA_TMN_CUA_BAN
VNPAY_HASH_SECRET=CHUOI_BI_MAT_CUA_BAN
VNPAY_PAYMENT_URL=https://sandbox.vnpayment.vn/paymentv2/vpcpay.html

# Điền sau khi chạy ngrok (xem mục 6)
VNPAY_RETURN_URL=https://<ten-mien-ngrok>/api/payment/vnpay/return
VNPAY_IPN_URL=https://<ten-mien-ngrok>/api/payment/vnpay/ipn

# Trang web nhận kết quả sau khi thanh toán (tương đối so với tên miền hiện tại)
VNPAY_FRONTEND_URL=/

# ---- Chuyển khoản thủ công (không bắt buộc) ----
# Điền đủ cả 3 biến thì phương thức "Chuyển khoản thủ công" mới hiện ra
BANK_TRANSFER_BANK=Vietcombank
BANK_TRANSFER_ACCOUNT=0123456789
BANK_TRANSFER_HOLDER=NGUYEN VAN A

Lưu ý:
- `.env` phải nằm ở **thư mục gốc dự án** và đã được thêm vào `.gitignore`.
- `.env.example` chỉ để giá trị rỗng/mẫu, **không** ghi khóa bí mật thật vào đó.
- Code đọc `.env` ở mỗi request nên sửa xong **không cần khởi động lại** PHP.

### 5.4. Lấy thông tin VNPay Sandbox

1. Đăng ký tại https://sandbox.vnpayment.vn/devreg/
2. VNPay gửi email chứa **Terminal ID (`vnp_TmnCode`)** và **Secret Key (`vnp_HashSecret`)**, cùng đường dẫn trang quản trị Merchant.
3. Điền hai giá trị này vào `VNPAY_TMN_CODE` và `VNPAY_HASH_SECRET` trong `.env`.

---

## 6. Chạy dự án với ngrok

VNPay cần gọi được vào máy bạn (IPN gọi server-to-server) và đưa trình duyệt quay về website, nên cần một địa chỉ công khai. ngrok tạo địa chỉ này từ máy local.

### 6.1. Cài ngrok

- **Windows**: tải từ https://ngrok.com/download, giải nén, hoặc `choco install ngrok` / `winget install ngrok`.
- **macOS**: `brew install ngrok`
- **Linux**: làm theo hướng dẫn tại https://ngrok.com/download

Đăng nhập ngrok, lấy authtoken tại https://dashboard.ngrok.com/get-started/your-authtoken, rồi chạy (chỉ làm một lần):

ngrok config add-authtoken <AUTHTOKEN_CUA_BAN>

### 6.2. Chạy web server PHP

Ở thư mục chứa `public/index.php` (thay đường dẫn cho đúng dự án):

php -S localhost:8000 -t public

Mở http://localhost:8000 để chắc chắn web chạy được. Log lỗi PHP (và các dòng `VNPay IPN:`, `VNPay return:`) sẽ hiện ngay trong cửa sổ terminal này.

> Nếu bạn chạy bằng XAMPP/Laragon, hãy trỏ ngrok vào đúng cổng của Apache, ví dụ `ngrok http 80`.

### 6.3. Chạy ngrok 

ngrok http 8000

ngrok in ra địa chỉ dạng:

Forwarding   https://abcd-1234.ngrok-free.app -> http://localhost:8000

Giá trị `https://abcd-1234.ngrok-free.app` là **tên miền công khai** của bạn.

### 6.4. Cập nhật `.env` theo địa chỉ ngrok

VNPAY_RETURN_URL=https://abcd-1234.ngrok-free.app/api/payment/vnpay/return
VNPAY_IPN_URL=https://abcd-1234.ngrok-free.app/api/payment/vnpay/ipn

### 6.5. Khai báo IPN URL trên cổng Merchant của VNPay

IPN URL **không** gửi kèm khi tạo thanh toán, mà phải cấu hình trong trang quản trị:

1. Đăng nhập trang Merchant Sandbox (đường dẫn trong email VNPay gửi).
2. Vào phần **Cấu hình / Thông tin tích hợp** của terminal, tìm ô **IPN URL**.
3. Điền: `https://abcd-1234.ngrok-free.app/api/payment/vnpay/ipn` rồi lưu.

### 6.6. Truy cập website bằng địa chỉ ngrok

**Luôn mở website bằng `https://abcd-1234.ngrok-free.app`, không dùng `localhost:8000` khi test VNPay.**

Lý do: sau khi thanh toán, VNPay đưa trình duyệt về địa chỉ ngrok. Nếu bạn đăng nhập ở `localhost`, cookie phiên nằm ở `localhost` và bạn sẽ bị đăng xuất khi quay về.

Lần đầu mở, bản ngrok miễn phí có thể hiện trang cảnh báo, bấm **Visit Site** để tiếp tục.

### 6.7. Khi khởi động lại ngrok

Với gói miễn phí, **địa chỉ ngrok đổi mỗi lần chạy lại** (trừ khi bạn dùng domain tĩnh). Mỗi lần đổi, phải làm lại:

1. Sửa `VNPAY_RETURN_URL` và `VNPAY_IPN_URL` trong `.env`.
2. Cập nhật lại IPN URL trên trang Merchant VNPay.

## 7. Hướng dẫn sử dụng

### 7.1. Tài khoản mẫu

| Vai trò | Tên đăng nhập | Mật khẩu |
|---|---|---|
| Quản trị viên | `admin` | `123456` |
| Nhân viên | `nhanvien` | `123456` |
| Khách hàng | `Khach1` | `123456` |

Chỉ tài khoản **khách hàng** mới đặt hàng được. Hãy đổi mật khẩu mẫu trước khi triển khai thật.

### 7.2. Quy trình đặt hàng và thanh toán VNPay

1. Mở website qua địa chỉ ngrok, đăng nhập bằng `Khach1`.
2. Thêm sản phẩm vào giỏ (**tổng đơn từ 5.000đ trở lên** khi dùng VNPay).
3. Vào giỏ hàng, điền thông tin nhận hàng, chọn **Thanh toán trực tuyến qua VNPay**, bấm **Đặt hàng**.
4. Trình duyệt chuyển sang trang thanh toán VNPay Sandbox.
5. Thanh toán bằng thẻ test (mục 7.3).
6. Sau khi xong, trình duyệt quay về website, trang **Đơn hàng của tôi** hiện thông báo kết quả.

Kết quả hiển thị:

| Trạng thái | Ý nghĩa |
|---|---|
| `success` | Thanh toán thành công, đơn chuyển "Đã thanh toán" |
| `cancelled` | Khách bấm hủy trên trang VNPay (mã `24`) |
| `failed` | Giao dịch thất bại |
| `pending` | Chưa có kết quả cuối cùng, kiểm tra lại sau |
| `invalid` | Chữ ký không hợp lệ hoặc dữ liệu sai |

Đơn VNPay chưa thanh toán sẽ có nút **Thanh toán lại qua VNPay** trong trang Đơn hàng của tôi.

### 7.3. Thẻ test VNPay Sandbox

| Trường | Giá trị |
|---|---|
| Ngân hàng | NCB |
| Số thẻ | `9704198526191432198` |
| Tên chủ thẻ | `NGUYEN VAN A` |
| Ngày phát hành | `07/15` |
| Mã OTP | `123456` |

### 7.4. 

1. Thanh toán thành công, đơn chuyển "Đã thanh toán".
2. F5 sau khi quay về: thông báo biến mất, trạng thái đơn vẫn đúng.
3. Bấm Hủy trên trang VNPay: nhận `cancelled`, đơn còn "Chờ thanh toán", có nút "Thanh toán lại".
4. Bấm "Thanh toán lại": sang VNPay với mã giao dịch mới.
5. Sửa tay một tham số trên URL return: nhận `invalid`.
6. Đơn dưới 5.000đ chọn VNPay: bị từ chối khi đặt hàng.

### 7.5. Quản trị

- Đăng nhập `admin` hoặc `nhanvien` để vào trang quản trị: quản lý sản phẩm, đơn hàng, tài khoản, nhật ký.
- Đơn VNPay **không** thể được nhân viên xác nhận đã thanh toán thủ công, chỉ cổng VNPay (IPN/Return) mới xác nhận.
- Hủy hoặc hoàn hàng sẽ cộng lại tồn kho. Khi hủy, các giao dịch VNPay đang treo của đơn được đóng lại.

## 8. Danh sách API chính

| Phương thức | Đường dẫn | Mô tả | Quyền |
|---|---|---|---|
| GET | `/api/auth/session` | Lấy phiên và token CSRF | Công khai |
| POST | `/api/auth/login`, `/register`, `/logout`, `/send-otp`, `/reset-password`, `/change-password` | Xác thực | Công khai / đăng nhập |
| GET | `/api/san-pham`, `/api/san-pham/{ma}` | Sản phẩm | Công khai |
| POST/PUT/DELETE | `/api/san-pham...` | Quản lý sản phẩm | Nhân viên / admin |
| GET | `/api/don-hang/phuong-thuc` | Danh sách phương thức thanh toán | Công khai |
| GET/POST | `/api/don-hang` | Danh sách / tạo đơn | Đăng nhập |
| GET | `/api/don-hang/{ma}` | Chi tiết đơn | Đăng nhập |
| PATCH | `/api/don-hang/{ma}` | Cập nhật trạng thái đơn | Nhân viên / admin |
| POST | `/api/payment/vnpay/create` | Tạo URL thanh toán VNPay | Đăng nhập + CSRF |
| GET | `/api/payment/vnpay/ipn` | VNPay gọi xác nhận kết quả | Công khai + xác minh chữ ký |
| GET | `/api/payment/vnpay/return` | Trình duyệt quay về sau thanh toán | Công khai + xác minh chữ ký |
| GET | `/api/quan-tri`, `/api/nhat-ky` | Dữ liệu quản trị, nhật ký | Có quyền tương ứng |

Các yêu cầu ghi dữ liệu (POST/PUT/PATCH/DELETE) cần header `X-CSRF-Token` lấy từ `/api/auth/session`.

### Luồng thanh toán VNPay

```
Khách bấm "Đặt hàng"
  → POST /api/don-hang                  (tạo đơn, trừ tồn kho)
  → POST /api/payment/vnpay/create      (tạo giao dịch + URL đã ký)
  → chuyển sang trang VNPay
  → khách thanh toán
  → VNPay gọi  GET /api/payment/vnpay/ipn      (server → server, cập nhật DB)
  → trình duyệt về GET /api/payment/vnpay/return (xác thực, cập nhật dự phòng)
  → chuyển về website kèm ?payment_status=...&maHD=...
```

---

## 9. Lưu ý bảo mật

- **Không commit `.env`**. Nếu khóa `VNPAY_HASH_SECRET` từng bị lộ lên Git, hãy xin cấp lại khóa mới.
- Mật khẩu tài khoản mẫu là `123456`. Hãy đảm bảo mật khẩu được băm (`password_hash`) và đổi mật khẩu mẫu trước khi triển khai.
- Xóa dữ liệu cá nhân thật (ví dụ email trong bảng `xacnhan_email`) khỏi file SQL trước khi chia sẻ.
- Chỉ dùng VNPay **Sandbox** cho demo. Khi chạy thật phải đổi sang thông tin production, bật HTTPS cố định và kiểm tra lại toàn bộ luồng.
- ngrok công khai máy của bạn ra Internet: tắt ngrok khi không dùng.

---

## 10. Xử lý sự cố

| Triệu chứng | Nguyên nhân thường gặp | Cách xử lý |
|---|---|---|
| Thông báo "VNPay chưa được cấu hình" | Thiếu biến trong `.env` hoặc URL không hợp lệ | Kiểm tra đủ 4 biến `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, `VNPAY_RETURN_URL`, `VNPAY_IPN_URL`; URL phải bắt đầu bằng `https://` |
| Trang VNPay báo "Sai chữ ký" khi mở thanh toán | `VNPAY_HASH_SECRET` hoặc `VNPAY_TMN_CODE` sai | Copy lại từ email VNPay, không có khoảng trắng thừa |
| Quay về web luôn báo `invalid` | `TmnCode` không khớp hoặc chữ ký lệch | Xem log `VNPay return: ...` / `VNPay IPN: ...` trong terminal PHP. Nếu chỉ lỗi ở giao dịch hủy/thất bại, xem ghi chú bên dưới |
| Thanh toán xong nhưng đơn vẫn "Chờ thanh toán" | IPN không tới được máy bạn | Kiểm tra ngrok còn chạy, IPN URL đã cập nhật trên Merchant, không thấy log `VNPay IPN:` thì IPN chưa tới. Luồng Return vẫn cập nhật dự phòng |
| Bị đăng xuất sau khi quay về từ VNPay | Đăng nhập ở `localhost` nhưng quay về địa chỉ ngrok | Mở và đăng nhập trực tiếp bằng địa chỉ ngrok |
| Địa chỉ ngrok đổi, thanh toán lỗi | URL ngrok cũ còn trong `.env` hoặc Merchant | Cập nhật lại như mục 6.7 |
| Đặt hàng VNPay bị từ chối với đơn nhỏ | VNPay yêu cầu tối thiểu 5.000đ | Thêm sản phẩm hoặc chọn COD |
| Tồn kho bị trừ nhưng khách bỏ thanh toán | Đơn vẫn giữ hàng cho đến khi bị hủy | Nhân viên/admin hủy đơn để hoàn kho |

**Ghi chú về chữ ký giao dịch hủy/thất bại:** nếu giao dịch thành công hợp lệ nhưng giao dịch hủy báo `invalid`, hãy thêm tham số `$boQuaRong` cho hàm `taoChuKy` trong `VnPayService` và gọi `taoChuKy($thamSo, false)` khi xác minh chữ ký (không bỏ qua tham số rỗng).

Truy vấn hữu ích để xem giao dịch:

```sql
SELECT MaGiaoDich, MaHD, MaGiaoDichVNPay, SoTien, TrangThai, MaPhanHoi, NgayTao
FROM thanhtoan ORDER BY MaGiaoDich DESC;
```

---

## 11. Giới hạn đã biết của bản demo

- Tồn kho bị trừ ngay khi tạo đơn, chưa có tác vụ tự hủy đơn VNPay quá hạn.
- Đặt trạng thái "đã hoàn tiền" chỉ cập nhật cơ sở dữ liệu, **chưa gọi API hoàn tiền thật** của VNPay.
- Thanh toán trùng (khách trả hai lần cho một đơn) mới chỉ được ghi log để hoàn tiền thủ công.
- Chẩn đoán bệnh cây bằng AI chưa được kết nối (chỉ là nội dung tham khảo).

---

## 12. Tài liệu tham khảo

- VNPay Sandbox: https://sandbox.vnpayment.vn
- Tài liệu tích hợp VNPay: https://sandbox.vnpayment.vn/apis/
- ngrok: https://ngrok.com/docs
