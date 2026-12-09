import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  Bell, CalendarCheck, CreditCard, Video, UserCog, Info, AlertTriangle,
  Trash2, ChevronLeft, Loader2, Search, BellOff, RefreshCw,
} from 'lucide-react';
import useRole from '@/hooks/useRole';

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/+$/, '');
const DATE_LOCALE = 'ar-EG-u-nu-latn';

const getToken = () => {
  try {
    const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
    return userInfo.token || localStorage.getItem('token') || '';
  } catch {
    return localStorage.getItem('token') || '';
  }
};

// Each type (Arabic or English) maps to one group with its label, icon and colour
const TYPE_META = {
  booking: { label: 'حجز', icon: CalendarCheck, cls: 'bg-primary/10 text-primary' },
  payment: { label: 'دفع', icon: CreditCard, cls: 'bg-emerald-50 text-emerald-600' },
  session: { label: 'جلسة', icon: Video, cls: 'bg-sky-50 text-sky-600' },
  account: { label: 'حساب', icon: UserCog, cls: 'bg-violet-50 text-violet-600' },
  alert: { label: 'تنبيه', icon: AlertTriangle, cls: 'bg-amber-50 text-amber-600' },
  general: { label: 'عام', icon: Info, cls: 'bg-slate-100 text-slate-600' },
};
const TYPE_ALIASES = {
  حجز: 'booking', booking: 'booking',
  دفع: 'payment', payment: 'payment',
  جلسة: 'session', session: 'session',
  حساب: 'account', account: 'account',
  alert: 'alert', تنبيه: 'alert',
  عام: 'general', info: 'general', system: 'general', general: 'general',
};
const typeKey = (t) => TYPE_ALIASES[String(t || '').trim()] || 'general';

const FILTERS = [
  { key: 'all', label: 'الكل' },
  { key: 'booking', label: 'الحجوزات' },
  { key: 'session', label: 'الجلسات' },
  { key: 'payment', label: 'المدفوعات' },
  { key: 'other', label: 'أخرى' },
];
const matchesFilter = (n, f) => {
  if (f === 'all') return true;
  const k = typeKey(n.type);
  if (f === 'other') return !['booking', 'session', 'payment'].includes(k);
  return k === f;
};

const getDate = (n) => {
  const d = new Date(n.created_date || n.createdAt || n.date || '');
  return isNaN(d.getTime()) ? null : d;
};

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

const groupLabel = (d) => {
  if (!d) return 'أقدم';
  const diffDays = Math.round((startOfDay(new Date()) - startOfDay(d)) / 86400000);
  if (diffDays <= 0) return 'اليوم';
  if (diffDays === 1) return 'أمس';
  if (diffDays < 7) return 'هذا الأسبوع';
  return 'أقدم';
};
const GROUP_ORDER = ['اليوم', 'أمس', 'هذا الأسبوع', 'أقدم'];

