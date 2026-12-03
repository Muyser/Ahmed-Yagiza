import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SESSION_STATUS } from '@/lib/format';

export default function SessionDialog({ open, onOpenChange, session, trainers }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setForm(
        session
          ? { ...session, status: session.status || 'scheduled' }
          : { title: '', trainer_id: '', date: '', start_time: '', duration_minutes: 120, meeting_url: '', notes: '', status: 'scheduled' }
      );
    }
  }, [open, session]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async () => {
    setError('');
    if (!form.title.trim() || !form.trainer_id || !form.date || !form.start_time) {
      setError('العنوان والمدرب والتاريخ ووقت البدء مطلوبة.');
      return;
    }
    setSaving(true);
    try {
      const trainer = trainers.find((t) => t.user_id === form.trainer_id);
      const data = {
        title: form.title,
        trainer_id: form.trainer_id,
        trainer_name: trainer?.name || '',
        date: form.date,
        start_time: form.start_time,
        duration_minutes: Number(form.duration_minutes) || 120,
        meeting_url: form.meeting_url,
        notes: form.notes,
        status: form.status,
      };
      if (session) await base44.entities.LiveSession.update(session.id, data);
      else {
        await base44.entities.LiveSession.create(data);
        await base44.entities.Notification.create({
          user_id: form.trainer_id,
          user_name: trainer?.name || '',
          title: 'تم جدولة جلسة مباشرة جديدة',
          body: `تم جدولة جلستك "${form.title}" بتاريخ ${form.date}. يمكنك دخول القاعة المباشرة من لوحتك في موعدها.`,
          type: 'session',
          link: '/trainer/sessions',
        });
      }
      qc.invalidateQueries({ queryKey: ['liveSessions'] });
      onOpenChange(false);
    } catch (err) {
      setError('تعذر الحفظ، حاول مرة أخرى.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{session ? 'تعديل جلسة' : 'جدولة جلسة مباشرة'}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground">عنوان الجلسة *</label>
            <Input value={form.title || ''} onChange={set('title')} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">المدرب *</label>
              <Select value={form.trainer_id} onValueChange={(v) => setForm((f) => ({ ...f, trainer_id: v }))}>
                <SelectTrigger><SelectValue placeholder="اختر المدرب" /></SelectTrigger>
                <SelectContent>
                  {trainers.map((t) => (
                    <SelectItem key={t.user_id} value={t.user_id}>{t.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">الحالة</label>
              <Select value={form.status} onValueChange={(v) => setForm((f) => ({ ...f, status: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(SESSION_STATUS).map(([k, label]) => (
                    <SelectItem key={k} value={k}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">التاريخ *</label>
              <Input type="date" value={form.date?.slice(0, 10) || ''} onChange={set('date')} />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">وقت البدء *</label>
              <Input value={form.start_time || ''} onChange={set('start_time')} placeholder="17:00" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">المدة (دقيقة)</label>
              <Input type="number" value={form.duration_minutes || ''} onChange={set('duration_minutes')} />
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground">رابط اجتماع خارجي (اختياري)</label>
            <Input value={form.meeting_url || ''} onChange={set('meeting_url')} placeholder="https://…" dir="ltr" />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground">ملاحظات</label>
            <Textarea rows={2} value={form.notes || ''} onChange={set('notes')} />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" className="rounded-xl" onClick={() => onOpenChange(false)}>إلغاء</Button>
          <Button className="rounded-xl" onClick={save} disabled={saving}>{saving ? 'جارٍ الحفظ…' : 'حفظ'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}