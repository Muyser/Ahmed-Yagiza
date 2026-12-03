import { useState } from 'react';
import { MessageCircle, Phone, MapPin, Send, CheckCircle2, AlertCircle, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import Reveal from '@/components/motion/Reveal';
import SectionTitle from './SectionTitle';
import { base44 } from '@/api/base44Client';

const ITEMS = [
  {
    icon: MessageCircle,
    title: 'استفسارات البرامج',
    text: 'أرسل استفسارك عبر النموذج وسيتم الرد عليك عبر الواتساب بسرعة.',
  },
  {
    icon: Phone,
    title: 'متابعة شخصية',
    text: 'متابعة فردية لمسارك التدريبي قبل البرنامج وبعده.',
  },
  {
    icon: MapPin,
    title: 'عن بُعد أو حضوري',
    text: 'جلسات مباشرة عبر الإنترنت أو ورش حضورية داخل القاعة.',
  },
  {
    icon: Users,
    title: 'تدريب الفرق والجهات',
    text: 'برامج وورش مخصصة للفرق والمؤسسات وفق احتياجاتهم الفعلية.',
    meta: 'مخصص للمؤسسات',
  },
];

export default function Contact() {
  const [form, setForm] = useState({ name: '', whatsapp: '', subject: '', message: '' });
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const set = (k) => (e) => {
    if (sent) setSent(false);
    setForm((f) => ({ ...f, [k]: e.target.value }));
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setSending(true);
    try {
      await base44.entities.ContactMessage.create({
        name: form.name,
        whatsapp: form.whatsapp,
        subject: form.subject,
        message: form.message,
      });
      setSent(true);
      setForm({ name: '', whatsapp: '', subject: '', message: '' });
    } catch (err) {
      setError('تعذر إرسال الرسالة الآن، حاول مرة أخرى.');
    } finally {
      setSending(false);
    }
  };

  return (
    <section id="contact" className="py-16 sm:py-28 px-4 sm:px-6 bg-card">
      <div className="max-w-6xl mx-auto">
        <SectionTitle
          overline="تواصل معنا"
          title="نحن هنا لمساعدتك على البدء"
          subtitle="اختر الطريقة الأنسب لك، وسنكون بجانبك في كل خطوة."
        />

        <div className="grid lg:grid-cols-12 gap-6 sm:gap-8 items-start mt-10 sm:mt-12">
          {/* العمود الجانبي: بطاقات المعلومات متجاوبة للشاشات الصغيرة */}
          <div className="lg:col-span-5 max-w-[340px] sm:max-w-none mx-auto w-full space-y-3.5 sm:space-y-4">
            {ITEMS.map(({ icon: Icon, title, text }) => (
              <Reveal
                key={title}
                className="group flex items-start gap-3.5 sm:gap-4 rounded-2xl bg-background p-4 sm:p-5 shadow-md hover:shadow-xl transition-all duration-300"
              >
                <span className="h-10 w-10 sm:h-11 sm:w-11 shrink-0 rounded-xl bg-primary/10 text-primary grid place-items-center group-hover:bg-primary group-hover:text-primary-foreground transition-colors duration-300">
                  <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
                </span>
                <div className="space-y-1">
                  <h3 className="font-display font-bold text-sm sm:text-base">{title}</h3>
                  <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">{text}</p>
                </div>
              </Reveal>
            ))}
          </div>

          {/* العمود الرئيسي: نموذج التواصل */}
          <Reveal className="lg:col-span-7 max-w-[340px] sm:max-w-none mx-auto w-full">
            <form
              onSubmit={submit}
              className="rounded-2xl bg-background p-5 sm:p-8 space-y-4 sm:space-y-5 shadow-md hover:shadow-xl transition-shadow duration-300"
            >
              <div className="space-y-1 pb-2">
                <h3 className="font-display text-lg sm:text-xl font-bold">أرسل لنا رسالة</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  املأ البيانات التالية وسنتواصل معك عبر الواتساب في أقرب وقت.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-3.5 sm:gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground">الاسم الكامل</label>
                  <Input
                    required
                    value={form.name}
                    onChange={set('name')}
                    placeholder="اسمك"
                    className="rounded-xl bg-card/60 border-0 focus-visible:ring-2 focus-visible:ring-primary h-10 sm:h-11 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground">رقم الواتساب</label>
                  <Input
                    required
                    type="tel"
                    dir="ltr"
                    value={form.whatsapp}
                    onChange={set('whatsapp')}
                    placeholder="+250 7XX XXX XXX"
                    className="rounded-xl bg-card/60 border-0 focus-visible:ring-2 focus-visible:ring-primary h-10 sm:h-11 text-sm text-left"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">الموضوع</label>
                <Input
                  value={form.subject}
                  onChange={set('subject')}
                  placeholder="استفسار عن برنامج أو ورشة"
                  className="rounded-xl bg-card/60 border-0 focus-visible:ring-2 focus-visible:ring-primary h-10 sm:h-11 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">الرسالة</label>
                <Textarea
                  required
                  rows={4}
                  value={form.message}
                  onChange={set('message')}
                  placeholder="اكتب رسالتك هنا…"
                  className="rounded-xl bg-card/60 border-0 focus-visible:ring-2 focus-visible:ring-primary text-sm resize-none"
                />
              </div>

              {error && (
                <div className="flex items-center gap-2 rounded-xl bg-destructive/10 px-4 py-3 text-xs sm:text-sm text-destructive">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {sent && (
                <div className="flex items-center gap-2 rounded-xl bg-emerald-500/10 px-4 py-3 text-xs sm:text-sm text-emerald-700 font-semibold">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>تم إرسال رسالتك بنجاح، سيتم التواصل معك قريباً.</span>
                </div>
              )}

              <div className="pt-1">
                <Button
                  type="submit"
                  disabled={sending}
                  className="w-full sm:w-auto rounded-xl h-11 px-8 font-semibold gap-2 shadow-md hover:shadow-lg transition-all"
                >
                  <Send className="h-4 w-4" />
                  {sending ? 'جارٍ الإرسال…' : 'إرسال الرسالة'}
                </Button>
              </div>
            </form>
          </Reveal>
        </div>
      </div>
    </section>
  );
}