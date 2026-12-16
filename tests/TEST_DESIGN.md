# Ma trận kiểm thử Playwright cho 58 test case

Tài liệu này đối chiếu sheet `03_Test_Cases` với các spec hiện có và nêu rõ phạm vi chưa được xác minh. Có tên TC trong test không đồng nghĩa đã Pass. UI mock chỉ xác minh giao diện; integration chỉ chạy trên DB QA local. Đăng ký/OTP dùng Mailpit, VNPay dùng IPN giả lập; Gmail thật và giao dịch sandbox là smoke thủ công. Hướng dẫn chạy ở [README.md](README.md).

## Cấu trúc để giữ suite tách biệt

Các spec được chia theo nhóm sau để tách biệt UI mock, API an toàn, integration ghi DB và dịch vụ ngoài:

```text
tests/
  helpers.js                      # fixture/mocks UI hiện có
  vuon-pho.spec.js                # UI cửa hàng, giỏ, checkout mock hiện có
  api-authorization.spec.js       # API an toàn, không ghi dữ liệu
  ui/                             # test trình duyệt dùng mocks
    store.spec.js                 # TC_01–TC_06
    cart.spec.js                  # TC_07–TC_11
    checkout-validation.spec.js   # TC_13 và phần giao diện TC_14
    navigation.spec.js            # phần giao diện TC_25
    responsive.spec.js            # phần giao diện TC_45
  api/                            # test API không ghi hoặc xác minh từ chối
    security.spec.js              # TC_30, TC_43, TC_44
  integration/                    # mọi test có thể ghi DB; chỉ chạy DB QA
    orders.spec.js                # TC_12–TC_19
    auth-rbac.spec.js             # TC_23–TC_25
    auth-otp.spec.js              # TC_20–TC_22 (Mailpit)
    payment.spec.js               # TC_46–TC_48 (IPN giả lập)
    warehouse.spec.js             # TC_26–TC_29, TC_54
    admin.spec.js                 # TC_30–TC_36
  external/ai.spec.js             # TC_37–TC_42; cần AI QA và ảnh fixture
  MANUAL_TESTS.md                 # smoke Gmail và VNPay sandbox
```

TC 32/33/35/55 hiện chỉ probe API đọc; TC 26–29/54 dùng endpoint kho dự kiến. Các case này được giữ trong suite để report chỉ ra endpoint/hợp đồng chưa khớp, không được xem là test nghiệp vụ đã hoàn chỉnh.

## Nhóm chạy và điều kiện bật

| Nhóm | Mặc định | Bật khi | Tác động |
|---|---|---|---|
| UI mock (`vuon-pho.spec.js`, `ui/`) | Chạy | Không cần DB; API được mock | Không ghi DB; không tạo tài khoản/đơn thật |
| API an toàn (`api-authorization.spec.js`, `api/`) | Chạy | App local hoặc ngrok sẵn sàng | Chỉ đọc hoặc gọi request bị từ chối trước thao tác ghi |
| Integration (`integration/`) | Bỏ qua khi chưa cấu hình | `QA_ALLOW_DB_MUTATION=1`, DB_NAME kết thúc `_qa`, có user QA | Có ghi dữ liệu namespace QA; dọn theo ID do test tạo |
| AI (`external/ai.spec.js`) | Bỏ qua khi chưa cấu hình | AI service + fixtures sẵn sàng, `QA_ENABLE_AI=1` | Gửi ảnh fixture QA đến AI; không dùng ảnh người thật |
| Manual (`MANUAL_TESTS.md`) | Không thuộc Playwright | Smoke Gmail thật hoặc VNPay sandbox | Người test thao tác và xác minh kết quả trên sandbox |

Các bài test tích hợp không được chỉ dựa vào mock. Nếu biến môi trường hoặc dữ liệu tiền đề thiếu, report phải ghi `Skipped/Blocked` kèm lý do. Nếu endpoint tính năng không tồn tại, test phải được thêm nhưng báo lỗi/blocker có chỉ dẫn; không giả lập một endpoint thành công.

