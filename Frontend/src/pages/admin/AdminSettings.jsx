import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2, DollarSign, Users, FileText, Phone, Mail, MapPin, Save, Loader2, RotateCcw,
  CheckCircle2, AlertCircle, X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/+$/, '');
const LOCALE = 'ar-EG-u-nu-latn';

const getToken = () => {
  try {
    const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
    return userInfo.token || localStorage.getItem('token') || '';
  } catch {
    return localStorage.getItem('token') || '';
  }
};

// GET /settings creates the "main" settings on first use, so there is always an id to update
const fetchSettings = async () => {
  const res = await fetch(`${API_URL}/settings`);
  if (!res.ok) throw new Error('فشل في جلب الإعدادات');
  return res.json();
};

const DEFAULTS = {
  hall_name: '',
  hall_rate: 0,
  hall_capacity: 30,
  hall_notes: '',
  contact_phone: '',
  contact_email: '',
  contact_address: '',
};
const KEYS = Object.keys(DEFAULTS);

const toForm = (s = {}) =>
  KEYS.reduce((acc, k) => ({ ...acc, [k]: s[k] ?? DEFAULTS[k] }), {});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const validate = (f) => {
  const e = {};
  if (f.hall_rate !== '' && (isNaN(Number(f.hall_rate)) || Number(f.hall_rate) < 0)) e.hall_rate = 'أدخل رقماً صحيحاً (0 أو أكثر).';
  if (f.hall_capacity !== '' && (!Number.isInteger(Number(f.hall_capacity)) || Number(f.hall_capacity) < 1))
    e.hall_capacity = 'السعة يجب أن تكون رقماً صحيحاً أكبر من 0.';
  if (f.contact_email.trim() && !EMAIL_RE.test(f.contact_email.trim())) e.contact_email = 'صيغة البريد غير صحيحة.';
  if (f.contact_phone.trim() && !/^[+\d\s()-]{6,20}$/.test(f.contact_phone.trim())) e.contact_phone = 'رقم الهاتف غير صحيح.';
  return e;
};

