1. Cách truy cập Website
  B1: Tải và khởi động PHP
  Tìm file KhoiDongPHP.bat và sửa nó để file tham chiếu đến folder chứa dự án và folder chứa PHP 
  B2: Truy cập http://127.0.0.1:8000/
3. Cách sử dụng chức năng AI gợi ý thuốc thông qua chẩn đoán
  B1: Tải Python và cài các thư viện Pytorch, pillow
  B2: Cài thư viện FastAPI uvicorn python-multipart để gọi và tích hợp vào Website
  Sử dụng dòng lệnh cd C:\QuanLyCuaHangVatTuNongNghiep\AI_NongNghiep
.\venv\Scripts\python.exe -m uvicorn api_ai:app --host 127.0.0.1 --port 8001 
