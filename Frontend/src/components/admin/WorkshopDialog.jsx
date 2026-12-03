import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';

const EMPTY = { title: '', description: '', date: '', time: '', seats: 25, is_active: true };

export default function WorkshopDialog({ open, onOpenChange, workshop }) {
  const qc = useQueryClient();
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) setForm(workshop ? { ...EMPTY, ...workshop } : EMPTY);
  }, [open, workshop]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async () => {
    setError('');
    if (!form.title.trim() || !form.date) {
      setError('العنوان والتاريخ مطلوبان.');
      return;
    }
    setSaving(true);
    try {
      const data = {
        title: form.title,
        description: form.description,
        date: form.date,
        time: form.time,
        seats: Number(form.seats) || 25,
        is_active: form.is_active,
      };
      if (workshop) await base44.entities.Workshop.update(workshop.id, data);
      else await base44.entities.Workshop.create(data);
      qc.invalidateQueries({ queryKey: ['workshops'] });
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
          <DialogTitle>{workshop ? 'تعديل ورشة' : 'إضافة ورشة جديدة'}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground">عنوان الورشة *</label>
            <Input value={form.title} onChange={set('title')} />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground">الوصف</label>
            <Textarea rows={3} value={form.description} onChange={set('description')} />
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">التاريخ *</label>
              <Input type="date" value={form.date?.slice(0, 10) || ''} onChange={set('date')} />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">الوقت</label>
              <Input value={form.time || ''} onChange={set('time')} placeholder="17:00" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">المقاعد</label>
              <Input type="number" value={form.seats} onChange={set('seats')} />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Switch checked={form.is_active} onCheckedChange={(v) => setForm((f) => ({ ...f, is_active: v }))} />
            <span className="text-xs font-semibold text-muted-foreground">منشورة في الموقع</span>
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