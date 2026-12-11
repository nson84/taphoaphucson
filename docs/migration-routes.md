# Inventory route migration

Đã liệt kê 66 mapping API của 15 controller Spring. Mỗi dòng là một hợp đồng cần giữ khi nối React với IPC. Bản Rust hiện chưa đạt parity HTTP/IPC cho các route trong bảng.

Tên phía React và Java test là điểm tham chiếu theo đường dẫn trong source; với lời gọi React có options nằm ở nhiều dòng, có thể có chung caller cho nhiều phương thức. Dấu — nghĩa là chưa thấy lời gọi trực tiếp bằng chuỗi route trong lần rà soát. Test Java ghi ở đây là nơi có lời gọi route và phương thức tương ứng; độ bao phủ và kết quả chạy cần xác nhận riêng.

JWT mặc định theo [SecurityConfig](../be/src/main/java/com/taphoa/debt/auth/SecurityConfig.java). Bốn route public là login, logout, IPN và return. Các ghi chú PIN và quyền chủ đơn trong bảng đến từ service. PIN gate React không thay được kiểm tra tại Rust.

## AuthController

[Controller Java](../be/src/main/java/com/taphoa/debt/auth/AuthController.java)

| Method và route | Kiểu trả Java | React | Java test | Ràng buộc nổi bật |
|---|---|---|---|---|
| `POST /api/auth/login` | `LoginResponse` | AuthContext | AuthApiIntegrationTest, ApiTestSupport, DebtManagementSystemTest | Tra cứu user, kiểm BCrypt, giới hạn thử và cấp JWT |
| `POST /api/auth/logout` | `void` | AuthContext | — | Xóa phiên phía FE; baseline cho phép không JWT |

## BackupController

[Controller Java](../be/src/main/java/com/taphoa/debt/backup/BackupController.java)

| Method và route | Kiểu trả Java | React | Java test | Ràng buộc nổi bật |
|---|---|---|---|---|
| `POST /api/settings/backup/download` | `ResponseEntity<byte[]>` | ExitBackupDialog, SettingsPage | BackupApiIntegrationTest | Trả file JSON đính kèm; UI cài đặt và khi thoát |

## CardOrderController

[Controller Java](../be/src/main/java/com/taphoa/debt/cards/CardOrderController.java)

| Method và route | Kiểu trả Java | React | Java test | Ràng buộc nổi bật |
|---|---|---|---|---|
| `GET /api/card-orders` | `List<CardOrderDto>` | CardShopPage | — | Chỉ đơn của người đăng nhập |
| `GET /api/card-orders/awaiting-fulfillment` | `List<CardOrderDto>` | CardAdminPage | — | Danh sách đơn PAID; backend baseline không có kiểm PIN riêng ở route này |
| `GET /api/card-orders/by-ref/{reference}` | `CardOrderDto` | CardDemoPayPage, CardOrderPage | — | JWT và quyền sở hữu đơn |
| `GET /api/card-orders/{id}` | `CardOrderDto` | — | — | JWT và quyền sở hữu đơn |
| `POST /api/card-orders` | `CardOrderDto` | CardShopPage | — | JWT |
| `POST /api/card-orders/{id}/fulfill` | `CardOrderDto` | CardAdminPage | — | JWT + PIN; lưu mã đã mã hóa; chặn giao lại |
| `POST /api/card-orders/by-ref/{reference}/simulate-pay` | `CardOrderDto` | CardDemoPayPage | — | JWT, chủ đơn, chỉ demo |

## CardProductController

[Controller Java](../be/src/main/java/com/taphoa/debt/cards/CardProductController.java)

| Method và route | Kiểu trả Java | React | Java test | Ràng buộc nổi bật |
|---|---|---|---|---|
| `GET /api/card-products` | `List<CardProductDto>` | CardShopPage | — | JWT |

## CustomerController

[Controller Java](../be/src/main/java/com/taphoa/debt/customer/CustomerController.java)

