import { useState } from 'react';
import { Link } from 'react-router-dom';
import { GraduationCap, Send } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { useQueryClient } from '@tanstack/react-query';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import Reveal from '@/components/motion/Reveal';

export default function TrainerRegister() {
  const { user, logout } = useAuth();
  const qc = useQueryClient();
  const [form, setForm] = useState({ name: '', email: user?.email || '', phone: '', specialty: '', bio: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      // يربط الطلب بالحساب الحالي ويعيد الحالة إلى «بانتظار الموافقة» دون إنشاء ملف مكرر
      await base44.functions.invoke('memberActions', { action: 'register_trainer', trainer: form });
      qc.invalidateQueries({ queryKey: ['myTrainer'] });
      setDone(true);
    } catch (err) {
      setError(err.response?.data?.error || 'تعذر إرسال الطلب، حاول مرة أخرى.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-background grid place-items-center px-4 py-12">
      <div className="w-full max-w-lg">
        <div className="flex items-center gap-2.5 mb-8 justify-center">
          <span className="h-9 w-9 rounded-xl bg-primary text-primary-foreground grid place-items-center font-display font-bold">أ</span>
          <span className="font-display font-bold text-lg">منصة أحمد يقظه للتدريب</span>
        </div>

        {done ? (
          <Reveal className="rounded-3xl border border-border/70 bg-card p-8 text-center">
            <span className="mx-auto h-14 w-14 rounded-2xl bg-accent grid place-items-center mb-5">
              <GraduationCap className="h-6 w-6 text-primary" />
            </span>
            <h1 className="font-display text-2xl font-bold">تم استلام طلبك بنجاح</h1>
            <p className="text-sm text-muted-foreground mt-3 leading-relaxed">
              شكراً {form.name}. سيقوم فريق المنصة بمراجعة طلب انضمامك كمدرب، وسيتم إشعارك فور الاعتماد.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <Link to="/" className="rounded-xl bg-primary text-primary-foreground px-5 h-10 inline-flex items-center text-sm font-semibold hover:bg-brand transition-colors">
                العودة للموقع
              </Link>
              <Button variant="outline" className="rounded-xl" onClick={() => logout()}>تسجيل الخروج</Button>
            </div>
          </Reveal>
        ) : (
          <Reveal className="rounded-3xl border border-border/70 bg-card p-6 sm:p-8">
            <h1 className="font-display text-2xl font-bold">تسجيل مدرب جديد</h1>
            <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
              أكمل بياناتك لتقديم طلب الانضمام لفريق المدربين. سيتم تفعيل حسابك بعد موافقة إدارة المنصة.
            </p>
            <form onSubmit={submit} className="mt-6 space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground">الاسم الكامل *</label>
                  <Input required value={form.name} onChange={set('name')} placeholder="اسمك الكامل" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground">البريد الإلكتروني *</label>
                  <Input required type="email" value={form.email} onChange={set('email')} />
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground">رقم الهاتف</label>
                  <Input value={form.phone} onChange={set('phone')} placeholder="+250…" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground">مجال التخصص</label>
                  <Input value={form.specialty} onChange={set('specialty')} placeholder="مثال: القيادة والتطوير المهني" />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">نبذة عنك وعن خبراتك</label>
                <Textarea rows={4} value={form.bio} onChange={set('bio')} placeholder="اكتب نبذة مختصرة عن خبرتك التدريبية…" />
              </div>
              {error && <p className="text-sm text-destructive">{error}</p>}
              <Button type="submit" disabled={saving} className="rounded-xl h-11 px-6 font-semibold w-full sm:w-auto">
                <Send className="h-4 w-4" />
                {saving ? 'جارٍ الإرسال…' : 'إرسال الطلب'}
              </Button>
            </form>
            <p className="text-xs text-muted-foreground mt-5">
              لديك حسابك في المنصة — بالتسجيل هنا ترتبط بيانات المدرب بحسابك الحالي ({user?.email}).
            </p>
          </Reveal>
        )}
      </div>
    </div>
  );
}