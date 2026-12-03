import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fmtMoney, BOOKING_STATUS } from '@/lib/format';
import PageHeader from '@/components/shared/PageHeader';
import Panel from '@/components/shared/Panel';
import StatusBadge from '@/components/shared/StatusBadge';
import Skeleton from '@/components/shared/Skeleton';
import EmptyState from '@/components/shared/EmptyState';
import BookingActions from '@/components/admin/BookingActions';
import { ExternalLink, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

// دالة مساعدة لتنسيق التاريخ بشكل آمن لتجنب انهيار الصفحة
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

const fetchBookings = async () => {
  const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
  const token = userInfo.token || localStorage.getItem('token');
  const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

  const res = await fetch(`${baseUrl}/bookings`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('فشل في جلب الحجوزات');
  return res.json();
};

export default function AdminBookings() {
  const [selectedImage, setSelectedImage] = useState(null);

  const { data: bookings = [], isLoading } = useQuery({
    queryKey: ['adminBookings'],
    queryFn: fetchBookings,
  });

  return (
    <div className="space-y-8">
      <PageHeader 
        title="حجوزات القاعة وإيصالات الدفع" 
        subtitle="مراجعة طلبات حجز المدربين وإيصالات الدفع المرفقة ($5 للساعة): التأكيد يُغير حالة الحجز ويُشعر المدرب تلقائياً." 
      />
      
      <Panel title={`الحجوزات (${bookings.length})`}>
        {isLoading ? (
          <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-16" />)}</div>
        ) : bookings.length === 0 ? (
          <EmptyState message="لا توجد حجوزات بعد." />
        ) : (
          <div className="divide-y divide-border/60">
            {bookings.map((b) => {
              const bookingId = b._id || b.id;
              return (
                <div key={bookingId} className="py-4 flex items-start justify-between gap-3 flex-wrap">
                  <div className="min-w-0 space-y-1.5">
                    <div className="font-semibold text-sm flex items-center gap-2">
                      <span>{b.topic || 'بدون عنوان'}</span>
                      <span className="text-xs bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-md font-bold border border-emerald-200">
                        {fmtMoney(b.amount || 0)} ({b.hours || 1} ساعات)
                      </span>
                    </div>
                    
                    <div className="text-xs text-muted-foreground">
                      {b.trainer_name || 'مدرب'} · {safeFormatDate(b.date)} · <bdi>{b.time_slot || 'وقت غير محدد'}</bdi>
                    </div>

                    {b.notes && <p className="text-xs text-muted-foreground/80 max-w-xl">{b.notes}</p>}

                    {/* زر معاينة إيصال الدفع المرفوع */}
                    {b.payment_image && (
                      <div className="pt-1">
                        <button
                          onClick={() => setSelectedImage(b.payment_image)}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#009688] bg-teal-50 hover:bg-teal-100 px-3 py-1.5 rounded-lg border border-teal-200 transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          معاينة إيصال الدفع المرفق
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <StatusBadge status={b.status || 'قيد الانتظار'} labels={BOOKING_STATUS} />
                    <BookingActions booking={b} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Panel>

      {/* نافذة منبثقة (Modal) لعرض صورة الإيصال بحجم واضح */}
      {selectedImage && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl relative space-y-4 text-right">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <h3 className="font-extrabold text-[#112d27] text-sm">
                معاينة إيصال الدفع
              </h3>
              <button 
                onClick={() => setSelectedImage(null)} 
                className="text-gray-400 hover:text-gray-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex justify-center bg-gray-50 p-2 rounded-2xl border border-gray-100 max-h-[70vh] overflow-auto">
              <img 
                src={selectedImage} 
                alt="إيصال الدفع" 
                className="max-h-[60vh] object-contain rounded-xl border border-gray-200" 
              />
            </div>

            <div className="flex justify-end pt-2">
              <Button
                onClick={() => setSelectedImage(null)}
                className="bg-gray-800 hover:bg-gray-900 text-white rounded-xl text-xs font-bold px-5 h-9"
              >
                إغلاق
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}