# Tạp hóa Phúc Sơn — hướng dẫn cho agent

- Stack duy nhất của dự án là React/Vite, Rust/Tauri 2 và SQLite trên Windows.
- Đọc `docs/workflow/CORE.md`, `docs/AGENT_WORKFLOW.md` và tài liệu feature liên quan trước khi sửa code. Chọn skill theo `docs/workflow/ROUTING.md`.
- Kiểm tra `git status` trước khi sửa. Bảo toàn dữ liệu cửa hàng, tiền, tồn kho, thanh toán, PIN và bản sao lưu. Dùng hồ sơ SQLite cô lập để kiểm thử. Không dùng Docker.
- Chạy kiểm thử phù hợp với thay đổi và ghi kết quả thực tế. Cần người dùng chấp thuận trước khi thao tác dữ liệu thật, merge hoặc phát hành.