const relativeTime = (d) => {
  if (!d) return '';
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return 'الآن';
  if (mins < 60) return `منذ ${mins} دقيقة`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `منذ ${hours} ساعة`;
  return d.toLocaleString(DATE_LOCALE, {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
};

export default function TrainerNotifications() {
  const { user } = useRole();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const userId = user?.id || user?._id;
  const queryKey = ['trainerNotifications', userId];

  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState('');

  const { data: notifications = [], isLoading, isError, refetch, isFetching } = useQuery({
    queryKey,
    queryFn: async () => {
      const res = await fetch(`${API_URL}/notifications`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      if (!res.ok) throw new Error('فشل في جلب الإشعارات');
      const data = await res.json();
      return Array.isArray(data) ? data : data.items || data.notifications || [];
    },
    enabled: !!userId,
  });

  const deleteNotification = async (id) => {
    setError('');
    setDeletingId(id);
    try {
      const res = await fetch(`${API_URL}/notifications/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      if (!res.ok) throw new Error();
      qc.setQueryData(queryKey, (old = []) => old.filter((n) => (n.id || n._id) !== id));
      qc.invalidateQueries({ queryKey: ['trainerNotifications'] });
    } catch {
      setError('تعذر حذف الإشعار، حاول مرة أخرى.');
    } finally {
      setDeletingId(null);
    }
  };

  const sorted = [...notifications].sort((a, b) => (getDate(b)?.getTime() || 0) - (getDate(a)?.getTime() || 0));
  const q = search.trim().toLowerCase();
  const visible = sorted.filter(
    (n) =>
      matchesFilter(n, filter) &&
      (!q || `${n.title || ''} ${n.body || ''}`.toLowerCase().includes(q))
  );

  const groups = GROUP_ORDER.map((label) => ({
    label,
    items: visible.filter((n) => groupLabel(getDate(n)) === label),
  })).filter((g) => g.items.length > 0);

  const counts = Object.fromEntries(FILTERS.map((f) => [f.key, sorted.filter((n) => matchesFilter(n, f.key)).length]));
  const todayCount = sorted.filter((n) => groupLabel(getDate(n)) === 'اليوم').length;

  return (
    <div className="space-y-6 text-right" dir="rtl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="w-12 h-12 rounded-2xl bg-primary text-primary-foreground flex items-center justify-center shadow-md">
            <Bell className="w-6 h-6" />
          </span>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-foreground">إشعاراتي</h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              {isLoading
                ? 'جارٍ التحميل…'
                : todayCount > 0
                ? `لديك ${todayCount} ${todayCount === 1 ? 'إشعار' : 'إشعارات'} اليوم · ${sorted.length} إجمالاً`
                : `${sorted.length} إشعار — تنبيهات حجوزاتك وجلساتك`}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => refetch()}
          disabled={isFetching}
          className="inline-flex items-center gap-2 h-9 px-3.5 rounded-xl border border-border bg-card text-xs font-bold text-foreground hover:bg-secondary transition self-start sm:self-auto disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
          تحديث
        </button>
      </div>

      {/* Toolbar */}
      <div className="bg-card rounded-2xl border border-border/60 shadow-sm p-2 flex flex-col md:flex-row md:items-center justify-between gap-2">
        <div role="tablist" className="flex items-center gap-1 overflow-x-auto">
          {FILTERS.map((f) => {
            const active = filter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(f.key)}
                className={`px-3.5 h-9 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center gap-2 ${
                  active ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                }`}
              >
                {f.label}
                <span
                  className={`min-w-5 h-5 px-1.5 rounded-full text-[10px] flex items-center justify-center ${
                    active ? 'bg-white/20 text-white' : 'bg-secondary text-foreground/70'
                  }`}
                >
                  {isLoading ? '–' : counts[f.key]}
                </span>
              </button>
            );
          })}
        </div>
        <div className="relative w-full md:w-64">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث في الإشعارات..."
            className="w-full pr-9 pl-3 h-9 text-xs border border-border/60 bg-secondary/40 rounded-xl text-right outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-bold px-4 py-2.5">{error}</div>
      )}

      {/* Content */}
      {isLoading ? (
        <div className="bg-card rounded-2xl border border-border/60 divide-y divide-border/50">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="p-4 flex gap-3 animate-pulse">
              <div className="w-10 h-10 rounded-xl bg-secondary shrink-0" />
              <div className="flex-1 space-y-2 py-1">
                <div className="h-3.5 w-1/3 bg-secondary rounded" />
                <div className="h-3 w-2/3 bg-secondary rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : isError ? (
        <div className="bg-card rounded-2xl border border-rose-200 p-8 text-center space-y-3">
          <p className="text-sm font-bold text-rose-700">تعذر تحميل الإشعارات.</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="inline-flex items-center gap-2 h-9 px-4 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            إعادة المحاولة
          </button>
        </div>
      ) : visible.length === 0 ? (
        <div className="bg-card rounded-2xl border border-dashed border-border p-10 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
            <BellOff className="w-7 h-7" />
          </div>
          <h3 className="font-extrabold text-foreground">
            {sorted.length === 0 ? 'لا توجد إشعارات بعد' : 'لا توجد نتائج مطابقة'}
          </h3>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">
            {sorted.length === 0
              ? 'ستظهر هنا تنبيهات حجوزاتك وموافقات الإدارة ومواعيد جلساتك.'
              : 'جرّب تبويباً آخر أو كلمة بحث مختلفة.'}
          </p>
          {sorted.length > 0 && (
            <button
              type="button"
              onClick={() => { setFilter('all'); setSearch(''); }}
              className="h-9 px-4 rounded-xl border border-border text-xs font-bold hover:bg-secondary"
            >
              عرض كل الإشعارات
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {groups.map((group) => (
            <section key={group.label} className="space-y-2">
              <h2 className="text-xs font-extrabold text-muted-foreground px-1 flex items-center gap-2">
                {group.label}
                <span className="text-[10px] font-bold bg-secondary rounded-full px-2 py-0.5">{group.items.length}</span>
              </h2>
              <div className="bg-card rounded-2xl border border-border/60 shadow-sm divide-y divide-border/50 overflow-hidden">
                {group.items.map((n) => {
                  const id = n.id || n._id;
                  const meta = TYPE_META[typeKey(n.type)];
                  const Icon = meta.icon;
                  const d = getDate(n);
                  const isToday = group.label === 'اليوم';
                  const clickable = Boolean(n.link);
                  const deleting = deletingId === id;

                  return (
                    <div
                      key={id}
                      className={`group relative flex items-start gap-3 p-4 transition ${
                        clickable ? 'cursor-pointer hover:bg-primary/[0.03]' : 'hover:bg-secondary/40'
                      } ${deleting ? 'opacity-50' : ''}`}
                      onClick={() => clickable && navigate(n.link)}
                      role={clickable ? 'link' : undefined}
                      tabIndex={clickable ? 0 : undefined}
                      onKeyDown={(e) => clickable && e.key === 'Enter' && navigate(n.link)}
                    >
                      {isToday && <span className="absolute right-0 top-4 bottom-4 w-1 rounded-l-full bg-primary" />}
                      <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${meta.cls}`}>
                        <Icon className="w-5 h-5" />
                      </span>

                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm text-foreground">{n.title || 'إشعار'}</span>
                          <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${meta.cls}`}>{meta.label}</span>
                        </div>
                        {n.body && <p className="text-xs text-muted-foreground leading-relaxed">{n.body}</p>}
                        <div className="flex items-center gap-3 pt-0.5 text-[11px]">
                          <time className="text-muted-foreground/80" title={d ? d.toLocaleString(DATE_LOCALE) : ''}>
                            {relativeTime(d)}
                          </time>
                          {clickable && (
                            <span className="inline-flex items-center gap-0.5 font-bold text-primary">
                              عرض التفاصيل
                              <ChevronLeft className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteNotification(id);
                        }}
                        disabled={deleting}
                        title="حذف الإشعار"
                        aria-label="حذف الإشعار"
                        className="shrink-0 w-8 h-8 flex items-center justify-center rounded-lg text-muted-foreground/60 hover:text-rose-600 hover:bg-rose-50 transition md:opacity-0 md:group-hover:opacity-100 focus:opacity-100"
                      >
                        {deleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
