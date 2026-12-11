# Rust/Tauri migration progress

- Kiểm tra sau khi gỡ stack cũ: Vite build và lint đạt, 8 test IPC đạt, 109 test Rust đạt với `CARGO_INCREMENTAL=0`, Windows release build offline với `tauri/custom-protocol` đạt. Hồ sơ đang mở trong phiên desktop trước được giữ để tránh gián đoạn giao dịch.

- 2026-12-11 — Theo yêu cầu người dùng, gỡ mã nguồn Spring Boot, Electron, script chạy stack cũ và proxy HTTP. Ứng dụng hiện chạy Rust/Tauri với SQLite, sử dụng cùng hồ sơ Tauri đã mở trước đó. Tài liệu chuyển đổi bên dưới là lịch sử. Dữ liệu cũ trên máy chưa nhập vào SQLite và không bị xóa.

- 2026-12-11 — Đã nối nhập hàng hóa XLSX và in trực tiếp khổ 58 mm qua Tauri trên Windows. Test XLSX dùng file thử thực, kiểm tra GTIN có số 0 đầu, làm tròn giá và nhập lại cùng mã. `cargo test --locked --offline --manifest-path src-tauri/Cargo.toml` đạt 109/109, gồm 6 test phục hồi. `node --test fe/src/shared/tauriApi.test.mjs` đạt 7/7, `node src-tauri/tests/verify-staged.cjs --self-test` đạt, Vite build và Rust debug build với `--features tauri/custom-protocol` đạt.
- Mở cửa sổ Tauri với `PHUC_SON_TEST_DB` trỏ tới fixture SQLite cô lập. Sau khoảng 30 giây có một bản sao lưu mã hóa `.psbak`. Đóng cửa sổ tạo bản thứ hai và tiến trình thoát mã 0. Hồ sơ thử chưa cấu hình R2 nên lần chạy này chỉ ghi bản sao trên máy. Chưa kiểm tra chu kỳ 4 giờ hoặc lúc Windows tắt trong lần chạy này.
- Gate chuyển hẳn còn mở. Windows chỉ có Microsoft Print to PDF trong lần kiểm tra, chưa xác nhận máy in nhiệt 58 mm tại quầy. Chưa diễn tập nhập từ bản sao MySQL của cửa hàng hoặc phục hồi từ bucket R2 thật. Giữ baseline Java/Electron/MySQL.

- 2026-12-11: Gỡ màn hình, route, mã xử lý mua thẻ và VTCPay khỏi cả React, Java và Tauri. Giữ schema và dữ liệu lịch sử để mở bản sao cũ và nhập MySQL. Thêm xem trước và áp dụng chuẩn hóa tên/nhóm hàng trong Rust, có xác nhận PIN và cập nhật trong transaction. `cargo test --locked --offline --manifest-path src-tauri/Cargo.toml` đạt 107/107, `node --test fe/src/shared/tauriApi.test.mjs` đạt 7/7, Maven compile offline đạt. Nhập Excel, in trực tiếp và nghiệm thu desktop còn mở.

- 2026-12-11: Đã nối Đổi mật khẩu từ Cài đặt React sang Rust/Tauri. Yêu cầu phiên hợp lệ và mật khẩu hiện tại, giới hạn số lần sai riêng, giữ BCrypt tương thích và chỉ cập nhật hash mật khẩu trong transaction. `cargo test --locked --offline --manifest-path src-tauri/Cargo.toml` đạt 108/108. `node --test fe/src/shared/tauriApi.test.mjs` đạt 7/7 và build frontend đạt. `node src-tauri/tests/import-staged.cjs --self-test` đạt với quyền tạo hard link Windows, `node src-tauri/tests/schema-parity.cjs` đối chiếu 15 bảng và 130 cột. Chưa nghiệm thu luồng VTCPay, thiết bị tại quầy, dữ liệu thật hoặc khôi phục R2 từ bản desktop. Chưa gỡ baseline.

- 2026-12-03: Giao diện R2 tách nút cấu hình và kiểm tra theo luồng Nhôm Đức. Thử qua Chrome/Vite với cấu hình đã lưu bằng DPAPI. Cloudflare trả `HTTP 403 AccessDenied` ở bước PUT tệp mẫu; chưa xác minh quyền ghi và đọc lại. Phép thử chưa tạo được object và không dùng dữ liệu cửa hàng.

- 2026-12-03: Tách trang Sao lưu và phục hồi, bỏ nút sao lưu thủ công. Tauri tạo bản sau 30 giây khi mở, mỗi 4 giờ và khi đóng cửa sổ, không hỏi xác nhận. Windows `WM_ENDSESSION` ưu tiên tạo bản trên máy nếu app còn chạy; bản chưa gửi sẽ được thử lại khi mở app. `cargo test --locked --offline --manifest-path src-tauri/Cargo.toml backup_` đạt 20/20. Chrome xác nhận route web và không còn nút sao lưu thủ công. Chưa thử tắt Windows hoặc chạy đồng bộ vào bucket R2 thật.

- 2026-12-03: Đối chiếu sao lưu R2 với Nhôm Đức SQLite tại commit `bac98e2`. Tauri kiểm tra ListObjectsV2 với tối đa một object trước khi lưu cấu hình R2 bằng DPAPI. Kiểm tra lỗi giữ cấu hình cũ. `cargo test --locked --offline --manifest-path src-tauri/Cargo.toml backup_` đạt 20/20 trên dữ liệu cô lập. Kết nối bucket R2 thật chưa kiểm chứng.

## Baseline

- 2026-11-27: `main` tại `7240414`; nhánh làm việc `migration/rust-tauri` được tạo từ commit này.
- Hiện trạng: React/Vite JavaScript, Spring Boot 4 / Java 17, MySQL 8, Electron. Đích: Tauri 2 / Rust / SQLite theo `PHUC_SON_RUST_MIGRATION_PLAN.md`.
- Repo có 18 migration Flyway, 30 file test Java. Có 82 dòng khai báo mapping route trong các controller (chưa phải số endpoint đã xác minh).
- `.agents/` là thư mục chưa theo dõi có sẵn trước khi làm; đã giữ nguyên và thêm 3 skill `data-integrity`, `project-handoff`, `safe-git-workflow`.

