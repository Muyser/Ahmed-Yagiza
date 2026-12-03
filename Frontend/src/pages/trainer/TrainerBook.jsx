import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import PageHeader from '@/components/shared/PageHeader';
import Panel from '@/components/shared/Panel';
import { Loader2 } from 'lucide-react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export default function TrainerBook() {
  const qc = useQueryClient();
  const today = new Date().toISOString().slice(0, 10);
  
  const [form, setForm] = useState({
    date: '',
    time_slot: '',
    topic: '',
    hours: 1,
    notes: '',
  });
  const [paymentImage, setPaymentImage] = useState(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  // سعر الساعة الثابت 5 دولار
  const hourlyRate = 5;
  const totalAmount = Number(form.hours || 1) * hourlyRate;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);

    try {
      const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
      const token = userInfo.token || localStorage.getItem('token') || '';

      const formData = new FormData();
      formData.append('topic', form.topic);
      formData.append('date', form.date);
      formData.append('time_slot', form.time_slot);
      formData.append('hours', form.hours);
      formData.append('notes', form.notes);
      
      if (paymentImage) {
        formData.append('payment_image', paymentImage);
      }

      const res = await fetch(`${API_URL}/bookings`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'تعذر إرسال الحجز، حاول مرة أخرى.');
      }

      qc.invalidateQueries({ queryKey: ['trainerBookings'] });
      setDone(true);
      setForm({ date: '', time_slot: '', topic: '', hours: 1, notes: '' });
      setPaymentImage(null);
    } catch (err) {
      setError(err.message || 'تعذر إرسال الحجز، حاول مرة أخرى.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8 max-w-2xl text-right" dir="rtl">
      <PageHeader
        title="حجز القاعة المباشرة"
        subtitle="احجز موعدك في القاعة المباشرة (5$ لكل ساعة) مع كتابة الوقت المناسب ورفع إيصال الدفع."
      />
      <Panel title="تفاصيل الحجز والدفع">
        {done && (
          <div className="p-4 mb-5 bg-blue-50 border border-blue-200 text-blue-800 rounded-2xl text-xs font-bold">
            تم إرسال طلب الحجز وإيصال الدفع بنجاح، وسيتم مراجعته من الإدارة وإشعارك بالتأكيد.
          </div>
        )}
        
        <form onSubmit={submit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">التاريخ *</label>
              <Input 
                required 
                type="date" 
                min={today} 
                value={form.date} 
                onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} 
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">الوقت (كتابة حرة) *</label>
              <Input 
                required 
                type="text"
                placeholder="مثال: 10:00 AM - 12:00 PM"
                value={form.time_slot} 
                onChange={(e) => setForm((f) => ({ ...f, time_slot: e.target.value }))} 
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">موضوع الجلسة *</label>
              <Input 
                required 
                value={form.topic} 
                onChange={(e) => setForm((f) => ({ ...f, topic: e.target.value }))} 
                placeholder="مثال: ورشة مهارات التواصل" 
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">عدد الساعات *</label>
              <Input 
                required 
                type="number" 
                min="1" 
                max="10"
                value={form.hours} 
                onChange={(e) => setForm((f) => ({ ...f, hours: Number(e.target.value) }))} 
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground">رفع صورة إيصال الدفع *</label>
            <div className="flex items-center gap-2">
              <Input 
                required 
                type="file" 
                accept="image/*"
                onChange={(e) => setPaymentImage(e.target.files[0])} 
                className="cursor-pointer file:ml-4 file:py-1 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground">ملاحظات إضافية</label>
            <Textarea 
              rows={3} 
              value={form.notes} 
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} 
              placeholder="أي ملاحظات تود إضافتها للإدارة..."
            />
          </div>

          <div className="flex items-center justify-between rounded-xl border border-border/70 px-4 py-3 bg-gray-50">
            <span className="text-xs font-semibold text-muted-foreground">إجمالي رسوم الحجز (5$ × {form.hours} ساعات)</span>
            <span className="font-display font-extrabold text-blue-600 text-base">${totalAmount} USD</span>
          </div>

          {error && <p className="text-sm text-destructive font-medium">{error}</p>}

          <Button type="submit" disabled={saving} className="rounded-xl px-6 font-semibold w-full sm:w-auto bg-blue-700 hover:bg-blue-800 text-white">
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin ml-2" />
                جارٍ الإرسال ورفع الإيصال…
              </>
            ) : (
              'إرسال طلب الحجز مع الإيصال'
            )}
          </Button>
        </form>
      </Panel>
    </div>
  );
}