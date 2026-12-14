import { Archive, ImageIcon, KeyRound, LockKeyhole, Package, QrCode, Store } from 'lucide-react'
import { Link, NavLink, Outlet, useOutletContext } from 'react-router-dom'

const sections = [
  { path: 'shop-name', label: 'Tên cửa hàng', icon: Store },
  { path: 'login-background', label: 'Ảnh nền đăng nhập', icon: ImageIcon },
  { path: 'password', label: 'Đổi mật khẩu', icon: LockKeyhole },
  { path: 'inventory', label: 'Cấu hình tồn kho', icon: Package },
  { path: 'bank-qr', label: 'QR chuyển khoản', icon: QrCode },
  { path: 'pin', label: 'Mã PIN', icon: KeyRound },
  { path: 'backup', label: 'Sao lưu và phục hồi', icon: Archive },
]

export default function SettingsPage() {
  const shopNameContext = useOutletContext()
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
        <Outlet context={shopNameContext} />
      </div>
    </section>
  )
}