## Phase A — đang thực hiện

- Đã đưa plan và workflow v3 rút gọn vào repo, thêm hướng dẫn agent theo stack và bỏ `docker-compose.dev.yml`.
- Chưa hoàn thành route/DTO/DB/FE/IPC parity matrix, characterization fixtures, baseline UI và hiệu năng. Gate A **chưa đạt**.
- `cargo`/`rustc` chưa có trong PATH; Rust/Tauri build **NOT VERIFIED**.
- `cd be; .\mvnw.cmd -q test`: **PASS** (exit 0) sau khi chạy với quyền truy cập cache `.m2`; lần chạy sandbox ban đầu bị chặn lock.
- `cd fe; npm run build`: **FAIL** với `Cannot find module './at-rule'` từ `node_modules/postcss`; dependency local hiện không đầy đủ. Chưa có thay đổi FE.
- `cd fe; npm run lint`: **PASS** (exit 0), có các warning React hiện hữu.
- `cd fe; npm ci`: không có output sau khoảng một phút, đã dừng; FE build vẫn **FAIL/NOT VERIFIED** với dependency hiện tại.
- Electron runtime, UI screenshot, DB test và số đo hiệu năng: **NOT VERIFIED**.

## Việc tiếp theo

### Theo dõi 10 hạng mục

- Khi tạo tài khoản cho hồ sơ mới chưa có danh mục thẻ, seed 12 mệnh giá/nhà mạng theo Flyway V3 trong cùng giao dịch. Danh mục đã có giữ nguyên giá, trạng thái và ID. 107 test Rust đạt. Chưa thử trên màn Mua thẻ và chưa có thanh toán VTCPay.

- GET danh mục thẻ đã nối Tauri IPC. SQLite đọc thẻ đang hoạt động theo nhà mạng/mệnh giá, giữ ID và giá chính xác qua Rust/React. 106 test Rust và 7 test IPC đạt. Chưa diễn tập màn Mua thẻ sau thay đổi; luồng đơn thẻ/VTCPay và dữ liệu danh mục mặc định cho hồ sơ mới còn mở.

- PUT sửa khách đã nối Tauri IPC. Sau khi lưu, gộp hồ sơ cùng khóa tên/tham chiếu theo ID nhỏ nhất, chuyển nợ/QR/hóa đơn trước khi xóa bản trùng và giữ khách khác tham chiếu. Trả ID còn tồn tại nếu bản vừa sửa đã gộp, xử lý trường hợp Java có thể trả DTO của ID vừa bị xóa. 105 test Rust và 7 test IPC đạt. Đã thử lệnh IPC qua WebView2 với fixture: từ chối phiên trống, phiên hợp lệ trả ID còn tồn tại và số dư đúng, truy vấn SQLite xác nhận các liên kết và khóa ngoại. Chưa kiểm tra collation trên dữ liệu cửa hàng.

- Biểu mẫu sửa phiếu nợ đã nối PUT qua Tauri IPC. Giữ giới hạn và bội 1.000 đ của Java khi sửa, chặn phiếu đã trả, và cập nhật vai trò công ty cùng giao dịch mà không đổi ID nếu tên công ty giữ nguyên. Rust 104 test và IPC 7 test đạt. Diễn tập WebView2 đổi phiếu cá nhân từ 1.000 đ sang 2.000 đ kèm ghi chú mới, điều hướng về đúng khách và đọc SQLite xác nhận số tiền chính xác, ngày giờ, người lấy và trạng thái chưa trả. Vai trò công ty đã kiểm tra trong test Rust.

- Diễn tập Tauri IPC trả một phiếu nợ trên fixture qua WebView2 sau đăng nhập: trả 2.000 đ cho phiếu 1.000 đ khi chưa xác nhận phân bổ bị từ chối, hai khoản giữ nguyên. Sau xác nhận, phiếu đầu đã trả, phiếu sau còn đúng 500 đ và có ghi chú trả một phần. Kiểm tra gọi IPC trực tiếp vì API này không có nút riêng trong React hiện tại.

- GET danh sách phiếu nợ toàn cục đã nối Rust/Tauri. Chỉ trả phiếu chưa thanh toán, lọc tên khách/người lấy/ghi chú và loại nợ, phân trang với khóa ID ổn định khi trùng ngày hoặc tiền. 103 test Rust và 7 test IPC đạt. Không khôi phục trang danh sách đã bỏ. So khớp chữ hoa/thường có dấu vẫn phụ thuộc khác biệt giữa LIKE SQLite và collation MySQL.

- DELETE phiếu nợ đã nối Tauri IPC. Phiếu độc lập được xóa và cập nhật trạng thái thùng rác trong cùng giao dịch; phiếu gắn hóa đơn phải xử lý qua hủy hóa đơn. Xóa phiếu, mở lại nợ và hủy hóa đơn dùng chung quy tắc đồng bộ thùng rác. 102 test Rust đạt. Chưa gọi DELETE qua WebView.

- POST tạo khách đã nối vào Rust/Tauri IPC và dùng chung giao dịch nhận diện khách với ghi nợ/POS. Tên và tham chiếu giống nhau dùng lại ID, tham chiếu khác tách khách, ghi chú trống không ghi đè. Test Rust 101/101, IPC 6/6. Chưa thử POST qua WebView. So sánh khóa tên Unicode của Rust với collation MySQL trên dữ liệu thực vẫn là mục kiểm chứng.

- Đã port DELETE khách hàng sang Tauri IPC có phiên đăng nhập. SQLite xóa nợ của khách, gỡ liên kết khỏi hóa đơn và giữ số tiền lịch sử như FK Flyway. Nếu còn bản ghi QR chặn xóa, toàn bộ câu lệnh rollback. Rust đạt 100 test, gồm kiểm tra rollback và lịch sử hóa đơn; chưa gọi IPC này trên WebView. Cấu hình QR vẫn giữ tài khoản nhập từ baseline vì Java PUT không cập nhật đích nhận tiền.

