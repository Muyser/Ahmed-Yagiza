import { useQuery } from '@tanstack/react-query';
import useRole from '@/hooks/useRole';
import { fmtMoney, PAYMENT_STATUS, BOOKING_STATUS } from '@/lib/format';
import PageHeader from '@/components/shared/PageHeader';
import Panel from '@/components/shared/Panel';
import StatusBadge from '@/components/shared/StatusBadge';
import Skeleton from '@/components/shared/Skeleton';
import EmptyState from '@/components/shared/EmptyState';
import ProofForm from '@/components/trainer/ProofForm';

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

export default function TrainerPayments() {
  const { user } = useRole();

  const fetchPayments = async () => {
    const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
    const token = userInfo.token || localStorage.getItem('token') || '';
    const res = await fetch(`${API_URL}/payments`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('فشل في جلب المدفوعات');
    return res.json();
  };

  const fetchBookings = async () => {
    const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
    const token = userInfo.token || localStorage.getItem('token') || '';
    const res = await fetch(`${API_URL}/bookings`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('فشل في جلب الحجوزات');
    return res.json();
  };

  const { data: payments = [], isLoading } = useQuery({
    queryKey: ['trainerPayments', user?.id || user?._id],
    queryFn: fetchPayments,
    enabled: !!(user?.id || user?._id),
  });

  const { data: bookings = [] } = useQuery({
    queryKey: ['trainerBookings', user?.id || user?._id],
    queryFn: fetchBookings,
    enabled: !!(user?.id || user?._id),
  });

  const eligible = bookings.filter(
    (b) => ['pending', 'confirmed', 'قيد الانتظار', 'مؤكد'].includes(b.status) && !payments.some((p) => (p.booking_id === b.id || p.booking_id === b._id) && p.status !== 'rejected' && p.status !== 'مرفوض')
  );

  return (
    <div className="space-y-8">
      <PageHeader title="مدفوعاتي" subtitle="سجل مدفوعاتك ورفع إثباتات الدفع لحجوزات القاعة." />

      <ProofForm eligible={eligible} />

      <Panel title={`سجل المدفوعات (${payments.length})`}>
        {isLoading ? (
          <div className="space-y-3">{[1, 2].map((i) => <Skeleton key={i} className="h-16" />)}</div>
        ) : payments.length === 0 ? (
          <EmptyState message="لا توجد مدفوعات بعد." />
        ) : (
          <div className="divide-y divide-border/60">
            {payments.map((p) => {
              const paymentId = p.id || p._id;
              const booking = bookings.find((b) => (b.id || b._id) === p.booking_id);
              const bookingDateStr = safeFormatDate(booking?.date);

              return (
                <div key={paymentId} className="py-4 flex items-center justify-between gap-3 flex-wrap">
                  <div className="min-w-0">
                    <div className="font-semibold text-sm">{booking?.topic || 'حجز قاعة'}</div>
                    <div className="text-xs text-muted-foreground mt-1">
                      {fmtMoney(p.amount)} {p.notes ? `· ${p.notes}` : ''} {bookingDateStr ? `· ${bookingDateStr}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {booking && <StatusBadge status={booking.status} labels={BOOKING_STATUS} />}
                    <StatusBadge status={p.status} labels={PAYMENT_STATUS} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Panel>
    </div>
  );
}