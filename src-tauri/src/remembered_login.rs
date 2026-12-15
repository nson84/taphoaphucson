use std::{fs, io::{self, Read, Write}, path::{Path, PathBuf}};
use tauri::Manager;
use zeroize::Zeroizing;

const LIMIT: u64 = 8192;
const ERROR: &str = "Không thể cập nhật thông tin đăng nhập đã lưu.";

#[derive(serde::Serialize, serde::Deserialize)]
pub(crate) struct Login {
    username: String,
    password: String,
}

impl Drop for Login {
    fn drop(&mut self) {
        use zeroize::Zeroize;
        self.password.zeroize();
    }
}

fn path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    app.path().app_local_data_dir().map(|dir| dir.join("remembered-login.dpapi"))
        .map_err(|_| ERROR.into())
}

fn load(path: &Path) -> Result<Option<Login>, String> {
    let file = match fs::File::open(path) {
        Ok(file) => file,
        Err(err) if err.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(_) => return Err(ERROR.into()),
    };
    let mut encrypted = Vec::new();
    file.take(LIMIT + 1).read_to_end(&mut encrypted).map_err(|_| ERROR)?;
    if encrypted.len() as u64 > LIMIT {
        return Err(ERROR.into());
    }
    let data = crate::backup_key::unprotect_configuration(&mut encrypted).map_err(|_| ERROR)?;
    serde_json::from_slice(&data).map(Some).map_err(|_| ERROR.into())
}

fn save(path: &Path, login: Option<Login>) -> Result<(), String> {
    let Some(login) = login else {
        return match fs::remove_file(path) {
            Ok(()) => Ok(()),
            Err(err) if err.kind() == io::ErrorKind::NotFound => Ok(()),
            Err(_) => Err(ERROR.into()),
        };
    };
    let mut data = Zeroizing::new(serde_json::to_vec(&login).map_err(|_| ERROR)?);
    let encrypted = crate::backup_key::protect_configuration(&mut data).map_err(|_| ERROR)?;
    if encrypted.len() as u64 > LIMIT {
        return Err(ERROR.into());
    }
    let temp = path.with_file_name(format!("remembered-login-{}.tmp", uuid::Uuid::new_v4()));
    let mut file = fs::OpenOptions::new().write(true).create_new(true).open(&temp).map_err(|_| ERROR)?;
    let written = file.write_all(&encrypted).and_then(|()| file.sync_all());
    drop(file);
    let result = written.and_then(|()| fs::rename(&temp, path));
    if result.is_err() {
        let _ = fs::remove_file(temp);
    }
    result.map_err(|_| ERROR.into())
}

#[tauri::command]
pub(crate) fn load_remembered_login(app: tauri::AppHandle) -> Result<Option<Login>, String> {
    load(&path(&app)?)
}

#[tauri::command]
pub(crate) fn save_remembered_login(app: tauri::AppHandle, login: Option<Login>) -> Result<(), String> {
    save(&path(&app)?, login)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn remembers_updates_and_forgets_login() {
        let file = std::env::temp_dir().join(format!("phuc-son-login-{}.dpapi", uuid::Uuid::new_v4()));
        assert!(load(&file).unwrap().is_none());
        for password in ["first-test-password", "updated-test-password"] {
            save(&file, Some(Login { username: "fixture".into(), password: password.into() })).unwrap();
            let login = load(&file).unwrap().unwrap();
            assert_eq!(login.username, "fixture");
            assert_eq!(login.password, password);
            assert!(!fs::read(&file).unwrap().windows(password.len()).any(|bytes| bytes == password.as_bytes()));
        }
        save(&file, None).unwrap();
        assert!(load(&file).unwrap().is_none());
    }
}