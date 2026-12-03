import { useMemo } from 'react';
import { NavLink, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { LogOut, Globe } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { ADMIN_NAV, TRAINER_NAV, USER_NAV } from './navItems';

const RAW_API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const API_URL = RAW_API_URL.replace(/\/+$/, '');

const APPROVED_STATUSES = new Set([
  'approved',
  'active',
  'completed',
  'مقبول',
  'نشط',
  'مكتمل',
]);

const PENDING_STATUSES = new Set([
  'pending_approval',
  'pending',
  'pending_verification',
  'قيد_المراجعة',
  'بانتظار_الموافقة',
]);

const readStoredUser = () => {
  try {
    const rawUser = localStorage.getItem('user');
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      return parsed?.user || parsed;
    }
    const rawInfo = localStorage.getItem('userInfo');
    if (rawInfo) {
      const parsed = JSON.parse(rawInfo);
      return parsed?.user || parsed;
    }
  } catch {
    return null;
  }
  return null;
};

const getAuthToken = () => {
  try {
    const raw = localStorage.getItem('userInfo');
    const parsed = raw ? JSON.parse(raw) : {};
    return (
      parsed?.token ||
      localStorage.getItem('token') ||
      localStorage.getItem('authToken') ||
      ''
    );
  } catch {
    return localStorage.getItem('token') || localStorage.getItem('authToken') || '';
  }
};

export default function Sidebar({ onNavigate }) {
  const { user, logout } = useAuth();

  const activeUser = useMemo(() => {
    const stored = readStoredUser();
    return { ...(stored || {}), ...(user || {}) };
  }, [user]);

  const role = activeUser?.role;
  const isStudent = role !== 'admin' && role !== 'trainer';
  const nav = role === 'admin' ? ADMIN_NAV : role === 'trainer' ? TRAINER_NAV : USER_NAV;

  const { data: studentCourses = [] } = useQuery({
    queryKey: ['studentMyCourses'],
    queryFn: async () => {
      const token = getAuthToken();
      if (!token) return [];
      const res = await fetch(`${API_URL}/enrollments/my-courses`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return [];
      const rawData = await res.json();
      return Array.isArray(rawData)
        ? rawData
        : rawData.enrollments || rawData.courses || rawData.items || [];
    },
    enabled: isStudent,
    staleTime: 30_000,
  });

  const courseIndicator = useMemo(() => {
    if (!isStudent || !Array.isArray(studentCourses) || studentCourses.length === 0) {
      return null;
    }

    let approvedCount = 0;
    let pendingCount = 0;

    studentCourses.forEach((item) => {
      const status = String(item?.status || item?.enrollment_status || '')
        .toLowerCase()
        .trim();
      if (APPROVED_STATUSES.has(status)) approvedCount += 1;
      else if (PENDING_STATUSES.has(status)) pendingCount += 1;
    });

    if (approvedCount > 0) {
      return {
        colorClass: 'bg-emerald-400',
        pingClass: 'bg-emerald-400',
        title: `لديك ${approvedCount} دورة مفعّلة جاهزة للمشاهدة`,
      };
    }

    if (pendingCount > 0) {
      return {
        colorClass: 'bg-amber-400',
        pingClass: 'bg-amber-400',
        title: `لديك ${pendingCount} طلب تسجيل بانتظار الاعتماد`,
      };
    }

    return null;
  }, [isStudent, studentCourses]);

  const displayName =
    activeUser?.full_name ||
    activeUser?.fullName ||
    activeUser?.name ||
    activeUser?.userName ||
    activeUser?.email ||
    'مستخدم';

  const roleLabel =
    role === 'admin' ? 'مدير النظام' : role === 'trainer' ? 'مدرب معتمد' : 'طالب';

  return (
    <div className="flex h-full w-full flex-col bg-sidebar text-sidebar-foreground px-4 py-7">
      <div className="px-3 mb-10 rounded-2xl bg-sidebar-accent/60 py-3.5 shadow-sm">
        <div className="font-display text-xl sm:text-2xl font-bold text-white truncate">
          {displayName}
        </div>
        <div className="text-xs text-sidebar-foreground/55 mt-1 truncate">
          {roleLabel} · منصة التدريب والتطوير
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto">
        {nav.map(({ to, label, icon: Icon }) => {
          const isCoursesLink = isStudent && label.trim() === 'دورات';

          return (
            <NavLink
              key={to}
              to={to}
              end
              onClick={onNavigate}
              title={isCoursesLink && courseIndicator ? courseIndicator.title : undefined}
              className={({ isActive }) =>
                `group flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm transition-all duration-200 ${
                  isActive
                    ? 'bg-sidebar-primary text-sidebar-primary-foreground shadow-md shadow-black/20'
                    : 'text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-white'
                }`
              }
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{label}</span>
              </span>

              {isCoursesLink && courseIndicator && (
                <span className="relative flex h-2.5 w-2.5 shrink-0 transition-transform duration-200 group-hover:scale-125">
                  <span
                    className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${courseIndicator.pingClass}`}
                  />
                  <span
                    className={`relative inline-flex rounded-full h-2.5 w-2.5 ${courseIndicator.colorClass}`}
                  />
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      <Link
        to="/"
        onClick={onNavigate}
        className="mt-4 mx-1 flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs text-sidebar-foreground/65 hover:text-white hover:bg-sidebar-accent transition-colors"
      >
        <Globe className="h-3.5 w-3.5 shrink-0" />
        <span>عرض الموقع العام</span>
      </Link>

      <div className="mt-4 rounded-2xl bg-sidebar-accent p-3.5 shadow-md">
        <div className="text-sm font-medium text-white truncate">{displayName}</div>
        <div className="text-xs text-sidebar-foreground/55 mt-0.5">{roleLabel}</div>
        <button
          type="button"
          onClick={() => logout()}
          className="mt-3 flex items-center gap-2 rounded-xl text-xs text-sidebar-foreground/65 hover:text-white transition-colors cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>تسجيل الخروج</span>
        </button>
      </div>
    </div>
  );
}