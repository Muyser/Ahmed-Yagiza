import { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu, X } from 'lucide-react';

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
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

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
              </nav>

              <div className="mt-4 space-y-2">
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
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}