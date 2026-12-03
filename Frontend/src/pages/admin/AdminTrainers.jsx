import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, X, Trash2 } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { TRAINER_STATUS } from '@/lib/format';
import { Button } from '@/components/ui/button';
import PageHeader from '@/components/shared/PageHeader';
import Panel from '@/components/shared/Panel';
import StatusBadge from '@/components/shared/StatusBadge';
import Skeleton from '@/components/shared/Skeleton';
import EmptyState from '@/components/shared/EmptyState';

export default function AdminTrainers() {
  const qc = useQueryClient();
  const { data: trainers = [], isLoading } = useQuery({
    queryKey: ['adminTrainers'],
    queryFn: () => base44.entities.Trainer.list('-created_date', 500),
  });
  const pending = trainers.filter((t) => t.status === 'pending');
  const others = trainers.filter((t) => t.status !== 'pending');

  const refresh = () => qc.invalidateQueries({ queryKey: ['adminTrainers'] });

  const setStatus = async (t, status) => {
    try {
      await base44.entities.Trainer.update(t.id, { status });
      // منح دور المدرب عند الاعتماد، وسحبه عند الرفض
      await base44.entities.User.update(t.user_id, { role: status === 'approved' ? 'trainer' : 'user' });
      if (status === 'approved') {
        await base44.entities.Notification.create({
          user_id: t.user_id,
          user_name: t.name,
          title: 'تم اعتماد حسابك كمدرب',
          body: `مرحباً ${t.name}! تم اعتماد حسابك في منصة أحمد يقظه. يمكنك الآن دخول لوحة المدرب وإدارة حجوزاتك وجلساتك.`,
          type: 'account',
          link: '/trainer',
        });
      } else if (status === 'rejected') {
        await base44.entities.Notification.create({
          user_id: t.user_id,
          user_name: t.name,
          title: 'بخصوص طلب الانضمام كمدرب',
          body: `مرحباً ${t.name}. لم يتم اعتماد طلب الانضمام هذه المرة. يمكنك التواصل مع الإدارة لمعرفة التفاصيل.`,
          type: 'account',
          link: '/',
        });
      }
      refresh();
    } catch (err) {
      refresh();
    }
  };

  const remove = async (t) => {
    if (!window.confirm(`حذف المدرب "${t.name}" نهائياً؟`)) return;
    await base44.entities.Trainer.delete(t.id);
    refresh();
  };

  const row = (t) => (
    <div key={t.id} className="py-4 flex items-start justify-between gap-3 flex-wrap">
      <div className="min-w-0">
        <div className="font-semibold text-sm">{t.name}</div>
        <div className="text-xs text-muted-foreground mt-1 truncate" dir="ltr">{t.email}{t.phone ? ` · ${t.phone}` : ''}</div>
        {t.specialty && <div className="text-xs text-muted-foreground/80 mt-1">التخصص: {t.specialty}</div>}
        {t.bio && <p className="text-xs text-muted-foreground/80 mt-1 leading-relaxed max-w-xl">{t.bio}</p>}
      </div>
      <div className="flex items-center gap-2">
        <StatusBadge status={t.status} labels={TRAINER_STATUS} />
        {t.status === 'pending' && (
          <>
            <Button size="sm" className="rounded-lg h-8" onClick={() => setStatus(t, 'approved')}>
              <Check className="h-3.5 w-3.5" /> اعتماد
            </Button>
            <Button size="sm" variant="destructive" className="rounded-lg h-8" onClick={() => setStatus(t, 'rejected')}>
              <X className="h-3.5 w-3.5" /> رفض
            </Button>
          </>
        )}
        {t.status !== 'pending' && (
          <Button size="sm" variant="outline" className="rounded-lg h-8" onClick={() => setStatus(t, t.status === 'approved' ? 'rejected' : 'approved')}>
            {t.status === 'approved' ? 'إلغاء الاعتماد' : 'إعادة الاعتماد'}
          </Button>
        )}
        <Button size="sm" variant="ghost" className="rounded-lg h-8 text-destructive hover:text-destructive" onClick={() => remove(t)}>
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );

  return (
    <div className="space-y-8">
      <PageHeader title="المدربون" subtitle="طلبات الانضمام وملفات المدربين المعتمدين." />
      {isLoading ? (
        <Panel title="جارٍ التحميل…"><div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}</div></Panel>
      ) : (
        <>
          <Panel title={`طلبات بانتظار المراجعة (${pending.length})`}>
            {pending.length === 0 ? <EmptyState message="لا توجد طلبات معلقة." /> : <div className="divide-y divide-border/60">{pending.map(row)}</div>}
          </Panel>
          <Panel title={`المدربون (${others.length})`}>
            {others.length === 0 ? <EmptyState message="لا يوجد مدربون بعد." /> : <div className="divide-y divide-border/60">{others.map(row)}</div>}
          </Panel>
        </>
      )}
    </div>
  );
}