- Đã chuyển route gợi ý tên hàng theo GTIN sang Rust/Tauri. Tra theo mã chính rồi mã phụ hợp lệ qua ba nguồn Open Facts, ưu tiên tên tiếng Việt, giữ kết quả chỉ đọc và tách tác vụ mạng khỏi khóa SQLite. Test Rust dùng dữ liệu phản hồi giả xác nhận fallback và bỏ qua mã nội bộ phi GTIN. Chưa kiểm thử gọi nguồn thật và chưa có nút gọi route trong React hiện tại.
- Thêm cache tra GTIN trong tiến trình, tối đa 256 mã, giữ kết quả tìm thấy 5 phút và kết quả trống 30 giây. Test xác nhận lượt lặp dùng lại cả hai loại kết quả. 99 test Rust đạt.

- Đã nối thao tác xóa mã ảo trong quản lý hàng hóa sang Tauri IPC có PIN. Giao dịch xóa hàng được phân loại mã ảo, giữ snapshot hóa đơn và bóc mã nội bộ khỏi hàng có GTIN hợp lệ theo baseline Java. Test Rust xác nhận rollback nếu sửa mã thất bại và gọi lại không xóa thêm. Smoke test WebView2 trên fixture xác nhận PIN sai giữ nguyên hàng, PIN đúng xóa hàng và giữ tên, mã, thành tiền trên hóa đơn. Đọc SQLite xác nhận chỉ gỡ liên kết với hàng đã xóa.

- Theo yêu cầu người dùng, tài khoản mặc định của hồ sơ mới là `admin` / `123456`. Màn thiết lập Tauri hiển thị thông tin cố định và yêu cầu đặt PIN riêng. Rust test xác nhận đăng nhập bằng mặc định, từ chối khởi tạo lại và giữ PIN cũ. Web demo trả HTTP 200 và API đăng nhập bằng thông tin mới đạt.
- Smoke test WebView2 trên Tauri Debug xác nhận hai ô tài khoản/mật khẩu chỉ đọc và không còn yêu cầu nhập lại mật khẩu. Chỉ nhập PIN đã tạo tài khoản và đăng nhập thành công; đăng nhập lại sau khi mở mới cũng đạt. SQLite lưu BCrypt thay vì mật khẩu nguyên văn. Chưa đóng gói installer từ thay đổi này.
- Diễn tập WebView2 cho lịch sao lưu sau thiết lập trễ đạt: ở giây 35 hồ sơ trống chưa có bản, sau khi tạo tài khoản thì bản đầu xuất hiện ở giây 61. Phép thử dùng giao diện thiết lập trước thay đổi mật khẩu mặc định.

- Lịch sao lưu Tauri thử lại mỗi 30 giây nếu hồ sơ chưa có tài khoản hoặc lượt khởi động lỗi, rồi chạy chu kỳ 4 giờ sau lượt khởi động thành công hoặc hợp lệ để bỏ qua vì đã có bản mới. Test hồ sơ trống, khởi tạo tài khoản và tránh backup trùng đạt trong bộ 97 test Rust. Chưa diễn tập mốc tạo tài khoản sau 30 giây trên WebView.

- Màn hình “Tôi có bản sao lưu” của hồ sơ trống đã có nguồn R2 với thông tin đọc bucket dùng một lần. Rust kiểm tra hồ sơ trống, mã khôi phục và đích đã định dạng; thông tin truy cập R2 không ghi vào cấu hình. Bản tải đi qua quy trình xác thực và tạo hồ sơ riêng hiện có. Chưa xác minh tải ở bucket thật.
- Test phục hồi R2 xác nhận tên có đường dẫn bị từ chối, thiếu cấu hình trả lỗi rõ ràng và hai nhánh lỗi không tạo file tải tạm. Bộ test Rust đạt 97/97.

- Cài đặt Tauri có nguồn phục hồi Cloudflare R2 theo tên file `.psbak`. Backend lấy đúng object theo bucket và định danh cửa hàng, tải vào file tạm có giới hạn, xác thực archive bằng khóa khôi phục và giải nén vào hồ sơ riêng. Chưa kiểm thử với bucket thật và chưa nối tải R2 ở màn hình trước đăng nhập.

- Diễn tập WebView2 trên hai hồ sơ fixture: dùng PIN để hiện mã khôi phục ở hồ sơ nguồn, mở “Tôi có bản sao lưu” ở hồ sơ trống, xác minh và giải nén `.psbak`, chọn dùng khi mở lại. Sau khi chạy lại Tauri, đăng nhập bằng tài khoản trong backup và giải mã được ảnh biến thể. Truy vấn SQLite xác nhận DB gốc vẫn có 0 tài khoản. Lần thử đầu thiếu WAL khi sao chép hồ sơ nghi thức nên không hiện mã; lần đạt lấy SQLite từ hồ sơ đã giải nén để có đủ định danh sao lưu. Chưa thử chuyển từ hồ sơ có dữ liệu hoặc tải backup trực tiếp từ R2.

- Kiểm thử WebView2 với bản sao hồ sơ nhập từ MySQL: trạng thái “Chưa cấu hình R2” xuất hiện cạnh bản local, chọn bản trong Cài đặt rồi bấm “Kiểm tra và giải nén” trả kết quả thành công. Đọc SQLite đã giải nén xác nhận integrity/FK đạt, ID và số tiền khoản nợ mẫu giữ đúng, SHA-256 ảnh sản phẩm và ảnh biến thể khớp. Chưa kích hoạt hồ sơ vừa giải nén hoặc phục hồi từ R2 trong phép thử này. Một phép thử đóng cửa sổ tự động trước đó chờ quá hạn ở hộp thoại đóng và chưa tái hiện nguyên nhân.

