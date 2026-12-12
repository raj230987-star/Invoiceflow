import { AnimatePresence, motion } from 'framer-motion'
import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { cn } from '../../lib/cn'
import { GradientButton } from '../ui/GradientButton'

export interface AppLayoutProps {
  /** Display name shown in the top bar. */
  userName?: string
  /** Show the Admin navigation entry. */
  isAdmin?: boolean
  onLogout?: () => void
}

interface NavItem {
  to: string
  label: string
}

const baseNav: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/clients', label: 'Clients' },
  { to: '/invoices', label: 'Invoices' },
  { to: '/settings', label: 'Settings' },
]

const adminNav: NavItem = { to: '/admin', label: 'Admin' }

function navLinkClass({ isActive }: { isActive: boolean }): string {
  return cn(
    'block rounded-xl px-4 py-2.5 text-sm font-medium transition-colors',
    isActive
      ? 'bg-linear-to-r from-brand-600 to-accent-500 text-white shadow-md shadow-brand-500/25'
      : 'text-slate-700 hover:bg-brand-50 hover:text-brand-700',
  )
}

function Brand() {
  return (
    <NavLink to="/dashboard" className="flex items-center gap-2 text-lg font-bold text-slate-900">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-linear-to-br from-brand-600 to-accent-500 text-sm text-white">
        IF
      </span>
      InvoiceFlow
    </NavLink>
  )
}

export function AppLayout({ userName, isAdmin = false, onLogout }: AppLayoutProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const navItems = isAdmin ? [...baseNav, adminNav] : baseNav

  return (
    <div className="min-h-screen bg-linear-to-br from-slate-50 via-white to-brand-50/40">
      {/* Sidebar (md and up) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-slate-200 bg-white/80 px-4 py-6 backdrop-blur-lg md:flex">
        <div className="px-2">
          <Brand />
        </div>
        <nav aria-label="Main navigation" className="mt-8 flex-1 space-y-1">
          {navItems.map((item) => (
            <NavLink key={item.to} to={item.to} className={navLinkClass}>
              {item.label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="md:pl-60">
        {/* Top bar */}
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/80 backdrop-blur-lg">
          <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6">
            <div className="flex items-center gap-3 md:hidden">
              <motion.button
                type="button"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => setMenuOpen((open) => !open)}
                aria-expanded={menuOpen}
                aria-controls="mobile-nav"
                aria-label={menuOpen ? 'Close menu' : 'Open menu'}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700"
              >
                {menuOpen ? 'Close' : 'Menu'}
              </motion.button>
              <Brand />
            </div>
            <div className="ml-auto flex items-center gap-3">
              {userName && (
                <NavLink
                  to="/profile"
                  className="hidden max-w-48 truncate text-sm font-medium text-slate-700 hover:text-brand-700 sm:block"
                >
                  {userName}
                </NavLink>
              )}
              <GradientButton variant="secondary" className="px-4 py-2" onClick={onLogout}>
                Logout
              </GradientButton>
            </div>
          </div>

          {/* Mobile top menu */}
          <AnimatePresence initial={false}>
            {menuOpen && (
              <motion.nav
                id="mobile-nav"
                aria-label="Mobile navigation"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden border-t border-slate-200 md:hidden"
              >
                <div className="space-y-1 px-4 py-3">
                  {navItems.map((item) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      className={navLinkClass}
                      onClick={() => setMenuOpen(false)}
                    >
                      {item.label}
                    </NavLink>
                  ))}
                </div>
              </motion.nav>
            )}
          </AnimatePresence>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

export default AppLayout
