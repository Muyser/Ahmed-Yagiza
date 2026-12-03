import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import PageHeader from '@/components/shared/PageHeader';
import Panel from '@/components/shared/Panel';
import Skeleton from '@/components/shared/Skeleton';

const FIELDS = [
  { key: 'hall_name', label: 'اسم القاعة المباشرة', type: 'text', hint: 'يظهر للمدربين عند حجز القاعة' },
  { key: 'hall_rate', label: 'رسوم حجز القاعة للجلسة', type: 'number', hint: 'تُطبق على الحجوزات الجديدة' },
  { key: 'hall_capacity', label: 'سعة القاعة', type: 'number' },
  { key: 'contact_phone', label: 'هاتف التواصل', type: 'text' },
  { key: 'contact_email', label: 'بريد التواصل', type: 'text' },
  { key: 'contact_address', label: 'العنوان', type: 'text' },
];

// دالة جلب الإعدادات من الـ API
const fetchSettings = async () => {
  const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
  const res = await fetch(`${baseUrl}/settings`);
  if (!res.ok) throw new Error('فشل في جلب الإعدادات');
  return res.json();
};

export default function AdminSettings() {
  const qc = useQueryClient();
  
  const { data: settings, isLoading } = useQuery({
    queryKey: ['settings'],
    queryFn: fetchSettings,
  });

  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isLoading) return;
    if (settings) setForm({ ...settings });
    else setForm({ key: 'main', hall_name: '', hall_rate: 0, hall_capacity: 30, hall_notes: '', contact_phone: '', contact_email: '', contact_address: '' });
  }, [isLoading, settings]);

  if (isLoading) return <Skeleton className="h-64" />;

  const set = (k) => (e) => {
    setSaved(false);
    setForm((f) => ({ ...f, [k]: e.target.value }));
  };

  const save = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
      const token = userInfo.token || localStorage.getItem('token');
      const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

      const data = {
        ...form,
        hall_rate: Number(form.hall_rate) || 0,
        hall_capacity: Number(form.hall_capacity) || 0,
      };

      const settingsId = settings?._id || settings?.id;
      
      // إذا كانت الإعدادات موجودة نحدث عبر PUT، وإلا ننشئ عبر POST
      const url = settingsId ? `${baseUrl}/settings/${settingsId}` : `${baseUrl}/settings`;
      const method = settingsId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(data),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || 'فشل الحفظ');
      }

      qc.invalidateQueries({ queryKey: ['settings'] });
      setSaved(true);
    } catch (err) {
      setError(err.message || 'تعذر حفظ الإعدادات، حاول مرة أخرى.');
    } finally {
      setBusy(false);
    }
  };

  if (!form) return null;

  return (
    <div className="space-y-8 max-w-2xl">
      <PageHeader title="إعدادات النظام" subtitle="إعدادات القاعة المباشرة وبيانات التواصل الظاهرة في المنصة." />
      <Panel title="الإعدادات العامة">
        <form onSubmit={save} className="space-y-4">
          {FIELDS.map(({ key, label, type }) => (
            <div key={key} className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">{label}</label>
              <Input type={type} value={form[key] ?? ''} onChange={set(key)} />
            </div>
          ))}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground">تعليمات حجز القاعة</label>
            <Textarea rows={4} value={form.hall_notes || ''} onChange={set('hall_notes')} placeholder="شروط وأحكام وتعليمات تظهر للمدرب عند الحجز" />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          {saved && <p className="text-sm text-chart-2 font-semibold">تم حفظ الإعدادات بنجاح.</p>}
          <Button type="submit" disabled={busy} className="rounded-xl px-6 font-semibold">
            {busy ? 'جارٍ الحفظ…' : 'حفظ الإعدادات'}
          </Button>
        </form>
      </Panel>
    </div>
  );
}