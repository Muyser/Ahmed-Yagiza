import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Video } from 'lucide-react';
import useRole from '@/hooks/useRole';
import { SESSION_STATUS } from '@/lib/format';
import PageHeader from '@/components/shared/PageHeader';
import Panel from '@/components/shared/Panel';
import StatusBadge from '@/components/shared/StatusBadge';
import Skeleton from '@/components/shared/Skeleton';
import EmptyState from '@/components/shared/EmptyState';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

// دالة مساعدة آمنة لتنسيق التاريخ لمنع حدوث RangeError
const safeFormatDate = (dateStr) => {
  if (!dateStr) return 'تاريخ غير محدد';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('ar-SA', { year: 'numeric', month: 'short', day: 'numeric' });
  } catch {
    return dateStr;
  }
};

export default function TrainerSessions() {
  const { user } = useRole();

  const fetchSessions = async () => {
    const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
    const token = userInfo.token || localStorage.getItem('token') || '';
    
    const res = await fetch(`${API_URL}/live-sessions`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('فشل في جلب الجلسات المباشرة');
    return res.json();
  };

  const { data: sessions = [], isLoading } = useQuery({
    queryKey: ['trainerSessions', user?.id || user?._id],
    queryFn: fetchSessions,
    enabled: !!(user?.id || user?._id),
  });

  const sorted = [...sessions].sort((a, b) => `${b.date || ''}${b.start_time || ''}`.localeCompare(`${a.date || ''}${a.start_time || ''}`));

  return (
    <div className="space-y-8">
      <PageHeader title="جلساتي المباشرة" subtitle="جلساتك المجدولة في القاعة المباشرة، يمكنك دخول القاعة في موعد الجلسة." />
      <Panel title={`عدد الجلسات: ${sessions.length}`}>
        {isLoading ? (
          <div className="space-y-3">{[1, 2].map((i) => <Skeleton key={i} className="h-16" />)}</div>
        ) : sorted.length === 0 ? (
          <EmptyState message="لا توجد جلسات بعد. سيتم إنشاء جلساتك تلقائياً عند تأكيد حجوزاتك من الإدارة." />
        ) : (
          <div className="divide-y divide-border/60">
            {sorted.map((s) => {
              const sessionId = s.id || s._id;
              return (
                <div key={sessionId} className="py-4 flex items-center justify-between gap-3 flex-wrap">
                  <div className="min-w-0">
                    <div className="font-semibold text-sm">{s.title}</div>
                    <div className="text-xs text-muted-foreground mt-1">
                      {safeFormatDate(s.date)} · <bdi>{s.start_time}</bdi> · {s.duration_minutes || 60} دقيقة
                    </div>
                    {s.notes && <p className="text-xs text-muted-foreground/80 mt-1">{s.notes}</p>}
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusBadge status={s.status} labels={SESSION_STATUS} />
                    <Link to={`/classroom/${sessionId}`} className="inline-flex items-center gap-2 text-sm font-semibold text-brand hover:text-primary transition-colors">
                      <Video className="h-4 w-4" /> دخول القاعة
                    </Link>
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