## Cách đọc cột "Chế độ / phụ thuộc"

Cú pháp: `CHẾ ĐỘ · ƯU TIÊN · TRẠNG THÁI: phụ thuộc`. Chế độ ở cột này được ưu tiên hơn mô tả mock/thật ở cột thiết kế.

| Chế độ | Ý nghĩa |
|---|---|
| MOCK | API giả; chỉ kết luận về giao diện |
| THẬT-API | Gọi server thật, kiểm phản hồi |
| THẬT-DB | UI/API → DB QA, đọc DB để xác nhận |
| THẬT-MAIL | Server thật, email vào Mailpit |
| THẬT-IPN | Server thật, IPN do test tự ký |
| THẬT-AI | Model thật với bộ ảnh cố định |
| TAY | Thao tác thủ công |

- **P1:** tiền, tồn kho, quyền, bảo mật. **P2:** nghiệp vụ chính còn lại. **P3:** hiển thị, phụ trợ.
- **Sẵn sàng:** bắt đầu viết/chạy được sau khi dựng môi trường (không có nghĩa là đã Pass). **Cần xác nhận:** phải đối chiếu mã nguồn trước. **Blocked:** thiếu chức năng, endpoint hoặc model.

Thứ tự chạy: P1 Sẵn sàng → P1 Cần xác nhận → P2 → P3. Case Blocked ghi rõ lý do, không tính Pass.

