import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import ImageUpload from '@/components/admin/ImageUpload';
import useRole from '@/hooks/useRole';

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
};

export default function ProgramFormDialog({ open, onOpenChange, program }) {
  const qc = useQueryClient();
  const { user, trainer } = useRole();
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

  const payload = () => ({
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
  });

  const save = async (submit) => {
    setError('');
    if (!form.title.trim() || !form.description.trim()) {
      setError('العنوان والوصف مطلوبان.');
      return;
    }
    setSaving(true);
    try {
      const res = await base44.functions.invoke('memberActions', {
        action: 'save_program',
        program_id: program?.id,
        program: payload(),
        submit,
      });
      if (res.data?.error) {
        setError(res.data.error);
        return;
      }
      qc.invalidateQueries({ queryKey: ['myPrograms'] });
      onOpenChange(false);
    } catch (err) {
      setError(err.response?.data?.error || 'تعذر حفظ البرنامج، حاول مرة أخرى.');
    } finally {
      setSaving(false);
    }
  };

  const canSubmit = !program || ['draft', 'rejected'].includes(program.status);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{program ? 'تعديل البرنامج' : 'برنامج جديد'}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>عنوان البرنامج *</Label>
            <Input value={form.title} onChange={set('title')} placeholder="مثال: مهارات التواصل الفعّال" />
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
            <Textarea rows={4} value={form.description} onChange={set('description')} placeholder="وصف البرنامج ومحاوره وأهدافه" />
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
              <p className="text-[11px] text-muted-foreground">يظهر للمسجلين المؤكدين فقط.</p>
            </div>
          )}
          <ImageUpload value={form.image_url} onChange={(url) => setForm((f) => ({ ...f, image_url: url }))} label="صورة البرنامج" />
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter className="gap-2 flex-wrap">
          <Button variant="outline" className="rounded-xl" onClick={() => onOpenChange(false)}>إلغاء</Button>
          <Button variant="secondary" className="rounded-xl" disabled={saving} onClick={() => save(false)}>
            {saving ? 'جارٍ الحفظ…' : 'حفظ كمسودة'}
          </Button>
          {canSubmit && (
            <Button className="rounded-xl" disabled={saving} onClick={() => save(true)}>
              {saving ? 'جارٍ الحفظ…' : 'حفظ وإرسال للمراجعة'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}