import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  ClipboardList, Video, Bell, CalendarDays, ArrowLeft, Clock, Hourglass,
  CheckCircle2, XCircle, Ban, Plus, Wallet, CalendarPlus, Radio, Timer,
  ListChecks, BookOpen, CreditCard, ChevronLeft,
} from 'lucide-react';
import useRole from '@/hooks/useRole';
import Skeleton from '@/components/shared/Skeleton';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const LOCALE = 'ar-EG-u-nu-latn';

const getToken = () => {
  const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
  return userInfo.token || localStorage.getItem('token') || '';
};

// Bookings: Arabic and English status names
const BOOKING_KEYS = {
  pending: 'pending', 'قيد الانتظار': 'pending', 'قيد_الانتظار': 'pending',
  confirmed: 'confirmed', 'مؤكد': 'confirmed',
  rejected: 'rejected', 'مرفوض': 'rejected',
  cancelled: 'cancelled', 'ملغي': 'cancelled',
};
const bookingKey = (s) => BOOKING_KEYS[String(s || '').trim()] || 'pending';
const BOOKING_INFO = {
  pending: { label: 'بانتظار المراجعة', icon: Hourglass, badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  confirmed: { label: 'مؤكد', icon: CheckCircle2, badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  rejected: { label: 'مرفوض', icon: XCircle, badge: 'bg-rose-50 text-rose-700 border-rose-200' },
  cancelled: { label: 'ملغي', icon: Ban, badge: 'bg-slate-100 text-slate-600 border-slate-200' },
};

// Sessions: Arabic and English status names
const SESSION_KEYS = {
  scheduled: 'scheduled', 'مجدولة': 'scheduled',
  ongoing: 'live', live: 'live', 'جارية': 'live', 'مباشرة': 'live',
  completed: 'completed', 'منتهية': 'completed',
  cancelled: 'cancelled', 'ملغية': 'cancelled',
};
const sessionKey = (s) => SESSION_KEYS[String(s || '').trim()] || 'scheduled';

const parseDate = (value) => {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};
const formatDate = (value, options = { weekday: 'long', month: 'long', day: 'numeric' }) => {
  const d = parseDate(value);
  return d ? d.toLocaleDateString(LOCALE, options) : value || '';
};
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// "اليوم" / "غداً" / "بعد 3 أيام"
const whenLabel = (value) => {
  const d = parseDate(value);
  if (!d) return '';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(d);
  target.setHours(0, 0, 0, 0);
  const days = Math.round((target - today) / 86400000);
  if (days === 0) return 'اليوم';
  if (days === 1) return 'غداً';
  if (days === 2) return 'بعد يومين';
  if (days > 2 && days <= 10) return `بعد ${days} أيام`;
  if (days > 10) return `بعد ${days} يوماً`;
  return '';
};

const timeAgo = (value) => {
  const d = parseDate(value);
  if (!d) return '';
  const minutes = Math.round((Date.now() - d.getTime()) / 60000);
  if (minutes < 1) return 'الآن';
  if (minutes < 60) return `منذ ${minutes} دقيقة`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `منذ ${hours} ساعة`;
  const days = Math.round(hours / 24);
  if (days === 1) return 'أمس';
  if (days < 30) return `منذ ${days} يوماً`;
  return formatDate(d, { month: 'short', day: 'numeric' });
};

const greeting = () => {
  const h = new Date().getHours();
  if (h < 12) return 'صباح الخير';
  if (h < 18) return 'مساء الخير';
  return 'مساء النور';
};

function StatCard({ icon: Icon, label, value, hint, tone, to }) {
  const body = (
    <div className="h-full rounded-2xl border border-border/70 bg-card p-4 sm:p-5 shadow-sm hover:shadow-md transition flex items-start gap-3">
      <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${tone}`}>
        <Icon className="w-5 h-5" />
      </div>
      <div className="min-w-0">
        <div className="text-[11px] font-semibold text-muted-foreground">{label}</div>
        <div className="text-2xl font-extrabold text-foreground leading-tight mt-0.5">{value}</div>
        {hint && <div className="text-[11px] text-muted-foreground mt-0.5 truncate">{hint}</div>}
      </div>
    </div>
  );
  return to ? <Link to={to} className="block">{body}</Link> : body;
}

function Card({ title, icon: Icon, action, children, className = '' }) {
  return (
    <section className={`rounded-3xl border border-border/70 bg-card shadow-sm ${className}`}>
      <div className="flex items-center justify-between gap-3 px-5 pt-5 pb-3">
        <h2 className="font-extrabold text-slate-900 flex items-center gap-2">
          {Icon && <Icon className="w-4 h-4 text-primary" />}
          {title}
        </h2>
        {action}
      </div>
      <div className="px-5 pb-5">{children}</div>
    </section>
  );
}

function SeeAll({ to }) {
  return (
    <Link to={to} className="inline-flex items-center gap-0.5 text-xs font-bold text-primary hover:text-primary/80">
      عرض الكل
      <ChevronLeft className="w-3.5 h-3.5" />
    </Link>
  );
}

function Empty({ icon: Icon, text, action }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 py-8 px-4 text-center space-y-2">
      <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 text-slate-400 flex items-center justify-center mx-auto">
        <Icon className="w-5 h-5" />
      </div>
      <p className="text-xs text-muted-foreground">{text}</p>
      {action}
    </div>
  );
}

export default function TrainerDashboard() {
  const { user, trainer } = useRole();
  const userId = user?.id || user?._id;
  const name = trainer?.name || user?.full_name || user?.name || 'المدرب';

  const { data = {}, isLoading, isError, refetch } = useQuery({
    queryKey: ['trainerDashboard', userId],
    queryFn: async () => {
      const res = await fetch(`${API_URL}/trainer/dashboard`, { headers: { Authorization: `Bearer ${getToken()}` } });
      if (!res.ok) throw new Error('فشل في جلب بيانات لوحة التحكم');
      return res.json();
    },
    enabled: Boolean(userId),
  });

  const bookings = data.bookings || [];
  const sessions = data.sessions || [];
  const notifications = data.notifications || [];

  const view = useMemo(() => {
    const counts = { pending: 0, confirmed: 0, rejected: 0, cancelled: 0 };
    let confirmedAmount = 0;
    bookings.forEach((b) => {
      const key = bookingKey(b.status);
      counts[key] += 1;
      if (key === 'confirmed') confirmedAmount += Number(b.amount) || 0;
    });

    const today = dayKey(new Date());
    const live = sessions.find((s) => sessionKey(s.status) === 'live');
    const upcoming = sessions
      .filter((s) => ['scheduled', 'live'].includes(sessionKey(s.status)) && String(s.date || '').slice(0, 10) >= today)
      .sort((a, b) => `${a.date || ''}${a.start_time || ''}`.localeCompare(`${b.date || ''}${b.start_time || ''}`));
    const completed = sessions.filter((s) => sessionKey(s.status) === 'completed').length;

    const weekAgo = Date.now() - 7 * 86400000;
    const recentNotifications = notifications.filter((n) => (parseDate(n.created_date)?.getTime() || 0) >= weekAgo).length;

    return {
      counts,
      confirmedAmount,
      nextSession: live || upcoming[0] || null,
      upcomingCount: upcoming.length,
      completed,
      recentNotifications,
    };
  }, [bookings, sessions, notifications]);

  const next = view.nextSession;
  const nextIsLive = next && sessionKey(next.status) === 'live';

  return (
    <div className="space-y-6 text-right" dir="rtl">
      {/* Welcome */}
      <section className="relative overflow-hidden rounded-3xl bg-primary text-primary-foreground p-6 sm:p-8 shadow-lg shadow-primary/20">
        <div className="absolute -left-16 -top-16 w-56 h-56 rounded-full bg-white/10" />
        <div className="absolute left-24 -bottom-20 w-44 h-44 rounded-full bg-white/5" />
        <div className="relative flex flex-col lg:flex-row lg:items-end lg:justify-between gap-5">
          <div className="space-y-2">
            <p className="text-sm text-primary-foreground/75">{greeting()} 👋</p>
            <h1 className="text-2xl sm:text-3xl font-extrabold">مرحباً، {name}</h1>
            <p className="text-sm text-primary-foreground/75 max-w-lg">
              {view.counts.pending > 0
                ? `لديك ${view.counts.pending} ${view.counts.pending === 1 ? 'طلب حجز' : 'طلبات حجز'} بانتظار مراجعة الإدارة.`
                : 'تابع حجوزاتك وجلساتك المباشرة وإشعاراتك من مكان واحد.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/trainer/book"
              className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-white text-primary text-sm font-extrabold hover:bg-white/90 transition shadow-sm"
            >
              <Plus className="w-4 h-4" />
              احجز القاعة المباشرة
            </Link>
            <Link
              to="/trainer/bookings"
              className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-sm font-bold transition border border-white/20"
            >
              <ListChecks className="w-4 h-4" />
              حجوزاتي
            </Link>
          </div>
        </div>
      </section>

      {isError && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3">
          <p className="text-sm font-bold text-rose-700">تعذر تحميل بيانات لوحة التحكم.</p>
          <button type="button" onClick={() => refetch()} className="text-xs font-bold text-rose-700 underline">
            إعادة المحاولة
          </button>
        </div>
      )}

      {/* Numbers */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {isLoading ? (
          [1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-24 rounded-2xl" />)
        ) : (
          <>
            <StatCard
              icon={ClipboardList}
              label="حجوزاتي"
              value={bookings.length}
              hint={`${view.counts.confirmed} مؤكدة · ${view.counts.pending} بانتظار المراجعة`}
              tone="bg-primary/10 text-primary"
              to="/trainer/bookings"
            />
            <StatCard
              icon={Video}
              label="جلسات قادمة"
              value={view.upcomingCount}
              hint={`${view.completed} جلسة منتهية`}
              tone="bg-primary/10 text-primary"
              to="/trainer/sessions"
            />
            <StatCard
              icon={Wallet}
              label="المبلغ المؤكد"
              value={<bdi>${view.confirmedAmount}</bdi>}
              hint="من الحجوزات المؤكدة"
              tone="bg-emerald-50 text-emerald-700"
            />
            <StatCard
              icon={Bell}
              label="إشعارات هذا الأسبوع"
              value={view.recentNotifications}
              hint={`${notifications.length} إشعار إجمالاً`}
              tone="bg-amber-50 text-amber-700"
              to="/trainer/notifications"
            />
          </>
        )}
      </div>

      <div className="grid lg:grid-cols-5 gap-6">
        {/* Next session */}
        <Card title="جلستي القادمة" icon={CalendarDays} action={<SeeAll to="/trainer/sessions" />} className="lg:col-span-2">
          {isLoading ? (
            <Skeleton className="h-44 rounded-2xl" />
          ) : next ? (
            <div className={`rounded-2xl p-5 space-y-4 border ${nextIsLive ? 'bg-rose-50/60 border-rose-200' : 'bg-primary/5 border-primary/15'}`}>
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-extrabold text-slate-900 leading-snug break-words">{next.title || 'جلسة مباشرة'}</h3>
                {nextIsLive ? (
                  <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-rose-600 text-white px-3 py-1 text-[11px] font-bold">
                    <Radio className="w-3.5 h-3.5 animate-pulse" />
                    مباشرة الآن
                  </span>
                ) : (
                  whenLabel(next.date) && (
                    <span className="shrink-0 rounded-full bg-primary text-primary-foreground px-3 py-1 text-[11px] font-bold">
                      {whenLabel(next.date)}
                    </span>
                  )
                )}
              </div>
              <div className="grid gap-2 text-xs text-slate-600">
                <span className="inline-flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 text-primary" />
                  {formatDate(next.date, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                </span>
                {next.start_time && (
                  <span className="inline-flex items-center gap-2">
                    <Clock className="w-4 h-4 text-primary" />
                    <bdi>{next.start_time}</bdi>
                  </span>
                )}
                {next.duration_minutes ? (
                  <span className="inline-flex items-center gap-2">
                    <Timer className="w-4 h-4 text-primary" />
                    {next.duration_minutes} دقيقة
                  </span>
                ) : null}
              </div>
              <Link
                to={`/classroom/${next._id || next.id}`}
                className={`w-full inline-flex items-center justify-center gap-2 h-11 rounded-xl text-sm font-bold text-white transition ${
                  nextIsLive ? 'bg-rose-600 hover:bg-rose-700' : 'bg-primary hover:bg-primary/90'
                }`}
              >
                <Video className="w-4 h-4" />
                دخول القاعة المباشرة
              </Link>
            </div>
          ) : (
            <Empty
              icon={CalendarPlus}
              text="لا توجد جلسات قادمة. ستظهر جلستك هنا بعد تأكيد الحجز."
              action={
                <Link to="/trainer/book" className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline">
                  احجز القاعة الآن
                  <ArrowLeft className="w-3.5 h-3.5" />
                </Link>
              }
            />
          )}
        </Card>

        {/* Latest bookings */}
        <Card title="آخر حجوزاتي" icon={ClipboardList} action={<SeeAll to="/trainer/bookings" />} className="lg:col-span-3">
          {isLoading ? (
            <div className="space-y-2">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-16 rounded-2xl" />)}</div>
          ) : bookings.length === 0 ? (
            <Empty icon={ClipboardList} text="لا توجد حجوزات بعد." />
          ) : (
            <div className="space-y-2">
              {bookings.slice(0, 4).map((b) => {
                const info = BOOKING_INFO[bookingKey(b.status)];
                const StatusIcon = info.icon;
                const d = parseDate(b.date);
                return (
                  <Link
                    key={b._id || b.id}
                    to="/trainer/bookings"
                    className="flex items-center gap-3 rounded-2xl border border-slate-100 hover:border-primary/30 hover:bg-primary/5 p-3 transition"
                  >
                    <div className="w-12 h-12 rounded-xl bg-slate-50 border border-slate-100 flex flex-col items-center justify-center shrink-0">
                      <span className="text-base font-extrabold text-slate-800 leading-none">
                        {d ? d.toLocaleDateString(LOCALE, { day: 'numeric' }) : '--'}
                      </span>
                      <span className="text-[10px] font-bold text-slate-500 mt-0.5">
                        {d ? d.toLocaleDateString(LOCALE, { month: 'short' }) : ''}
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-bold text-slate-900 truncate">{b.topic}</div>
                      <div className="text-[11px] text-muted-foreground flex items-center gap-2 mt-0.5">
                        <bdi className="truncate">{b.time_slot}</bdi>
                        <span>·</span>
                        <bdi className="font-bold text-primary shrink-0">${b.amount || 0}</bdi>
                      </div>
                    </div>
                    <span className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-bold ${info.badge}`}>
                      <StatusIcon className="w-3 h-3" />
                      <span className="hidden sm:inline">{info.label}</span>
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      <div className="grid lg:grid-cols-5 gap-6">
        {/* Notifications */}
        <Card title="آخر الإشعارات" icon={Bell} action={<SeeAll to="/trainer/notifications" />} className="lg:col-span-3">
          {isLoading ? (
            <div className="space-y-2">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-14 rounded-2xl" />)}</div>
          ) : notifications.length === 0 ? (
            <Empty icon={Bell} text="لا توجد إشعارات حالياً." />
          ) : (
            <div className="divide-y divide-slate-100">
              {notifications.slice(0, 4).map((n) => {
                const content = (
                  <div className="flex items-start gap-3 py-3">
                    <span className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                      <Bell className="w-4 h-4" />
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-bold text-slate-900 truncate">{n.title}</p>
                        <span className="text-[10px] text-muted-foreground shrink-0">{timeAgo(n.created_date)}</span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">{n.body}</p>
                    </div>
                  </div>
                );
                return n.link ? (
                  <Link key={n._id || n.id} to={n.link} className="block hover:bg-slate-50/70 rounded-xl -mx-2 px-2 transition">
                    {content}
                  </Link>
                ) : (
                  <div key={n._id || n.id}>{content}</div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Shortcuts */}
        <Card title="اختصارات سريعة" className="lg:col-span-2">
          <div className="grid grid-cols-2 gap-3">
            {[
              { to: '/trainer/book', icon: CalendarPlus, label: 'حجز جديد', tone: 'bg-primary/10 text-primary' },
              { to: '/trainer/sessions', icon: Video, label: 'جلساتي', tone: 'bg-primary/10 text-primary' },
              { to: '/trainer/programs', icon: BookOpen, label: 'برامجي', tone: 'bg-violet-50 text-violet-700' },
              { to: '/trainer/payments', icon: CreditCard, label: 'المدفوعات', tone: 'bg-emerald-50 text-emerald-700' },
            ].map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="rounded-2xl border border-slate-100 hover:border-primary/30 hover:shadow-sm p-4 flex flex-col items-center gap-2 text-center transition"
              >
                <span className={`w-11 h-11 rounded-xl flex items-center justify-center ${item.tone}`}>
                  <item.icon className="w-5 h-5" />
                </span>
                <span className="text-xs font-bold text-slate-800">{item.label}</span>
              </Link>
            ))}
          </div>
          <p className="mt-4 text-[11px] text-muted-foreground text-center">
            سعر حجز القاعة المباشرة <bdi className="font-bold text-primary">5$</bdi> للساعة
          </p>
        </Card>
      </div>
    </div>
  );
}
