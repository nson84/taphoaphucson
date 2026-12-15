use sha2::{Digest, Sha256};
use std::{
    env, fs,
    io::{self, Read, Write},
    os::windows::process::CommandExt,
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
};
use uuid::Uuid;
use zeroize::Zeroizing;

const CONFIG_FILE: &str = "backup-r2.dpapi";
const CONFIG_MAGIC: &str = "PHUC-SON-R2-V1";
const MAX_CONFIG: u64 = 8192;
const R2_BACKUP_LIMIT: usize = 50;

#[derive(serde::Deserialize)]
#[serde(rename_all = "PascalCase")]
struct ObjectPage {
    #[serde(default)]
    contents: Vec<ListedObject>,
    is_truncated: bool,
    next_continuation_token: Option<String>,
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "PascalCase")]
struct ListedObject {
    key: String,
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Credentials {
    account: String,
    bucket: String,
    access_key_id: String,
    secret_access_key: String,
}

impl Credentials {
    pub(crate) fn into_saved_config(mut self, root: &Path) -> Result<Config, String> {
        if self.secret_access_key.is_empty() {
            let saved = Config::load(root)?
                .filter(|saved| {
                    saved.account.eq_ignore_ascii_case(&self.account)
                        && *saved.access == self.access_key_id
                })
                .ok_or("Nhập Secret Access Key khi cấu hình lần đầu hoặc đổi khóa truy cập.")?;
            return Config::checked(saved.account, self.bucket, saved.access, saved.secret);
        }
        self.account.make_ascii_lowercase();
        self.into_config()
    }

    pub(crate) fn into_config(self) -> Result<Config, String> {
        Config::checked(
            self.account.to_ascii_lowercase(),
            self.bucket,
            Zeroizing::new(self.access_key_id),
            Zeroizing::new(self.secret_access_key),
        )
    }
}

pub(crate) struct Config {
    account: String,
    bucket: String,
    access: Zeroizing<String>,
    secret: Zeroizing<String>,
}

impl Config {
    pub(crate) fn public_settings(&self) -> serde_json::Value {
        serde_json::json!({
            "configured": true,
            "account": self.account,
            "bucket": self.bucket,
            "accessKeyId": self.access.as_str()
        })
    }

    fn checked(
        account: String,
        bucket: String,
        access: Zeroizing<String>,
        secret: Zeroizing<String>,
    ) -> Result<Self, String> {
        if !valid_destination(&account, &bucket) || !valid_key(&access) || !valid_key(&secret) {
            return Err("Cấu hình sao lưu R2 thiếu hoặc không hợp lệ".into());
        }
        Ok(Self {
            account,
            bucket,
            access,
            secret,
        })
    }

    pub(crate) fn load(root: &Path) -> Result<Option<Self>, String> {
        let path = root.join(CONFIG_FILE);
        let meta = match fs::symlink_metadata(&path) {
            Ok(meta) => meta,
            Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(None),
            Err(_) => return Err(config_error()),
        };
        if !meta.is_file() || meta.len() > MAX_CONFIG {
            return Err(config_error());
        }
        let mut encrypted = Vec::new();
        fs::File::open(path)
            .and_then(|file| file.take(MAX_CONFIG + 1).read_to_end(&mut encrypted))
            .map_err(|_| config_error())?;
        if encrypted.len() as u64 != meta.len() {
            return Err(config_error());
        }
        let payload = crate::backup_key::unprotect_configuration(&mut encrypted)
            .map_err(|_| config_error())?;
        let text = std::str::from_utf8(&payload).map_err(|_| config_error())?;
        let [magic, account, bucket, access, secret] = text.split('\n').collect::<Vec<_>>()[..]
        else {
            return Err(config_error());
        };
        if magic != CONFIG_MAGIC {
            return Err(config_error());
        }
        Self::checked(
            account.into(),
            bucket.into(),
            Zeroizing::new(access.into()),
            Zeroizing::new(secret.into()),
        )
        .map(Some)
    }

