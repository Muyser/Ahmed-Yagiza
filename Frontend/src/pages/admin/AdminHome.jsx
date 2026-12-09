import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  GraduationCap, CalendarDays, Video, BookOpen, UserCheck, Wallet,
  ChevronLeft, AlertCircle, CheckCircle2, Clock, XCircle, Receipt,
  RefreshCw, ExternalLink, Inbox,
} from 'lucide-react';

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/+$/, '');
const BACKEND_ORIGIN = API_URL.endsWith('/api') ? API_URL.slice(0, -4) : API_URL;
const DATE_LOCALE = 'ar-EG-u-nu-latn';

const resolveAssetUrl = (url = '') => {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return trimmed;
  return `${BACKEND_ORIGIN}${trimmed.startsWith('/') ? trimmed : `/${trimmed}`}`;
};

const fmtMoney = (n) => `${new Intl.NumberFormat('en-US').format(Number(n) || 0)} RWF`;
const fmtNum = (n) => new Intl.NumberFormat('en-US').format(Number(n) || 0);

const safeFormatDate = (dateString) => {
  if (!dateString) return 'تاريخ غير محدد';
  const date = new Date(dateString);
  if (isNaN(date.getTime())) return String(dateString);
  return date.toLocaleDateString(DATE_LOCALE, { year: 'numeric', month: 'short', day: 'numeric' });
};

// Statuses come in Arabic or English; map each one to a label and colour
const STATUS_GROUPS = {
  pending: { label: 'بانتظار المراجعة', cls: 'bg-amber-50 text-amber-700 border-amber-200', icon: Clock },
  confirmed: { label: 'مؤكد', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', icon: CheckCircle2 },
  rejected: { label: 'مرفوض', cls: 'bg-rose-50 text-rose-700 border-rose-200', icon: XCircle },
  cancelled: { label: 'ملغي', cls: 'bg-slate-100 text-slate-600 border-slate-200', icon: XCircle },
};
const STATUS_ALIASES = {
  pending: 'pending', 'قيد الانتظار': 'pending', 'قيد_الانتظار': 'pending', 'بانتظار المراجعة': 'pending', 'معلق': 'pending',
  confirmed: 'confirmed', approved: 'confirmed', active: 'confirmed', completed: 'confirmed',
  'مؤكد': 'confirmed', 'مقبول': 'confirmed', 'معتمد': 'confirmed', 'نشط': 'confirmed', 'مكتمل': 'confirmed',
  rejected: 'rejected', 'مرفوض': 'rejected',
  cancelled: 'cancelled', canceled: 'cancelled', 'ملغي': 'cancelled', 'ملغى': 'cancelled',
};
const statusMeta = (s) => STATUS_GROUPS[STATUS_ALIASES[String(s || '').trim()] || 'pending'];

function StatusPill({ status }) {
  const meta = statusMeta(status);
  const Icon = meta.icon;
  return (
    <span className={`inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full border shrink-0 ${meta.cls}`}>
      <Icon className="w-3 h-3" />
      {meta.label}
    </span>
  );
}

const fetchAdminDashboard = async () => {
  const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
  const token = userInfo.token || localStorage.getItem('token');
  const response = await fetch(`${API_URL}/admin/dashboard/overview`, {
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });
  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData.message || 'فشل في جلب بيانات لوحة التحكم');
  }
  return response.json();
};

function KpiCard({ to, icon: Icon, label, value, sub, loading }) {
  return (
    <Link
      to={to}
      className="group bg-card rounded-2xl border border-border/60 shadow-sm p-3 sm:p-4 hover:border-primary/30 hover:shadow-md transition flex flex-col sm:flex-row items-start gap-2 sm:gap-3"
    >
      <span className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
        <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
      </span>
      <div className="flex-1 min-w-0 w-full">
        <div className="text-[11px] font-bold text-muted-foreground truncate">{label}</div>
        {loading ? (
          <div className="h-6 w-16 bg-secondary rounded mt-1.5 animate-pulse" />
        ) : (
          <div className="text-xl font-extrabold text-foreground mt-0.5"><bdi>{value}</bdi></div>
        )}
        {sub && !loading && <div className="text-[10px] sm:text-[11px] text-muted-foreground mt-0.5 leading-snug sm:truncate">{sub}</div>}
      </div>
      <ChevronLeft className="hidden sm:block w-4 h-4 text-muted-foreground/40 group-hover:text-primary transition mt-1" />
    </Link>
  );
}

