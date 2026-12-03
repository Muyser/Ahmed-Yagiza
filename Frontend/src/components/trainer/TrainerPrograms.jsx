import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Plus, Pencil, Trash2, Send, Eye, BookOpen, RotateCcw } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Image } from '@/components/ui/image';
import useRole from '@/hooks/useRole';
import PageHeader from '@/components/shared/PageHeader';
import Panel from '@/components/shared/Panel';
import Skeleton from '@/components/shared/Skeleton';
import EmptyState from '@/components/shared/EmptyState';
import StatusBadge from '@/components/shared/StatusBadge';
import ProgramFormDialog from '@/components/trainer/ProgramFormDialog';
import { fmtMoney, PROGRAM_STATUS, PROGRAM_TYPE } from '@/lib/format';

export default function TrainerPrograms() {
  const { user } = useRole();
  const qc = useQueryClient();
  const [dialog, setDialog] = useState({ open: false, program: null });
  const [busyId, setBusyId] = useState('');
  const [actionError, setActionError] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['myPrograms', user?.id],
    queryFn: () => base44.entities.Program.filter({ trainer_id: user.id }, { sort: '-created_date', limit: 100 }),
    enabled: !!user?.id,
  });
  const items = data?.items ?? [];

  const refresh = () => qc.invalidateQueries({ queryKey: ['myPrograms'] });

  const submit = async (p) => {
    setBusyId(p.id);
    setActionError('');
    try {
      const res = await base44.functions.invoke('manageProgramStatus', { program_id: p.id, action: 'submit' });
      if (res.data?.error) {
        setActionError(res.data.error);
      } else {
        refresh();
      }
    } catch (e) {
      setActionError(e.response?.data?.error || 'تعذر إرسال البرنامج للمراجعة، حاول مجدداً.');
    } finally {
      setBusyId('');
    }
  };

  const remove = async (p) => {
    if (!window.confirm(`حذف البرنامج "${p.title}" نهائياً؟`)) return;
    setBusyId(p.id);
    setActionError('');
    try {
      await base44.entities.Program.delete(p.id);
      refresh();
    } catch (e) {
      setActionError('تعذر حذف البرنامج، حاول مجدداً.');
    } finally {
      setBusyId('');
    }
  };

  const editable = (p) => ['draft', 'rejected'].includes(p.status);

  return (
    <div className="space-y-8">
      <PageHeader
        title="برامجي"
        subtitle="أنشئ دوراتك وورشك، أرسلها لمراجعة الإدارة، وتابع حالتها حتى النشر."
        actions={
          <Button className="rounded-xl font-semibold" onClick={() => setDialog({ open: true, program: null })}>
            <Plus className="h-4 w-4" /> برنامج جديد
          </Button>
        }
      />

      <Panel title={`برامجاتي (${items.length})`}>
        {isLoading ? (
          <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div>
        ) : isError ? (
          <div className="text-center py-8 space-y-3">
            <p className="text-sm text-destructive">تعذر تحميل برامجاتك.</p>
            <Button variant="outline" className="rounded-xl" onClick={() => refetch()}>
              <RotateCcw className="h-4 w-4" /> إعادة المحاولة
            </Button>
          </div>
        ) : items.length === 0 ? (
          <EmptyState icon={BookOpen} message="لم تنشئ أي برنامج بعد. ابدأ بإنشاء أول دورة أو ورشة." />
        ) : (
          <div className="space-y-4">
            {items.map((p) => (
              <div key={p.id} className="rounded-2xl border border-border/70 p-4 flex items-start gap-4 flex-wrap">
                <div className="h-16 w-24 rounded-xl overflow-hidden border border-border/60 shrink-0">
                  {p.image_url
                    ? <Image src={p.image_url} alt={p.title} className="h-16 w-24" />
                    : <div className="h-16 w-24 bg-secondary" />}
                </div>
                <div className="flex-1 min-w-48 space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm">{p.title}</span>
                    <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                      {PROGRAM_TYPE[p.type] || 'برنامج'}
                    </span>
                    <StatusBadge status={p.status} labels={PROGRAM_STATUS} />
                  </div>
                  <p className="text-xs text-muted-foreground line-clamp-1">{p.description}</p>
                  <div className="text-[11px] text-muted-foreground/70">
                    {p.price > 0 ? fmtMoney(p.price) : 'مجاني'}
                    {p.date ? ` · ${p.date}` : ''}
                  </div>
                  {p.status === 'rejected' && p.rejection_reason && (
                    <p className="text-xs text-destructive bg-destructive/10 rounded-lg px-3 py-2">
                      سبب الرفض: {p.rejection_reason}
                    </p>
                  )}
                  {p.status === 'pending' && (
                    <p className="text-[11px] text-muted-foreground">برنامجك قيد المراجعة من إدارة المنصة.</p>
                  )}
                  {p.status === 'approved' && (
                    <p className="text-[11px] text-muted-foreground">تم اعتماد برنامجك وسيتم نشره من الإدارة قريباً.</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {p.status === 'published' && (
                    <Button size="sm" variant="outline" className="rounded-lg h-8" asChild>
                      <Link to={`/browse/${p.id}`}><Eye className="h-3.5 w-3.5" /> عرض</Link>
                    </Button>
                  )}
                  {editable(p) && (
                    <>
                      <Button size="sm" variant="outline" className="rounded-lg h-8" onClick={() => setDialog({ open: true, program: p })}>
                        <Pencil className="h-3.5 w-3.5" /> تعديل
                      </Button>
                      <Button size="sm" className="rounded-lg h-8" disabled={busyId === p.id} onClick={() => submit(p)}>
                        <Send className="h-3.5 w-3.5" /> {p.status === 'rejected' ? 'إعادة الإرسال' : 'إرسال للمراجعة'}
                      </Button>
                      <Button size="sm" variant="ghost" className="rounded-lg h-8 text-destructive hover:text-destructive" disabled={busyId === p.id} onClick={() => remove(p)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
        {actionError && <p className="text-sm text-destructive mt-4">{actionError}</p>}
      </Panel>

      <ProgramFormDialog
        open={dialog.open}
        program={dialog.program}
        onOpenChange={(open) => setDialog((d) => ({ ...d, open }))}
      />
    </div>
  );
}