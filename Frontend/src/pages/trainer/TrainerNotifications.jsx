import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Trash2, ExternalLink } from 'lucide-react';
import useRole from '@/hooks/useRole';
import PageHeader from '@/components/shared/PageHeader';
import Panel from '@/components/shared/Panel';
import Skeleton from '@/components/shared/Skeleton';
import EmptyState from '@/components/shared/EmptyState';
import { useNavigate } from 'react-router-dom';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

// دالة مساعدة آمنة لتنسيق التاريخ والوقت
const safeFormatDateTime = (dateStr) => {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleString('ar-SA', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch {
    return dateStr;
  }
};

const TYPE_LABELS = {
  حجز: 'حجز',
  دفع: 'دفع',
  جلسة: 'جلسة',
  حساب: 'حساب',
  عام: 'عام',
  booking: 'حجز',
  payment: 'دفع',
  session: 'جلسة',
};

export default function TrainerNotifications() {
  const { user } = useRole();
  const qc = useQueryClient();
  const navigate = useNavigate();

  const fetchNotifications = async () => {
    const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
    const token = userInfo.token || localStorage.getItem('token') || '';
    const res = await fetch(`${API_URL}/notifications`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('فشل في جلب الإشعارات');
    return res.json();
  };

  const { data: notifications = [], isLoading } = useQuery({
    queryKey: ['trainerNotifications', user?.id || user?._id],
    queryFn: fetchNotifications,
    enabled: !!(user?.id || user?._id),
  });

  // حذف إشعار محدد
  const deleteNotification = async (id) => {
    try {
      const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
      const token = userInfo.token || localStorage.getItem('token') || '';
      await fetch(`${API_URL}/notifications/${id}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      qc.invalidateQueries({ queryKey: ['trainerNotifications'] });
    } catch (err) {
      console.error('فشل حذف الإشعار', err);
    }
  };

  return (
    <div className="space-y-8 text-right" dir="rtl">
      <PageHeader
        title="إشعاراتي"
        subtitle="تنبيهات المنصة بشأن حجوزاتك وحالة القاعة المباشرة."
      />
      <Panel title={`الإشعارات (${notifications.length})`}>
        {isLoading ? (
          <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-16" />)}</div>
        ) : notifications.length === 0 ? (
          <EmptyState message="لا توجد إشعارات حتى الآن." />
        ) : (
          <div className="divide-y divide-border/60">
            {notifications.map((n) => {
              const notificationId = n.id || n._id;
              return (
                <div key={notificationId} className="py-4 flex items-start justify-between gap-3 bg-white hover:bg-gray-50/50 transition-colors p-3 rounded-2xl">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm text-gray-900">{n.title}</span>
                      <span className="rounded-full bg-blue-50 text-blue-700 px-2.5 py-0.5 text-[10px] font-bold border border-blue-100">
                        {TYPE_LABELS[n.type] || n.type || 'عام'}
                      </span>
                    </div>

                    <p className="text-xs text-gray-600 leading-relaxed">{n.body}</p>

                    <div className="flex items-center gap-3 pt-1">
                      <span className="text-[11px] text-gray-400 font-medium">
                        {safeFormatDateTime(n.created_date || n.createdAt)}
                      </span>

                      {n.link && (
                        <button
                          onClick={() => navigate(n.link)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:underline"
                        >
                          <ExternalLink className="w-3 h-3" />
                          الانتقال للصفحة
                        </button>
                      )}
                    </div>
                  </div>

                  <button
                    onClick={() => deleteNotification(notificationId)}
                    className="shrink-0 p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors"
                    title="حذف الإشعار"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </Panel>
    </div>
  );
}