    pub(crate) fn save(&self, root: &Path) -> Result<(), String> {
        let mut payload = Zeroizing::new(
            format!(
                "{CONFIG_MAGIC}\n{}\n{}\n{}\n{}",
                self.account, self.bucket, *self.access, *self.secret
            )
            .into_bytes(),
        );
        let encrypted =
            crate::backup_key::protect_configuration(&mut payload).map_err(|_| config_error())?;
        let temporary = root.join(format!(".r2-{}.part", Uuid::new_v4().simple()));
        let mut file = fs::OpenOptions::new()
            .create_new(true)
            .write(true)
            .open(&temporary)
            .map_err(|_| config_error())?;
        let written = file.write_all(&encrypted).and_then(|_| file.sync_all());
        drop(file);
        let saved = written.and_then(|_| fs::rename(&temporary, root.join(CONFIG_FILE)));
        if saved.is_err() {
            let _ = fs::remove_file(&temporary);
            return Err(config_error());
        }
        Ok(())
    }

    pub(crate) fn test_connection(&self) -> Result<(), String> {
        let url = format!(
            "https://{}.r2.cloudflarestorage.com/{}?list-type=2&max-keys=1",
            self.account, self.bucket
        );
        let mut command = self.curl(&url);
        command
            .args([
                "--max-time",
                "15",
                "--output",
                "NUL",
                "--write-out",
                "%{http_code}",
            ])
            .stdout(Stdio::piped());
        let connected = self
            .spawn(command)
            .and_then(Child::wait_with_output)
            .is_ok_and(|output| output.status.success() && output.stdout == b"200");
        if !connected {
            return Err(
                "Không kết nối được R2. Kiểm tra mạng, bucket và quyền của khóa truy cập.".into(),
            );
        }
        Ok(())
    }

    fn receipt(&self, root: &Path, store: Uuid, name: &str) -> PathBuf {
        root.join("r2-receipts")
            .join(&self.account)
            .join(&self.bucket)
            .join(store.simple().to_string())
            .join(name)
    }

    pub(crate) fn synced(&self, root: &Path, store: Uuid, name: &str) -> bool {
        fs::symlink_metadata(self.receipt(root, store, name)).is_ok_and(|meta| meta.is_file())
    }

    pub(crate) fn sync(&self, root: &Path, archive: &Path, store: Uuid) -> Result<(), String> {
        let name = archive
            .file_name()
            .and_then(|name| name.to_str())
            .ok_or("Tên bản sao lưu không hợp lệ")?;
        let receipt = self.receipt(root, store, name);
        if self.synced(root, store, name) {
            return self.retain_latest(root, store);
        }
        let result = self.upload(archive, store, name);
        if result.is_err() {
            return Err("Đã sao lưu trên máy, chưa xác minh được bản trên R2".into());
        }
        fs::create_dir_all(receipt.parent().ok_or("Thiếu thư mục trạng thái R2")?)
            .and_then(|_| {
                let file = fs::OpenOptions::new()
                    .write(true)
                    .create_new(true)
                    .open(&receipt)?;
                file.sync_all()
            })
            .map_err(|_| "Đã xác minh bản trên R2 nhưng chưa ghi được trạng thái".to_string())?;
        self.retain_latest(root, store)
    }

    pub(crate) fn expired(&self, root: &Path, store: Uuid, name: &str) -> bool {
        fs::metadata(self.receipt(root, store, name)).is_ok_and(|file| file.len() == 1)
    }

