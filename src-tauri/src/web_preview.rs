#[cfg(windows)]
use crate::{backup_ipc, product_import};
use crate::{
    bank_qr, preview_ipc, product_ipc, product_normalize, product_write, profile_lock::ProfileLock, sale_read_ipc,
    sale_report, sale_write_ipc, shop_name, debt_qr_ipc, product_images, product_manage,
    product_name_lookup,
};
use rusqlite::{params, Connection, TransactionBehavior};
use serde::{de::DeserializeOwned, Deserialize};
use serde_json::{json, Value};
use std::{
    io::{self, BufRead, Write},
    path::{Path, PathBuf},
    time::{Duration, Instant},
};

#[derive(Deserialize)]
struct Request {
    id: u64,
    command: String,
    args: Value,
}

fn argument<T: DeserializeOwned>(args: &mut Value, name: &str) -> Result<T, String> {
    serde_json::from_value(args[name].take())
        .map_err(|_| format!("Tham số {name} không hợp lệ"))
}

struct WebStorage {
    images: product_images::ImageRoot,
    #[cfg(windows)]
    backups: backup_ipc::BackupPaths,
}

impl WebStorage {
    fn new(root: &Path, database: PathBuf) -> Self {
        Self {
            images: product_images::ImageRoot(root.join("product-images")),
            #[cfg(windows)]
            backups: backup_ipc::BackupPaths::new(database, root.to_owned()),
        }
    }
}

