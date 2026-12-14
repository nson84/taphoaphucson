import { createBrowserRouter, Navigate, Outlet, RouterProvider } from 'react-router-dom'
import { AuthProvider, useAuth } from './features/auth/AuthContext'
import LoginPage from './features/auth/LoginPage'
import SettingsPage from './features/auth/SettingsPage'
import LoginBackgroundSettings from './features/auth/LoginBackgroundSettings'
import ShopNameSettings from './features/auth/ShopNameSettings'
import BackupPage from './features/auth/BackupPage'
import ChangePasswordForm from './features/auth/ChangePasswordForm'
import InventorySettings from './features/auth/InventorySettings'
import BankQrSettings from './features/auth/BankQrSettings'
import PinSettings from './features/auth/PinSettings'
import CustomerDetailPage from './features/customers/CustomerDetailPage'
import CustomerListPage from './features/customers/CustomerListPage'
import DebtFormPage from './features/debts/DebtFormPage'
import SummaryPage from './features/summary/SummaryPage'
import TrashPage from './features/trash/TrashPage'
import ForbiddenPage from './features/error/ForbiddenPage'
import NotFoundPage from './features/error/NotFoundPage'
import ServerErrorPage from './features/error/ServerErrorPage'
import UnauthorizedPage from './features/error/UnauthorizedPage'
import PosPage from './features/pos/PosPage'
import ProductListPage from './features/products/ProductListPage'
import ProductFormPage from './features/products/ProductFormPage'
import SaleListPage from './features/sales/SaleListPage'
import SaleDetailPage from './features/sales/SaleDetailPage'
import SaleReportPage from './features/sales/SaleReportPage'
import Layout from './shared/Layout'
import { ToastProvider } from './shared/ToastContext'

function PrivateRoute() {
  const { isAuthenticated } = useAuth()
  if (!isAuthenticated) return <Navigate to="/login" replace />
  return <Outlet />
}

const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  { path: '/error/401', element: <UnauthorizedPage /> },
  { path: '/error/403', element: <ForbiddenPage /> },
  { path: '/error/404', element: <NotFoundPage /> },
  { path: '/error/500', element: <ServerErrorPage /> },
  {
    path: '/',
    element: <PrivateRoute />,
    children: [
      {
        element: <Layout />,
        children: [
          { index: true, element: <SummaryPage /> },
          { path: 'pos', element: <PosPage /> },
          { path: 'trash', element: <TrashPage /> },
          { path: 'debts', element: <Navigate to="/" replace /> },
          { path: 'debts/new', element: <DebtFormPage /> },
          { path: 'debts/new/batch', element: <Navigate to="/debts/new" replace /> },
          { path: 'debts/:id/edit', element: <DebtFormPage /> },
          { path: 'customers', element: <CustomerListPage /> },
          { path: 'customers/:id', element: <CustomerDetailPage /> },
          { path: 'products', element: <ProductListPage /> },
          { path: 'products/new', element: <ProductFormPage /> },
          { path: 'products/:id/edit', element: <ProductFormPage /> },
          { path: 'sales', element: <SaleListPage /> },
          { path: 'sales/report', element: <SaleReportPage /> },
          { path: 'sales/:id', element: <SaleDetailPage /> },
          {
            path: 'settings',
            element: <SettingsPage />,
            children: [
              { index: true, element: <Navigate to="password" replace /> },
              { path: 'shop-name', element: <ShopNameSettings /> },
              { path: 'login-background', element: <LoginBackgroundSettings /> },
              { path: 'password', element: <ChangePasswordForm /> },
              { path: 'inventory', element: <InventorySettings /> },
              { path: 'bank-qr', element: <BankQrSettings /> },
              { path: 'pin', element: <PinSettings /> },
              { path: 'backup', element: <BackupPage /> },
            ],
          },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
])

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </AuthProvider>
  )
}