| Method và route | Kiểu trả Java | React | Java test | Ràng buộc nổi bật |
|---|---|---|---|---|
| `GET /api/customers` | `PageResponse<CustomerDto>` | kindFilter, DebtFormPage, CustomerListPage | CustomerApiIntegrationTest | Tìm/phân trang; giữ `suggest`, loại khách và sort |
| `GET /api/customers/{id}` | `CustomerDto` | CustomerDetailPage | SummaryApiIntegrationTest, CustomerApiIntegrationTest | Giữ nhánh `trashView` |
| `GET /api/customers/{id}/debts` | `PageResponse<DebtDto>` | CustomerDetailPage | SummaryApiIntegrationTest, CustomerApiIntegrationTest | Lọc ngày, trạng thái trả và sắp xếp |
| `POST /api/customers/{id}/pay-amount` | `void` | CustomerDetailPage | SaleIntegrityApiIntegrationTest | Phân bổ tiền trả qua các khoản nợ |
| `POST /api/customers` | `CustomerDto` | kindFilter, DebtFormPage, CustomerListPage | CustomerApiIntegrationTest | JWT |
| `PUT /api/customers/{id}` | `CustomerDto` | CustomerDetailPage | CustomerApiIntegrationTest | JWT |
| `DELETE /api/customers/{id}` | `void` | CustomerDetailPage | CustomerApiIntegrationTest | JWT |

## DebtController

[Controller Java](../be/src/main/java/com/taphoa/debt/debt/DebtController.java)

| Method và route | Kiểu trả Java | React | Java test | Ràng buộc nổi bật |
|---|---|---|---|---|
| `GET /api/debts` | `PageResponse<DebtDto>` | — | DebtApiIntegrationTest | JWT |
| `GET /api/debts/{id}` | `DebtDto` | DebtFormPage | SaleIntegrityApiIntegrationTest, DebtApiIntegrationTest | JWT |
| `POST /api/debts` | `DebtDto` | DebtFormPage | SummaryApiIntegrationTest, DebtApiIntegrationTest, CustomerApiIntegrationTest, AuthApiIntegrationTest, DebtManagementSystemTest | JWT |
| `PUT /api/debts/{id}` | `DebtDto` | DebtFormPage | DebtApiIntegrationTest | JWT |
| `DELETE /api/debts/{id}` | `void` | — | SaleIntegrityApiIntegrationTest, DebtApiIntegrationTest | JWT |
| `POST /api/debts/{id}/pay` | `DebtDto` | — | SummaryApiIntegrationTest, DebtApiIntegrationTest | Body tùy chọn, hỗ trợ số tiền và cascade |
| `POST /api/debts/pay-batch` | `Map<String, Integer>` | CustomerDetailPage | DebtApiIntegrationTest, DebtManagementSystemTest | Giữ kết quả `paidCount` |
| `POST /api/debts/{id}/unpay` | `DebtDto` | DebtFormPage, CustomerDetailPage | DebtApiIntegrationTest | JWT + PIN; giữ điều kiện mở lại khoản nợ |

## DebtQrController

[Controller Java](../be/src/main/java/com/taphoa/debt/qr/DebtQrController.java)

| Method và route | Kiểu trả Java | React | Java test | Ràng buộc nổi bật |
|---|---|---|---|---|
| `POST /api/customers/{customerId}/debt-qr` | `DebtQrDto` | WaitingPaymentDialog, CustomerDetailPage | — | JWT |
| `POST /api/debt-qr/{id}/mark-used` | `DebtQrDto` | WaitingPaymentDialog | — | Đánh dấu QR đã dùng; thao tác trả nợ đi theo luồng riêng |

## InventorySettingsController

[Controller Java](../be/src/main/java/com/taphoa/debt/settings/InventorySettingsController.java)

| Method và route | Kiểu trả Java | React | Java test | Ràng buộc nổi bật |
|---|---|---|---|---|
| `GET /api/settings/inventory` | `InventoryAlertDto` | Layout, ProductListPage, SettingsPage | — | JWT |
| `PUT /api/settings/inventory` | `InventoryAlertDto` | SettingsPage | — | JWT |