- Phiên web dev chạy React/Vite và Java/MySQL fixture trên loopback. JAR cũ chứa `@Lob` cho trường ghi chú, làm Hibernate báo TEXT/LONGTEXT. Mã hiện tại dùng `columnDefinition = "TEXT"`. Đã kiểm tra độc lập `mvnw.cmd -o spring-boot:run` trên MySQL fixture mới, với `ddl-auto=validate`: Flyway và Hibernate khởi động thành công, API đăng nhập trả token. Tiến trình kiểm tra độc lập đã dừng; phiên web đang mở cho người dùng vẫn dùng JAR cũ với override chỉ trong phiên thử.

- Danh sách bản sao lưu trong Cài đặt hiển thị trạng thái R2 theo dấu xác nhận đã tải lại và đối chiếu hash ở bucket đang cấu hình. Có nút cập nhật danh sách sau khi app gửi nền. Trạng thái dựa trên lần xác minh gần nhất, không kiểm tra lại sự tồn tại của object trên R2 mỗi lần mở danh sách.
- FE build, 6 test bộ chuyển IPC và 97 test Rust đạt. Build release Windows x64 chứa thay đổi danh sách và hàng đợi R2, SHA-256 `DDDCA77AB536D5A6E47733CE118FB3ABF2E6BD70C7F058E8B303CE57FD1B19CE`. Chưa kiểm tra danh sách mới qua WebView hoặc bucket R2 thật.

- Hàng đợi R2 luân phiên qua các bản chưa đồng bộ, kể cả khi bản vừa gửi gặp lỗi, rồi quay lại thử lại. Lịch tạo bản 4 giờ kiểm tra hạn trước khi thực hiện lượt gửi R2. Chưa kiểm thử bucket thật.

- Theo yêu cầu người dùng, Electron mở giao diện trực tiếp, đã gỡ màn mở đầu và các file âm chào/cảm ơn khỏi cấu hình đóng gói và mã nguồn. Kiểm tra cú pháp, cấu hình và lifecycle với Electron mock đạt. Máy chưa có runtime Electron trong workspace để kiểm lại installer.
- Tauri Windows có lịch sao lưu 30 giây sau khi mở, mỗi 4 giờ và qua hộp thoại đóng cửa sổ. Smoke test cục bộ xác nhận mốc 30 giây và thao tác sao lưu rồi thoát đều tạo file mã hóa khi chưa có phiên đăng nhập. Test Rust kiểm tra bỏ qua bản khởi động bị trùng và tạo bản theo lượt định kỳ.
- Cài đặt R2 trên Tauri lưu cấu hình theo hồ sơ trong DPAPI và yêu cầu PIN. File đã mã hóa được giữ cục bộ, gửi bằng S3 SigV4, xác minh bằng tải lại và so SHA-256, lưu dấu xác nhận theo bucket/cửa hàng, và thử lại file chờ mỗi 5 phút. Nếu chưa xác minh R2, chọn sao lưu khi thoát sẽ giữ cửa sổ mở và báo tình trạng bản local. 96 test Rust đạt, gồm cấu hình DPAPI, kích thước và hash. Chưa chạy upload trên bucket R2 thật, chưa nối phục hồi trực tiếp từ R2, tự mở app lúc Windows khởi động hoặc sao lưu trực tiếp theo sự kiện tắt Windows.
- Smoke test WebView2 trên bản sao SQLite nhập từ MySQL xác nhận backup sau 30 giây không cần login, lần đóng tiếp theo tạo bản cục bộ và giữ cửa sổ mở khi thiếu cấu hình R2. Kiểm tra được lựa chọn ở lại, thoát không tạo thêm bản, PIN sai bị từ chối và PIN đúng có số 0 đầu mở được cổng mua thẻ. Form R2 hiển thị trạng thái chưa cấu hình và che trường secret. FE lint/build đạt với cảnh báo. Build release Windows x64 tạo EXE SHA-256 `40C17A83B1EA83A2AB5DD9530422E9EB6C69F34C0E3C467E360F8C935805D762`.

- Đã chạy Tauri Debug trên bản sao của SQLite nhập từ MySQL 8.0.46 cô lập, có tài khoản với BCrypt của fixture Java và hai ảnh. Qua WebView2, điền form login bằng mật khẩu fixture rồi mở `/products/1/edit`. Ảnh sản phẩm và biến thể đều được tải qua Tauri IPC và WebView giải mã thành công (`naturalWidth = 1` cho PNG thử). Đã xác nhận PIN hash xuất từ MySQL, nhưng chưa nhập PIN trong lần chạy WebView này.

- Bộ xuất fixture MySQL giữ tham chiếu ảnh chính và ảnh biến thể. Bộ nhập `import-staged.cjs <synthetic.json> <new-directory> --images <legacy-product-images>` kiểm tra tên file theo ID và định dạng từ Java, giới hạn 5 MiB, từ chối file thiếu hoặc sai chữ ký và đối chiếu SHA-256 sau khi sao chép vào `product-images` cạnh SQLite. Lỗi trước khi công bố DB dọn ảnh đã chép. Self-test xuất/nhập đạt, gồm trường hợp file thiếu, sai loại và đường dẫn vượt thư mục. Đã diễn tập với MySQL 8.0.46 cô lập và hai ảnh PNG giả; hash hai file nguồn/đích đều khớp. Chưa kiểm tra hiển thị ảnh từ hồ sơ nhập trong cửa sổ Tauri.

- Theo yêu cầu mới, gỡ mã, cấu hình, phụ thuộc và đường chạy MySQL của dự án sau khi hoàn tất cutover SQLite và nghiệm thu. Bản lưu phục hồi của dữ liệu cửa hàng thuộc bước bàn giao dữ liệu, cần xác định riêng phạm vi xóa.
- Fixture xuất/nhập v2 chuyển cả ID tự tăng kế tiếp. Đã chạy trên MySQL 8.0.46 độc lập, xóa hàng giả có ID cao nhất rồi xuất với tài khoản SELECT-only và nhập SQLite. Câu INSERT thử trong transaction rollback xác nhận SQLite cấp đúng ID `9007199254741002`. Bộ xuất đọc từng bảng trước khi lấy counter vì InnoDB có thể trả NULL cho bảng chưa mở sau restart. V2 yêu cầu xuất lại fixture v1 và dừng ghi trong thời gian xuất để giữ counter nhất quán.