fn dispatch(state: &preview_ipc::PreviewState, storage: &WebStorage, mut request: Request) -> Result<Value, String> {
    macro_rules! call {
        (async $function:path $(; $resource:expr)? $(, $argument:literal)*) => {
            serde_json::to_value(tauri::async_runtime::block_on(
                $function(state $(, $resource)? $(, argument(&mut request.args, $argument)? )*)
            )?)
                .map_err(|_| "Không thể gửi kết quả".to_string())
        };
        ($function:path $(; $resource:expr)? $(, $argument:literal)*) => {
            serde_json::to_value($function(state $(, $resource)? $(, argument(&mut request.args, $argument)? )*)?)
                .map_err(|_| "Không thể gửi kết quả".to_string())
        };
    }
    match request.command.as_str() {
        "preview_login" => call!(preview_ipc::login, "username", "password"),
        "preview_username" => call!(preview_ipc::username, "token"),
        "preview_logout" => call!(preview_ipc::logout, "token"),
        "preview_pin_configured" => call!(preview_ipc::pin_configured, "token"),
        "preview_setup_pin" => call!(preview_ipc::setup_pin, "token", "password", "pin"),
        "preview_change_pin" => call!(preview_ipc::change_pin, "token", "currentPin", "newPin"),
        "preview_customers" => call!(preview_ipc::customers, "token", "options"),
        "preview_customer" => call!(preview_ipc::customer, "token", "id", "trashView"),
        "preview_customer_debts" => call!(preview_ipc::customer_debts, "token", "id", "options"),
        "preview_create_debt_batch" => call!(preview_ipc::create_debt_batch_for_session, "token", "input"),
        "preview_summary" => call!(preview_ipc::summary, "token", "query", "page", "options"),
        "preview_inventory" => call!(preview_ipc::inventory, "token"),
        "preview_shop_name" => call!(shop_name::get, "token"),
        "preview_update_shop_name" => call!(shop_name::update, "token", "name"),
        "preview_products" => call!(product_ipc::products, "token", "options"),
        "preview_product" => call!(product_ipc::product, "token", "id"),
        "preview_product_by_barcode" => call!(product_ipc::product_by_barcode, "token", "barcode"),
        "preview_product_barcode_check" => {
            call!(product_ipc::product_barcode_check, "token", "barcode", "excludeId")
        }
        "preview_product_code_stats" => call!(product_ipc::product_code_stats, "token"),
        "preview_create_product" => call!(product_write::create_product, "token", "input"),
        "preview_quick_product" => call!(product_write::quick_product, "token", "input"),
        "preview_update_product" => call!(product_write::update_product, "token", "id", "input"),
        "preview_product_normalize" => call!(product_normalize::preview_for_session, "token", "limit", "category"),
        "preview_apply_product_normalize" => call!(product_normalize::apply_for_session, "token", "pin"),
        "preview_sales" => call!(sale_read_ipc::sales, "token", "options"),
        "preview_sale" => call!(sale_read_ipc::sale, "token", "id"),
        "preview_cancel_sale" => call!(sale_read_ipc::cancel_preview_sale, "token", "id"),
        "preview_sale_report" => call!(sale_report::sale_report, "token", "from", "to"),
        "preview_checkout" => call!(sale_write_ipc::checkout, "token", "input"),
        "preview_replace_sale" => call!(sale_write_ipc::replace_sale, "token", "id", "input"),
        "preview_bank_qr" => call!(bank_qr::bank_qr, "token"),
        "preview_setup_available" => call!(preview_ipc::setup_available),
        "preview_setup" => call!(preview_ipc::setup, "pin"),
        "preview_trash" => call!(preview_ipc::trash, "token", "query", "page", "size", "sort"),
        "preview_unpay_debt" => call!(preview_ipc::unpay_debt, "token", "id", "pin"),
        "preview_verify_pin" => call!(preview_ipc::verify_pin, "token", "pin"),
        "preview_pay_customer" => call!(preview_ipc::pay_customer, "token", "id", "amount"),
        "preview_pay_batch" => call!(preview_ipc::pay_batch, "token", "ids"),
        "preview_pay_debt" => call!(preview_ipc::pay_debt, "token", "id", "amount", "cascadeRemainder"),
        "preview_delete_debt" => call!(preview_ipc::delete_debt_for_session, "token", "id"),
        "preview_debt" => call!(preview_ipc::debt, "token", "id"),
        "preview_search_debts" => call!(preview_ipc::search_debts, "token", "query", "debtType", "page", "size", "sort"),
        "preview_create_debt" => call!(preview_ipc::create_debt_for_session, "token", "input"),
        "preview_update_debt" => call!(preview_ipc::update_debt, "token", "id", "input"),
        "preview_update_customer" => call!(preview_ipc::update_customer_for_session, "token", "id", "name", "parentName", "note"),
        "preview_create_customer" => call!(preview_ipc::create_customer_for_session, "token", "name", "parentName", "note"),
        "preview_delete_customer" => call!(preview_ipc::delete_customer_for_session, "token", "id"),
        "preview_update_inventory" => call!(preview_ipc::update_inventory, "token", "enabled", "threshold"),
        "preview_change_password" => call!(preview_ipc::change_password, "token", "currentPassword", "newPassword"),
        "preview_create_debt_qr" => call!(debt_qr_ipc::create_debt_qr, "token", "id", "amount"),
        "preview_mark_debt_qr_used" => call!(debt_qr_ipc::mark_debt_qr_used, "token", "id"),
        "preview_bank_qr_update" => call!(bank_qr::bank_qr_update, "token", "input"),
        #[cfg(windows)]
        "preview_import_products" => call!(async product_import::import_for_session, "token", "pin", "filename", "content"),
        "preview_delete_fake_codes" => call!(product_manage::delete_fake_codes_for_session, "token", "pin"),
        "preview_rename_product" => call!(product_manage::rename_product, "token", "id", "name"),
        "preview_delete_product" => call!(product_manage::delete_product, "token", "id"),
        "preview_product_name_suggestion" => call!(async product_name_lookup::product_name_suggestion, "token", "id"),
        "preview_product_image" => call!(product_images::product_image; &storage.images, "token", "productId", "variantId"),
        "preview_save_product_image" => call!(product_images::save_product_image; &storage.images, "token", "productId", "variantId", "content"),
        "preview_delete_product_image" => call!(product_images::delete_product_image, "token", "productId", "variantId"),
        #[cfg(windows)]
        "preview_export_recovery_code" => call!(backup_ipc::export_recovery_code; &storage.backups, "token", "pin"),
        #[cfg(windows)]
        "preview_r2_configured" => call!(backup_ipc::r2_configured; &storage.backups, "token"),
        #[cfg(windows)]
        "preview_test_r2" => call!(async backup_ipc::test_r2; &storage.backups, "token"),
        #[cfg(windows)]
        "preview_sync_r2" => call!(async backup_ipc::sync_r2; &storage.backups, "token"),
        #[cfg(windows)]
        "preview_list_r2_backups" => call!(async backup_ipc::list_r2_backups; &storage.backups, "token"),
        #[cfg(windows)]
        "preview_save_r2" => call!(async backup_ipc::save_r2; &storage.backups, "token", "credentials"),
        #[cfg(windows)]
        "preview_first_restore_folder" => call!(backup_ipc::first_restore_folder; &storage.backups),
        #[cfg(windows)]
        "preview_first_restore" => call!(async backup_ipc::first_restore; &storage.backups, "filename", "recoveryCode", "r2Credentials"),
        #[cfg(windows)]
        "preview_activate_first_restore" => call!(backup_ipc::activate_first_restore; &storage.backups, "id"),
        #[cfg(windows)]
        "preview_list_backups" => call!(backup_ipc::list_backups; &storage.backups, "token"),
        #[cfg(windows)]
        "preview_stage_restore" => call!(async backup_ipc::stage_restore_for_session; &storage.backups, "token", "filename", "recoveryCode", "fromR2"),
        #[cfg(windows)]
        "preview_backup_folder" => call!(backup_ipc::backup_folder; &storage.backups, "token"),
        #[cfg(windows)]
        "preview_make_backup" => call!(async backup_ipc::make_backup_for_session; &storage.backups, "token"),
        _ => Err("Lệnh web thử không hợp lệ".into()),
    }
}

