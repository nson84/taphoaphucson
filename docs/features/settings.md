# Feature: settings

## Mục đích

Cài đặt PIN, thư mục backup, cấu hình bank QR; dialog thoát app + sao lưu.

## Đã có

### Backend (`be/`)

- [x] `/api/profile/pin*`
- [x] `/api/settings/backup/*`
- [x] `/api/settings/bank-qr`

### Frontend (`fe/`)

- [x] `SettingsPage` có thanh bên dẫn đến các trang riêng Đổi mật khẩu, Cấu hình tồn kho, Mã PIN và Sao lưu. Khi chạy web dev trên Windows với `APP_BACKUP_WEB_R2_ENABLED=true`, form lưu cấu hình bằng DPAPI dưới `TAPHOA_DATA_DIR` của phiên web. Lịch sao lưu SQLite chạy trong Tauri.
- [x] Bản web dùng Spring Boot có mục **Đổi mật khẩu**, yêu cầu mật khẩu hiện tại và nhập lại mật khẩu mới.
- [x] `ExitBackupDialog` (shared) — khi bấm đóng app desktop hiện **3 nút**: (1) Tắt phần mềm, không lưu dữ liệu; (2) Lưu dữ liệu và Tắt phần mềm (không cần mật khẩu); (3) Ở lại phần mềm. Lưu lỗi (vd. không ghi được thư mục) → không tắt, hiện lỗi, có nút "Đổi thư mục"
- [x] Electron IPC chọn thư mục (khi chạy desktop). **Thư mục mặc định** `D:\backup_data_banhang_taphoaphucson` (`DEFAULT_BACKUP_DIR` trong `desktop/main.js`, tự tạo nếu chưa có). Nút **Tải bản sao lưu** trên app desktop ghi file vào thư mục này (không tải về Downloads); trình duyệt dev vẫn tải về Downloads
- [x] `BackupService`: giá trị `LocalDateTime/LocalDate/...` được chuẩn hóa sang chuỗi ISO (trước đây backup lỗi 500 khi DB có cột thời gian như `trashed_at`); test `BackupServiceNormalizeTest`, `BackupApiIntegrationTest`

### Tauri

- Trang `/settings/backup` nhóm lịch sao lưu, cấu hình Cloudflare R2, lịch sử, phục hồi và mã khôi phục. Tauri tự tạo bản cục bộ khoảng 30 giây sau khi mở app và mỗi 4 giờ khi app còn chạy.
- Cài đặt R2 cần phiên đăng nhập, Account ID, bucket riêng của cửa hàng và khóa đọc/ghi giới hạn theo bucket. Cấu hình được bảo vệ bằng DPAPI của người dùng Windows. Bản mã hóa được tải lên R2 và tải về để xác minh hash. File đang chờ được thử lại mỗi 5 phút khi app chạy.
- Hộp thoại cấu hình nhận S3 API endpoint, bucket và khóa truy cập. Thông tin đã lưu được điền lại, riêng secret luôn để trống và có thể giữ nếu Account ID và Access Key ID không đổi. Nút kiểm tra kết nối hoạt động riêng với nút lưu.
- Nút **Kiểm tra kết nối** dùng thông tin đã lưu. Tauri kiểm tra quyền liệt kê. Web dev kiểm tra quyền ghi và đọc lại bằng tệp mẫu dưới `phuc-son/connection-tests/`, sau đó dọn tệp vừa tạo.
- Khi đóng cửa sổ Tauri, ứng dụng tự tạo bản cục bộ và thử đồng bộ R2 trước khi thoát. Khi Windows báo kết thúc phiên, ứng dụng ưu tiên tạo bản cục bộ nếu còn chạy và thử đồng bộ ở lần mở tiếp theo. Lỗi được ghi vào `backup-errors.log`.
- Trong Cài đặt, chọn nguồn Cloudflare R2 và nhập tên file `.psbak` để tải từ bucket đã cấu hình. Bản tải được xác thực và giải nén vào hồ sơ riêng bằng khóa cục bộ hoặc mã khôi phục.
- Trên hồ sơ trống, “Tôi có bản sao lưu” cho phép nhập thông tin đọc bucket một lần, tên file và mã khôi phục để tải, xác minh và chuẩn bị hồ sơ mới.

## Chưa có / nợ kỹ thuật

- Chưa cấu hình Tauri tự mở khi đăng nhập Windows. Chưa thử tắt máy thật để xác minh thời gian Windows cấp cho sao lưu kết thúc phiên.
- Chưa kiểm thử tải/phục hồi với bucket R2 thật.

## Liên quan

- auth (PIN), payments-qr (bank QR)
