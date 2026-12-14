use crate::preview_ipc::PreviewState;
use rusqlite::{params, Connection, OptionalExtension};
use tauri::State;

const KEY: &str = "shop_display_name";
const DEFAULT_NAME: &str = "Tạp hóa Phúc Sơn";
const MAX_NAME_LENGTH: usize = 80;

fn read(db: &Connection) -> rusqlite::Result<String> {
    let value: Option<String> = db
        .query_row(
            "SELECT setting_value FROM shop_settings WHERE setting_key = ?1",
            [KEY],
            |row| row.get(0),
        )
        .optional()?;
    Ok(value.unwrap_or_else(|| DEFAULT_NAME.to_owned()))
}

fn write(db: &Connection, name: &str) -> Result<String, String> {
    let name = name.trim();
    if name.is_empty()
        || name.encode_utf16().count() > MAX_NAME_LENGTH
        || name.chars().any(char::is_control)
    {
        return Err("Tên cửa hàng cần từ 1 đến 80 ký tự trên một dòng".into());
    }
    db.execute(
        "INSERT INTO shop_settings (setting_key, setting_value) VALUES (?1, ?2)
         ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value",
        params![KEY, name],
    )
    .map_err(|_| "Không thể lưu tên cửa hàng".to_string())?;
    Ok(name.to_owned())
}

pub(crate) fn get(state: &PreviewState, token: String) -> Result<String, String> {
    state.with_session(&token, |db| {
        read(db).map_err(|_| "Không thể đọc tên cửa hàng".into())
    })
}

pub(crate) fn update(state: &PreviewState, token: String, name: String) -> Result<String, String> {
    state.with_session(&token, |db| write(db, &name))
}

#[tauri::command]
pub(crate) async fn preview_shop_name(
    state: State<'_, PreviewState>,
    token: String,
) -> Result<String, String> {
    get(&state, token)
}

#[tauri::command]
pub(crate) async fn preview_update_shop_name(
    state: State<'_, PreviewState>,
    token: String,
    name: String,
) -> Result<String, String> {
    update(&state, token, name)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn defaults_for_existing_profiles_and_preserves_name_on_rejected_update() {
        let mut db = Connection::open_in_memory().unwrap();
        crate::migrate(&mut db).unwrap();
        assert_eq!(read(&db).unwrap(), DEFAULT_NAME);
        assert_eq!(write(&db, "  Cửa hàng thử  ").unwrap(), "Cửa hàng thử");
        assert_eq!(write(&db, "Tạp hóa mới").unwrap(), "Tạp hóa mới");
        for invalid in ["", "    ", "Hai\ndòng", &"a".repeat(81)] {
            assert!(write(&db, invalid).is_err());
        }
        assert_eq!(read(&db).unwrap(), "Tạp hóa mới");
    }
}
