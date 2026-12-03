import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import ImageUpload from './ImageUpload';

const EMPTY = {
  title: '',
  type: 'course',
  description: '',
  price: '',
  duration: '',
  audience: '',
  date: '',
  time: '',
  attendance: 'in_person',
  meeting_url: '',
  image_url: '',
  sort_order: 0,
  is_active: true,
};

export default function ProgramDialog({ open, onOpenChange, program }) {
  const qc = useQueryClient();
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setForm(program ? { ...EMPTY, ...program } : EMPTY);
      setError('');
    }
  }, [open, program]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async () => {
    setError('');
    if (!form.title.trim() || !form.description.trim()) {
      setError('العنوان والوصف مطلوبان.');
      return;
    }
    setSaving(true);
    try {
      const data = {
        title: form.title.trim(),
        type: form.type,
        description: form.description.trim(),
        price: Number(form.price) || 0,
        duration: form.duration,
        audience: form.audience,
        date: form.date || '',
        time: form.time,
        attendance: form.attendance,
        meeting_url: form.meeting_url,
        image_url: form.image_url,
        sort_order: Number(form.sort_order) || 0,
        is_active: form.is_active,
      };
      if (program) {
        await base44.entities.Program.update(program.id, data);
      } else {
        // برامج الإدارة تُنشأ منشورة مباشرة
        await base44.entities.Program.create({ ...data, status: 'published' });
      }
      qc.invalidateQueries({ queryKey: ['programs'] });
      onOpenChange(false);
    } catch (err) {
      setError('تعذر الحفظ، حاول مرة أخرى.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{program ? 'تعديل برنامج' : 'إضافة برنامج جديد'}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>عنوان البرنامج *</Label>
            <Input value={form.title} onChange={set('title')} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>النوع</Label>
              <Select value={form.type} onValueChange={(v) => setForm((f) => ({ ...f, type: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="course">دورة تدريبية</SelectItem>
                  <SelectItem value="workshop">ورشة عمل</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>السعر (RWF)</Label>
              <Input type="number" min="0" value={form.price || ''} onChange={set('price')} placeholder="اتركه فارغاً للمجاني" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>الوصف *</Label>
            <Textarea rows={3} value={form.description} onChange={set('description')} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>المدة</Label>
              <Input value={form.duration || ''} onChange={set('duration')} placeholder="مثال: 6 أسابيع" />
            </div>
            <div className="space-y-1.5">
              <Label>الفئة المستهدفة</Label>
              <Input value={form.audience || ''} onChange={set('audience')} placeholder="مثال: القيادات التنفيذية" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>تاريخ البدء</Label>
              <Input type="date" value={form.date || ''} onChange={set('date')} />
            </div>
            <div className="space-y-1.5">
              <Label>الوقت</Label>
              <Input value={form.time || ''} onChange={set('time')} placeholder="مثال: 17:00" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>طريقة الحضور</Label>
            <Select value={form.attendance} onValueChange={(v) => setForm((f) => ({ ...f, attendance: v }))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="in_person">حضوري</SelectItem>
                <SelectItem value="online">عن بُعد (مباشر)</SelectItem>
                <SelectItem value="hybrid">مختلط</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {['online', 'hybrid'].includes(form.attendance) && (
            <div className="space-y-1.5">
              <Label>رابط القاعة المباشرة</Label>
              <Input value={form.meeting_url || ''} onChange={set('meeting_url')} placeholder="https://…" dir="ltr" />
            </div>
          )}
          <div className="grid grid-cols-2 gap-4 items-end">
            <div className="space-y-1.5">
              <Label>ترتيب العرض</Label>
              <Input type="number" value={form.sort_order} onChange={set('sort_order')} />
            </div>
            <div className="flex items-center gap-2 pb-2">
              <Switch checked={form.is_active} onCheckedChange={(v) => setForm((f) => ({ ...f, is_active: v }))} />
              <span className="text-xs font-semibold text-muted-foreground">ظاهر في الموقع</span>
            </div>
          </div>
          <ImageUpload value={form.image_url} onChange={(url) => setForm((f) => ({ ...f, image_url: url }))} label="صورة البرنامج" />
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