## ProductController

[Controller Java](../be/src/main/java/com/taphoa/debt/product/ProductController.java)

| Method và route | Kiểu trả Java | React | Java test | Ràng buộc nổi bật |
|---|---|---|---|---|
| `GET /api/products` | `PageResponse<ProductDto>` | ProductListPage, PosPage, NoBarcodePickerDialog | ProductSaleApiIntegrationTest | JWT |
| `GET /api/products/code-stats` | `Map<String, Long>` | ProductListPage | ProductSaleApiIntegrationTest | JWT |
| `POST /api/products/fake-codes/delete` | `DeleteFakeCodesResult` | ProductListPage | QuickProductApiIntegrationTest, ProductSaleApiIntegrationTest | JWT + PIN; xử lý liên kết hóa đơn theo baseline |
| `GET /api/products/normalize/preview` | `ProductNormalizeService.Preview` | ProductListPage | — | JWT |
| `POST /api/products/normalize/apply` | `ProductNormalizeService.ApplyResult` | ProductListPage | — | JWT + PIN; ghi chuẩn hóa tên |
| `GET /api/products/{id}/name-suggestion` | `NameSuggestionDto` | — | — | JWT |
| `PATCH /api/products/{id}/name` | `ProductDto` | — | — | JWT |
| `POST /api/products/import` | `ProductImportResult` | ProductListPage | — | JWT |
| `GET /api/products/barcode-check` | `BarcodeCheckDto` | ProductFormPage | ProductBarcodeCheckApiIntegrationTest | JWT |
| `POST /api/products/{id}/image` | `ProductDto` | ProductFormPage | — | JWT, multipart |
| `GET /api/products/{id}/image` | `ResponseEntity<Resource>` | ProductThumb | — | JWT |
| `DELETE /api/products/{id}/image` | `ProductDto` | ProductFormPage | — | JWT |
| `POST /api/products/{id}/variants/{variantId}/image` | `ProductDto` | ProductFormPage | — | JWT, multipart |
| `GET /api/products/{id}/variants/{variantId}/image` | `ResponseEntity<Resource>` | ProductThumb | — | JWT |
| `DELETE /api/products/{id}/variants/{variantId}/image` | `ProductDto` | ProductFormPage | — | JWT |
| `GET /api/products/{id}` | `ProductDto` | ProductFormPage, PosPage, DebtFormPage | SaleIntegrityApiIntegrationTest, QuickProductApiIntegrationTest, ProductSaleApiIntegrationTest | JWT |
| `GET /api/products/by-barcode/{barcode}` | `ProductDto` | ProductListPage, PosPage | ProductSaleApiIntegrationTest | JWT |
| `POST /api/products/quick` | `ProductDto` | — | QuickProductApiIntegrationTest | JWT |
| `POST /api/products` | `ProductDto` | ProductFormPage | SellPriceStepApiIntegrationTest, SaleRoundingApiIntegrationTest, SaleIntegrityApiIntegrationTest, ProductSaleApiIntegrationTest, ProductBarcodeCheckApiIntegrationTest | JWT |
| `PUT /api/products/{id}` | `ProductDto` | ProductFormPage | ProductSaleApiIntegrationTest | JWT |
| `DELETE /api/products/{id}` | `void` | — | — | JWT |

## ProfileController

[Controller Java](../be/src/main/java/com/taphoa/debt/auth/ProfileController.java)

| Method và route | Kiểu trả Java | React | Java test | Ràng buộc nổi bật |
|---|---|---|---|---|
| `POST /api/profile/pin/verify` | `Map<String, String>` | CardsPinGate | — | JWT, xác minh PIN hiện tại |
| `PUT /api/profile/pin` | `Map<String, String>` | SettingsPage | AuthApiIntegrationTest | JWT, kiểm PIN hiện tại rồi cập nhật hash |

## SaleController

[Controller Java](../be/src/main/java/com/taphoa/debt/sale/SaleController.java)

