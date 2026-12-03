import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { UploadCloud } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import Panel from '@/components/shared/Panel';
import EmptyState from '@/components/shared/EmptyState';
import { fmtMoney, PAYMENT_METHOD } from '@/lib/format';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

// دالة مساعدة آمنة لتنسيق التاريخ
const safeFormatDate = (dateStr) => {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('ar-SA', { year: 'numeric', month: 'short', day: 'numeric' });
  } catch {
    return dateStr;
  }
};

export default function ProofForm({ eligible }) {
  const qc = useQueryClient();
  const [bookingId, setBookingId] = useState('');
  const [method, setMethod] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  const booking = eligible.find((b) => (b.id || b._id) === bookingId);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setDone(false);
    if (!booking || !method || !file) return;

    setBusy(true);
    try {
      const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
      const token = userInfo.token || localStorage.getItem('token') || '';

      const formData = new FormData();
      formData.append('booking_id', booking.id || booking._id);
      formData.append('amount', booking.amount || 0);
      formData.append('method', method);
      formData.append('notes', `طريقة الدفع: ${method}`);
      formData.append('receipt_image', file);

      const res = await fetch(`${API_URL}/payments`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'تعذر رفع إثبات الدفع، حاول مرة أخرى.');
      }

      qc.invalidateQueries({ queryKey: ['trainerPayments'] });
      setBookingId('');
      setMethod('');
      setFile(null);
      setDone(true);
      const fileInput = e.target.querySelector('input[type="file"]');
      if (fileInput) fileInput.value = '';
    } catch (err) {
      setError(err.message || 'تعذر رفع إثبات الدفع، حاول مرة أخرى.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title="رفع إثبات دفع جديد">
      {eligible.length === 0 ? (
        <EmptyState message="لا توجد حجوزات بحاجة إلى دفع حالياً." />
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">الحجز *</label>
              <Select value={bookingId} onValueChange={setBookingId}>
                <SelectTrigger><SelectValue placeholder="اختر الحجز" /></SelectTrigger>
                <SelectContent>
                  {eligible.map((b) => {
                    const bId = b.id || b._id;
                    const dateStr = safeFormatDate(b.date);
                    return (
                      <SelectItem key={bId} value={bId}>
                        {b.topic} {dateStr ? `— ${dateStr}` : ''} ({fmtMoney(b.amount)})
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">طريقة الدفع *</label>
              <Select value={method} onValueChange={setMethod}>
                <SelectTrigger><SelectValue placeholder="اختر الطريقة" /></SelectTrigger>
                <SelectContent>
                  {Object.entries(PAYMENT_METHOD).map(([k, label]) => (
                    <SelectItem key={k} value={k}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground">ملف إثبات الدفع (صورة أو PDF) *</label>
            <input
              required
              type="file"
              accept="image/*,application/pdf"
              onChange={(e) => setFile(e.target.files[0])}
              className="w-full rounded-xl border border-input bg-transparent px-3 py-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-secondary file:px-3 file:py-1.5 file:text-xs file:font-semibold"
            />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          {done && <p className="text-sm text-chart-2 font-semibold">تم رفع إثبات الدفع، وسيتم إشعارك بعد التحقق منه.</p>}
          <Button type="submit" disabled={busy} className="rounded-xl px-6 font-semibold">
            <UploadCloud className="h-4 w-4" />
            {busy ? 'جارٍ الرفع…' : 'رفع إثبات الدفع'}
          </Button>
        </form>
      )}
    </Panel>
  );
}