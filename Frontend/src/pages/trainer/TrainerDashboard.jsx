import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ClipboardList, Video, CreditCard, Bell, CalendarDays, ArrowLeft } from 'lucide-react';
import useRole from '@/hooks/useRole';
import { BOOKING_STATUS } from '@/lib/format';
import PageHeader from '@/components/shared/PageHeader';
import Panel from '@/components/shared/Panel';
import StatCard from '@/components/shared/StatCard';
import StatusBadge from '@/components/shared/StatusBadge';
import Skeleton from '@/components/shared/Skeleton';
import EmptyState from '@/components/shared/EmptyState';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

// دالة مساعدة آمنة لتنسيق التاريخ
const safeFormatDate = (dateStr) => {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('ar-SA', { year: 'numeric', month: 'short', day: 'numeric' });
  } catch {
    return dateStr;
  }
};

export default function TrainerDashboard() {
  const { user, trainer } = useRole();

  const fetchDashboardData = async () => {
    const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
    const token = userInfo.token || localStorage.getItem('token') || '';
    
    const res = await fetch(`${API_URL}/trainer/dashboard`, {
      headers: { Authorization: `Bearer ${token}` }, // تم تصحيح تمرير التوكن هنا لضمان عمل المصادقة بنجاح
    });
    if (!res.ok) throw new Error('فشل في جلب بيانات لوحة التحكم');
    return res.json();
  };

  const { data = {}, isLoading } = useQuery({
    queryKey: ['trainerDashboard', user?.id || user?._id],
    queryFn: fetchDashboardData,
    enabled: !!(user?.id || user?._id),
  });

  const bookings = data.bookings || [];
  const sessions = data.sessions || [];
  const notifications = data.notifications || [];

  // الحجوزات التي تحتوي على إيصال دفع بانتظار التحقق من الإدارة
  const pendingPaymentsCount = bookings.filter(
    (b) => (b.status === 'pending' || b.status === 'قيد الانتظار') && b.payment_image
  ).length;

  const unread = notifications.filter((n) => !n.is_read).length;
  const todayStr = new Date().toISOString().slice(0, 10);

  const nextSession = [...sessions]
    .filter((s) => s.status !== 'completed' && s.status !== 'منتهية' && (s.date || '') >= todayStr)
    .sort((a, b) => `${a.date || ''}${a.start_time || ''}`.localeCompare(`${b.date || ''}${b.start_time || ''}`))[0];

  return (
    <div className="space-y-8 text-right" dir="rtl">
      <PageHeader 
        title={`مرحباً، ${trainer?.name || user?.full_name || 'المدرب'}`} 
        subtitle="نظرة عامة على حجوزاتك، جلساتك، وإيصالات الدفع المرفقة." 
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard num={bookings.length} label="حجوزاتي" icon={ClipboardList} />
        <StatCard num={sessions.length} label="جلساتي المباشرة" icon={Video} />
        <StatCard num={pendingPaymentsCount} label="إيصالات بانتظار التحقق" icon={CreditCard} />
        <StatCard num={unread} label="إشعارات غير مقروءة" icon={Bell} highlight />
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <Panel title="جلستي القادمة" action={<Link to="/trainer/sessions" className="text-xs font-semibold text-blue-600 hover:text-blue-800">الكل</Link>}>
          {isLoading ? (
            <Skeleton className="h-20" />
          ) : nextSession ? (
            <div className="rounded-2xl border border-border/70 p-5 bg-white shadow-xs space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-display font-bold text-sm text-gray-900">{nextSession.title}</h3>
                <StatusBadge status={nextSession.status} labels={{ scheduled: 'مجدولة', live: 'مباشرة الآن', completed: 'منتهية', مجدولة: 'مجدولة', مباشرة: 'مباشرة الآن' }} />
              </div>
              <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                <CalendarDays className="h-3.5 w-3.5 text-blue-600" />
                {safeFormatDate(nextSession.date)} · <bdi>{nextSession.start_time}</bdi>
              </p>
              <Link to={`/classroom/${nextSession.id || nextSession._id}`} className="inline-flex items-center gap-2 text-xs font-bold text-blue-600 hover:underline pt-1">
                <Video className="h-4 w-4" /> دخول القاعة المباشرة
              </Link>
            </div>
          ) : (
            <EmptyState message="لا توجد جلسات قادمة. احجز القاعة لتظهر جلساتك هنا." />
          )}
        </Panel>

        <Panel title="آخر حجوزاتي" action={<Link to="/trainer/bookings" className="text-xs font-semibold text-blue-600 hover:text-blue-800">الكل</Link>}>
          {isLoading ? (
            <Skeleton className="h-20" />
          ) : bookings.length === 0 ? (
            <EmptyState message="لا توجد حجوزات بعد." />
          ) : (
            <div className="divide-y divide-border/60">
              {bookings.slice(0, 3).map((b) => {
                const bookingId = b.id || b._id;
                return (
                  <div key={bookingId} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="text-sm font-semibold truncate text-gray-900">{b.topic}</div>
                      <div className="text-xs text-muted-foreground">
                        {safeFormatDate(b.date)} · <bdi>{b.time_slot}</bdi> · <span className="text-blue-600 font-bold">${b.amount || 0} USD</span>
                      </div>
                    </div>
                    <StatusBadge status={b.status} labels={BOOKING_STATUS} />
                  </div>
                );
              })}
            </div>
          )}
        </Panel>
      </div>

      <div className="flex flex-wrap gap-3 pt-2">
        <Link to="/trainer/book" className="rounded-xl bg-blue-700 text-white px-5 h-10 inline-flex items-center text-xs font-bold hover:bg-blue-800 transition-colors gap-2 shadow-md shadow-blue-700/15">
          احجز القاعة المباشرة (5$ للساعة) <ArrowLeft className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}