- Diễn tập MySQL 8.0.46 trên Windows với instance riêng, loopback và thư mục dữ liệu mới dưới `src-tauri/target`. Đã áp 18 file SQL Flyway theo thứ tự bằng client MySQL, thêm khách và khoản nợ giả, xuất bằng tài khoản SELECT-only rồi chạy `import-staged.cjs`. Lần trong sandbox bị EPERM khi tạo hard link, lần được cấp quyền đạt. Đối chiếu xác nhận ID `9007199254740993` và `1234567890123.45` VND được giữ chính xác, đồng thời hash toàn bộ bảng khớp. Đã dừng instance thử. Phạm vi diễn tập là fixture khách/nợ và schema, chưa có ảnh hoặc dữ liệu bán hàng thực tế.
- `cargo test --locked --offline --manifest-path src-tauri/Cargo.toml` đạt 93/93. `scripts/build-tauri.ps1 -Offline -SkipFrontendRestore` tạo EXE preview Windows x64 có SHA-256 `84033BF989BA9567F563D0694611714CA2154E2DD7F7772980985A5526ED0406`. Build có hai cảnh báo Rust dead code và một cảnh báo Vite về kích thước chunk. Installer chưa được xác minh.

- Bộ nhập fixture đối chiếu SHA-256 nội dung từng bảng giữa JSON nguồn và SQLite đã ghi, theo thứ tự khóa chính, trước khi công bố file. Manifest tùy chọn cần có `sha256` cho mỗi bảng. Self-test của `verify-staged.cjs`, `import-staged.cjs` và `export-mysql.cjs` đều đạt. Test xác nhận vẫn phát hiện hai dòng bị đổi giá dù số dòng và tổng tiền khớp. Chưa chạy với MySQL local.

- Khóa file hệ điều hành giữ một phiên Tauri trên mỗi thư mục hồ sơ, kể cả trước khi mở SQLite. Test Rust xác nhận phiên thứ hai bị chặn và mở lại được khi nhả khóa. Đã build debug và chạy smoke test Windows với marker trỏ tới hồ sơ giả: cửa sổ mở, WAL xuất hiện cạnh DB đích và tiến trình thứ hai thoát mã 101. Test này đặt marker bằng fixture, chưa đi qua thao tác bấm nút trên giao diện và chưa chuyển dữ liệu thật.

- Hồ sơ Windows trống có bước xác nhận dùng bản đã giải nén khi mở app lần sau. Kích hoạt kiểm tra lại SQLite/khóa ngoại, tài khoản, phiên bản schema và khóa DPAPI, rồi ghi marker theo cách không ghi đè. App kiểm tra hồ sơ ban đầu vẫn trống trước khi mở file phục hồi và giữ nguyên file ban đầu. 92 test desktop và FE build đạt. Chưa diễn tập mở lại bằng WebView, chưa hỗ trợ chuyển hồ sơ đã có dữ liệu, và file phát hành trước chưa chứa bước này.

- Màn hình đăng nhập của hồ sơ trống có mục **Tôi có bản sao lưu**. Nhập tên file trong thư mục sao lưu và mã khôi phục để xác minh rồi giải nén vào hồ sơ riêng. Khi hồ sơ đã có dữ liệu, backend yêu cầu đăng nhập và dùng Cài đặt. Đã kiểm tra guard trên SQLite fixture. Chưa có bước kích hoạt hồ sơ.

- SQLite trống có màn hình tạo tài khoản đầu tiên với mật khẩu và PIN do người dùng đặt. Rust chặn khởi tạo khi đã có tài khoản, dữ liệu kinh doanh hoặc định danh sao lưu. Test xác minh tài khoản mới đăng nhập được bằng BCrypt, PIN tương thích, và việc khởi tạo lần hai bị từ chối. Chưa thao tác màn hình này trên WebView hoặc dùng nó để kích hoạt hồ sơ phục hồi.
- Bản x64 build sau khi tích hợp khởi tạo tài khoản và nhập mã khôi phục. SHA-256 `6BBE626EA2135C0C0F59C7C49739F22D6877A1F925B3EC90A67E4E74B1707588`. Build thành công, chưa chạy smoke test file này.

- Cài đặt hỗ trợ nhập mã khôi phục để giải nén bản sao chọn trong thư mục sao lưu. Test xóa khóa DPAPI của fixture trước khi phục hồi, vẫn khôi phục được đúng dữ liệu bằng mã và không tạo lại khóa hay đổi DB đang chạy. 16 test backup và FE build đạt. Luồng hiện yêu cầu phiên đăng nhập, nên máy cài mới chưa có tài khoản vẫn cần quy trình bootstrap và kích hoạt hồ sơ.

- Cài đặt trên Tauri đã có nút hiện mã khôi phục trong 60 giây. Lệnh backend yêu cầu phiên và PIN hợp lệ, chỉ đọc khóa DPAPI hiện có. Mã không được lưu vào localStorage hoặc file theo thao tác này. Nhập mã để phục hồi trên máy khác vẫn chưa nối UI.

- Đã build lại bản Windows x64 có nén bằng `scripts/build-tauri.ps1 -Offline -SkipFrontendRestore`. SHA-256 `E1BCC1772863E0F8D5E93C770154DCDCFAE32156451DFD1BC49CF6EFD1256B30`. Bốn test archive đạt, gồm từ chối bản nén xác thực nhưng có dữ liệu dư hoặc vượt giới hạn giải nén. Chưa chạy lại smoke test cửa sổ cho file phát hành này.

- Bản sao lưu mới nén gzip theo luồng trước khi mã hóa. Phục hồi giới hạn lượng dữ liệu giải nén, từ chối dữ liệu dư và vẫn mở được bundle có ảnh đời trước chưa nén. Đã chạy 16 test nhóm backup và chạy lại 4 test archive sau khi thêm ca phục hồi định dạng cũ, tất cả đạt. File x64 đã công bố trước đó chưa chứa thay đổi nén.