    pub(crate) fn list_archives(&self, store: Uuid) -> Result<Vec<String>, String> {
        let prefix = format!("phuc-son/{store_simple}/phuc-son-", store_simple = store.simple());
        let folder = format!("phuc-son/{}/", store.simple());
        let base = format!("https://{}.r2.cloudflarestorage.com/{}", self.account, self.bucket);
        let mut token: Option<String> = None;
        let mut names = Vec::new();
        // Never prune against an incomplete or invalid inventory.
        for _ in 0..100 {
            // Windows curl 8.0 signs the URL before appending --url-query values.
            let url = list_archive_url(&base, &prefix, token.as_deref());
            let mut command = self.curl(&url);
            command.args(["--max-filesize", "2097152"]).stdout(Stdio::piped());
            let output = self.spawn(command).and_then(Child::wait_with_output)
                .map_err(|_| "Không đọc được danh sách bản sao R2")?;
            if !output.status.success() || output.stdout.len() > 2_097_152 {
                return Err("Không đọc được danh sách bản sao R2".into());
            }
            let xml = std::str::from_utf8(&output.stdout).map_err(|_| "Danh sách R2 không hợp lệ")?;
            let page: ObjectPage = quick_xml::de::from_str(xml).map_err(|_| "Danh sách R2 không hợp lệ")?;
            names.extend(page.contents.into_iter().filter_map(|object| {
                let name = object.key.strip_prefix(&folder)?;
                is_timestamped_backup(name).then(|| name.to_owned())
            }));
            if !page.is_truncated {
                return Ok(names);
            }
            let next = page.next_continuation_token.filter(|value| !value.is_empty() && value.len() <= 4096);
            if next.is_none() || next == token {
                return Err("Danh sách R2 thiếu trang tiếp theo".into());
            }
            token = next;
        }
        Err("Danh sách bản sao R2 vượt giới hạn kiểm tra".into())
    }

    pub(crate) fn retain_latest(&self, root: &Path, store: Uuid) -> Result<(), String> {
        for name in expired_backups(self.list_archives(store)?) {
                    let mut command = self.curl(&self.object_url(store, &name));
                    command.args(["--request", "DELETE"]).stdout(Stdio::null());
                    if !self.spawn(command).and_then(|mut child| child.wait()).is_ok_and(|status| status.success()) {
                        return Err("Không dọn được bản sao R2 cũ. Kiểm tra quyền xóa của khóa truy cập.".into());
                    }
                    let receipt = self.receipt(root, store, &name);
                    if receipt.is_file() {
                        fs::write(receipt, b"1").map_err(|_| "Không cập nhật được trạng thái bản sao R2 cũ")?;
                    }
        }
        Ok(())
    }

    fn upload(&self, archive: &Path, store: Uuid, name: &str) -> io::Result<()> {
        let mut local = fs::File::open(archive)?;
        let size = local.metadata()?.len();
        let digest = hash_exact(&mut local, size)?;
        let url = self.object_url(store, name);
        let size_header = size.to_string();
        let digest_text = format!("{digest:x}");
        let mut upload = self.curl(&url);
        upload
            .args(["--header", "If-None-Match: *", "--header"])
            .arg(format!("x-amz-content-sha256: {digest_text}"))
            .arg("--upload-file")
            .arg(archive)
            .stdout(Stdio::null());
        // Verification also handles an existing object or a lost PUT response.
        let _ = self.spawn(upload)?.wait()?;
        let mut download = self.curl(&url);
        download
            .args(["--max-filesize", &size_header])
            .stdout(Stdio::piped());
        let mut download = self.spawn(download)?;
        let remote = hash_exact(download.stdout.take().ok_or_else(invalid_response)?, size);
        if !download.wait()?.success() || remote? != digest {
            return Err(invalid_response());
        }
        Ok(())
    }

    fn object_url(&self, store: Uuid, name: &str) -> String {
        format!(
            "https://{}.r2.cloudflarestorage.com/{}/phuc-son/{}/{name}",
            self.account,
            self.bucket,
            store.simple()
        )
    }

    pub(crate) fn download(
        &self,
        store: Uuid,
        name: &str,
        mut destination: fs::File,
        limit: u64,
    ) -> Result<(), String> {
        let mut command = self.curl(&self.object_url(store, name));
        command
            .args(["--max-filesize", &limit.to_string()])
            .stdout(Stdio::piped());
        let transfer = (|| -> io::Result<()> {
            let mut child = self.spawn(command)?;
            let incoming = child.stdout.take().ok_or_else(invalid_response);
            let copied = incoming.and_then(|stream| {
                io::copy(&mut stream.take(limit.saturating_add(1)), &mut destination)
            });
            if !copied.is_ok_and(|size| size > 0 && size <= limit) {
                let _ = child.kill();
                let _ = child.wait();
                return Err(invalid_response());
            }
            if !child.wait()?.success() {
                return Err(invalid_response());
            }
            destination.sync_all()
        })();
        transfer.map_err(|_| "Không tải được bản sao lưu từ R2 hoặc file vượt giới hạn".into())
    }

