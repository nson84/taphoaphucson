use crate::auth_read::{self, UserIdentity};
use phuc_son_domain::attempt_limiter::{AttemptError, AttemptLimiter};
use rusqlite::{params, Connection, TransactionBehavior};
use std::{
    collections::HashMap,
    time::{Duration, Instant},
};
use uuid::Uuid;

const SESSION_DURATION: Duration = Duration::from_secs(36 * 60 * 60);

#[derive(Default)]
pub(crate) struct Sessions {
    attempts: AttemptLimiter,
    active: HashMap<Uuid, (UserIdentity, Instant)>,
}

#[derive(Debug)]
pub(crate) enum SessionError {
    Attempt(AttemptError),
    Database(rusqlite::Error),
    InvalidInput,
}

impl Sessions {
    pub(crate) fn change_password(
        &mut self,
        db: &mut Connection,
        token: Uuid,
        current: &str,
        replacement: &str,
        now: Instant,
    ) -> Result<(), String> {
        self.user(token, now).ok_or("Chưa đăng nhập")?;
        if replacement.trim().is_empty()
            || replacement.encode_utf16().count() < 6
            || replacement.len() > 72
        {
            return Err("Mật khẩu mới cần ít nhất 6 ký tự và tối đa 72 byte UTF-8".into());
        }
        let failed = |_| "Không thể lưu mật khẩu".to_string();
        let tx = db
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(failed)?;
        let user_id = self.confirm_password(&tx, token, current, now)?;
        let hash = bcrypt::hash_with_result(replacement, 10)
            .map_err(|_| "Không thể lưu mật khẩu".to_string())?
            .format_for_version(bcrypt::Version::TwoA);
        tx.execute(
            "UPDATE users SET password_hash = ?1 WHERE id = ?2",
            params![hash, user_id],
        )
        .map_err(failed)?;
        tx.commit().map_err(failed)
    }

    pub(crate) fn confirm_password(
        &mut self,
        db: &Connection,
        token: Uuid,
        current: &str,
        now: Instant,
    ) -> Result<i64, String> {
        let user = self.user(token, now).ok_or("Chưa đăng nhập")?;
        let (user_id, username) = (user.id, user.username.clone());
        self.attempts
            .try_verify(&format!("password:{username}"), now, || {
                Ok::<_, rusqlite::Error>(
                    current.len() <= 72
                        && auth_read::authenticate(db, &username, current)?
                            .is_some_and(|authenticated| authenticated.id == user_id),
                )
            })
            .map_err(|_| "Không thể xác minh mật khẩu".to_string())?
            .map_err(|error| match error {
                AttemptError::Rejected => "Mật khẩu hiện tại không đúng".into(),
                AttemptError::Locked { retry_seconds } => {
                    format!("Nhập sai quá nhiều lần. Vui lòng thử lại sau {retry_seconds} giây")
                }
            })?;
        Ok(user_id)
    }

    pub(crate) fn login(
        &mut self,
        db: &Connection,
        username: &str,
        password: &str,
        now: Instant,
    ) -> Result<Uuid, SessionError> {
        if username.trim().is_empty() || password.trim().is_empty() {
            return Err(SessionError::InvalidInput);
        }
        let mut identity = None;
        self.attempts
            .try_verify(&format!("login:{username}"), now, || {
                identity = auth_read::authenticate(db, username, password)?;
                Ok(identity.is_some())
            })
            .map_err(SessionError::Database)?
            .map_err(SessionError::Attempt)?;
        self.active.retain(|_, (_, expiry)| *expiry > now);
        let token = Uuid::new_v4();
        self.active.insert(
            token,
            (
                identity.ok_or(SessionError::InvalidInput)?,
                now + SESSION_DURATION,
            ),
        );
        Ok(token)
    }

    pub(crate) fn user(&self, token: Uuid, now: Instant) -> Option<&UserIdentity> {
        self.active
            .get(&token)
            .filter(|(_, expiry)| *expiry > now)
            .map(|(identity, _)| identity)
    }

    pub(crate) fn logout(&mut self, token: Uuid) {
        self.active.remove(&token);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn password_change_requires_session_and_current_password_and_preserves_pin() {
        let now = Instant::now();
        let mut db = Connection::open_in_memory().unwrap();
        crate::migrate(&mut db).unwrap();
        let old = bcrypt::hash("old-password", 4).unwrap();
        db.execute(
            "INSERT INTO users (username, password_hash, pin_hash, created_at) VALUES ('fixture', ?1, 'pin-fixture', '2026-01-01')",
            [old],
        ).unwrap();
        let mut sessions = Sessions::default();
        let token = sessions.login(&db, "fixture", "old-password", now).unwrap();
        assert!(sessions
            .change_password(&mut db, Uuid::new_v4(), "old-password", "new-password", now)
            .is_err());
        assert!(sessions
            .change_password(&mut db, token, "wrong", "new-password", now)
            .is_err());
        assert!(sessions
            .change_password(&mut db, token, "old-password", "short", now)
            .is_err());
        assert!(sessions
            .change_password(&mut db, token, "old-password", &"é".repeat(37), now)
            .is_err());
        sessions
            .change_password(&mut db, token, "old-password", "new-password", now)
            .unwrap();
        assert!(sessions.login(&db, "fixture", "old-password", now).is_err());
        assert!(sessions.login(&db, "fixture", "new-password", now).is_ok());
        let pin: String = db
            .query_row("SELECT pin_hash FROM users", [], |row| row.get(0))
            .unwrap();
        assert_eq!(pin, "pin-fixture");
    }

    #[test]
    fn login_enforces_lockout_and_session_expiry() {
        let now = Instant::now();
        let mut db = Connection::open_in_memory().unwrap();
        crate::migrate(&mut db).unwrap();
        let hash = bcrypt::hash("fixture-password", 4).unwrap();
        db.execute(
            "INSERT INTO users (id, username, password_hash, created_at) VALUES (8, 'fixture', ?1, '2026-01-01')",
            [hash],
        ).unwrap();

        let mut sessions = Sessions::default();
        for _ in 0..5 {
            assert!(matches!(
                sessions.login(&db, "fixture", "wrong", now),
                Err(SessionError::Attempt(AttemptError::Rejected))
            ));
        }
        assert!(matches!(
            sessions.login(&db, "fixture", "fixture-password", now),
            Err(SessionError::Attempt(AttemptError::Locked { .. }))
        ));
        let unlocked = now + Duration::from_secs(60);
        let token = sessions
            .login(&db, "fixture", "fixture-password", unlocked)
            .unwrap();
        assert_eq!(sessions.user(token, unlocked).unwrap().id, 8);
        assert!(sessions.user(token, unlocked + SESSION_DURATION).is_none());
        sessions.logout(token);
        assert!(sessions.user(token, unlocked).is_none());
        drop(db);
        let empty = Connection::open_in_memory().unwrap();
        assert!(
            matches!(sessions.login(&empty, "fixture", "fixture-password", now), Err(SessionError::Database(error)) if error.to_string().contains("no such table"))
        );
    }
}
