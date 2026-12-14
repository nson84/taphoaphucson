use crate::preview_ipc::PreviewState;
use base64::{engine::general_purpose::STANDARD, Engine};
use rusqlite::{params, Connection, OptionalExtension};
use tauri::State;

const IMAGE_KEY: &str = "bank_qr_image";
const DESTINATION_KEY: &str = "bank_qr_image_destination";
const MAX_IMAGE_BYTES: usize = 5 * 1024 * 1024;

#[derive(Debug, Default, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct BankQrView {
    enabled: bool,
    bank_bin: String,
    account_no: String,
    account_name: String,
    image_url: Option<String>,
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct BankQrInput {
    enabled: bool,
    pin: String,
    image_content: Option<String>,
    #[serde(default)]
    remove_image: bool,
}

fn read_image(db: &Connection) -> rusqlite::Result<Option<String>> {
    db.query_row("SELECT setting_value FROM shop_settings WHERE setting_key = ?1", [IMAGE_KEY], |row| row.get(0)).optional()
}

pub(crate) fn image_destination(db: &Connection) -> Result<Option<crate::vietqr::Destination>, String> {
    let error = |_| "Không thể đọc ảnh QR đã lưu".to_owned();
    let saved: Option<String> = db.query_row(
        "SELECT setting_value FROM shop_settings WHERE setting_key = ?1", [DESTINATION_KEY], |row| row.get(0),
    ).optional().map_err(error)?;
    if let Some(saved) = saved {
        return serde_json::from_str(&saved).map(Some).map_err(|_| "Không thể đọc thông tin VietQR đã lưu".into());
    }
    // Older profiles can have an uploaded image with no decoded destination yet.
    let Some(image) = read_image(db).map_err(error)? else { return Ok(None) };
    let (_, value) = image.split_once(',').ok_or("Ảnh QR đã lưu không hợp lệ")?;
    let bytes = STANDARD.decode(value).map_err(|_| "Ảnh QR đã lưu không hợp lệ")?;
    crate::vietqr::read_destination(&bytes).map(Some)
}

fn read(db: &Connection) -> rusqlite::Result<BankQrView> {
    let mut config = db
        .query_row(
            "SELECT enabled, bank_bin, account_no, account_name FROM shop_qr_config WHERE id = 1",
            [],
            |row| {
                Ok(BankQrView {
                    enabled: row.get(0)?,
                    bank_bin: row.get(1)?,
                    account_no: row.get(2)?,
                    account_name: row.get(3)?,
                    image_url: None,
                })
            },
        )
        .optional()?
        .unwrap_or_default();
    config.image_url = read_image(db)?;
    Ok(config)
}

#[tauri::command]
pub(crate) async fn preview_bank_qr(
    state: State<'_, PreviewState>,
    token: String,
) -> Result<BankQrView, String> {
    bank_qr(&state, token)
}

pub(crate) fn bank_qr(
    state: &PreviewState,
    token: String,
) -> Result<BankQrView, String> {
    state.with_session(&token, |db| {
        read(db).map_err(|_| "Không thể đọc cấu hình QR".into())
    })
}

#[tauri::command]
pub(crate) async fn preview_bank_qr_update(
    state: State<'_, PreviewState>,
    token: String,
    input: BankQrInput,
) -> Result<BankQrView, String> {
    bank_qr_update(&state, token, input)
}

pub(crate) fn bank_qr_update(
    state: &PreviewState,
    token: String,
    input: BankQrInput,
) -> Result<BankQrView, String> {
    let pin = zeroize::Zeroizing::new(input.pin);
    state.with_verified_pin(&token, &pin, |db| {
        if input.enabled && input.remove_image && input.image_content.is_none() {
            return Err("Hãy tắt QR chuyển khoản khi bỏ ảnh đã lưu".into());
        }
        let error = |_| "Không thể lưu cấu hình QR".to_string();
        let tx = db.transaction().map_err(error)?;
        if let Some(content) = input.image_content {
            if content.len() > MAX_IMAGE_BYTES.div_ceil(3) * 4 {
                return Err("Ảnh QR tối đa 5 MB".into());
            }
            let bytes = STANDARD.decode(&content).map_err(|_| "Ảnh QR không hợp lệ")?;
            if bytes.len() > MAX_IMAGE_BYTES {
                return Err("Ảnh QR tối đa 5 MB".into());
            }
            let (_, mime) = crate::product_images::image_kind(&bytes)?;
            let recipient = crate::vietqr::read_destination(&bytes)?;
            let encoded = serde_json::to_string(&recipient).map_err(|_| "Không thể lưu thông tin VietQR")?;
            tx.execute(
                "INSERT INTO shop_settings (setting_key, setting_value) VALUES (?1, ?2), (?3, ?4)
                 ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value",
                params![IMAGE_KEY, format!("data:{mime};base64,{content}"), DESTINATION_KEY, encoded],
            ).map_err(error)?;
        } else if input.remove_image {
            tx.execute("DELETE FROM shop_settings WHERE setting_key IN (?1, ?2)", [IMAGE_KEY, DESTINATION_KEY]).map_err(error)?;
        }
        let now = chrono::Utc::now().to_rfc3339();
        let saved = if input.enabled {
            let config = read(&tx).map_err(error)?;
            if image_destination(&tx)?.is_none() && !crate::debt_qr::valid_destination(&config.bank_bin, &config.account_no, &config.account_name) {
                return Err("Hãy chọn ảnh VietQR để bật chuyển khoản".into());
            }
            tx.execute(
                "INSERT INTO shop_qr_config (id, enabled, bank_bin, account_no, account_name, updated_at)
                 VALUES (1, 1, '', '', '', ?1)
                 ON CONFLICT(id) DO UPDATE SET enabled = 1, updated_at = excluded.updated_at",
                [now],
            )
        } else {
            tx.execute("UPDATE shop_qr_config SET enabled = 0, updated_at = ?1 WHERE id = 1", [now])
        };
        saved.map_err(error)?;
        let config = read(&tx).map_err(error)?;
        tx.commit().map_err(error)?;
        Ok(config)
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn empty_profile_does_not_invent_payment_destination() {
        let mut db = Connection::open_in_memory().unwrap();
        crate::migrate(&mut db).unwrap();
        assert_eq!(read(&db).unwrap(), BankQrView::default());
        db.execute(
            "INSERT INTO shop_qr_config VALUES(1,1,'999999','fixture-account','Cửa hàng thử','2026-01-01')",
            [],
        ).unwrap();
        assert_eq!(read(&db).unwrap().account_no, "fixture-account");
    }
}