    fn curl(&self, url: &str) -> Command {
        let mut command = Command::new(system_curl());
        command
            .args([
                "--disable",
                "--config",
                "-",
                "--silent",
                "--fail",
                "--proto",
                "=https",
                "--noproxy",
                "*",
                "--globoff",
                "--connect-timeout",
                "8",
                "--max-time",
                "45",
                "--aws-sigv4",
                "aws:amz:auto:s3",
                "--url",
                url,
            ])
            .stdin(Stdio::piped())
            .stderr(Stdio::null())
            .creation_flags(0x08000000);
        command
            .env_remove("PHUC_SON_R2_ACCESS_KEY_ID")
            .env_remove("PHUC_SON_R2_SECRET_ACCESS_KEY");
        command
    }

    fn spawn(&self, mut command: Command) -> io::Result<Child> {
        let mut child = command.spawn()?;
        let config = Zeroizing::new(format!("user = \"{}:{}\"\n", *self.access, *self.secret));
        let result = child
            .stdin
            .take()
            .ok_or_else(invalid_response)
            .and_then(|mut stdin| stdin.write_all(config.as_bytes()));
        if let Err(error) = result {
            let _ = child.kill();
            let _ = child.wait();
            return Err(error);
        }
        Ok(child)
    }
}

fn encode_query(value: &str) -> String {
    use std::fmt::Write as _;
    let mut encoded = String::with_capacity(value.len());
    for byte in value.bytes() {
        if byte.is_ascii_alphanumeric() || b"-._~".contains(&byte) {
            encoded.push(char::from(byte));
        } else {
            let _ = write!(encoded, "%{byte:02X}");
        }
    }
    encoded
}

fn list_archive_url(base: &str, prefix: &str, token: Option<&str>) -> String {
    let prefix = encode_query(prefix);
    match token {
        Some(value) => format!("{base}?continuation-token={}&list-type=2&prefix={prefix}", encode_query(value)),
        None => format!("{base}?list-type=2&prefix={prefix}"),
    }
}

fn expired_backups(mut names: Vec<String>) -> impl Iterator<Item = String> {
    names.sort_unstable();
    names.dedup();
    let remove = names.len().saturating_sub(R2_BACKUP_LIMIT);
    names.into_iter().take(remove)
}

fn is_timestamped_backup(name: &str) -> bool {
    let Some(stem) = name.strip_prefix("phuc-son-").and_then(|s| s.strip_suffix(".psbak")) else { return false; };
    let parts: Vec<_> = stem.split('-').collect();
    matches!(parts.as_slice(), [date, time, id] if date.len() == 8 && time.len() == 6 && id.len() == 32
        && date.bytes().chain(time.bytes()).all(|b| b.is_ascii_digit())
        && id.bytes().all(|b| b.is_ascii_hexdigit()))
}

fn config_error() -> String {
    "Không thể đọc hoặc lưu cấu hình R2 đã bảo vệ trên Windows".into()
}

fn valid_destination(account: &str, bucket: &str) -> bool {
    account.len() == 32
        && account.bytes().all(|b| b.is_ascii_hexdigit())
        && (3..=63).contains(&bucket.len())
        && bucket
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
        && !bucket.starts_with('-')
        && !bucket.ends_with('-')
}

fn valid_key(value: &str) -> bool {
    (16..=128).contains(&value.len()) && value.bytes().all(|b| b.is_ascii_alphanumeric())
}

fn system_curl() -> PathBuf {
    env::var_os("SystemRoot")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from(r"C:\Windows"))
        .join("System32")
        .join("curl.exe")
}

