import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import PageHeader from '@/components/shared/PageHeader';
import {
  Loader2, CalendarDays, Clock, BookOpen, Hourglass, Minus, Plus, ImageUp,
  X, StickyNote, Receipt, CheckCircle2, ShieldCheck, ListChecks, ArrowLeft,
} from 'lucide-react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const HOURLY_RATE = 5;
const MIN_HOURS = 1;
const MAX_HOURS = 10;
const MAX_RECEIPT_MB = 10;
const EMPTY_FORM = { date: '', time_slot: '', topic: '', hours: 1, notes: '' };

const hoursLabel = (hours) => {
  const n = Number(hours) || 1;
  if (n === 1) return 'ساعة واحدة';
  if (n === 2) return 'ساعتان';
  return `${n} ساعات`;
};

const formatDate = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('ar-EG-u-nu-latn', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
};

function Field({ icon: Icon, label, required, hint, children }) {
  return (
    <div className="space-y-1.5">
      <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
        <Icon className="w-3.5 h-3.5 text-primary" />
        {label}
        {required && <span className="text-rose-500">*</span>}
      </label>
      {children}
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

function SummaryRow({ label, value }) {
  return (
    <div className="flex items-start justify-between gap-3 text-xs">
      <span className="text-slate-500 shrink-0">{label}</span>
      <span className="font-semibold text-slate-800 text-left break-words min-w-0">{value}</span>
    </div>
  );
}

export default function TrainerBook() {
  const qc = useQueryClient();
  const today = new Date().toISOString().slice(0, 10);
  const fileInputRef = useRef(null);

  const [form, setForm] = useState(EMPTY_FORM);
  const [paymentImage, setPaymentImage] = useState(null);
  const [preview, setPreview] = useState('');
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(null);
  const [error, setError] = useState('');

  const hours = Math.min(MAX_HOURS, Math.max(MIN_HOURS, Number(form.hours) || MIN_HOURS));
  const totalAmount = hours * HOURLY_RATE;
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const changeHours = (delta) =>
    setForm((f) => ({ ...f, hours: Math.min(MAX_HOURS, Math.max(MIN_HOURS, (Number(f.hours) || 1) + delta)) }));

  // Preview of the chosen receipt image
  useEffect(() => {
    if (!paymentImage) {
      setPreview('');
      return undefined;
    }
    const url = URL.createObjectURL(paymentImage);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [paymentImage]);

  const pickReceipt = (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('الإيصال يجب أن يكون صورة (JPG أو PNG).');
      return;
    }
    if (file.size > MAX_RECEIPT_MB * 1024 * 1024) {
      setError(`حجم الصورة كبير، الحد الأقصى ${MAX_RECEIPT_MB} ميجابايت.`);
      return;
    }
    setError('');
    setPaymentImage(file);
  };

  const clearReceipt = () => {
    setPaymentImage(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.topic.trim() || !form.date || !form.time_slot.trim()) {
      setError('يرجى إدخال الموضوع والتاريخ والوقت.');
      return;
    }
    if (!paymentImage) {
      setError('يرجى رفع صورة إيصال الدفع.');
      return;
    }
    setSaving(true);

    try {
      const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
      const token = userInfo.token || localStorage.getItem('token') || '';

      const formData = new FormData();
      formData.append('topic', form.topic.trim());
      formData.append('date', form.date);
      formData.append('time_slot', form.time_slot.trim());
      formData.append('hours', String(hours));
      formData.append('notes', form.notes);
      formData.append('payment_image', paymentImage);

      const res = await fetch(`${API_URL}/bookings`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || 'تعذر إرسال الحجز، حاول مرة أخرى.');
      }

      qc.invalidateQueries({ queryKey: ['trainerBookings'] });
      setDone({ topic: form.topic.trim(), date: form.date, time_slot: form.time_slot.trim(), hours, amount: totalAmount });
      setForm(EMPTY_FORM);
      clearReceipt();
    } catch (err) {
      setError(err.message || 'تعذر إرسال الحجز، حاول مرة أخرى.');
    } finally {
      setSaving(false);
    }
  };

  if (done) {
    return (
      <div className="max-w-xl mx-auto text-right" dir="rtl">
        <div className="rounded-3xl border border-border/70 bg-card shadow-sm p-8 text-center space-y-5">
          <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-9 h-9" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-xl font-extrabold text-slate-900">تم إرسال طلب الحجز بنجاح</h2>
            <p className="text-sm text-muted-foreground">
              ستراجع الإدارة طلبك وإيصال الدفع، وسيصلك إشعار عند التأكيد مع رمز دخول القاعة.
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50 border border-slate-100 p-4 space-y-2.5 text-right">
            <SummaryRow label="الموضوع" value={done.topic} />
            <SummaryRow label="التاريخ" value={formatDate(done.date)} />
            <SummaryRow label="الوقت" value={<bdi>{done.time_slot}</bdi>} />
            <SummaryRow label="المدة" value={hoursLabel(done.hours)} />
            <SummaryRow label="المبلغ" value={<bdi className="text-primary font-extrabold">${done.amount} USD</bdi>} />
          </div>
          <div className="flex flex-col sm:flex-row gap-2 justify-center">
            <Button asChild className="rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-bold">
              <Link to="/trainer/bookings">
                عرض حجوزاتي
                <ArrowLeft className="w-4 h-4" />
              </Link>
            </Button>
            <Button variant="outline" onClick={() => setDone(null)} className="rounded-xl font-bold">
              حجز موعد آخر
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 text-right" dir="rtl">
      <PageHeader
        title="حجز القاعة المباشرة"
        subtitle="اختر موعدك، ارفع إيصال الدفع، وسنؤكد حجزك بعد مراجعة الإدارة."
        actions={
          <Button asChild variant="outline" className="rounded-xl font-bold">
            <Link to="/trainer/bookings">
              <ListChecks className="w-4 h-4" />
              حجوزاتي
            </Link>
          </Button>
        }
      />

      <form onSubmit={submit} className="grid lg:grid-cols-[1fr_340px] gap-6 items-start">
        <div className="space-y-6">
          <section className="rounded-3xl border border-border/70 bg-card shadow-sm p-5 sm:p-6 space-y-5">
            <div className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-full bg-primary text-primary-foreground text-sm font-extrabold flex items-center justify-center">1</span>
              <div>
                <h2 className="font-extrabold text-slate-900">تفاصيل الجلسة</h2>
                <p className="text-[11px] text-muted-foreground">الموضوع والموعد وعدد الساعات</p>
              </div>
            </div>

            <Field icon={BookOpen} label="موضوع الجلسة" required>
              <Input required value={form.topic} onChange={set('topic')} placeholder="مثال: ورشة مهارات التواصل" className="h-11 rounded-xl" />
            </Field>

            <div className="grid sm:grid-cols-2 gap-4">
              <Field icon={CalendarDays} label="التاريخ" required>
                <Input required type="date" min={today} value={form.date} onChange={set('date')} className="h-11 rounded-xl" />
              </Field>
              <Field icon={Clock} label="الوقت" required hint="اكتب وقت البداية والنهاية">
                <Input
                  required
                  dir="ltr"
                  value={form.time_slot}
                  onChange={set('time_slot')}
                  placeholder="10:00 AM - 12:00 PM"
                  className="h-11 rounded-xl text-right"
                />
              </Field>
            </div>

            <Field icon={Hourglass} label="عدد الساعات" required hint={`من ${MIN_HOURS} إلى ${MAX_HOURS} ساعات`}>
              <div className="flex items-center gap-3">
                <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white overflow-hidden">
                  <button
                    type="button"
                    onClick={() => changeHours(1)}
                    disabled={hours >= MAX_HOURS}
                    className="w-11 h-11 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition"
                    aria-label="زيادة"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                  <input
                    type="number"
                    min={MIN_HOURS}
                    max={MAX_HOURS}
                    value={form.hours}
                    onChange={set('hours')}
                    onBlur={() => setForm((f) => ({ ...f, hours }))}
                    className="w-14 h-11 text-center font-extrabold text-slate-900 border-x border-slate-200 outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  />
                  <button
                    type="button"
                    onClick={() => changeHours(-1)}
                    disabled={hours <= MIN_HOURS}
                    className="w-11 h-11 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition"
                    aria-label="إنقاص"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                </div>
                <span className="text-sm font-semibold text-slate-600">{hoursLabel(hours)}</span>
              </div>
            </Field>

            <Field icon={StickyNote} label="ملاحظات إضافية">
              <Textarea rows={3} value={form.notes} onChange={set('notes')} placeholder="أي ملاحظات تود إضافتها للإدارة..." className="rounded-xl" />
            </Field>
          </section>

          <section className="rounded-3xl border border-border/70 bg-card shadow-sm p-5 sm:p-6 space-y-5">
            <div className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-full bg-primary text-primary-foreground text-sm font-extrabold flex items-center justify-center">2</span>
              <div>
                <h2 className="font-extrabold text-slate-900">إيصال الدفع</h2>
                <p className="text-[11px] text-muted-foreground">
                  حوّل مبلغ <bdi className="font-bold text-primary">${totalAmount} USD</bdi> ثم ارفع صورة الإيصال
                </p>
              </div>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => pickReceipt(e.target.files?.[0])}
            />

            {preview ? (
              <div className="flex items-center gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3">
                <img src={preview} alt="إيصال الدفع" className="w-20 h-20 rounded-xl object-cover border border-emerald-100 bg-white" />
                <div className="flex-1 min-w-0 space-y-1">
                  <p className="text-xs font-bold text-emerald-800 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    تم اختيار الإيصال
                  </p>
                  <p className="text-[11px] text-slate-600 truncate" dir="ltr">{paymentImage?.name}</p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-[11px] font-bold text-primary hover:underline"
                  >
                    تغيير الصورة
                  </button>
                </div>
                <button
                  type="button"
                  onClick={clearReceipt}
                  className="w-8 h-8 rounded-full hover:bg-white text-slate-400 hover:text-rose-600 flex items-center justify-center transition"
                  aria-label="إزالة الإيصال"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  pickReceipt(e.dataTransfer.files?.[0]);
                }}
                className={`w-full rounded-2xl border-2 border-dashed p-8 flex flex-col items-center gap-2 transition ${
                  dragging ? 'border-primary bg-primary/10' : 'border-slate-300 bg-slate-50/60 hover:border-primary/50 hover:bg-primary/5'
                }`}
              >
                <span className="w-12 h-12 rounded-2xl bg-white border border-slate-200 text-primary flex items-center justify-center shadow-sm">
                  <ImageUp className="w-6 h-6" />
                </span>
                <span className="text-sm font-bold text-slate-800">اضغط لرفع صورة الإيصال أو اسحبها هنا</span>
                <span className="text-[11px] text-muted-foreground">JPG أو PNG — حتى {MAX_RECEIPT_MB} ميجابايت</span>
              </button>
            )}
          </section>
        </div>

        <aside className="lg:sticky lg:top-6 space-y-4">
          <div className="rounded-3xl border border-border/70 bg-card shadow-sm overflow-hidden">
            <div className="bg-primary text-primary-foreground p-5 space-y-1">
              <p className="text-xs text-primary-foreground/75 flex items-center gap-1.5">
                <Receipt className="w-3.5 h-3.5" />
                إجمالي رسوم الحجز
              </p>
              <p className="text-3xl font-extrabold"><bdi>${totalAmount} USD</bdi></p>
              <p className="text-[11px] text-primary-foreground/75">
                <bdi>{HOURLY_RATE}$</bdi> × {hoursLabel(hours)}
              </p>
            </div>
            <div className="p-5 space-y-2.5">
              <SummaryRow label="الموضوع" value={form.topic.trim() || '—'} />
              <SummaryRow label="التاريخ" value={formatDate(form.date)} />
              <SummaryRow label="الوقت" value={form.time_slot.trim() ? <bdi>{form.time_slot}</bdi> : '—'} />
              <SummaryRow label="الإيصال" value={paymentImage ? 'تم الرفع ✓' : 'لم يُرفع بعد'} />
            </div>
            <div className="px-5 pb-5 space-y-3">
              {error && (
                <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 font-medium">{error}</p>
              )}
              <Button
                type="submit"
                disabled={saving}
                className="w-full h-11 rounded-xl font-bold bg-primary hover:bg-primary/90 text-primary-foreground"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    جارٍ الإرسال ورفع الإيصال…
                  </>
                ) : (
                  'إرسال طلب الحجز'
                )}
              </Button>
            </div>
          </div>

          <div className="rounded-2xl border border-primary/15 bg-primary/5 p-4 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-primary shrink-0 mt-0.5" />
            <p className="text-[11px] leading-relaxed text-slate-600">
              بعد الإرسال يمكنك تعديل الطلب أو إلغاؤه من صفحة <span className="font-bold">حجوزاتي</span> ما دام بانتظار المراجعة.
            </p>
          </div>
        </aside>
      </form>
    </div>
  );
}
