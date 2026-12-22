import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu, X, LogOut } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import StudentHeaderMenu from '@/components/site/StudentHeaderMenu';

const LINKS = [
  { to: '/', label: 'الرئيسية' },
  { to: '/about', label: 'عن المدرب' },
  { to: '/programs', label: 'برامجي' },
  { to: '/other-programs', label: 'برامج أخرى' },
  { to: '/workshops', label: 'الورش' },
  { to: '/live', label: 'القاعة الإلكترونية' },
  { to: '/gallery', label: 'المعرض' },
  { to: '/contact', label: 'تواصل معنا' },
];

export default function Header() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  const storedInfo = (() => {
    try {
      return JSON.parse(localStorage.getItem('userInfo') || '{}');
    } catch {
      return {};
    }
  })();

  const token =
    storedInfo?.token ||
    storedInfo?.accessToken ||
    localStorage.getItem('token') ||
    localStorage.getItem('authToken') ||
    '';

  const currentUser = user || (token ? storedInfo : null);
  const role = String(currentUser?.role || '').toLowerCase().trim();
  const isLoggedIn = Boolean(currentUser && (currentUser.email || currentUser.name || token));
  const isStaff = role === 'admin' || role === 'trainer';

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleLogout = async () => {
    setOpen(false);
    if (typeof logout === 'function') {
      await logout();
    } else {
      localStorage.removeItem('userInfo');
      localStorage.removeItem('token');
      localStorage.removeItem('authToken');
    }
    navigate('/login', { replace: true });
  };

  const linkClass = ({ isActive }) =>
    `text-sm whitespace-nowrap transition-colors ${
      isActive ? 'text-primary font-semibold' : 'text-muted-foreground hover:text-foreground'
    }`;

  return (
    <>
      <header
        className={`sticky top-0 z-50 h-16 sm:h-[72px] transition-colors duration-300 ${
          scrolled
            ? 'bg-background/95 backdrop-blur-md shadow-md'
            : 'bg-background/85 backdrop-blur-sm'
        }`}
      >
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <span className="h-9 w-9 rounded-xl bg-primary text-primary-foreground grid place-items-center font-display font-bold">
              أ
            </span>
            <span className="font-display font-bold text-lg whitespace-nowrap">أحمد يقظه</span>
          </Link>

          <nav className="hidden lg:flex items-center gap-6 xl:gap-7">
            {LINKS.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.to === '/'} className={linkClass}>
                {l.label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden lg:flex items-center gap-2 shrink-0">
            {!isLoggedIn ? (
              <>
                <Link
                  to="/login"
                  className="rounded-xl px-5 h-10 inline-flex items-center text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap"
                >
                  تسجيل الدخول
                </Link>
                <Link
                  to="/register"
                  className="rounded-xl bg-primary text-primary-foreground hover:bg-brand px-5 h-10 inline-flex items-center text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  التسجيل
                </Link>
              </>
            ) : isStaff ? (
              <>
                <Link
                  to={role === 'admin' ? '/admin' : '/trainer'}
                  className="rounded-xl bg-primary text-primary-foreground hover:bg-brand px-5 h-10 inline-flex items-center text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  {role === 'admin' ? 'لوحة الإدارة' : 'لوحة المدرب'}
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="rounded-xl px-3 h-10 inline-flex items-center gap-1.5 text-sm font-semibold text-red-600 hover:bg-red-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="h-4 w-4" />
                  <span>خروج</span>
                </button>
              </>
            ) : (
              <StudentHeaderMenu />
            )}
          </div>

          <button
            type="button"
            onClick={() => setOpen(true)}
            className="lg:hidden h-10 w-10 grid place-items-center rounded-xl hover:bg-secondary shrink-0"
            aria-label="القائمة"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </header>

      <AnimatePresence>
        {open && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
              className="fixed inset-0 bg-foreground/45 backdrop-blur-sm z-[998] lg:hidden"
            />
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'tween', duration: 0.3, ease: 'easeOut' }}
              style={{ backgroundColor: 'hsl(var(--card))' }}
              className="fixed inset-y-0 right-0 w-72 bg-card text-foreground z-[999] p-6 flex flex-col shadow-2xl lg:hidden"
            >
              <div className="flex items-center justify-between mb-8">
                <span className="font-display font-bold text-lg">أحمد يقظه</span>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="h-9 w-9 grid place-items-center rounded-xl hover:bg-secondary"
                  aria-label="إغلاق"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <nav className="flex-1 space-y-1 overflow-y-auto">
                {LINKS.map((l) => (
                  <NavLink
                    key={l.to}
                    to={l.to}
                    end={l.to === '/'}
                    onClick={() => setOpen(false)}
                    className={({ isActive }) =>
                      `block rounded-xl px-4 py-3 text-sm transition-colors ${
                        isActive ? 'bg-secondary font-semibold text-primary' : 'hover:bg-secondary'
                      }`
                    }
                  >
                    {l.label}
                  </NavLink>
                ))}

                {isLoggedIn && !isStaff && (
                  <>
                    <div className="my-2 border-t border-border/60" />
                    <Link
                      to="/student/dashboard"
                      onClick={() => setOpen(false)}
                      className="block rounded-xl px-4 py-3 text-sm font-semibold text-primary hover:bg-secondary"
                    >
                      لوحة التحكم
                    </Link>
                    <Link
                      to="/student/courses"
                      onClick={() => setOpen(false)}
                      className="block rounded-xl px-4 py-3 text-sm hover:bg-secondary"
                    >
                      دوراتي
                    </Link>
                    <Link
                      to="/student/classroom"
                      onClick={() => setOpen(false)}
                      className="block rounded-xl px-4 py-3 text-sm hover:bg-secondary"
                    >
                      القاعة المباشرة
                    </Link>
                  </>
                )}
              </nav>

              <div className="mt-4 space-y-2">
                {!isLoggedIn ? (
                  <>
                    <Link
                      to="/login"
                      onClick={() => setOpen(false)}
                      className="w-full rounded-xl bg-secondary text-foreground text-center px-5 h-11 inline-flex items-center justify-center text-sm font-semibold"
                    >
                      تسجيل الدخول
                    </Link>
                    <Link
                      to="/register"
                      onClick={() => setOpen(false)}
                      className="w-full rounded-xl bg-primary text-primary-foreground text-center px-5 h-11 inline-flex items-center justify-center text-sm font-semibold shadow-md"
                    >
                      سجل الآن
                    </Link>
                  </>
                ) : isStaff ? (
                  <>
                    <Link
                      to={role === 'admin' ? '/admin' : '/trainer'}
                      onClick={() => setOpen(false)}
                      className="w-full rounded-xl bg-primary text-primary-foreground text-center px-5 h-11 inline-flex items-center justify-center text-sm font-semibold"
                    >
                      {role === 'admin' ? 'لوحة الإدارة' : 'لوحة المدرب'}
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full rounded-xl bg-red-50 text-red-600 px-5 h-11 inline-flex items-center justify-center gap-2 text-sm font-semibold cursor-pointer"
                    >
                      <LogOut className="h-4 w-4" />
                      <span>تسجيل الخروج</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full rounded-xl bg-red-50 text-red-600 px-5 h-11 inline-flex items-center justify-center gap-2 text-sm font-semibold cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>تسجيل الخروج</span>
                  </button>
                )}
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}