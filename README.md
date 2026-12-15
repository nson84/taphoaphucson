# Tạp hóa Phúc Sơn

Ứng dụng Windows dùng React/Vite, Rust/Tauri và SQLite. Giao diện gọi Rust qua Tauri IPC. SQLite và cấu hình sao lưu nằm trong hồ sơ cục bộ của ứng dụng.

## Chạy trên Windows

Cần Node.js, Rust toolchain MSVC và WebView2.

```powershell
.\scripts\build-tauri.ps1
```

Script in đường dẫn tới file thực thi. Nếu Node đã có dependency, có thể dùng `-SkipFrontendRestore`.

Để bản EXE dùng hồ sơ web trên cùng máy, build với `-UseWebProfile`. Script dùng
`PHUC_SON_WEB_PROFILE` nếu đã đặt, hoặc dùng `src-tauri/target/web-pos-preview`.
Bản web và EXE mở luân phiên vì cùng khóa hồ sơ SQLite. Hãy dừng máy chủ web
trước khi mở EXE, rồi đóng EXE trước khi chạy lại web.

## Chạy bản web trên máy

```powershell
.\scripts\build-tauri.ps1 -Configuration Debug
npm.cmd --prefix fe run dev:web
```

Mở [127.0.0.1:5173/pos](http://127.0.0.1:5173/pos) và đăng nhập bằng tài khoản thử
`admin` / `123456`. Tìm **Bánh thử** theo tên hoặc mã vạch `036000291452`, hoặc
chọn **Gạo thử** trong danh sách hàng không có mã vạch.

Vite chạy tiến trình Rust nền và dùng hồ sơ SQLite thử riêng trong
`src-tauri/target/web-pos-preview`. Hóa đơn và tồn kho thử được giữ khi tải lại
trang hoặc khởi động lại máy chủ. Bản web dùng cùng nghiệp vụ bán hàng, công nợ,
hàng hóa, nhập Excel và sao lưu như ứng dụng Windows. Trình duyệt mở hộp thoại
in của hệ thống. QR trả nợ cần hồ sơ có cấu hình ngân hàng.

Để thử trên hồ sơ cô lập khác, đặt `PHUC_SON_WEB_PROFILE` trỏ tới thư mục tuyệt đối
dành riêng cho bản web. Đặt thêm `PHUC_SON_WEB_EMPTY_PROFILE=1` để mở hồ sơ trống
và thử khởi tạo hoặc phục hồi từ bản sao lưu.

## Kiểm thử

```powershell
cargo test --locked --manifest-path src-tauri/Cargo.toml
node --test fe/src/shared/tauriApi.test.mjs
```

Khi mở hồ sơ trống, tạo tài khoản đầu tiên trên màn hình đăng nhập. Cấu hình Cloudflare R2 từ **Cài đặt → Sao lưu và phục hồi**.