function Card({ title, icon: Icon, action, children }) {
  return (
    <section className="bg-card rounded-2xl border border-border/60 shadow-sm overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-border/50">
        <h2 className="font-extrabold text-foreground text-sm flex items-center gap-2">
          <Icon className="w-4 h-4 text-primary" />
          {title}
        </h2>
        {action}
      </div>
      <div className="p-2">{children}</div>
    </section>
  );
}

const ViewAll = ({ to, label = 'عرض الكل' }) => (
  <Link to={to} className="inline-flex items-center gap-0.5 text-xs font-bold text-primary hover:underline">
    {label}
    <ChevronLeft className="w-3.5 h-3.5" />
  </Link>
);

const ListSkeleton = () => (
  <div className="space-y-1 p-2">
    {[0, 1, 2].map((i) => (
      <div key={i} className="flex items-center gap-3 p-2 animate-pulse">
        <div className="w-9 h-9 rounded-xl bg-secondary" />
        <div className="flex-1 space-y-2">
          <div className="h-3.5 w-1/2 bg-secondary rounded" />
          <div className="h-3 w-1/3 bg-secondary rounded" />
        </div>
      </div>
    ))}
  </div>
);

const ListEmpty = ({ message }) => (
  <div className="py-10 text-center text-xs text-muted-foreground flex flex-col items-center gap-2">
    <Inbox className="w-8 h-8 text-muted-foreground/40" />
    {message}
  </div>
);

