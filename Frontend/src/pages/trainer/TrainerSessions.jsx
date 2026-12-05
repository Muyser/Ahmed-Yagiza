import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Video, KeyRound } from 'lucide-react';
import useRole from '@/hooks/useRole';
import { SESSION_STATUS } from '@/lib/format';
import PageHeader from '@/components/shared/PageHeader';
import Panel from '@/components/shared/Panel';
import StatusBadge from '@/components/shared/StatusBadge';
import Skeleton from '@/components/shared/Skeleton';
import EmptyState from '@/components/shared/EmptyState';
import { Button } from '@/components/ui/button';

const RAW_API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const API_URL = RAW_API_URL.replace(/\/+$/, '');

const getAuthToken = () => {
  try {
    const rawInfo = localStorage.getItem('userInfo');
    const parsedInfo = rawInfo ? JSON.parse(rawInfo) : {};
    const rawUser = localStorage.getItem('user');
    const parsedUser = rawUser ? JSON.parse(rawUser) : {};
    return (
      parsedInfo?.token ||
      parsedInfo?.accessToken ||
      parsedUser?.token ||
      localStorage.getItem('token') ||
      localStorage.getItem('authToken') ||
      ''
    );
  } catch {
    return localStorage.getItem('token') || localStorage.getItem('authToken') || '';
  }
};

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
  const navigate = useNavigate();

  const fetchSessions = async () => {
    const token = getAuthToken();
    const res = await fetch(`${API_URL}/live-sessions`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error('فشل في جلب الجلسات المباشرة');
    const data = await res.json();
    return Array.isArray(data) ? data : data?.sessions || data?.data || [];
  };

  const { data: sessions = [], isLoading } = useQuery({
    queryKey: ['trainerSessions', user?.id || user?._id],
    queryFn: fetchSessions,
    enabled: !!(user?.id || user?._id),
  });

  const handleEnterRoom = (s) => {
    const sessionId = s._id || s.id;
    navigate(`/classroom/${sessionId}`, {
      state: {
        session: s,
        hasFullAccess: true,
        studentRoomKey: s.room_code || '',
      },
    });
  };

  const sorted = [...sessions].sort((a, b) =>
    `${b.date || ''}${b.start_time || ''}`.localeCompare(`${a.date || ''}${a.start_time || ''}`)
  );

  return (
    <div className="space-y-8">
      <PageHeader
        title="جلساتي المباشرة"
        subtitle="جلساتك المجدولة في القاعة المباشرة، يمكنك دخول القاعة في موعد الجلسة وإدارة الحضور ومشاركة الشاشة."
      />
      <Panel title={`عدد الجلسات: ${sessions.length}`}>
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2].map((i) => (
              <Skeleton key={i} className="h-16" />
            ))}
          </div>
        ) : sorted.length === 0 ? (
          <EmptyState message="لا توجد جلسات بعد. سيتم إنشاء جلساتك تلقائياً عند تأكيد حجوزاتك من الإدارة." />
        ) : (
          <div className="divide-y divide-border/60">
            {sorted.map((s) => {
              const sessionId = s._id || s.id;
              return (
                <div
                  key={sessionId}
                  className="py-4 flex items-center justify-between gap-3 flex-wrap"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="font-semibold text-sm">{s.title}</div>
                    <div className="text-xs text-muted-foreground">
                      {safeFormatDate(s.date)} · <bdi>{s.start_time}</bdi> ·{' '}
                      {s.duration_minutes || 120} دقيقة
                    </div>
                    {s.room_code && (
                      <div className="inline-flex items-center gap-1.5 text-xs text-brand font-medium">
                        <KeyRound className="h-3.5 w-3.5" />
                        <span>رمز الغرفة:</span>
                        <bdi className="font-mono font-bold">{s.room_code}</bdi>
                      </div>
                    )}
                    {s.notes && (
                      <p className="text-xs text-muted-foreground/80">{s.notes}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <StatusBadge status={s.status} labels={SESSION_STATUS} />
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleEnterRoom(s)}
                      className="rounded-xl gap-2 font-semibold cursor-pointer"
                    >
                      <Video className="h-4 w-4" />
                      <span>دخول القاعة</span>
                    </Button>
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