| Method và route | Kiểu trả Java | React | Java test | Ràng buộc nổi bật |
|---|---|---|---|---|
| `POST /api/sales` | `SaleDto` | PosPage, DebtFormPage | SellPriceStepApiIntegrationTest, SaleRoundingApiIntegrationTest, SaleIntegrityApiIntegrationTest, ProductSaleApiIntegrationTest | Tạo hóa đơn, dòng hàng, trừ tồn và công nợ trong một giao dịch; retry cùng ID |
| `GET /api/sales/report` | `SaleReportDto` | SaleReportPage | — | Khoảng ngày; loại hóa đơn đã hủy khỏi tổng |
| `GET /api/sales` | `PageResponse<SaleDto>` | SaleListPage | — | JWT |
| `GET /api/sales/{id}` | `SaleDto` | SaleDetailPage | SaleIntegrityApiIntegrationTest | JWT |
| `POST /api/sales/{id}/cancel` | `SaleDto` | SaleDetailPage | SaleIntegrityApiIntegrationTest, ProductSaleApiIntegrationTest | Hoàn đúng số tồn đã trừ; không hủy nếu mất điều kiện công nợ |
| `POST /api/sales/{id}/replace` | `SaleDto` | PosPage | — | Hủy và thay hóa đơn theo quy tắc Java |

## ShopQrConfigController

[Controller Java](../be/src/main/java/com/taphoa/debt/qr/ShopQrConfigController.java)

| Method và route | Kiểu trả Java | React | Java test | Ràng buộc nổi bật |
|---|---|---|---|---|
| `GET /api/settings/bank-qr` | `ShopQrConfigDto` | — | — | JWT |
| `PUT /api/settings/bank-qr` | `ShopQrConfigDto` | — | — | JWT |

## SummaryController

[Controller Java](../be/src/main/java/com/taphoa/debt/summary/SummaryController.java)

| Method và route | Kiểu trả Java | React | Java test | Ràng buộc nổi bật |
|---|---|---|---|---|
| `GET /api/summary` | `SummaryDto` | SummaryPage | SummaryApiIntegrationTest, DebtManagementSystemTest | JWT |

## TrashController

[Controller Java](../be/src/main/java/com/taphoa/debt/trash/TrashController.java)

| Method và route | Kiểu trả Java | React | Java test | Ràng buộc nổi bật |
|---|---|---|---|---|
| `GET /api/trash` | `SummaryDto` | TrashPage, CustomerDetailPage | SummaryApiIntegrationTest | JWT |

## VtcPayController

[Controller Java](../be/src/main/java/com/taphoa/debt/payment/VtcPayController.java)

| Method và route | Kiểu trả Java | React | Java test | Ràng buộc nổi bật |
|---|---|---|---|---|
| `POST /api/payments/vtcpay/ipn` | `ResponseEntity<String>` | — | — | Kiểm chữ ký và đối chiếu đơn/số tiền trước cập nhật trạng thái |
| `GET /api/payments/vtcpay/return` | `RedirectView` | — | — | Chuyển hướng về UI đơn hàng; không ghi nhận thanh toán |
| `GET /api/payments/vtcpay/config` | `ResponseEntity<?>` | CardShopPage | — | JWT |

## Route trình duyệt và IPC Electron

- `SpaForwardController.forward` trả `index.html` cho các route SPA đã khai báo. Khi dùng Tauri, kiểm tra cả deep link và chuyển trang phía React.
- `desktop/preload.js` nối sáu handler trong `desktop/main.js`: `pick-backup-folder`, `get-backup-folder`, `set-backup-folder`, `write-backup-file`, `allow-close-and-quit`, `print-silent`. Giữ cả event `app-close-request` đi từ main tới renderer.
- `SettingsPage` và `ExitBackupDialog` gọi tải backup trực tiếp qua `fetch`. `ProductThumb` lấy ảnh theo route sản phẩm hoặc biến thể. Adapter thay riêng helper `api()` sẽ còn các đường gọi này.
- `print.js` gọi `printSilent`; máy in Windows và máy quét cần kiểm thử trên bản desktop thật.
