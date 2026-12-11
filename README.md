# Tạp hóa Phúc Sơn

Ứng dụng Windows dùng React/Vite, Rust/Tauri và SQLite. Giao diện gọi Rust qua Tauri IPC. SQLite và cấu hình sao lưu nằm trong hồ sơ cục bộ của ứng dụng.

## Chạy trên Windows

Cần Node.js, Rust toolchain MSVC và WebView2.

```powershell
.\scripts\build-tauri.ps1
```

Script in đường dẫn tới file thực thi. Nếu Node đã có dependency, có thể dùng `-SkipFrontendRestore`.

## Kiểm thử

```powershell
cargo test --locked --manifest-path src-tauri/Cargo.toml
node --test fe/src/shared/tauriApi.test.mjs
```

Khi mở hồ sơ trống, tạo tài khoản đầu tiên trên màn hình đăng nhập. Cấu hình Cloudflare R2 từ **Cài đặt → Sao lưu và phục hồi**.
