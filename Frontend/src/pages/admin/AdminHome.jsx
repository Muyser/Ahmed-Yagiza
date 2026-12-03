import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  GraduationCap,
  CalendarDays,
  Video,
  BookOpen,
  UserCheck,
  DollarSign,
} from 'lucide-react';
import { fmtMoney, BOOKING_STATUS } from '@/lib/format';
import PageHeader from '@/components/shared/PageHeader';
import Panel from '@/components/shared/Panel';
import StatCard from '@/components/shared/StatCard';
import StatusBadge from '@/components/shared/StatusBadge';
import Skeleton from '@/components/shared/Skeleton';
import EmptyState from '@/components/shared/EmptyState';

const safeFormatDate = (dateString) => {
  if (!dateString) return 'تاريخ غير محدد';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return 'تاريخ غير صالح';
    return new Intl.DateTimeFormat('ar-SA', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(date);
  } catch (e) {
    return 'تاريخ غير محدد';
  }
};

const fetchAdminDashboard = async () => {
  const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
  const token = userInfo.token || localStorage.getItem('token');

  const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

  const response = await fetch(`${baseUrl}/admin/dashboard/overview`, {
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData.message || 'فشل في جلب بيانات لوحة التحكم');
  }

  return response.json();
};

export default function AdminHome() {
  const { data: dashboardData, isLoading, error } = useQuery({
    queryKey: ['adminDashboardOverview'],
    queryFn: fetchAdminDashboard,
    retry: false,
  });

  if (error) {
    return (
      <div className="space-y-6">
        <PageHeader title="نظرة عامة" subtitle="ملخص شامل لنشاط المنصة." />
        <div className="p-6 bg-destructive/10 border border-destructive/20 text-destructive rounded-xl space-y-2">
          <h3 className="font-bold text-base">تعذر تحميل لوحة التحكم</h3>
          <p className="text-sm">{error.message}</p>
          <p className="text-xs text-muted-foreground">
            تأكد من تسجيل الدخول بحساب مشرف (Admin) وأن الخادم يعمل.
          </p>
        </div>
      </div>
    );
  }

  const stats = dashboardData?.stats || {};
  const latestData = dashboardData?.latest_data || {};

  const bookings = Array.isArray(latestData.latest_bookings || latestData.bookings)
    ? latestData.latest_bookings || latestData.bookings
    : [];
  const receipts = Array.isArray(latestData.latest_payment_receipts)
    ? latestData.latest_payment_receipts
    : [];

  const realizedRevenue = stats.realized_revenue ?? stats.total_revenue ?? 0;

  return (
    <div className="space-y-8">
      <PageHeader
        title="نظرة عامة"
        subtitle="ملخص شامل لنشاط المنصة: البرامج، طلبات التسجيل، حجوزات القاعة، المدربون، والإيرادات المحققة."
      />

      {/* الإحصائيات الرئيسية */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
        <StatCard num={stats.total_programs ?? 0} label="البرامج" icon={BookOpen} />
        <StatCard num={stats.total_enrollments ?? 0} label="طلبات التسجيل" icon={UserCheck} />
        <StatCard
          num={stats.total_bookings_count ?? 0}
          label="حجوزات القاعة"
          icon={CalendarDays}
          highlight={(stats.pending_bookings_count ?? 0) > 0}
        />
        <StatCard
          num={stats.trainers_count ?? stats.approved_trainers_count ?? 0}
          label="المدربون"
          icon={GraduationCap}
        />
        <StatCard
          value={fmtMoney(realizedRevenue)}
          label="إيرادات محققة"
          icon={DollarSign}
        />
        <StatCard
          num={stats.pending_bookings_count ?? 0}
          label="حجز قاعة بانتظار المراجعة"
          icon={CalendarDays}
        />
        <StatCard num={stats.live_sessions_count ?? 0} label="جلسة مباشرة" icon={Video} />
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* أحدث الحجوزات */}
        <Panel
          title="أحدث الحجوزات"
          action={
            <Link to="/admin/bookings" className="text-xs font-semibold text-brand hover:text-primary">
              حجوزات القاعة
            </Link>
          }
        >
          {isLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-14" />
              ))}
            </div>
          ) : bookings.length === 0 ? (
            <EmptyState message="لا توجد حجوزات بعد." />
          ) : (
            <div className="divide-y divide-border/60">
              {bookings.map((b) => {
                const amount = b.amount ?? b.total_amount ?? b.price ?? 0;
                const hasProof = Boolean(
                  b.payment_image ||
                    b.payment_proof?.screenshot_url ||
                    b.payment_proof?.transaction_id
                );

                return (
                  <div key={b._id || b.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate flex items-center gap-2">
                        <span>
                          {b.topic || b.hall_name || b.room_name || 'حجز قاعة'}
                        </span>
                        {hasProof && (
                          <span className="text-[10px] bg-teal-50 text-teal-700 px-2 py-0.5 rounded border border-teal-200">
                            مرفق إيصال ({fmtMoney(amount)})
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {b.trainer_name || b.customer_name || b.full_name || 'عميل'} ·{' '}
                        {safeFormatDate(b.date || b.created_date || b.createdAt)}
                      </div>
                    </div>
                    <StatusBadge status={b.status || 'قيد الانتظار'} labels={BOOKING_STATUS} />
                  </div>
                );
              })}
            </div>
          )}
        </Panel>

        {/* أحدث إيصالات الدفع */}
        <Panel
          title="أحدث إيصالات الدفع"
          action={
            <Link to="/admin/bookings" className="text-xs font-semibold text-brand hover:text-primary">
              عرض الكل
            </Link>
          }
        >
          {isLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-14" />
              ))}
            </div>
          ) : receipts.length === 0 ? (
            <EmptyState message="لا توجد إيصالات دفع حديثة." />
          ) : (
            <div className="divide-y divide-border/60">
              {receipts.map((r) => (
                <div
                  key={`${r.source_type || 'item'}-${r._id || r.id}`}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate flex items-center gap-2">
                      <span>{r.applicant_name || 'مستخدم'}</span>
                      <span className="text-[11px] text-primary font-bold">
                        {fmtMoney(r.amount || 0)}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5 truncate">
                      {r.title || 'عملية دفع'} · {r.payment_method || 'تحويل'} ·{' '}
                      {safeFormatDate(r.created_at)}
                    </div>
                  </div>
                  <StatusBadge status={r.status || 'قيد الانتظار'} labels={BOOKING_STATUS} />
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}