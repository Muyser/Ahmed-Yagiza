import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, XCircle, Inbox, RotateCcw } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import PageHeader from '@/components/shared/PageHeader';
import Panel from '@/components/shared/Panel';
import Skeleton from '@/components/shared/Skeleton';
import EmptyState from '@/components/shared/EmptyState';
import StatusBadge from '@/components/shared/StatusBadge';
import { fmtDateTime, ENROLLMENT_STATUS } from '@/lib/format';

const CHIPS = [
  { key: 'all', label: 'الكل' },
  { key: 'pending', label: 'بانتظار التأكيد' },
  { key: 'confirmed', label: 'مؤكدة' },
  { key: 'rejected', label: 'مرفوضة' },
  { key: 'cancelled', label: 'ملغاة' },
];

export default function EnrollmentsPanel() {
  const qc = useQueryClient();
  const [status, setStatus] = useState('all');
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['enrollments', status],
    queryFn: () => base44.entities.Enrollment.filter(status === 'all' ? {} : { status }, { sort: '-created_date', limit: 200 }),
  });
  const items = data?.items ?? [];

  const refresh = () => qc.invalidateQueries({ queryKey: ['enrollments'] });

  const decide = async (e, next, title, body) => {
    setBusyId(e.id);
    setError('');
    try {
      await base44.entities.Enrollment.update(e.id, { status: next });
      await base44.entities.Notification.create({
        user_id: e.user_id,
        user_name: e.user_name,
        title,
        body,
        type: 'general',
        link: '/my-programs',
      });
      refresh();
    } catch (err) {
      setError('تعذر تنفيذ العملية، حاول مجدداً.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="تسجيلات المستخدمين" subtitle="طلبات التسجيل في البرامج — أكّدها أو ارفضها مع إشعار المستخدم تلقائياً." />
      <Panel title={`التسجيلات (${items.length})`}>
        <div className="flex items-center gap-2 flex-wrap mb-5">
          {CHIPS.map((c) => (
            <button
              key={c.key}
              onClick={() => setStatus(c.key)}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                status === c.key ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground hover:text-foreground'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        {isLoading ? (
          <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-20" />)}</div>
        ) : isError ? (
          <div className="text-center py-8 space-y-3">
            <p className="text-sm text-destructive">تعذر تحميل التسجيلات.</p>
            <Button variant="outline" className="rounded-xl" onClick={() => refetch()}>
              <RotateCcw className="h-4 w-4" /> إعادة المحاولة
            </Button>
          </div>
        ) : items.length === 0 ? (
          <EmptyState icon={Inbox} message="لا توجد تسجيلات في هذه الحالة." />
        ) : (
          <div className="space-y-4">
            {items.map((e) => (
              <div key={e.id} className="rounded-2xl border border-border/70 p-4 flex items-start justify-between gap-4 flex-wrap">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm">{e.program_title}</span>
                    <StatusBadge status={e.status} labels={ENROLLMENT_STATUS} />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {e.user_name || 'مستخدم'}
                    {e.trainer_name ? ` · المدرب: ${e.trainer_name}` : ''}
                  </p>
                  <p className="text-[11px] text-muted-foreground/70">{fmtDateTime(e.created_date)}</p>
                </div>
                {e.status === 'pending' && (
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      className="rounded-lg h-8"
                      disabled={busyId === e.id}
                      onClick={() => decide(e, 'confirmed', 'تم تأكيد تسجيلك', `تم تأكيد تسجيلك في برنامج "${e.program_title}". يمكنك الآن الوصول إلى تفاصيل البرنامج من قسم برامجي.`)}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> تأكيد
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-lg h-8 text-destructive hover:text-destructive"
                      disabled={busyId === e.id}
                      onClick={() => decide(e, 'rejected', 'تم رفض التسجيل', `لم تتم الموافقة على تسجيلك في برنامج "${e.program_title}" هذه المرة.`)}
                    >
                      <XCircle className="h-3.5 w-3.5" /> رفض
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        {error && <p className="text-sm text-destructive mt-4">{error}</p>}
      </Panel>
    </div>
  );
}