function Field({ label, hint, error, icon: Icon, suffix, children }) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-bold text-foreground">{label}</label>
      <div className="relative">
        {Icon && <Icon className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />}
        {children}
        {suffix && (
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-muted-foreground pointer-events-none">{suffix}</span>
        )}
      </div>
      {error ? (
        <p className="text-[11px] font-bold text-rose-600">{error}</p>
      ) : hint ? (
        <p className="text-[11px] text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

const inputCls = (err, withIcon = true) =>
  `w-full h-10 ${withIcon ? 'pr-9' : 'pr-3'} pl-3 text-sm rounded-xl border bg-secondary/40 outline-none focus:ring-2 focus:ring-primary/30 focus:bg-card transition ${
    err ? 'border-rose-300' : 'border-border/60'
  }`;

function Section({ icon: Icon, title, desc, children }) {
  return (
    <section className="bg-card rounded-2xl border border-border/60 shadow-sm">
      <div className="px-4 sm:px-5 py-3.5 border-b border-border/50 flex items-center gap-3">
        <span className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
          <Icon className="w-4 h-4" />
        </span>
        <div>
          <h2 className="text-sm font-extrabold text-foreground">{title}</h2>
          {desc && <p className="text-[11px] text-muted-foreground">{desc}</p>}
        </div>
      </div>
      <div className="p-4 sm:p-5 space-y-4">{children}</div>
    </section>
  );
}

export default function AdminSettings() {
  const qc = useQueryClient();
  const { data: settings, isLoading, isError, refetch } = useQuery({ queryKey: ['settings'], queryFn: fetchSettings });

  const [form, setForm] = useState(null);
  const [touched, setTouched] = useState({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  const original = useMemo(() => toForm(settings || {}), [settings]);

  useEffect(() => {
    if (!isLoading) setForm(toForm(settings || {}));
  }, [isLoading, settings]);

  const dirty = !!form && KEYS.some((k) => String(form[k] ?? '') !== String(original[k] ?? ''));
  const errors = form ? validate(form) : {};
  const hasErrors = Object.keys(errors).length > 0;

  // Warn before closing the tab with unsaved changes
  useEffect(() => {
    if (!dirty) return undefined;
    const onBeforeUnload = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  const set = (k) => (e) => {
    setMessage(null);
    setForm((f) => ({ ...f, [k]: e.target.value }));
  };
  const touch = (k) => () => setTouched((t) => ({ ...t, [k]: true }));
  const errFor = (k) => (touched[k] ? errors[k] : '');

  const reset = () => {
    setForm(original);
    setTouched({});
    setMessage(null);
  };

  const save = async (e) => {
    e?.preventDefault();
    setTouched(KEYS.reduce((a, k) => ({ ...a, [k]: true }), {}));
    if (hasErrors || !dirty) return;

    setBusy(true);
    setMessage(null);
    try {
      const body = {
        hall_name: form.hall_name.trim(),
        hall_rate: Number(form.hall_rate) || 0,
        hall_capacity: Number(form.hall_capacity) || 0,
        hall_notes: form.hall_notes.trim(),
        contact_phone: form.contact_phone.trim(),
        contact_email: form.contact_email.trim(),
        contact_address: form.contact_address.trim(),
      };
      const settingsId = settings?._id || settings?.id;
      const res = await fetch(settingsId ? `${API_URL}/settings/${settingsId}` : `${API_URL}/settings`, {
        method: settingsId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'فشل حفظ الإعدادات');

      qc.setQueryData(['settings'], data.data || { ...settings, ...body });
      setTouched({});
      setMessage({ type: 'success', text: 'تم حفظ الإعدادات.' });
    } catch (err) {
      setMessage({ type: 'error', text: err.message || 'تعذر حفظ الإعدادات، حاول مرة أخرى.' });
    } finally {
      setBusy(false);
    }
  };

  if (isLoading || (!form && !isError)) {
    return (
      <div className="space-y-4 max-w-3xl animate-pulse" dir="rtl">
        <div className="h-8 w-40 bg-secondary rounded-lg" />
        {[0, 1, 2].map((i) => <div key={i} className="h-44 bg-card border border-border/60 rounded-2xl" />)}
      </div>
    );
  }

  if (isError) {
    return (
      <div className="max-w-3xl bg-card rounded-2xl border border-rose-200 p-8 text-center space-y-3" dir="rtl">
        <p className="text-sm font-bold text-rose-700">تعذر تحميل الإعدادات.</p>
        <Button onClick={() => refetch()} className="rounded-xl h-9 text-xs font-bold bg-primary text-primary-foreground">إعادة المحاولة</Button>
      </div>
    );
  }

  const lastUpdated = settings?.updated_date ? new Date(settings.updated_date) : null;

  return (
    <form onSubmit={save} className="space-y-5 max-w-3xl text-right" dir="rtl" noValidate>
      <div>
        <h1 className="text-xl sm:text-2xl font-extrabold text-foreground">الإعدادات</h1>
        <p className="text-xs sm:text-sm text-muted-foreground mt-1">
          بيانات القاعة المباشرة ومعلومات التواصل الخاصة بالمنصة.
          {lastUpdated && !isNaN(lastUpdated.getTime()) && (
            <> آخر تحديث: {lastUpdated.toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' })}.</>
          )}
        </p>
      </div>

      {message && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-bold flex items-start justify-between gap-3 ${
            message.type === 'error' ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'
          }`}
        >
          <span className="flex items-start gap-2">
            {message.type === 'error' ? <AlertCircle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
            {message.text}
          </span>
          <button type="button" onClick={() => setMessage(null)} aria-label="إغلاق" className="shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <Section icon={Building2} title="القاعة المباشرة" desc="الاسم والسعر والسعة.">
        <Field label="اسم القاعة" icon={Building2}>
          <input value={form.hall_name} onChange={set('hall_name')} placeholder="مثال: قاعة شكور الرئيسية" className={inputCls()} />
        </Field>
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          <Field label="سعر الساعة" icon={DollarSign} suffix="USD" error={errFor('hall_rate')}>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="0.5"
              dir="ltr"
              value={form.hall_rate}
              onChange={set('hall_rate')}
              onBlur={touch('hall_rate')}
              className={`${inputCls(errFor('hall_rate'))} text-right`}
            />
          </Field>
          <Field label="السعة" icon={Users} suffix="مقعد" error={errFor('hall_capacity')}>
            <input
              type="number"
              inputMode="numeric"
              min="1"
              step="1"
              dir="ltr"
              value={form.hall_capacity}
              onChange={set('hall_capacity')}
              onBlur={touch('hall_capacity')}
              className={`${inputCls(errFor('hall_capacity'))} text-right`}
            />
          </Field>
        </div>
      </Section>

      <Section icon={FileText} title="تعليمات الحجز" desc="الشروط والتعليمات الخاصة بحجز القاعة.">
        <div className="space-y-1.5">
          <textarea
            rows={5}
            maxLength={1500}
            value={form.hall_notes}
            onChange={set('hall_notes')}
            placeholder={'مثال:\n• يجب رفع إيصال الدفع مع الطلب.\n• الإلغاء قبل 24 ساعة على الأقل.'}
            className="w-full p-3 text-sm rounded-xl border border-border/60 bg-secondary/40 outline-none focus:ring-2 focus:ring-primary/30 focus:bg-card text-right leading-relaxed"
          />
          <p className="text-[10px] text-muted-foreground text-left">{form.hall_notes.length}/1500</p>
        </div>
      </Section>

      <Section icon={Phone} title="بيانات التواصل" desc="الهاتف والبريد والعنوان.">
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="الهاتف" icon={Phone} error={errFor('contact_phone')}>
            <input
              type="tel"
              dir="ltr"
              value={form.contact_phone}
              onChange={set('contact_phone')}
              onBlur={touch('contact_phone')}
              placeholder="+250 7xx xxx xxx"
              className={`${inputCls(errFor('contact_phone'))} text-right`}
            />
          </Field>
          <Field label="البريد الإلكتروني" icon={Mail} error={errFor('contact_email')}>
            <input
              type="email"
              dir="ltr"
              value={form.contact_email}
              onChange={set('contact_email')}
              onBlur={touch('contact_email')}
              placeholder="info@example.com"
              className={`${inputCls(errFor('contact_email'))} text-right`}
            />
          </Field>
        </div>
        <Field label="العنوان" icon={MapPin}>
          <input value={form.contact_address} onChange={set('contact_address')} placeholder="مثال: كيغالي، رواندا" className={inputCls()} />
        </Field>
      </Section>

      {/* Save bar: sticks to the bottom only while there are unsaved changes */}
      <div
        className={`sticky bottom-3 z-10 rounded-2xl border shadow-lg px-4 py-3 flex items-center justify-between gap-3 transition ${
          dirty ? 'bg-card border-primary/30' : 'bg-card/80 border-border/60'
        }`}
      >
        <span className={`text-xs font-bold flex items-center gap-1.5 ${dirty ? 'text-amber-700' : 'text-muted-foreground'}`}>
          {dirty ? (
            <>
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              تغييرات غير محفوظة
            </>
          ) : (
            <>
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              كل التغييرات محفوظة
            </>
          )}
        </span>
        <div className="flex items-center gap-2">
          {dirty && (
            <Button type="button" variant="ghost" onClick={reset} disabled={busy} className="h-9 px-3 rounded-xl text-xs font-bold gap-1.5">
              <RotateCcw className="w-3.5 h-3.5" />
              تراجع
            </Button>
          )}
          <Button type="submit" disabled={!dirty || busy} className="h-9 px-5 rounded-xl text-xs font-bold bg-primary text-primary-foreground gap-1.5">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            حفظ
          </Button>
        </div>
      </div>
    </form>
  );
}
