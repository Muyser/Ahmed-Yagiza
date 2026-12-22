import { useState, useRef, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  LayoutDashboard,
  Bookmark,
  GraduationCap,
  DoorOpen,
  Compass,
  LogOut,
} from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { USER_NAV } from '@/components/layout/navItems';

const ICON_MAP = {
  '/student/dashboard': LayoutDashboard,
  '/student/courses': Bookmark,
  '/student/programs': GraduationCap,
  '/programs': Compass,
  '/student/classroom': DoorOpen,
};

function readStoredUser() {
  for (const key of ['userInfo', 'user']) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return parsed.user && typeof parsed.user === 'object' ? parsed.user : parsed;
      }
    } catch {
      // ignore malformed JSON
    }
  }
  return {};
}

function getDisplayName(user, stored) {
  const candidates = [
    user?.full_name,
    user?.fullName,
    user?.name,
    user?.profile?.full_name,
    user?.profile?.name,
    [user?.first_name, user?.last_name].filter(Boolean).join(' '),
    [user?.firstName, user?.lastName].filter(Boolean).join(' '),
    stored?.full_name,
    stored?.fullName,
    stored?.name,
    stored?.profile?.full_name,
    stored?.profile?.name,
    [stored?.first_name, stored?.last_name].filter(Boolean).join(' '),
    [stored?.firstName, stored?.lastName].filter(Boolean).join(' '),
  ];

  for (const c of candidates) {
    const cleaned = String(c || '').trim();
    if (cleaned) return cleaned;
  }

  const email = user?.email || stored?.email || '';
  if (email.includes('@')) return email.split('@')[0];
  return 'طالب';
}

function getInitials(name, email = '') {
  const cleaned = String(name || '')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .trim();

  if (cleaned) {
    const parts = cleaned.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      const first = Array.from(parts[0])[0] || '';
      const last = Array.from(parts[parts.length - 1])[0] || '';
      return `${first}${last}`.toUpperCase();
    }
    return Array.from(parts[0]).slice(0, 2).join('').toUpperCase();
  }

  const fallback = String(email || 'U').trim();
  return Array.from(fallback).slice(0, 2).join('').toUpperCase() || 'U';
}

export default function StudentHeaderMenu() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [storageTick, setStorageTick] = useState(0);
  const menuRef = useRef(null);

  useEffect(() => {
    const onClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onStorage = () => setStorageTick((t) => t + 1);
    document.addEventListener('mousedown', onClickOutside);
    window.addEventListener('storage', onStorage);
    return () => {
      document.removeEventListener('mousedown', onClickOutside);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const { displayName, email, initials } = useMemo(() => {
    void storageTick;
    const stored = readStoredUser();
    const resolvedName = getDisplayName(user, stored);
    const resolvedEmail = user?.email || stored?.email || '';
    return {
      displayName: resolvedName,
      email: resolvedEmail,
      initials: getInitials(resolvedName, resolvedEmail),
    };
  }, [user, storageTick]);

  const headerLinks = USER_NAV.filter((item) => item.showInHeader);
  const dropdownItems = USER_NAV.filter((item) => item.showInDropdown);

  const handleLogout = async () => {
    setOpen(false);
    if (typeof logout === 'function') {
      await logout();
    } else {
      localStorage.removeItem('userInfo');
      localStorage.removeItem('user');
      localStorage.removeItem('token');
      localStorage.removeItem('authToken');
    }
    setStorageTick((t) => t + 1);
    navigate('/login', { replace: true });
  };

  return (
    <div ref={menuRef} className="relative flex items-center gap-2 shrink-0" dir="rtl">
      {headerLinks.map((item) => (
        <Link
          key={item.to}
          to={item.to}
          className="hidden sm:inline-flex items-center px-3 h-10 rounded-xl text-sm font-semibold text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors whitespace-nowrap"
        >
          {item.label}
        </Link>
      ))}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center gap-2.5 px-3 h-12 rounded-2xl border border-border/70 bg-background hover:bg-secondary shadow-2xs transition-colors cursor-pointer shrink-0"
        aria-expanded={open}
        aria-label={displayName}
      >
        <span className="h-8 w-8 rounded-xl bg-primary text-primary-foreground text-xs font-extrabold flex items-center justify-center shrink-0">
          {initials}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-muted-foreground transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          className="fixed sm:absolute left-3 right-3 sm:right-auto sm:left-0 top-16 sm:top-full sm:mt-2 sm:w-64 rounded-2xl bg-card text-foreground border border-border/60 shadow-xl py-2 z-[70] text-right"
        >
          <div className="px-4 py-2.5 border-b border-border/60 flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center shrink-0">
              {initials}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold truncate">{displayName}</div>
              {email && (
                <div className="text-xs text-muted-foreground truncate">{email}</div>
              )}
            </div>
          </div>

          <div className="py-1">
            {dropdownItems.map((item) => {
              const Icon = ICON_MAP[item.to] || LayoutDashboard;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                >
                  <Icon className="w-4 h-4 text-primary shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>

          <div className="border-t border-border/60 pt-1">
            <button
              type="button"
              onClick={handleLogout}
              className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-destructive hover:bg-secondary transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>تسجيل الخروج</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}