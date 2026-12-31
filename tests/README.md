# Chạy Playwright cho Vườn Phố

## Cài đặt một lần

Cần Node.js, PHP CLI trong `PATH`, dependencies của repo và browser Playwright. Nếu browser chưa cài:

```powershell
npx playwright install chromium webkit
```

## Chạy qua URL ngrok

Mặc định config đọc `VNPAY_RETURN_URL` trong `.env` và dùng origin của URL đó nếu hostname là ngrok. Có thể ghi đè nếu link ngrok đổi:

```powershell
$env:PLAYWRIGHT_BASE_URL = 'https://<ngrok-url-cua-ban>'
npx playwright test
```

Xóa giá trị ghi đè để quay về URL ngrok cấu hình trong `.env`:

```powershell
Remove-Item Env:PLAYWRIGHT_BASE_URL
npx playwright test
```

Khi chạy ngrok, Playwright gửi header bỏ qua trang cảnh báo trình duyệt và dùng website đang chạy; không mở PHP server localhost. Nếu không tìm thấy URL ngrok hợp lệ trong `.env` và không đặt `PLAYWRIGHT_BASE_URL`, config tự chạy PHP server tại `127.0.0.1:8000`.

Để chạy riêng UI mock ở localhost và không gửi request tới ngrok:

```powershell
$env:PLAYWRIGHT_BASE_URL = 'http://127.0.0.1:8000'
npx playwright test tests/ui --project="Desktop Chrome"
```

Khi URL được đặt rõ là localhost, config tự khởi động PHP server local. UI suite dùng API mock và không tạo đơn/ghi DB.

## Chọn browser hoặc xem tương tác

```powershell
npx playwright test --project="Desktop Chrome"
npx playwright test --project="Mobile Safari"
npx playwright test --ui
```

Report HTML được ghi tại `playwright-report/`; ảnh, video và trace lỗi tại `test-results/`.

## Những gì bộ tự động làm

- Test UI cửa hàng, tìm kiếm/lọc, chi tiết, giỏ, checkout validation, mock đơn COD, phân quyền giao diện, cẩm nang, theme và mobile dùng API mock. Không ghi vào DB và không gọi `/api/payment/vnpay/create`.
- Test API hiện tại chỉ kiểm tra request ẩn danh/CSRF/method bị từ chối và cookie phiên; khi chạy qua ngrok chỉ gửi các request an toàn này đến website.
- Gmail thật và VNPay sandbox được giữ ở [checklist test tay](MANUAL_TESTS.md). TC_46–TC_48 hiện không chạy tự động; không xác nhận giao dịch thật bằng test.

## Chạy riêng các bài test UI mock

```powershell
npx playwright test tests/ui --project="Desktop Chrome"
npx playwright test tests/ui --project="Mobile Safari"
npx playwright test tests/api
```

## Bật kiểm thử API thật trên QA local

TC_QA_01/02 không thuộc workbook hiện hành nên đang tạm dừng. Các bài UI mặc định mock API để không tạo đơn hoặc thay đổi dữ liệu.

```powershell
$env:PLAYWRIGHT_RUN_QA_API = '1'
$env:QA_ALLOW_DB_MUTATION = '1'
$env:DB_NAME = 'ten_database_qa'
$env:QA_CUSTOMER_USER = 'tai_khoan_qa'
$env:QA_CUSTOMER_PASSWORD = 'mat_khau_qa'
npx playwright test tests/api/live-read.spec.js --project="Desktop Chrome"
```

File vẫn được giữ nhưng suite bị skip để có thể khôi phục khi các ca này được thêm lại vào workbook. Không đặt thông tin đăng nhập trực tiếp trong mã nguồn hoặc report.

## Kiểm thử E2E có ghi dữ liệu trên bản sao QA

Workbook đối chiếu là `KeHoach_KiemThu_VuonPho_QA_v5.1.xlsx` (58 case, chép vào repo nếu chưa có), sheet `03_Test_Cases`. Chỉ dùng schema riêng `vuonphotest_qa`; không chạy reset qua ngrok hoặc trên DB đang dùng thật.