| TC | Suite dự kiến | Thiết kế tự động hóa | Chế độ / phụ thuộc |
|---|---|---|---|
| 01 | `ui/store.spec.js` | HTTP tải được app; trang 1 đúng 8, trang 2 phần còn lại; mở `file://` xác nhận API không hoạt động | MOCK + 1 smoke DB · P3 · Sẵn sàng: 9 SP mẫu |
| 02 | `ui/store.spec.js` | Tìm `NPK`, kiểm tra kết quả; ghi nhận thời gian lọc trong trình duyệt | MOCK · P3 · Sẵn sàng: fixture sản phẩm |
| 03 | `ui/store.spec.js` | Từ khóa không tồn tại; empty state, nút reset và ẩn pagination | MOCK · P3 · Sẵn sàng: fixture sản phẩm |
| 04 | `ui/store.spec.js` | Lần lượt lọc các danh mục; xác minh mọi card thuộc danh mục được chọn | MOCK · P3 · Sẵn sàng: fixture sản phẩm |
| 05 | `ui/store.spec.js` | Kết hợp danh mục/giá/tồn kho/sort; chuyển trang 2; reset; so thứ tự theo giá số | MOCK · P3 · Sẵn sàng: fixture sản phẩm |
| 06 | `ui/store.spec.js` | Mở chi tiết; kiểm tra dữ liệu, ảnh fallback khi ảnh hỏng, liên kết bài hướng dẫn | MOCK · P3 · Sẵn sàng: ảnh lỗi, bài viết mẫu |
| 07 | `ui/cart.spec.js` | Thêm 2 SKU, tăng giảm số lượng; kiểm tra badge, từng dòng, tổng 235.000đ | MOCK · P2 · Sẵn sàng: fixture giỏ hàng |
| 08 | `ui/cart.spec.js` | Giảm 1 về 0 phải xóa; nhập `-2`/`abc` phải từ chối và giữ lượng hợp lệ | MOCK · P2 · Sẵn sàng: fixture giỏ hàng |
| 09 | `ui/cart.spec.js` | Hết hàng disabled; SKU tồn 3 không tăng quá 3 khi bấm `+` nhiều lần | MOCK · P2 · Sẵn sàng: fixture giỏ hàng |
| 10 | `ui/cart.spec.js` | Xóa lần lượt và xóa toàn bộ; key localStorage, tổng 0, trạng thái rỗng, nút submit | MOCK · P2 · Sẵn sàng: fixture giỏ hàng |
| 11 | `ui/cart.spec.js` | Tạo giỏ khách, reload/context mới; khôi phục đúng SKU và số lượng | MOCK · P2 · Sẵn sàng: fixture giỏ hàng |
| 12 | `integration/orders.spec.js` | Giỏ khách A + giỏ tài khoản A sau login; logout chỉ khôi phục giỏ khách, không lộ giỏ tài khoản | THẬT-DB · P2 · Sẵn sàng: DB QA, tài khoản khách |
| 13 | `ui/checkout-validation.spec.js`, `integration/orders.spec.js` | Khách chưa login bị chặn; khách login để trống/sai SĐT bị browser/API từ chối, không có POST tạo đơn | MOCK + THẬT-DB · P2 · Sẵn sàng: DB QA, tài khoản khách |
| 14 | `integration/orders.spec.js` + thao tác tay | Tự động: COD 3 lần nhanh, một hóa đơn và tồn trừ đúng. IPN giả lập ở TC_46–TC_48; smoke thủ công trên sandbox | THẬT-DB · P1 · Sẵn sàng: DB QA, reset snapshot |
| 15 | `integration/orders.spec.js` | Tồn 2 nhưng đặt 5 nhận 422 và rollback; gửi giá 1đ nhưng hóa đơn dùng giá DB | THẬT-DB · P1 · Sẵn sàng: DB QA, reset snapshot |
| 16 | `integration/orders.spec.js` | A đọc danh sách/chi tiết của A; A gọi mã đơn B phải nhận 403/404 | THẬT-DB · P1 · Sẵn sàng: DB QA, 2 khách |
| 17 | `integration/orders.spec.js` | Hủy đơn chờ xác nhận được và hoàn kho một lần; admin chuyển một đơn khác sang `dang_giao`, khách thử hủy và phải nhận 409, trạng thái/tồn không đổi | THẬT-DB · P1 · Sẵn sàng: DB QA, reset snapshot |
| 18 | `integration/orders.spec.js` | Admin chuyển trạng thái theo thứ tự; hoàn thành cập nhật doanh thu | THẬT-DB · P2 · Sẵn sàng: DB QA, admin |
| 19 | `integration/orders.spec.js` | Hủy/hoàn kho hai lần; tồn chỉ tăng một lần, request thứ hai idempotent hoặc bị chặn | THẬT-DB · P1 · Sẵn sàng: DB QA, reset snapshot |
| 20 | `api/security.spec.js`, `integration/auth-otp.spec.js` | API từ chối username 2/33; Mailpit xác nhận username 3/32 đăng ký được và email trùng bị từ chối | THẬT-API + THẬT-MAIL · P2 · Cần xác nhận: DB QA, Mailpit, SMTP QA |
| 21 | `integration/auth-otp.spec.js` | OTP sai, sát hạn/quá hạn (chỉnh thời hạn trong DB QA), gửi lại, OTP đúng | THẬT-MAIL · P2 · Cần xác nhận: DB QA, Mailpit, SMTP đọc từ .env |
| 22 | `integration/auth-otp.spec.js` | Đăng ký kèm `vaiTro=admin`; đọc DB xác nhận vai trò khách hàng | THẬT-MAIL · P1 · Cần xác nhận: DB QA, Mailpit, SMTP đọc từ .env |
| 23 | `integration/auth-rbac.spec.js` | Bốn lần sai, lần năm khóa; mật khẩu đúng ngay sau đó vẫn bị từ chối | THẬT-DB · P1 · Sẵn sàng: DB QA, đủ vai trò |
| 24 | `integration/auth-rbac.spec.js` | Ba lần sai, login đúng reset bộ đếm; hai lần sai tiếp; đổi mật khẩu và logout thu hồi session | THẬT-DB · P2 · Sẵn sàng: DB QA, tài khoản riêng |
| 25 | `integration/auth-rbac.spec.js` | Ba vai trò điều hướng; admin F5 ở store; khách mở URL admin phải bị từ chối như tiêu chí workbook (403); redirect thay cho 403 được ghi Fail | THẬT-DB · P1 · Sẵn sàng: DB QA, đủ vai trò |
| 26 | `integration/warehouse.spec.js` | Tạo phiếu nhập và chi tiết; kiểm tra tổng giá trị trong DB | THẬT-DB · P1 · Endpoint/schema dự kiến, cần đối chiếu |
| 27 | `integration/warehouse.spec.js` | Nhập lượng/giá 0 và âm; tất cả bị từ chối, không phát sinh phiếu | THẬT-DB · P1 · Endpoint/schema dự kiến, cần đối chiếu |
| 28 | `integration/warehouse.spec.js` | Nhập 30 vào tồn đầu 20; xác minh `sanpham` và `tonkho` cùng cập nhật trong transaction | THẬT-DB · P1 · Endpoint/schema dự kiến, cần đối chiếu |
| 29 | `integration/warehouse.spec.js` | Bán 12 sau nhập; đối soát công thức tồn cho bộ SKU QA | THẬT-DB · P2 · Endpoint/schema dự kiến, cần đối chiếu |
| 30 | `api/security.spec.js`, `integration/admin.spec.js` | Nhân viên đọc được vùng được phép; POST/PUT/DELETE sản phẩm phải 403 theo yêu cầu đã thống nhất | THẬT-API · P1 · Cần xác nhận: chốt ma trận quyền nhân viên |
| 31 | `integration/admin.spec.js` | Admin thêm/sửa/ẩn/khôi phục/xóa SKU QA; giá âm/trùng mã bị chặn; storefront ẩn SKU đã ẩn | THẬT-DB · P2 · Sẵn sàng: DB QA, admin |
| 32 | `integration/admin.spec.js` | Probe API danh mục JSON; chưa CRUD hoặc kiểm tra FK | THẬT-API · P3 · Probe endpoint, CRUD chưa triển khai |
| 33 | `integration/admin.spec.js` | Probe API tìm khách hàng; chưa cập nhật hồ sơ/đọc lại DB | THẬT-API · P3 · Probe endpoint, CRUD chưa triển khai |
| 34 | `integration/admin.spec.js` | Admin khóa tài khoản, login bị chặn; mở khóa/đổi role, quyền đổi theo role mới | THẬT-DB · P1 · Cần xác nhận: API tài khoản |
| 35 | `integration/admin.spec.js` | Probe API bài viết và quan hệ bệnh–sản phẩm; chưa CRUD hoặc xác nhận liên kết | THẬT-API · P2 · Probe endpoint, CRUD chưa triển khai |
| 36 | `integration/admin.spec.js` | Đối chiếu KPI với hóa đơn/purchase fixtures; kiểm tra nhật ký actor/action/IP/time | THẬT-DB · P2 · Cần xác nhận: API thống kê, nhật ký |
| 37 | `external/ai.spec.js` | UI từ chối PDF/EXE và ảnh lớn hơn 5MB; chấp nhận ảnh đúng 5MB | MOCK · P2 · Sẵn sàng: app và ảnh fixture |
| 38 | `external/ai.spec.js` | Ảnh vật thể ngoài miền; kiểm tra phản hồi từ chối, không gợi ý thuốc | THẬT-AI · P2 · Blocked: chờ model, ảnh gắn nhãn |
| 39 | `external/ai.spec.js` | Ảnh mờ/ngoài tập; kiểm tra confidence threshold và không đề xuất thuốc | THẬT-AI · P2 · Blocked: chờ model, ảnh gắn nhãn |
| 40 | `external/ai.spec.js` | Ảnh cây khỏe; so đúng nhãn cây và kết luận healthy | THẬT-AI · P2 · Blocked: chờ model, ảnh gắn nhãn |
| 41 | `external/ai.spec.js` | Ảnh đạo ôn; so bệnh, bài viết, thuốc liên kết và disclaimer | THẬT-AI · P2 · Blocked: chờ model, ảnh gắn nhãn |
| 42 | `external/ai.spec.js` | Chạy 20 ảnh gắn nhãn; ghi accuracy và latency trung bình vào annotation, yêu cầu accuracy ≥80% | THẬT-AI · P3 · Cần AI local và manifest QA |
| 43 | `api/security.spec.js` | Kiểm cookie HttpOnly/SameSite; POST sản phẩm thiếu và sai CSRF nhận 403, không ghi DB | THẬT-API · P1 · Sẵn sàng: app local, DB QA |
| 44 | `api/security.spec.js` | SQLi trong path/search/login; không trả thêm bản ghi, không bypass auth | THẬT-API · P1 · Sẵn sàng: app local, DB QA |
| 45 | `ui/responsive.spec.js` | Theme và viewport 375×812 không overflow (phần DB/`.env` chuyển sang TC_58) | MOCK · P2 · Sẵn sàng: viewport 375×812 |
| 46 | `integration/payment.spec.js` | Kiểm URL tạo thanh toán; IPN hợp lệ; đọc DB | THẬT-IPN · P1 · Cần xác nhận: DB QA, đường dẫn IPN, HashSecret sandbox |
| 47 | `integration/payment.spec.js` | IPN mã thất bại/hủy; đơn không được đánh dấu đã trả | THẬT-IPN · P1 · Cần xác nhận: DB QA, đường dẫn IPN, HashSecret sandbox |
| 48 | `integration/payment.spec.js` | IPN sai chữ ký, sai tiền, gửi lặp | THẬT-IPN · P1 · Cần xác nhận: DB QA, đường dẫn IPN, HashSecret sandbox |
| 49 | `integration/auth-rbac.spec.js` | Sửa hồ sơ, đọc lại DB; dữ liệu sai bị từ chối | THẬT-DB · P3 · Cần xác nhận: trang/API hồ sơ |
| 50 | `ui/store.spec.js` | Danh sách, chi tiết bài viết; mã không tồn tại | MOCK · P3 · Sẵn sàng: bài viết mẫu |
| 51 | `external/ai.spec.js` | Kiểm tra file input khai báo `accept=image/*`, `capture=environment` và nhận fixture ảnh | MOCK · P3 · Sẵn sàng |
| 52 | `external/ai.spec.js` | Mô phỏng `getUserMedia` bị từ chối; yêu cầu control `[data-mo-camera]` và kiểm tra fallback upload | MOCK · P3 · Fail rõ nếu UI chưa có control camera |
| 53 | `external/ai.spec.js` | Tải file đổi đuôi `.jpg`; server từ chối | THẬT-API · P2 · Cần xác nhận: API upload, AI service |
| 54 | `integration/warehouse.spec.js` | Xuất kho, biên 0/âm/vượt tồn, đối soát hai bảng | THẬT-DB · P2 · Endpoint/schema dự kiến, cần đối chiếu |
| 55 | `integration/admin.spec.js` | Probe API quan hệ bệnh–sản phẩm; chưa sửa thuốc/gắn-gỡ liên kết | THẬT-API · P3 · Probe endpoint, CRUD chưa triển khai |
| 56 | `integration/admin.spec.js` | Lưu payload XSS, mở trang hiển thị, xác nhận không chạy script | THẬT-DB · P1 · Cần xác nhận: các form lưu dữ liệu |
| 57 | `integration/orders.spec.js` | Xóa cookie ở checkout; không tạo đơn, giỏ còn | THẬT-DB · P2 · Sẵn sàng: DB QA, tài khoản khách |
| 58 | `api/security.spec.js` | Probe HTTP chặn `/.env`/file cấu hình; kịch bản DB down không tự dừng MySQL và còn thủ công | THẬT-API + TAY · P3 · Cần instance QA cô lập cho phần DB down |