fn seed(db: &mut Connection) -> Result<(), Box<dyn std::error::Error>> {
    let tx = db.transaction_with_behavior(TransactionBehavior::Immediate)?;
    if crate::bootstrap::available(&tx)? {
        let password_hash = bcrypt::hash("123456", 10)?;
        tx.execute(
            "INSERT INTO users (username, password_hash, created_at)
             VALUES ('admin', ?1, CURRENT_TIMESTAMP)",
            params![password_hash],
        )?;
        tx.execute_batch(
            "INSERT INTO customers (name, created_at, updated_at)
             VALUES ('Khách thử POS', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
             INSERT INTO products
                (id, barcode, name, cost_price, sell_price, stock_qty, unit,
                 real_barcode, has_physical_barcode, created_at, updated_at)
             VALUES
                (1, '036000291452', 'Bánh thử', 700000, 1050000, 40, 'Gói',
                 1, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
                (2, 'WEB-002', 'Gạo thử', 1200000, 1500000, 30, 'Kg',
                 0, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
             INSERT INTO product_units (product_id, name, factor, sell_price, cost_price, is_base)
             VALUES (1, 'Gói', 1, 1050000, 700000, 1), (2, 'Kg', 1, 1500000, 1200000, 1);
             INSERT INTO product_barcodes (product_id, code, kind)
             VALUES (1, '036000291452', 'PRIMARY');",
        )?;
    }
    tx.commit()?;
    Ok(())
}

fn lock_profile(root: &Path) -> io::Result<ProfileLock> {
    let deadline = Instant::now() + Duration::from_secs(5);
    loop {
        match ProfileLock::acquire(root) {
            Err(error) if error.kind() == io::ErrorKind::WouldBlock && Instant::now() < deadline => {
                std::thread::sleep(Duration::from_millis(100));
            }
            result => return result,
        }
    }
}

pub(crate) fn run() -> Result<(), Box<dyn std::error::Error>> {
    let root = std::env::var_os("PHUC_SON_WEB_PROFILE")
        .map(PathBuf::from)
        .unwrap_or_else(|| Path::new(env!("CARGO_MANIFEST_DIR")).join("target/web-pos-preview"));
    if !root.is_absolute() {
        return Err("PHUC_SON_WEB_PROFILE phải là đường dẫn tuyệt đối".into());
    }
    std::fs::create_dir_all(&root)?;
    let _lock = lock_profile(&root)?;
    let database = root.join("preview.sqlite3");
    let mut db = crate::open_preview(&database)?;
    crate::migrate(&mut db)?;
    let database = if let Some(restored) = crate::restore_profile::selected(&root)? {
        if !crate::bootstrap::available(&db)? {
            return Err("Hồ sơ web gốc không còn trống. Dừng để bảo toàn dữ liệu.".into());
        }
        db = crate::open_preview(&restored)?;
        crate::migrate(&mut db)?;
        restored
    } else {
        if std::env::var_os("PHUC_SON_WEB_EMPTY_PROFILE").is_none() {
            seed(&mut db)?;
        }
        database
    };
    let storage = WebStorage::new(database.parent().ok_or("Thiếu thư mục dữ liệu web")?, database.clone());
    #[cfg(windows)]
    storage.backups.start_schedule();
    let state = preview_ipc::PreviewState::new(db);

    let mut stdout = io::stdout().lock();
    for line in io::stdin().lock().lines() {
        let result = match serde_json::from_str::<Request>(&line?) {
            Ok(request) => {
                let id = request.id;
                match dispatch(&state, &storage, request) {
                    Ok(data) => json!({ "id": id, "data": data }),
                    Err(error) => json!({ "id": id, "error": error }),
                }
            }
            Err(_) => json!({ "error": "Yêu cầu không hợp lệ" }),
        };
        writeln!(stdout, "{result}")?;
        stdout.flush()?;
    }
    #[cfg(windows)]
    storage.backups.finish_web_session();
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_storage() -> WebStorage {
        let root = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
        WebStorage::new(&root, root.join("preview.sqlite3"))
    }

    #[test]
    fn web_saves_vietqr_image_with_pin_and_generates_per_payment_qr() {
        let mut db = Connection::open_in_memory().unwrap();
        crate::migrate(&mut db).unwrap();
        seed(&mut db).unwrap();
        let state = preview_ipc::PreviewState::new(db);
        let storage = test_storage();
        let call = |command: &str, args| dispatch(&state, &storage, Request { id: 1, command: command.into(), args });
        let token = call("preview_login", json!({"username":"admin","password":"123456"})).unwrap();
        call("preview_setup_pin", json!({"token":token,"password":"123456","pin":"7384"})).unwrap();
        let original_image = crate::vietqr::payment_image(
            &crate::vietqr::Destination { bank_bin: "970436".into(), account_no: "0012345678901".into() }, "5000", "MA CU", "ABCDEF",
        ).unwrap();
        let png = original_image.split_once(',').unwrap().1;
        let settings = |pin, enabled, image| call("preview_bank_qr_update", json!({"token":token,"input":{
            "enabled":enabled,"pin":pin,"imageContent":image,
        }}));
        assert!(settings("0000", true, Some(png)).is_err());
        assert!(call("preview_bank_qr", json!({"token":token})).unwrap()["imageUrl"].is_null());
        assert!(settings("7384", true, Some("AAAA")).is_err());
        let saved = settings("7384", true, Some(png)).unwrap();
        let qr = call("preview_create_debt_qr", json!({"token":token,"id":"1","amount":201000})).unwrap();
        assert_eq!(qr["amount"], "201000.00");
        assert_eq!(qr["transferContent"], "KH THU POS CK SO NO");
        assert_ne!(qr["qrImageUrl"], saved["imageUrl"]);
        assert!(qr["qrImageUrl"].as_str().unwrap().starts_with("data:image/png;base64,"));
        assert!(qr["id"].is_string());
        let disabled = settings("7384", false, None).unwrap();
        assert_eq!(disabled["imageUrl"], saved["imageUrl"]);
        assert_eq!(call("preview_create_debt_qr", json!({"token":token,"id":"1","amount":1500})).unwrap_err(), "Chưa bật QR chuyển khoản");
    }

    #[test]
    fn web_debt_payment_supports_qr_partial_and_full_settlement() {
        let mut db = Connection::open_in_memory().unwrap();
        db.pragma_update(None, "foreign_keys", true).unwrap();
        crate::migrate(&mut db).unwrap();
        seed(&mut db).unwrap();
        db.execute(
            "INSERT INTO shop_qr_config (id, enabled, bank_bin, account_no, account_name, updated_at)
             VALUES (1, 1, '999999', '123456789', 'Cua hang thu', '2026-01-01')",
            [],
        ).unwrap();
        let state = preview_ipc::PreviewState::new(db);
        let storage = test_storage();
        let call = |command: &str, args| {
            dispatch(&state, &storage, Request { id: 1, command: command.into(), args })
        };
        let token = call("preview_login", json!({"username":"admin","password":"123456"})).unwrap();
        let created = call("preview_create_debt", json!({"token":token, "input":{
            "debtType":"PERSONAL", "customerName":"Khách thử trả nợ", "parentName":null,
            "pickerName":"An", "amount":5000, "productNote":"Hàng thử", "occurredAt":"2026-01-02T10:00:00",
        }})).unwrap();
        let customer = &created["customerId"];
        let debt = &created["id"];
        let qr = call("preview_create_debt_qr", json!({"token":token,"id":customer,"amount":1500})).unwrap();
        assert_eq!(qr["amount"], "1500.00");
        assert!(qr["qrImageUrl"].as_str().unwrap().starts_with("https://img.vietqr.io/"));
        call("preview_mark_debt_qr_used", json!({"token":token,"id":qr["id"]})).unwrap();
        call("preview_pay_customer", json!({"token":token,"id":customer,"amount":1500})).unwrap();
        let active = call("preview_debt", json!({"token":token,"id":debt})).unwrap();
        assert_eq!(active["amount"], "350000");
        assert_eq!(active["paid"], false);
        call("preview_pay_batch", json!({"token":token,"ids":[debt]})).unwrap();
        let paid = call("preview_debt", json!({"token":token,"id":debt})).unwrap();
        assert_eq!(paid["paid"], true);
    }

    #[test]
    fn web_debt_batch_saves_separate_past_dates_and_rolls_back_on_error() {
        let mut db = Connection::open_in_memory().unwrap();
        db.pragma_update(None, "foreign_keys", true).unwrap();
        crate::migrate(&mut db).unwrap();
        seed(&mut db).unwrap();
        let state = preview_ipc::PreviewState::new(db);
        let call = |command: &str, args| {
            dispatch(&state, &test_storage(), Request { id: 1, command: command.into(), args })
        };
        let token = call("preview_login", json!({"username":"admin","password":"123456"})).unwrap();
        let debt = |date: &str, amount, note: &str| json!({
            "debtType": "PERSONAL", "customerName": "Khách nhập theo tháng", "parentName": null,
            "pickerName": "An", "amount": amount, "productNote": note, "occurredAt": date,
        });
        let submit = |key: &str, debts| call("preview_create_debt_batch", json!({
            "token": token, "input": {"clientRequestId":key, "debts":debts},
        }));
        let first = debt("2025-12-13T00:00:00", 12_000, "Sữa\nGhi chú: Lấy hộ");
        let second = debt("2025-12-14T00:00:00", 15_500, "Bánh");
        assert!(submit("reused-after-failure", vec![
            first.clone(), debt("2025-12-14T00:00:00", 1_250, "Bánh"),
        ]).is_err());
        let saved = submit("reused-after-failure", vec![first.clone(), second.clone()]).unwrap();
        assert_eq!(saved["count"], 2);
        assert_eq!(submit("reused-after-failure", vec![first, second.clone()]).unwrap(), saved);
        assert!(submit("reused-after-failure", vec![second]).is_err());

        let debts = call("preview_customer_debts", json!({
            "token":token, "id":saved["customerId"], "options":{"page":0,"size":20,"sort":"dateDesc"},
        })).unwrap();
        assert_eq!(debts["totalElements"], 2);
        assert_eq!(debts["content"][0]["occurredAt"], "2025-12-14T00:00:00");
        assert_eq!(debts["content"][0]["amount"], "1550000");
        assert_eq!(debts["content"][1]["occurredAt"], "2025-12-13T00:00:00");
        assert_eq!(debts["content"][1]["amount"], "1200000");
        assert_eq!(debts["content"][1]["productNote"], "Sữa\nGhi chú: Lấy hộ");
    }

    #[test]
    fn web_updates_debt_customer_note_and_amount_in_steps_of_500_dong() {
        let mut db = Connection::open_in_memory().unwrap();
        crate::migrate(&mut db).unwrap();
        seed(&mut db).unwrap();
        let state = preview_ipc::PreviewState::new(db);
        let call = |command: &str, args| {
            dispatch(&state, &test_storage(), Request { id: 1, command: command.into(), args })
        };
        let token = call("preview_login", json!({"username":"admin","password":"123456"})).unwrap();
        let mut input = json!({
            "debtType": "PERSONAL", "customerName": "Khách ban đầu", "pickerName": "An",
            "amount": 2_000, "productNote": "Ghi chú cũ", "occurredAt": "2026-01-01T10:00:00",
        });
        let created = call("preview_create_debt", json!({"token": token, "input": input})).unwrap();
        let id = &created["id"];
        input["customerName"] = json!("Khách đã sửa");
        input["productNote"] = json!("Ghi chú mới");
        input["amount"] = json!(2_500);
        call("preview_update_debt", json!({"token": token, "id": id, "input": input})).unwrap();

        let saved = call("preview_debt", json!({"token": token, "id": id})).unwrap();
        assert_eq!(saved["customerName"], "Khách đã sửa");
        assert_eq!(saved["productNote"], "Ghi chú mới");
        assert_eq!(saved["amount"], "250000");
    }

    #[test]
    fn web_normalize_previews_and_applies_only_with_a_configured_pin() {
        let mut db = Connection::open_in_memory().unwrap();
        crate::migrate(&mut db).unwrap();
        seed(&mut db).unwrap();
        db.execute(
            "UPDATE products SET name='Bánh mì 170G (tem phụ)', category='Cũ' WHERE id=1",
            [],
        ).unwrap();
        let state = preview_ipc::PreviewState::new(db);
        let call = |command: &str, args| {
            dispatch(&state, &test_storage(), Request { id: 1, command: command.into(), args })
        };
        let token = call("preview_login", json!({"username":"admin","password":"123456"})).unwrap();
        let preview = || call("preview_product_normalize", json!({"token":token,"limit":8}));
        let normalize = |pin: &str| call("preview_apply_product_normalize", json!({"token":token,"pin":pin}));
        let setup = |password: &str, pin: &str| {
            call("preview_setup_pin", json!({"token":token,"password":password,"pin":pin}))
        };

        assert_eq!(call("preview_pin_configured", json!({"token":token})).unwrap(), false);
        assert_eq!(preview().unwrap()["nameChanged"], 1);
        assert!(normalize("0173").is_err());
        assert!(setup("wrong password", "0173").is_err());
        assert_eq!(call("preview_pin_configured", json!({"token":token})).unwrap(), false);
        setup("123456", "0173").unwrap();
        assert_eq!(call("preview_pin_configured", json!({"token":token})).unwrap(), true);
        assert!(setup("123456", "9999").is_err());
        assert!(normalize("9999").is_err());
        assert_eq!(preview().unwrap()["nameChanged"], 1);
        assert_eq!(normalize("0173").unwrap()["nameChanged"], 1);
        assert_eq!(preview().unwrap()["nameChanged"], 0);
        assert_eq!(preview().unwrap()["categoryChanged"], 0);
        let product = call("preview_product", json!({"token":token,"id":"1"})).unwrap();
        assert_eq!(product["name"], "Bánh mì 170g");
        assert_eq!(product["category"], "Bánh mì & bánh bao");
        assert_eq!(product["stockQty"], 40);
        assert_eq!(product["sellPrice"], "10500.00");
    }
}
