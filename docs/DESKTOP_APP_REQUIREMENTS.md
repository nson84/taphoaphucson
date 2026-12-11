# Yêu cầu ứng dụng Windows

- Một máy quầy sử dụng React/Vite, Rust/Tauri và SQLite. Dữ liệu nghiệp vụ lưu qua Tauri IPC. localStorage có thể giữ nháp POS.
- Giữ luồng chuột, bàn phím, máy quét USB và in hóa đơn nhiệt 58 mm.
- Sao lưu SQLite tự động sau khi mở, mỗi 4 giờ và lúc thoát. Cloudflare R2 lưu bản sao ngoài máy khi đã cấu hình.
- Kiểm thử luồng nghiệp vụ trên Windows với hồ sơ SQLite riêng. Xem README.md để build và chạy test.