- Đã kiểm tra file phát hành thử là PE Windows x64. SHA-256 `A0EECCD1D88D7EEFB98C324F13D21C8009B362AE81E85C8445804EE4CB5C65A5`. Đây là file chạy thử chưa ký, chưa phải bộ cài và có thể cần build lại khi tích hợp thay đổi tiếp theo.
- Mã khóa khôi phục di động có định dạng phiên bản, UUID cửa hàng và checksum để phát hiện lỗi nhập. Khâu nhập từ chối ghi đè khóa DPAPI hiện có. Các hàm này chưa được đưa vào Cài đặt, nên thử phục hồi trên máy khác vẫn chưa được xác nhận.

- Giao diện Cài đặt đã có thao tác tạo bản sao mã hóa và kiểm tra bản sao bằng cách khôi phục vào hồ sơ riêng. Bản sao gồm SQLite và toàn bộ ảnh có tham chiếu từ sản phẩm/biến thể, xác minh SHA-256 từng file và khóa ngoại trước khi công bố. Test luồng Windows dùng DPAPI, phục hồi bản sao và xác nhận DB đang mở giữ tên đã sửa sau lúc sao lưu.
- Config ngân hàng cho QR đã có API có phiên đăng nhập. Dùng đích có sẵn trong dữ liệu nhập. API PUT giữ hành vi kiểm tra input và trả cấu hình đã lưu như baseline, không tự đổi đích chuyển khoản.
- Còn thiếu nén, xuất/nhập khóa trên UI, lịch và retention, đồng bộ R2, kích hoạt hồ sơ phục hồi, diễn tập chuyển đổi MySQL và xác minh phần cứng. Script build x64 phục vụ kiểm thử, chưa phải installer ký số.

- Sao lưu thử SQLite đi qua snapshot, mã hóa AES-256-GCM theo từng đoạn được xác thực, kiểm tra lại và xuất bằng thao tác không ghi đè. Test khôi phục trên file riêng giữ dữ liệu, từ chối khóa sai, bản bị sửa/cắt, sai cửa hàng và sai schema. Test Windows lưu/đọc khóa DPAPI theo tài khoản hiện tại và giữ nguyên file bị hỏng. Chưa có archive ảnh, nén, quản lý khóa trên UI, lịch sao lưu, kích hoạt phục hồi hay R2.
- Nối tạo QR công nợ và đánh dấu đã dùng vào React/Tauri. Rust dùng đích ngân hàng đã nhập vào SQLite và từ chối khi thiếu cấu hình. Tiếp tục dùng host VietQR để hiển thị ảnh theo hành vi Java. Test chỉ dùng tài khoản giả và không tạo giao dịch thật. Luồng hiển thị endpoint VietQR, cấu hình ngân hàng trên UI và VTCPay còn phải xác minh.
- 81 test Rust desktop, 6 test Node và FE build đạt.

- Đăng ký Tauri cho tạo nhanh, đổi tên, xóa từng hàng và xác minh PIN. Hàng đã xuất hiện trên hóa đơn chuyển sang ngừng bán, kể cả khi hóa đơn đã hủy. Không lặp lại thao tác đặt tồn về 0 của Flyway V12 khi chuyển dữ liệu.
- Cộng báo cáo ngày, tháng và năm bằng BigInt trên React. Test giữ phần lẻ và lợi nhuận âm khi số tiền vượt giới hạn chính xác của Number. Báo cáo Java qua HTTP vẫn nhận dữ liệu số đã được JSON parser đọc.
- Snapshot SQLite nội bộ dùng Online Backup API, kiểm tra toàn vẹn/khóa ngoại, giữ dữ liệu đã commit trong WAL và từ chối ghi đè. Snapshot mới dùng trong test và còn cần ghép với mã hóa, ảnh, khóa phục hồi, R2 và giao diện.
- 72 test Rust desktop và 6 test Node đạt. FE build đạt.

- Nối tạo/sửa hàng hóa và ảnh hàng/biến thể, báo cáo bán hàng, danh sách thùng rác và mở lại khoản nợ có PIN vào React/Tauri. Ảnh chấp nhận JPG, PNG, WebP đến 5 MiB, dùng tên file mới và chỉ cập nhật tham chiếu sau khi ghi xong. File không còn tham chiếu được giữ lại, chưa có dọn file hoặc chuyển ảnh từ MySQL.
- Nâng cấp POS bước đầu: thu gọn cột, giữ nút hàng không mã vạch ngoài vùng cuộn, tách nút thanh toán khỏi vùng cuộn nội dung và phân biệt còn phải thu với tiền thừa. Chưa kiểm thử bố cục mới ở đủ viewport/DPI và với thiết bị quét/in.
- 64 test Rust desktop, 4 test adapter, FE build và build debug Tauri đạt. Chưa kiểm chứng qua WebView các luồng ảnh, báo cáo và mở lại khoản nợ vừa nối. Thùng rác hiển thị theo thời hạn nhưng chưa chạy tác vụ dọn tự động. Báo cáo tháng/năm trên FE vẫn cần kiểm tra độ chính xác khi tổng tiền vượt giới hạn chính xác của JavaScript.

- Tauri đã nối đọc hàng hóa, tìm kiếm, mã vạch, thống kê mã, và danh sách/chi tiết/hủy hóa đơn. Checkout và thay hóa đơn dùng lại giao dịch SQLite và có IPC kiểm tra phiên. Adapter gửi ID và tiền dạng chuỗi chính xác. Các lệnh CRUD catalog, ảnh, báo cáo và in im lặng vẫn còn mở.
- `node src-tauri/tests/make-preview-fixture.cjs` tạo file SQLite giả mới trong thư mục tạm để kiểm thử WebView. Chỉ build debug đọc biến `PHUC_SON_TEST_DB` trỏ vào file fixture đã tồn tại. Fixture đã qua trình xác minh schema và khóa ngoại.
- Build React, build desktop và 53 test Rust desktop đạt. 4 test adapter đạt. Đã mở WebView Windows với fixture và quan sát phiên đăng nhập `migration-fixture`, màn hình POS và cảnh báo tồn kho đọc từ SQLite. Chưa xác nhận giao dịch bán kết thúc qua WebView. Hành vi checkout có nợ, retry, tạo mã hóa đơn và rollback khi thay hóa đơn được kiểm thử tại SQLite.