export default function AdminHome() {
  const { data: dashboardData, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['adminDashboardOverview'],
    queryFn: fetchAdminDashboard,
    retry: false,
  });

  const today = new Date().toLocaleDateString(DATE_LOCALE, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  if (error) {
    return (
      <div className="space-y-6 text-right" dir="rtl">
        <h1 className="text-xl sm:text-2xl font-extrabold text-foreground">نظرة عامة</h1>
        <div className="p-6 bg-rose-50 border border-rose-200 rounded-2xl space-y-3">
          <h3 className="font-extrabold text-rose-700 flex items-center gap-2">
            <AlertCircle className="w-5 h-5" />
            تعذر تحميل لوحة التحكم
          </h3>
          <p className="text-sm text-rose-700">{error.message}</p>
          <p className="text-xs text-muted-foreground">تأكد من تسجيل الدخول بحساب مشرف (Admin) وأن الخادم يعمل.</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="inline-flex items-center gap-2 h-9 px-4 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            إعادة المحاولة
          </button>
        </div>
      </div>
    );
  }

  const stats = dashboardData?.stats || {};
  const latestData = dashboardData?.latest_data || {};
  const bookings = Array.isArray(latestData.latest_bookings || latestData.bookings)
    ? latestData.latest_bookings || latestData.bookings
    : [];
  const receipts = Array.isArray(latestData.latest_payment_receipts) ? latestData.latest_payment_receipts : [];

  const realizedRevenue = stats.realized_revenue ?? stats.total_revenue ?? 0;
  const bookingsRevenue = stats.bookings_revenue ?? 0;
  const enrollmentsRevenue = stats.enrollments_revenue ?? 0;
  const revenueSplit = realizedRevenue > 0 ? Math.round((bookingsRevenue / realizedRevenue) * 100) : 0;

  const pendingBookings = stats.pending_bookings_count ?? 0;
  const pendingEnrollments = stats.pending_enrollments_count ?? 0;
  const totalPending = pendingBookings + pendingEnrollments;

  const tasks = [
    { to: '/admin/bookings', count: pendingBookings, label: 'حجز قاعة بانتظار المراجعة', icon: CalendarDays },
    { to: '/admin/enrollments', count: pendingEnrollments, label: 'طلب تسجيل بانتظار الموافقة', icon: UserCheck },
  ];

  return (
    <div className="space-y-6 text-right" dir="rtl">
      {/* Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-primary text-primary-foreground p-6 sm:p-8 shadow-lg">
        <div className="absolute -left-12 -top-16 w-64 h-64 rounded-full bg-white/10" />
        <div className="absolute left-32 -bottom-24 w-56 h-56 rounded-full bg-white/5" />
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-white/70">{today}</p>
            <h1 className="text-2xl sm:text-3xl font-extrabold">نظرة عامة على المنصة</h1>
            <p className="text-sm text-white/80">
              {isLoading
                ? 'جارٍ تحميل البيانات…'
                : totalPending > 0
                ? `لديك ${fmtNum(totalPending)} ${totalPending === 1 ? 'طلب' : 'طلبات'} بانتظار مراجعتك.`
                : 'لا توجد طلبات بانتظار المراجعة. كل شيء محدّث.'}
            </p>
          </div>
          <div className="flex items-center gap-4 lg:gap-6">
            <div className="rounded-2xl bg-white/10 border border-white/15 px-5 py-3">
              <div className="text-[11px] text-white/70 font-semibold">الإيرادات المحققة</div>
              <div className="text-2xl font-extrabold mt-0.5">
                {isLoading ? '…' : <bdi>{fmtMoney(realizedRevenue)}</bdi>}
              </div>
            </div>
            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching}
              title="تحديث البيانات"
              className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center transition disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </section>

      {/* Needs attention */}
      <div className="grid sm:grid-cols-2 gap-3">
        {tasks.map((t) => {
          const hasWork = t.count > 0;
          return (
            <Link
              key={t.to}
              to={t.to}
              className={`group rounded-2xl border p-4 flex items-center gap-4 transition hover:shadow-md ${
                hasWork ? 'bg-amber-50 border-amber-200' : 'bg-card border-border/60'
              }`}
            >
              <span
                className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
                  hasWork ? 'bg-amber-500 text-white' : 'bg-emerald-50 text-emerald-600'
                }`}
              >
                {hasWork ? <t.icon className="w-6 h-6" /> : <CheckCircle2 className="w-6 h-6" />}
              </span>
              <div className="flex-1 min-w-0">
                <div className={`text-2xl font-extrabold ${hasWork ? 'text-amber-800' : 'text-foreground'}`}>
                  {isLoading ? '–' : fmtNum(t.count)}
                </div>
                <div className={`text-xs font-bold ${hasWork ? 'text-amber-800/80' : 'text-muted-foreground'}`}>
                  {t.label}
                </div>
              </div>
              <span
                className={`inline-flex items-center gap-1 text-xs font-bold shrink-0 ${
                  hasWork ? 'text-amber-800' : 'text-muted-foreground'
                }`}
              >
                {hasWork ? 'راجع الآن' : 'فتح'}
                <ChevronLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition" />
              </span>
            </Link>
          );
        })}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 xl:grid-cols-3 gap-3">
        <KpiCard
          to="/admin/programs"
          icon={BookOpen}
          label="البرامج التدريبية"
          value={fmtNum(stats.total_programs)}
          loading={isLoading}
        />
        <KpiCard
          to="/admin/enrollments"
          icon={UserCheck}
          label="طلبات التسجيل"
          value={fmtNum(stats.total_enrollments)}
          sub={`${fmtNum(stats.approved_enrollments_count)} مقبول · ${fmtNum(pendingEnrollments)} بانتظار الموافقة`}
          loading={isLoading}
        />
        <KpiCard
          to="/admin/bookings"
          icon={CalendarDays}
          label="حجوزات القاعة"
          value={fmtNum(stats.total_bookings_count)}
          sub={`${fmtNum(stats.confirmed_bookings_count)} مؤكد · ${fmtNum(pendingBookings)} بانتظار المراجعة`}
          loading={isLoading}
        />
        <KpiCard
          to="/admin/trainers"
          icon={GraduationCap}
          label="المدربون"
          value={fmtNum(stats.trainers_count ?? stats.approved_trainers_count)}
          loading={isLoading}
        />
        <KpiCard
          to="/admin/sessions"
          icon={Video}
          label="الجلسات المباشرة"
          value={fmtNum(stats.live_sessions_count)}
          loading={isLoading}
        />
        <Link
          to="/admin/payments"
          className="group bg-card rounded-2xl border border-border/60 shadow-sm p-3 sm:p-4 hover:border-primary/30 hover:shadow-md transition space-y-2.5 sm:space-y-3"
        >
          <div className="flex flex-col sm:flex-row items-start gap-2 sm:gap-3">
            <span className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4 sm:w-5 sm:h-5" />
            </span>
            <div className="flex-1 min-w-0 w-full">
              <div className="text-[11px] font-bold text-muted-foreground truncate">مصادر الإيرادات</div>
              <div className="text-base sm:text-xl font-extrabold text-foreground mt-0.5 truncate">
                {isLoading ? '…' : <bdi>{fmtMoney(realizedRevenue)}</bdi>}
              </div>
            </div>
            <ChevronLeft className="hidden sm:block w-4 h-4 text-muted-foreground/40 group-hover:text-primary transition mt-1" />
          </div>
          <div className="h-2 rounded-full bg-emerald-100 overflow-hidden flex">
            <div className="h-full bg-primary" style={{ width: `${revenueSplit}%` }} />
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[10px] sm:text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-primary" />
              الحجوزات <bdi className="font-bold text-foreground whitespace-nowrap">{fmtMoney(bookingsRevenue)}</bdi>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-300" />
              التسجيلات <bdi className="font-bold text-foreground whitespace-nowrap">{fmtMoney(enrollmentsRevenue)}</bdi>
            </span>
          </div>
        </Link>
      </div>

      {/* Latest activity */}
      <div className="grid lg:grid-cols-2 gap-6">
        <Card title="أحدث حجوزات القاعة" icon={CalendarDays} action={<ViewAll to="/admin/bookings" />}>
          {isLoading ? (
            <ListSkeleton />
          ) : bookings.length === 0 ? (
            <ListEmpty message="لا توجد حجوزات بعد." />
          ) : (
            <div className="divide-y divide-border/50">
              {bookings.map((b) => {
                const amount = b.amount ?? b.total_amount ?? b.price ?? 0;
                const hasProof = Boolean(b.payment_image || b.payment_proof?.screenshot_url || b.payment_proof?.transaction_id);
                const d = b.date || b.created_date || b.createdAt;
                const dd = new Date(d);
                return (
                  <Link
                    key={b._id || b.id}
                    to="/admin/bookings"
                    className="flex items-center gap-3 p-3 rounded-xl hover:bg-secondary/50 transition"
                  >
                    <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex flex-col items-center justify-center shrink-0 leading-none">
                      {isNaN(dd.getTime()) ? (
                        <CalendarDays className="w-4 h-4" />
                      ) : (
                        <>
                          <span className="text-sm font-extrabold">{dd.getDate()}</span>
                          <span className="text-[9px] font-bold mt-0.5">{dd.toLocaleDateString(DATE_LOCALE, { month: 'short' })}</span>
                        </>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-bold text-foreground truncate">
                        {b.topic || b.hall_name || b.room_name || 'حجز قاعة'}
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-0.5 truncate flex items-center gap-1.5">
                        <span>{b.trainer_name || b.customer_name || b.full_name || 'عميل'}</span>
                        {amount > 0 && (
                          <>
                            <span>·</span>
                            <bdi className="font-bold text-primary">{fmtMoney(amount)}</bdi>
                          </>
                        )}
                        {hasProof && (
                          <span className="inline-flex items-center gap-0.5 text-teal-700">
                            · <Receipt className="w-3 h-3" /> إيصال
                          </span>
                        )}
                      </div>
                    </div>
                    <StatusPill status={b.status || 'قيد الانتظار'} />
                  </Link>
                );
              })}
            </div>
          )}
        </Card>

        <Card title="أحدث إيصالات الدفع" icon={Receipt} action={<ViewAll to="/admin/payments" />}>
          {isLoading ? (
            <ListSkeleton />
          ) : receipts.length === 0 ? (
            <ListEmpty message="لا توجد إيصالات دفع حديثة." />
          ) : (
            <div className="divide-y divide-border/50">
              {receipts.map((r) => {
                const isBooking = r.source_type === 'booking';
                const receiptUrl = resolveAssetUrl(r.receipt_url);
                const initial = String(r.applicant_name || 'م').trim().charAt(0);
                return (
                  <div key={`${r.source_type || 'item'}-${r._id || r.id}`} className="flex items-center gap-3 p-3 rounded-xl hover:bg-secondary/50 transition">
                    <div className="w-11 h-11 rounded-full bg-secondary text-foreground/70 font-extrabold flex items-center justify-center shrink-0">
                      {initial}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-foreground truncate">{r.applicant_name || 'مستخدم'}</span>
                        <span
                          className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded shrink-0 ${
                            isBooking ? 'bg-primary/10 text-primary' : 'bg-violet-50 text-violet-700'
                          }`}
                        >
                          {isBooking ? 'حجز قاعة' : 'تسجيل'}
                        </span>
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-0.5 truncate">
                        <bdi className="font-bold text-primary">{fmtMoney(r.amount)}</bdi> · {r.title || 'عملية دفع'} · {safeFormatDate(r.created_at)}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <StatusPill status={r.status || 'قيد الانتظار'} />
                      {receiptUrl && (
                        <a
                          href={receiptUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[10px] font-bold text-primary hover:underline"
                        >
                          <ExternalLink className="w-3 h-3" />
                          عرض الإيصال
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

    </div>
  );
}
