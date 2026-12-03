import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { format } from 'date-fns';
import { ar } from 'date-fns/locale';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import PageHeader from '@/components/shared/PageHeader';
import Panel from '@/components/shared/Panel';
import Skeleton from '@/components/shared/Skeleton';
import EmptyState from '@/components/shared/EmptyState';
import WorkshopDialog from '@/components/admin/WorkshopDialog';

export default function AdminWorkshops() {
  const qc = useQueryClient();
  const { data: workshops = [], isLoading } = useQuery({
    queryKey: ['workshops'],
    queryFn: () => base44.entities.Workshop.list('-date', 200),
  });
  const [dialog, setDialog] = useState({ open: false, workshop: null });

  const refresh = () => qc.invalidateQueries({ queryKey: ['workshops'] });

  const toggle = async (w) => {
    await base44.entities.Workshop.update(w.id, { is_active: !w.is_active });
    refresh();
  };

  const remove = async (w) => {
    if (!window.confirm(`حذف الورشة "${w.title}" نهائياً؟`)) return;
    await base44.entities.Workshop.delete(w.id);
    refresh();
  };

  const sorted = [...workshops].sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  return (
    <div className="space-y-8">
      <PageHeader
        title="الورش العملية"
        subtitle="إدارة الورش المعروضة في الموقع العام."
        actions={
          <Button className="rounded-xl font-semibold" onClick={() => setDialog({ open: true, workshop: null })}>
            <Plus className="h-4 w-4" /> إضافة ورشة
          </Button>
        }
      />

      <Panel title={`الورش (${workshops.length})`}>
        {isLoading ? (
          <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-16" />)}</div>
        ) : sorted.length === 0 ? (
          <EmptyState message="لا توجد ورش بعد. أضف أول ورشة." />
        ) : (
          <div className="divide-y divide-border/60">
            {sorted.map((w) => (
              <div key={w.id} className="py-4 flex items-start justify-between gap-3 flex-wrap">
                <div className="min-w-0">
                  <div className="font-semibold text-sm">{w.title}</div>
                  <p className="text-xs text-muted-foreground mt-1 line-clamp-2 max-w-xl leading-relaxed">{w.description}</p>
                  <div className="text-[11px] text-muted-foreground/70 mt-1.5">
                    {w.date ? format(new Date(`${w.date}T12:00:00`), 'EEEE d MMMM yyyy', { locale: ar }) : ''}
                    {w.time ? ` · ${w.time}` : ''} · {w.seats || 25} مقعداً
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2">
                    <Switch checked={!!w.is_active} onCheckedChange={() => toggle(w)} />
                    <span className="text-[11px] text-muted-foreground">{w.is_active ? 'منشورة' : 'مخفية'}</span>
                  </div>
                  <Button size="sm" variant="outline" className="rounded-lg h-8" onClick={() => setDialog({ open: true, workshop: w })}>
                    <Pencil className="h-3.5 w-3.5" /> تعديل
                  </Button>
                  <Button size="sm" variant="ghost" className="rounded-lg h-8 text-destructive hover:text-destructive" onClick={() => remove(w)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <WorkshopDialog
        open={dialog.open}
        workshop={dialog.workshop}
        onOpenChange={(open) => setDialog((d) => ({ ...d, open }))}
      />
    </div>
  );
}