- React đã gọi Rust/SQLite để xem khoản nợ, lọc và phân trang danh sách theo khách, ghi nợ trực tiếp, trả theo số tiền hoặc theo danh sách. Trả theo một phiếu cũng có lệnh IPC và trả DTO. Giữ ID và tiền dưới dạng chuỗi qua ranh giới JS khi đọc. Test bao phủ ngày không hợp lệ, số tiền, thứ tự phân bổ, khóa QR và hoàn tác giao dịch. Chưa kiểm chứng các thao tác trực tiếp trong WebView.
- Thêm repository đọc catalog, tra mã chính/phụ, kiểm tra trùng và tìm kiếm có phân trang với snapshot đơn vị/biến thể. Test SQLite đạt. Chưa nối IPC hàng hóa hoặc POS. Đối chiếu collation tiếng Việt vẫn còn mở.

- Cửa sổ Tauri dùng entry React chính. Adapter IPC đã nối đăng nhập/đăng xuất, tổng hợp và bộ lọc, danh sách/gợi ý/chi tiết khách thường, cảnh báo tồn và đổi PIN. Khi chạy trên Tauri, route chưa port báo rõ trong giao diện. Khi chạy Electron hoặc web, adapter tiếp tục gọi HTTP. Đã chạy 2 test hợp đồng adapter và 35 test desktop Rust. Luồng chi tiết khách còn thiếu API đọc các khoản nợ. Chưa xác nhận thao tác đăng nhập đầu cuối trên WebView với fixture.
- Thêm module tạo nợ trực tiếp và test giao dịch SQLite. Chưa cấp IPC ghi nợ trước khi xác minh tương đương collation và thời gian.
- Thêm exporter giới hạn vào schema MySQL fixture local, dùng snapshot read-only và chuỗi số nguyên cho ID/tiền. Self-test đạt. MySQL CLI 8.0.46 có sẵn. Chưa chạy roundtrip qua server MySQL hoặc chuyển ảnh.

- Preview nối truy vấn tổng hợp công nợ vào Tauri qua lệnh chỉ đọc yêu cầu phiên hợp lệ. Có tìm tên/người thân và phân trang. Tiền đi qua IPC dưới dạng chuỗi số nguyên theo 1/100 đồng, giao diện định dạng bằng BigInt. Test xác nhận từ chối phiên lạ và phiên đã logout, giữ nguyên giá trị vượt giới hạn số nguyên an toàn của JavaScript. 29 test Rust desktop và FE build đạt. Màn hình đầy đủ của React và kiểm thử trực tiếp WebView với fixture vẫn còn mở.

- Preview Tauri hiện có màn hình đăng nhập, đăng xuất và đổi PIN qua command có kiểm tra phiên. Dùng cơ sở dữ liệu riêng; không tự tạo tài khoản mặc định. `npm run build` và 28 test Rust desktop đạt. Chưa có kiểm tra thao tác trực tiếp qua cửa sổ với tài khoản fixture.
- Tổng hợp công nợ đã có module nội bộ và test. Kết quả tiền dùng số nguyên theo 1/100 đồng. Tìm kiếm tên tiếng Việt còn cần đối chiếu collation MySQL.
- `node src-tauri/tests/import-staged.cjs --self-test` đạt. Importer nhận fixture JSON tổng hợp đủ toàn bộ bảng/cột, giữ ID và tiền chính xác, từ chối ghi đè và chạy xác minh trước khi công bố file. Còn thiếu exporter MySQL snapshot và ảnh.

| Hạng mục | Kết quả hiện tại |
|---|---|
| 1. Đối chiếu nghiệp vụ | Đã lập bảng 66 route. Còn thiếu fixture và ảnh baseline đầy đủ. |
| 2. Desktop Tauri và SQLite | Bản thử đã build và mở trên Windows. Schema 15 bảng được kiểm tra. |
| 3. Nhập MySQL | Đã thêm công cụ xác minh SQLite sau nhập. Còn thiếu công cụ đọc snapshot và đối chiếu theo từng dòng, ảnh, hash. |
| 4. Xác thực và cấu hình | Đã có BCrypt, giới hạn thử, phiên nội bộ và cấu hình tồn. Còn thiếu IPC và luồng đổi PIN. |
| 5. Catalog | Đã có schema đơn vị, biến thể, mã phụ và quy tắc GTIN. Còn thiếu CRUD và ảnh. |
| 6. Bán hàng và công nợ | Đã có module SQLite ghi, đọc, hủy và thay hóa đơn. Còn thiếu nối UI, tìm/tạo khách và các luồng công nợ. |
| 7. Báo cáo, thùng rác, thẻ và QR | Còn thiếu module Rust và kiểm chứng callback thực tế. |
| 8. In, quét và giao diện | Còn thiếu nối desktop, thiết kế và kiểm thử trên phần cứng. |
| 9. Sao lưu và phục hồi | Còn thiếu archive mã hóa, R2 và phục hồi trên bản thử. |
| 10. Phát hành | Còn thiếu benchmark, installer và kiểm thử cutover. |

