# Đối chiếu nghiệp vụ Java và Rust

Baseline `7240414`. Trạng thái dưới đây ghi theo từng nhóm, dựa trên source và test hiện có.

| Nhóm | Nguồn và hành vi cần giữ | Rust |
|---|---|---|
| Đăng nhập, hồ sơ, PIN | `auth/`, `AuthApiIntegrationTest`. Giữ hash, giới hạn thử PIN và quyền quản trị | Chưa port |
| Hàng hóa | `ProductController`, `ProductService`, Flyway V8–V10 và V18. Giữ mã chính/phụ, biến thể, đơn vị, giá và ảnh. `BarcodeUtilTest` cung cấp fixture GTIN | Đã port checksum GTIN và EAN-13. Các thao tác catalog chưa port |
| Bán hàng | `SaleService.create/replace`, `SaleIntegrityApiIntegrationTest`, `SaleRoundingApiIntegrationTest`. Giữ ghi hóa đơn, tồn và nợ trong cùng giao dịch, trả hóa đơn đã ghi khi retry cùng mã yêu cầu. POS gọi `/api/sales/{id}/replace` khi sửa hóa đơn | Đã port quy tắc làm tròn. Giao dịch và API chưa port |
| Công nợ và khách | `DebtService`, `CustomerMergeService`, `MoneyRules`. Phân biệt khoản nợ thường cho phép bội 500đ với điều kiện riêng của khoản nợ phát sinh khi bán. Giữ gộp khách và phân bổ trả nợ | Chưa port |
| Tổng hợp, báo cáo, thùng rác | `SummaryController`, `SaleController`, `TrashController`. Kiểm tra lọc, phân trang và trạng thái hủy bằng fixture lịch sử | Chưa port |
| Thẻ, QR và thanh toán | `cards/`, `qr/`, `payment/`. Phải xác nhận callback VTCPay và phân biệt luồng demo với luồng thật trước cutover | Chưa port |
| Tồn kho, in và backup | `Layout.jsx`, `InventorySettingsController`, `desktop/main.js` và `preload.js`. Giữ cảnh báo tồn, in lại, nháp POS và các lựa chọn khi thoát | Chưa port |

## Chi tiết tương thích cần kiểm thử

- `SaleService.validateDebtAmount` gọi `MoneyRules.requireDebtAmountShape`. Nợ POS dùng bước 500đ, tối thiểu 1.000đ và tối đa 10.000.000đ. Phần tóm tắt trong plan ghi bước 1.000đ. Rust giữ bước 500đ theo code Java.
- `payment::settle` giữ thứ tự quyết định làm tròn dựa trên phương thức yêu cầu, rồi mới chuyển phương thức lưu thành MIXED nếu còn nợ. `stock` giữ số lượng đã trừ và fallback cho dòng legacy. Chưa nối các hàm vào giao dịch lưu hóa đơn. Rust báo lỗi khi hoàn tồn vượt miền số nguyên thay vì cho số bị tràn.

- Flyway dùng `DECIMAL(15,2)` cho nhiều trường tiền. Khi nhập sang SQLite, kiểm tra chính xác tới 1/100 đồng và đối chiếu từng hóa đơn trước khi so tổng.
- Rust chỉ nhận chữ số ASCII khi kiểm tra GTIN. Java gọi `Character.isDigit` nhưng tính checksum bằng phép trừ ký tự ASCII. Dữ liệu GTIN ngoài ASCII cần được kiểm tra riêng nếu có trong nguồn nhập.
- Bộ test Rust hiện chạy độc lập. Cần kiểm thử qua Tauri và SQLite để chứng minh hợp đồng DTO, tác dụng lên dữ liệu và lỗi tương đương.