## Luồng dữ liệu và an toàn

1. UI mock dùng route mock và không ghi DB.
2. `integration/` chỉ chạy khi bật `PLAYWRIGHT_RUN_QA_E2E=1`, `DB_NAME=vuonphotest_qa`, DB host local, baseline confirm và cờ ghi. Reset snapshot được gọi quanh từng test; không bật chế độ này nếu DB QA chưa được tạo/xác nhận.
3. Tài khoản và SKU đọc từ biến `QA_CUSTOMER_*`, `QA_ADMIN_*`, `QA_STAFF_*`, `QA_ORDER_PRODUCT`; test VNPay còn yêu cầu biến QA riêng. Không nhúng credential hoặc lấy credential từ `.env` trong spec.
4. Chạy `tests/integration/` trên `Desktop Chrome`, tuần tự một worker. QA mode ép base URL về localhost (runner mặc định cổng 8001) và không đọc ngrok Return URL từ `.env`; ngrok/dev server trên cổng 8000 có thể tiếp tục chạy riêng.
5. Gmail thật và trang VNPay làm theo checklist tay; OTP và IPN tự động chỉ chạy trên QA local. AI dùng ảnh QA; không ghi OTP, URL thanh toán có query, token hoặc secret vào report.
6. Không tự stop/start MySQL của máy dev trong TC_58; dùng instance/container QA riêng. Nếu chưa có môi trường cô lập, case này không được tính là đã test.

