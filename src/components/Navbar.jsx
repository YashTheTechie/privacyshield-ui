import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { Shield, Plus, Moon, Sun, LayoutDashboard, Layers, FileCheck, BarChart3, Eraser } from 'lucide-react'
import { checkHealth } from '../api/client'

const LINKS = [
  ['/', 'Workspace', LayoutDashboard],
  ['/manual', 'Manual Editor', Eraser],
  ['/batch', 'Batch Scan', Layers],
  ['/verify', 'Verify PDF', FileCheck],
  ['/reports', 'Reports', BarChart3],
]

const initialDark = () => {
  try {
    const saved = localStorage.getItem('ps-theme')
    if (saved) return saved === 'dark'
  } catch { /* storage blocked */ }
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

export default function Navbar() {
  const [dark, setDark] = useState(initialDark)
  const [online, setOnline] = useState(null)
  const [pill, setPill] = useState({ left: 0, width: 0 })
  const navRef = useRef(null)
  const { pathname } = useLocation()
  const navigate = useNavigate()

  // Cross-fade the whole page as one image, so every element changes together
  const toggleTheme = () => {
    const apply = () => flushSync(() => setDark((d) => !d))
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!document.startViewTransition || calm) return apply()
    const root = document.documentElement
    root.classList.add('theme-switching')
    document.startViewTransition(apply).finished.finally(() => root.classList.remove('theme-switching'))
  }

  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    try { localStorage.setItem('ps-theme', dark ? 'dark' : 'light') } catch { /* ignore */ }
  }, [dark])

  // Slide the highlight under the active link, re-measuring if the nav changes size
  useLayoutEffect(() => {
    const move = () => {
      const el = navRef.current?.querySelector('[aria-current="page"]')
      setPill(el ? { left: el.offsetLeft, width: el.offsetWidth } : { left: 0, width: 0 })
    }
    move()
    const observer = new ResizeObserver(move)
    observer.observe(navRef.current)
    return () => observer.disconnect()
  }, [pathname])

  useEffect(() => {
    const ping = () => checkHealth().then(() => setOnline(true)).catch(() => setOnline(false))
    ping()
    const id = setInterval(ping, 15000)
    return () => clearInterval(id)
  }, [])

  const status = online === null ? 'Connecting' : online ? 'API online' : 'API offline'
  const dot = online === null ? 'bg-slate-400' : online ? 'bg-emerald-500' : 'bg-red-500'

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md">
      <div className="max-w-7xl mx-auto flex h-16 items-center justify-between gap-2 px-4 sm:px-6">
        <NavLink to="/" aria-label="PrivacyShield home" className="flex items-center gap-2 text-lg font-extrabold text-slate-900 dark:text-white">
          <Shield className="w-7 h-7 text-violet-600 dark:text-violet-400" />
          <span className="hidden md:inline">PrivacyShield</span>
        </NavLink>

        <nav ref={navRef} className="relative flex items-center gap-1">
          <span
            aria-hidden="true"
            className="absolute top-0 h-full rounded-lg bg-violet-100 dark:bg-violet-950 transition-all duration-300 ease-out"
            style={pill}
          />
          {LINKS.map(([to, label, Icon]) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              aria-label={label}
              title={label}
              className={({ isActive }) =>
                `relative flex items-center gap-2 whitespace-nowrap rounded-lg px-2.5 py-2 text-sm font-medium ${
                  isActive ? 'text-violet-700 dark:text-violet-300' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`
              }
            >
              <Icon className="w-4 h-4" />
              <span className="hidden lg:inline">{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <span role="status" title={status} className="hidden sm:flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
            <span className={`w-2 h-2 rounded-full ${dot}`} />
            <span className="sr-only xl:not-sr-only whitespace-nowrap">{status}</span>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={dark}
            aria-label="Dark mode"
            onClick={toggleTheme}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            {dark ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => navigate('/', { state: { reset: Date.now() } })}
            aria-label="New scan"
            className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 px-3 py-2 text-sm font-semibold text-white cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline whitespace-nowrap">New scan</span>
          </button>
        </div>
      </div>
    </header>
  )
}