fn invalid_response() -> io::Error {
    io::Error::new(io::ErrorKind::InvalidData, "Bản sao R2 không khớp")
}

fn hash_exact(mut input: impl Read, size: u64) -> io::Result<sha2::digest::Output<Sha256>> {
    let mut hash = Sha256::new();
    if io::copy(&mut input.by_ref().take(size), &mut hash)? != size || input.read(&mut [0])? != 0 {
        return Err(invalid_response());
    }
    Ok(hash.finalize())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn list_query_is_encoded_in_the_signed_url() {
        assert_eq!(list_archive_url("https://example.com/bucket", "phuc-son/a/", None),
            "https://example.com/bucket?list-type=2&prefix=phuc-son%2Fa%2F");
        assert_eq!(list_archive_url("https://example.com/bucket", "phuc-son/a/", Some("x+/=&")),
            "https://example.com/bucket?continuation-token=x%2B%2F%3D%26&list-type=2&prefix=phuc-son%2Fa%2F");
    }

    #[test]
    fn limits_only_timestamped_backup_names_to_fifty() {
        let names: Vec<_> = (0..51).rev().map(|second| format!("phuc-son-20261214-0100{second:02}-{:032x}.psbak", 1)).collect();
        assert!(names.iter().all(|name| is_timestamped_backup(name)));
        assert!(!is_timestamped_backup("other-20261214-010000-x.psbak"));
        let oldest: Vec<_> = expired_backups(names.clone()).collect();
        assert_eq!(oldest, vec![names[50].clone()]);
        let page: ObjectPage = quick_xml::de::from_str("<ListBucketResult xmlns='http://s3.amazonaws.com/doc/2006-03-01/'><IsTruncated>true</IsTruncated><Contents><Key>phuc-son/test</Key></Contents><NextContinuationToken>a&amp;b</NextContinuationToken></ListBucketResult>").unwrap();
        assert!(page.is_truncated);
        assert_eq!(page.contents[0].key, "phuc-son/test");
        assert_eq!(page.next_continuation_token.as_deref(), Some("a&b"));
    }

    #[test]
    fn validates_r2_destination_and_exact_payload_size() {
        let account = "0123456789abcdef0123456789abcdef";
        assert!(valid_destination(account, "phuc-son-backup"));
        assert!(!valid_destination(account, "../backup"));
        assert!(!valid_destination("host.example", "phuc-son-backup"));
        assert!(!valid_key("pass\nredirect=other"));
        assert_eq!(hash_exact(&b"abc"[..], 3).unwrap(), Sha256::digest(b"abc"));
        assert!(hash_exact(&b"abc"[..], 2).is_err());
        assert!(hash_exact(&b"ab"[..], 3).is_err());
    }

    #[test]
    fn saves_and_replaces_r2_configuration_using_windows_dpapi() {
        let root = env::temp_dir().join(format!("ps-r2-{}", Uuid::new_v4().simple()));
        fs::create_dir(&root).unwrap();
        assert!(Config::load(&root).unwrap().is_none());
        let credentials = |bucket: &str| Credentials {
            account: "0123456789abcdef0123456789abcdef".into(),
            bucket: bucket.into(),
            access_key_id: "fixtureaccesskey001".into(),
            secret_access_key: "fixturesecretkey001".into(),
        };
        let save = |bucket| credentials(bucket).into_config()?.save(&root);
        save("fixture-one").unwrap();
        let encoded = fs::read(root.join(CONFIG_FILE)).unwrap();
        assert!(!encoded
            .windows(b"fixturesecretkey001".len())
            .any(|w| w == b"fixturesecretkey001"));
        assert_eq!(Config::load(&root).unwrap().unwrap().bucket, "fixture-one");
        assert!(save("../invalid").is_err());
        assert_eq!(Config::load(&root).unwrap().unwrap().bucket, "fixture-one");
        save("fixture-two").unwrap();
        assert_eq!(Config::load(&root).unwrap().unwrap().bucket, "fixture-two");
        fs::remove_dir_all(root).unwrap();
    }
}