1. Tạo schema `vuonphotest_qa` trong MySQL Workbench. Import bản sao của file SQL QA; kiểm tra mọi lệnh `CREATE DATABASE`/`USE` và trigger đều trỏ chính xác vào `vuonphotest_qa`. Không sửa file backup gốc hoặc import vào schema cửa hàng. Tạo/kiểm tra tài khoản QA khách hàng, admin, nhân viên và sản phẩm đủ tồn trong schema này.
2. Trong cùng PowerShell, cấu hình đúng kết nối local và xác nhận đích:

```powershell
$env:DB_HOST = '127.0.0.1'
$env:DB_PORT = '3306'
$env:DB_NAME = 'vuonphotest_qa'
$env:DB_USER = 'root'
$env:DB_PASSWORD = ''
$env:QA_CUSTOMER_USER = 'khach1'
$env:QA_CUSTOMER_PASSWORD = '123456'
$env:QA_ADMIN_USER = 'admin'
$env:QA_ADMIN_PASSWORD = '123456'
$env:QA_STAFF_USER = 'nhanvien'
$env:QA_STAFF_PASSWORD = '123456'
$env:QA_ALLOW_DB_MUTATION = '1'
$env:QA_BASELINE_CONFIRM = 'vuonphotest_qa'
$env:QA_ENABLE_AI=1
$env:QA_AI_OUT_OF_DOMAIN_IMAGE
$env:QA_AI_BLURRED_IMAGE
$env:QA_AI_BENCHMARK_MANIFEST
$env:QA_TEST_PORT = '8002'
```

Không nhập mật khẩu thật vào mã nguồn hoặc gửi qua chat. Tài khoản MySQL nên chỉ có quyền trong schema `vuonphotest_qa`. PHP đọc biến môi trường trước `.env`; runner khởi động PHP server mới trong cùng môi trường và từ chối tái sử dụng server có sẵn.

3. Sau khi clone và seed đã sạch, tạo baseline **một lần** trong cùng PowerShell:

```powershell
php server/scripts/reset-test-db.php --initialize
```

Xác minh target và baseline mà không ghi DB:

```powershell
php server/scripts/reset-test-db.php --verify
```

4. Chạy cả ba nhóm theo thứ tự bằng một lệnh:

```powershell
.\tests\run-qa-tests.ps1
```

- **Nhóm 1:** UI/mock trên Desktop Chrome và Mobile Safari, cùng các fixture AI mock.
- **Nhóm 2:** CSRF, SQL injection, truy cập trái quyền và request bị từ chối. TC_30 staff bị kiểm tra tại nhóm này. Test sửa giá client được xếp ở nhóm 3 vì hiện test tạo một đơn hợp lệ để xác nhận giá server-side.
- **Nhóm 3:** integration có ghi DB, CRUD/đơn hàng/kho/OTP (`TC_21–TC_22`); `TC_26–TC_28` kiểm thử nghiệp vụ nhập hàng qua chức năng thêm/cập nhật sản phẩm (`/api/san-pham`). `TC_20` (gửi OTP SMTP) và `TC_46–TC_48` (VNPay) đã gỡ khỏi bộ Playwright và chuyển sang kiểm thử thủ công theo [checklist](MANUAL_TESTS.md).

Runner kiểm tra tên DB chính xác `vuonphotest_qa`, host và port local, biến tài khoản QA và baseline trước khi chạy. Mặc định runner khởi động PHP QA riêng ở `127.0.0.1:8001`, nên có thể để `.\scripts\start-dev.ps1` và ngrok đang chạy trên cổng 8000; runner không gửi test tới ngrok. Nếu cổng 8001 đã bận, chọn cổng trống khác trước khi chạy, ví dụ `$env:QA_TEST_PORT = '8002'`. Runner không tái sử dụng server cũ. Nếu một nhóm fail, nhóm sau vẫn chạy; sau nhóm ghi runner cố gắng khôi phục baseline và trả mã lỗi nếu có failure hoặc khôi phục lỗi. Mỗi nhóm có report riêng trong `playwright-report/group-*/` và artifacts trong `test-results/group-*/`; sau cùng runner gộp kết quả các nhóm có report thành `playwright-report/combined/`. Cấu hình `QA_STAFF_USER`/`QA_STAFF_PASSWORD` để chạy TC_30; nếu thiếu, case này sẽ bị skip. Runner không tự tạo baseline; không chạy `--initialize` lại trừ khi đã cố ý dựng lại bản QA sạch.

### Xem HTML report của runner

