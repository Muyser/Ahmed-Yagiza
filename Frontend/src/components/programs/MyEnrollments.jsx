import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Bookmark, Ban, RotateCcw } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import useRole from '@/hooks/useRole';
import PageHeader from '@/components/shared/PageHeader';
import Panel from '@/components/shared/Panel';
import Skeleton from '@/components/shared/Skeleton';
import EmptyState from '@/components/shared/EmptyState';
import StatusBadge from '@/components/shared/StatusBadge';
import { fmtDateTime, ENROLLMENT_STATUS } from '@/lib/format';

export default function MyEnrollments() {
  const { user } = useRole();
  const qc = useQueryClient();
  const [busyId, setBusyId] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['myEnrollments', user?.id],
    queryFn: () => base44.entities.Enrollment.filter({ user_id: user.id }, { sort: '-created_date', limit: 100 }),
    enabled: !!user?.id,
  });
  const items = data?.items ?? [];

  const cancel = async (e) => {
    if (!window.confirm(`إلغاء تسجيلك في "${e.program_title}"؟`)) return;
    setBusyId(e.id);
    try {
      await base44.functions.invoke('memberActions', { action: 'cancel_enrollment', enrollment_id: e.id });
      qc.invalidateQueries({ queryKey: ['myEnrollments'] });
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader title="برامجي" subtitle="برامجك التي سجّلت فيها وحالة تسجيلك في كل برنامج." />
      <Panel title={`التسجيلات: ${items.length}`}>
        {isLoading ? (
          <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-20" />)}</div>
        ) : isError ? (
          <div className="text-center py-8 space-y-3">
            <p className="text-sm text-destructive">تعذر تحميل تسجيلاتك.</p>
            <Button variant="outline" className="rounded-xl" onClick={() => refetch()}>
              <RotateCcw className="h-4 w-4" /> إعادة المحاولة
            </Button>
          </div>
        ) : items.length === 0 ? (
          <EmptyState icon={Bookmark} message="لم تسجّل في أي برنامج بعد. تصفح البرامج المتاحة وسجّل الآن." />
        ) : (
          <div className="space-y-4">
            {items.map((e) => (
              <div key={e.id} className="rounded-2xl border border-border/70 p-4 flex items-start justify-between gap-4 flex-wrap">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Link to={`/browse/${e.program_id}`} className="font-semibold text-sm hover:text-brand transition-colors">
                      {e.program_title}
                    </Link>
                    <StatusBadge status={e.status} labels={ENROLLMENT_STATUS} />
                  </div>
                  {e.trainer_name && <p className="text-xs text-muted-foreground">المدرب: {e.trainer_name}</p>}
                  <p className="text-[11px] text-muted-foreground/70">تاريخ الطلب: {fmtDateTime(e.created_date)}</p>
                </div>
                {['pending', 'confirmed'].includes(e.status) && (
                  <Button size="sm" variant="outline" className="rounded-lg h-8" disabled={busyId === e.id} onClick={() => cancel(e)}>
                    <Ban className="h-3.5 w-3.5" /> إلغاء
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </Panel>
      {items.length === 0 && (
        <div className="text-center">
          <Button asChild className="rounded-xl font-semibold">
            <Link to="/browse">تصفح البرامج المتاحة</Link>
          </Button>
        </div>
      )}
    </div>
  );
}