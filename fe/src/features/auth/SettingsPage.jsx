import { Archive, KeyRound, LockKeyhole, Package } from 'lucide-react'
import { Link, NavLink, Outlet } from 'react-router-dom'

const sections = [
  { path: 'password', label: 'Đổi mật khẩu', icon: LockKeyhole },
  { path: 'inventory', label: 'Cấu hình tồn kho', icon: Package },
  { path: 'pin', label: 'Mã PIN', icon: KeyRound },
  { path: 'backup', label: 'Sao lưu và phục hồi', icon: Archive },
]

export default function SettingsPage() {
  return (
    <section className="form-page settings-layout" aria-labelledby="settings-title">
      <Link className="form-back form-back--compact settings-home-link" to="/">← Danh sách nợ</Link>
      <aside className="panel settings-sidebar">
        <div className="settings-sidebar-inner">
          <h1 id="settings-title">Cài đặt</h1>
          <nav aria-label="Các mục cài đặt">
            {sections.map(({ path, label, icon: Icon }) => (
              <NavLink key={path} to={path} end>
                <Icon size={18} aria-hidden />
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
      </aside>
      <div className="settings-content">
        <Outlet />
      </div>
    </section>
  )
}