Runner tạo report tổng hợp của ba nhóm tại `playwright-report\combined` và vẫn giữ report riêng từng nhóm. Nếu đang có report server cũ trên cổng `9323`, dừng nó bằng `Ctrl+C` trong terminal đã chạy `show-report`, sau đó mở report tổng hợp:

```powershell
npx playwright show-report .\playwright-report\combined --host 127.0.0.1 --port 9323
```

Mở `http://127.0.0.1:9323` trong trình duyệt để xem tất cả kết quả cùng lúc. Các nhóm không tạo được blob report (ví dụ cấu hình lỗi trước khi Playwright khởi chạy) sẽ không xuất hiện trong report tổng hợp. Report `playwright-report\index.html` ở thư mục gốc có thể là report từ lần chạy riêng trước đó, không phải report của runner.

`reset-test-db.php --reset` chỉ chấp nhận đúng tên DB, host local, cờ ghi và xác nhận khớp tên. Baseline lưu dữ liệu và giá trị `AUTO_INCREMENT`; reset khôi phục toàn bộ bảng từ snapshot `__pw_base_*`, kể cả các bảng dẫn xuất bị trigger cập nhật. Playwright reset trước và sau mỗi test ghi DB, chạy tuần tự một worker và chỉ dùng Desktop Chrome. Trace bị tắt ở chế độ này để tránh ghi credential vào artifact; video vẫn bật.

Các suite `tests/integration/` bao gồm đơn hàng, OTP, kho và admin; mọi test ghi đều bị khóa bởi DB QA và baseline. TC_17 tự tạo hai đơn trong DB QA để kiểm tra hủy đơn chờ và chặn hủy đơn đang giao. TC_26–TC_28 kiểm thử nhập hàng thông qua API thêm/cập nhật sản phẩm (`/api/san-pham`).

TC_33 đọc danh sách tài khoản từ `/api/quan-tri` theo đúng chức năng xem khách hàng. TC_QA_01/02 không thuộc workbook và bị tạm dừng. TC_46–TC_48 được thực hiện thủ công theo [checklist](MANUAL_TESTS.md).

TC_08, TC_37 và TC_45 không còn `test.fail` che trạng thái. Nếu ứng dụng chưa đáp ứng, Playwright sẽ ghi failure thông thường. TC_15 hiện kiểm tra `409` cho thiếu tồn kho theo hợp đồng backend (`OrderData`); workbook ghi `422`, nên đây vẫn là khác biệt nghiệp vụ cần thống nhất riêng.

Lần xác minh an toàn gần nhất chạy `tests/ui` trên PHP local với API mock, Desktop Chrome: **22 passed, 3 failed**. Các failure hiện rõ ở TC_08 (nút giảm bị disabled tại số lượng 1), TC_12 UI (giỏ sau đăng nhập chỉ hiện 1 thay vì gộp thành 3) và TC_45 (scroll width 430px ở viewport 375px). Không chạy suite integration ghi DB vì chưa xác nhận DB QA/baseline.

## OTP, AI và VNPay

- **OTP:** TC_20 (gửi OTP Gmail/SMTP thật) đã gỡ khỏi code tự động và kiểm thử thủ công theo [checklist](MANUAL_TESTS.md); `TC_21–TC_22` (xác minh OTP hết hạn/sai/đúng và chống leo thang vai trò) vẫn chạy tự động trực tiếp trên DB QA.
- **VNPay:** Đã gỡ `tests/integration/payment.spec.js`; TC_46–TC_48 thực hiện kiểm thử thủ công trên sandbox/Postman theo [checklist](MANUAL_TESTS.md), không dùng key live hoặc thẻ thật.
- **AI:** chưa bật `QA_ENABLE_AI=1` nên TC_38–TC_42 inference/benchmark được skip. Chỉ bật cùng cấu hình QA E2E và bộ fixture đã chuẩn bị.
- **Không chạy:** reset DB hoặc test ghi dữ liệu qua ngrok/DB cửa hàng; gọi thanh toán live; dùng email/ảnh cá nhân.

TC_29/TC_54 dùng fixture SP001 tồn đầu 148 theo workbook. TC_20–TC_22 Gmail và TC_46–TC_48 VNPay được ghi nhận thủ công; TC_26–TC_28, TC_QA_01/02 không được tính là pass khi đang skip.