- Đợt song song tiếp theo bổ sung hủy hóa đơn, kiểm tra hash BCrypt và đối chiếu schema. Desktop Rust đạt 15 test. Hai kết nối SQLite ghi đồng thời với cùng mã yêu cầu chỉ tạo một hóa đơn, một khoản nợ và trừ tồn một lần. Hủy hóa đơn chặn nợ đã trả hoặc trả một phần, hoàn tồn theo snapshot hoặc fallback legacy và hoàn tác nếu vượt giới hạn tồn.
- Rust xác minh được hash mật khẩu và PIN thử do Spring BCrypt tạo. Các hàm xác thực chưa cấp phiên và chưa nối IPC.
- `node src-tauri/tests/schema-parity.cjs` đạt. 15 bảng và 130 cột khớp tên, kiểu quy đổi và nullability giữa DDL Flyway và SQLite thực thi. Chưa chạy đối chiếu metadata MySQL thật hoặc import dữ liệu.

- Triển khai song song giao dịch bán hàng SQLite, đọc hóa đơn và [đối chiếu 66 route Java](migration-routes.md). Các module SQLite chạy trong test: kiểm tra retry, hoàn tác khi ghi nợ lỗi, đơn vị cũ, giữ snapshot và phân trang. Checkout hiện cần ID khách đã tồn tại, còn thiếu tạo/tìm khách theo Java, metadata nợ, hủy/sửa và kết nối IPC.
- Đã port giới hạn thử đăng nhập/PIN theo key vào domain. Test kiểm tra khóa sau 5 lần, thời hạn 60 giây và reset khi thành công. Chưa có login/PIN qua Tauri.
- Preview bật WAL và synchronous FULL. Test lỗi giữa migration xác nhận schema và số phiên bản cùng được hoàn tác.

- Đã đọc lại plan đính kèm và đối chiếu SHA-256 với bản trong repo. Hai file giống nhau.
- Migration 003 bổ sung bảng người dùng, thẻ, QR và cấu hình. Test Rust xác nhận nâng schema từ bản thử V2 lên V3 giữ nguyên ID và tên khách thử. Test SQLite fixture và hai test desktop đạt.
- `cargo build --locked --offline --manifest-path src-tauri/Cargo.toml` đạt. Đã mở file debug `src-tauri/target/debug/phuc-son-desktop.exe` trên Windows và xác nhận cửa sổ phản hồi. Đây là smoke test khởi động, chưa xác nhận thao tác nghiệp vụ hoặc installer.

| Gate | Điều kiện còn mở |
|---|---|
| A | Fixture kết quả từ Java, đối chiếu từng endpoint, ảnh và số đo baseline |
| B | Đọc schema MySQL test thực tế, import snapshot, kiểm tra dữ liệu/ảnh/hash và chạy thử cutover |
| C | Nối React qua IPC và kiểm thử các module Rust bằng cùng fixture |
| D | In, quét, nháp, âm thanh và luồng thoát |
| E | Backup mã hóa, R2 và phục hồi thử trên profile riêng |
| F | Thiết kế lại giao diện, ảnh so sánh và kiểm tra bàn phím/DPI |
| G | Benchmark, kiểm tra bảo mật và installer Windows x64 |

- Bản thử desktop Tauri có điểm khởi động riêng và dùng SQLite bundled. Mỗi lần mở, schema được nâng trong transaction và kiểm tra `user_version`. Dữ liệu thử nằm trong thư mục app riêng của identifier `vn.phucson.pos.migration-preview`.
- `npm run build` và `cargo check --manifest-path src-tauri/Cargo.toml --offline` đạt trên Windows. Bản thử hiện hiển thị trạng thái khởi tạo, chưa nối các màn hình nghiệp vụ.

- Thêm SQLite schema fixture cho khách, hàng, đơn vị, mã phụ, biến thể, hóa đơn và công nợ. `node src-tauri/tests/sales-schema.cjs` đạt với SQLite trong bộ nhớ. Kiểm tra khóa ngoại, khóa chống trùng yêu cầu, số tiền nguyên, snapshot dòng hóa đơn, cascade catalog, `integrity_check` và `foreign_key_check`.
- Schema này chưa được app mở. Collation MySQL/SQLite, timestamps, dữ liệu thanh toán và công cụ import vẫn cần đối chiếu. Chưa thực hiện cutover.

- Đã thêm bảng [đối chiếu theo nhóm nghiệp vụ](migration-parity.md) và port checksum GTIN/EAN-13 từ `BarcodeUtil`. `cargo test --offline --manifest-path src-tauri/domain/Cargo.toml` đạt 4 test. Đây là bảng theo nhóm, còn thiếu đối chiếu từng endpoint.

### Cập nhật triển khai Rust

- Tìm thấy Cargo 1.100.0 trong thư mục người dùng. Module `src-tauri/domain` đã port quy tắc làm tròn POS từ `SaleService.roundingFor`. Tiền dùng số nguyên theo đơn vị 1/100 đồng để giữ hai chữ số thập phân của Java. Module chưa được nối vào luồng bán hàng.
- `cargo test --offline` trong `src-tauri/domain` đạt 2 test. Bao phủ sáu phương thức thanh toán, tổng đã tròn, số lẻ, số không và số âm.
- `npm ci --fetch-retries=0` chạy thành công khi npm registry truy cập được. `npm run build` đạt bằng dependency từ lockfile, có cảnh báo kích thước bundle.
- Inventory xác nhận POS đang gọi `/api/sales/{id}/replace` qua `amendSaleId`. Layout hiển thị cảnh báo tồn từ inventory settings. Electron đăng ký sáu handler gồm chọn, đọc và ghi thư mục backup, ghi file backup, thoát app và in im lặng. Các luồng này cần được giữ trong bản Tauri.
- Gate A vẫn đang mở. Tauri runtime, SQLite schema, nhập dữ liệu và đối chiếu toàn bộ nghiệp vụ chưa hoàn tất.

1. Lập matrix từng endpoint/DTO/side effect/bảng/quyền/test/FE caller/IPC từ source.
2. Chạy Maven test, FE build/lint và Electron trên Windows với DB test cô lập; ghi kết quả, screenshot và số đo baseline.
3. Viết characterization tests cho các invariant tiền, hàng, nợ, thanh toán, backup; so sánh docs với code.
4. Chỉ sau Gate A, cài/kiểm tra Rust toolchain, scaffold Tauri và bắt đầu SQLite migration trên fixture. Không truy cập DB thật.