## Trạng thái triển khai hiện tại

- `ui/` có UI mock cho danh mục, tìm kiếm/lọc, giỏ hàng, checkout, cẩm nang, theme, responsive và upload. TC_08/37/45 giữ assertion thực; chưa chạy nên chưa khẳng định pass/fail.
- `integration/orders.spec.js` có luồng DB cho TC_12–19 và TC_57, bao gồm bổ sung tình huống khách không thể hủy đơn `dang_giao`. TC_15 yêu cầu đúng HTTP 422 theo workbook; mọi khác biệt phía server sẽ hiện thành failure.
- `integration/auth-otp.spec.js` kiểm TC_20–22 bằng DB QA và Mailpit; username biên và OTP thật chưa được xác minh nếu SMTP QA/Mailpit chưa cấu hình.
- `integration/warehouse.spec.js` có test TC_26–29/54 nhưng giả định endpoint, bảng và cột được ghi trong test. Cần xác minh với hợp đồng/schema; 404 hoặc schema mismatch là kết quả chẩn đoán, không phải test pass.
- `integration/admin.spec.js` kiểm CRUD sản phẩm/XSS ở một số case; TC_32/33/35/55 hiện chỉ probe endpoint JSON, chưa thực hiện đầy đủ CRUD hoặc kiểm tra quan hệ.
- `integration/payment.spec.js` tạo đơn và ký IPN giả lập cho TC_46–48. Chỉ chạy khi app QA được cấu hình sandbox rõ ràng; test không mở trang VNPay và không thanh toán thật.
- `external/ai.spec.js` có upload validation, ảnh mẫu, fixture ngoài miền/ảnh mờ và benchmark manifest. TC_38/39/42 sẽ skip khi thiếu ảnh/manifest; TC_52 fail rõ nếu UI không cung cấp control camera theo selector yêu cầu.
- TC_58 không tự dừng MySQL. Trước khi có instance QA cô lập, đây vẫn là thao tác thủ công/chưa chạy.
- Lần chạy an toàn gần nhất: `tests/ui` trên PHP local, API mock, Desktop Chrome — 22 passed, 3 failed. Failure: TC_08 nút giảm disabled tại số lượng 1; TC_12 UI badge còn 1 thay vì 3 sau login; TC_45 `scrollWidth=430` ở viewport 375. Đây là kết quả UI mock, không xác minh API/DB.
- Suite integration không được chạy vì chưa xác nhận DB QA riêng và baseline. Các test dùng hợp đồng kho/admin tạm, Mailpit, VNPay sandbox hoặc AI cần chạy đúng QA trước khi ghi kết quả; hiện không khẳng định chúng Pass.

## Tiêu chí hoàn tất thiết kế

- Có mã TC để truy vết; chỉ tính hoàn tất sau khi assertion, setup và cleanup được xác minh.
- Môi trường/fixture thiếu phải hiện skip với lý do; endpoint hoặc hợp đồng thiếu phải hiện failure chẩn đoán, không tạo Pass giả.
- Mặc định chạy UI mock + API an toàn; Gmail thật và trang VNPay không bị gọi từ spec. Mọi thao tác ghi yêu cầu lệnh/cờ riêng.
- Workbook chỉ được cập nhật Pass/Fail/Blocked sau khi suite thực sự chạy; tài liệu ma trận không thay thế kết quả chạy.
