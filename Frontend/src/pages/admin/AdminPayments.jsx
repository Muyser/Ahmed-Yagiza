import { useQuery } from '@tanstack/react-query';
import { PAYMENT_STATUS } from '@/lib/format';
import PageHeader from '@/components/shared/PageHeader';
import Panel from '@/components/shared/Panel';
import Skeleton from '@/components/shared/Skeleton';
import EmptyState from '@/components/shared/EmptyState';
import PaymentRow from '@/components/admin/PaymentRow';

// دوال جلب البيانات من الـ API
const fetchPayments = async () => {
  const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
  const token = userInfo.token || localStorage.getItem('token');
  const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

  const res = await fetch(`${baseUrl}/payments`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('فشل في جلب المدفوعات');
  return res.json();
};

const fetchBookings = async () => {
  const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
  const token = userInfo.token || localStorage.getItem('token');
  const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

  const res = await fetch(`${baseUrl}/bookings`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return [];
  return res.json();
};

export default function AdminPayments() {
  const { data: payments = [], isLoading: loadingPayments } = useQuery({
    queryKey: ['adminPayments'],
    queryFn: fetchPayments,
  });
  
  const { data: bookings = [], isLoading: loadingBookings } = useQuery({
    queryKey: ['adminBookings'],
    queryFn: fetchBookings,
  });

  const isLoading = loadingPayments || loadingBookings;

  const pending = payments.filter((p) => p.status === 'قيد الانتظار' || p.status === 'pending');
  const reviewed = payments.filter((p) => p.status !== 'قيد الانتظار' && p.status !== 'pending');

  const list = (items) => (
    <div className="divide-y divide-border/60">
      {items.map((p) => {
        const paymentId = p._id || p.id;
        const bookingId = p.booking_id?._id || p.booking_id;
        return (
          <PaymentRow 
            key={paymentId} 
            payment={p} 
            booking={bookings.find((b) => (b._id || b.id) === bookingId)} 
          />
        );
      })}
    </div>
  );

  return (
    <div className="space-y-8">
      <PageHeader title="المدفوعات وإثباتات الدفع" subtitle="مراجعة إثباتات دفع المدربين والتحقق منها، مع إشعار المدرب بالقرار." />
      {isLoading ? (
        <Panel title="جارٍ التحميل…"><div className="space-y-3">{[1, 2].map((i) => <Skeleton key={i} className="h-16" />)}</div></Panel>
      ) : (
        <>
          <Panel title={`بانتظار التحقق (${pending.length})`}>
            {pending.length === 0 ? (
              <EmptyState message="لا توجد مدفوعات بانتظار التحقق." />
            ) : (
              list(pending)
            )}
          </Panel>
          <Panel title={`سجل المدفوعات (${reviewed.length})`}>
            {reviewed.length === 0 ? (
              <EmptyState message="لا توجد مدفوعات معالجة بعد." />
            ) : (
              list(reviewed)
            )}
          </Panel>
          <p className="text-xs text-muted-foreground">
            الحالات: {PAYMENT_STATUS.pending} / {PAYMENT_STATUS.verified} / {PAYMENT_STATUS.rejected}
          </p>
        </>
      )}
    </div>
  );
}