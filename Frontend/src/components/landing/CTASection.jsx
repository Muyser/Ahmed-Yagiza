import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, CalendarCheck, Compass, Award } from 'lucide-react';
import Reveal from '@/components/motion/Reveal';
import MotionButton from '@/components/motion/MotionButton';

const STEPS = [
  {
    icon: Compass,
    title: 'اختر المسار المناسب',
    desc: 'تصفح البرامج والورش وحدد ما يخدم هدفك الحالي.',
  },
  {
    icon: CalendarCheck,
    title: 'احجز مقعدك أو جلستك',
    desc: 'تواصل معنا لتأكيد التسجيل أو جدولة جلسة خاصة.',
  },
  {
    icon: Award,
    title: 'طبّق وتابع التطور',
    desc: 'تطبيق عملي مباشر مع متابعة واضحة للنتائج.',
  },
];

export default function CTASection() {
  const reduce = useReducedMotion();

  return (
    <section className="px-4 sm:px-6 pb-20 sm:pb-28">
      <div className="relative max-w-6xl mx-auto overflow-hidden rounded-2xl bg-gradient-to-l from-primary to-brand text-primary-foreground shadow-xl">
        {/* عناصر الإضاءة الخلفية المتحركة */}
        <motion.div
          className="pointer-events-none absolute -top-20 -right-20 h-64 w-64 rounded-full bg-card/10 blur-2xl"
          animate={reduce ? undefined : { x: [0, 20, 0], y: [0, 14, 0] }}
          transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }}
        />
        <motion.div
          className="pointer-events-none absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-gold/20 blur-3xl"
          animate={reduce ? undefined : { x: [0, -18, 0], y: [0, -12, 0] }}
          transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
        />

        <div className="relative z-10 grid lg:grid-cols-12 items-center">
          {/* الجانب الرئيسي: العنوان والأزرار */}
          <Reveal className="lg:col-span-7 p-6 sm:p-10 lg:p-12 space-y-5">
            <span className="inline-block rounded-lg bg-card/15 text-primary-foreground px-3 py-1 text-xs font-bold backdrop-blur-sm">
              جاهز للانطلاق؟
            </span>

            <h2 className="font-display text-3xl sm:text-4xl font-bold leading-snug">
              ابدأ رحلتك في التدريب والتطوير اليوم
            </h2>

            <p className="text-sm sm:text-base text-primary-foreground/85 max-w-xl leading-relaxed">
              خطوة واحدة تفصلك عن نسخة أقوى منك. احجز مقعدك في البرنامج القادم أو احجز جلسة استشارية خاصة.
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <Link
                to="/contact"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-card text-primary hover:bg-card/95 px-6 h-12 text-sm font-bold shadow-md hover:shadow-lg transition-all"
              >
                <span>احجز جلستك الآن</span>
                <ArrowLeft className="h-4 w-4" />
              </Link>

              <MotionButton
                href="#programs"
                className="rounded-xl h-12 px-6 text-sm font-semibold bg-card/15 hover:bg-card/25 text-primary-foreground shadow-sm"
              >
                استكشف البرامج
              </MotionButton>
            </div>
          </Reveal>

          {/* الجانب الثاني: بطاقة خطوات سريعة بخلفية زجاجية متناسقة */}
          <Reveal className="lg:col-span-5 bg-card/10 backdrop-blur-md p-6 sm:p-10 space-y-4">
            <div className="text-xs font-bold text-primary-foreground/90 uppercase tracking-wider">
              كيف تبدأ معنا؟
            </div>
            <div className="space-y-3.5">
              {STEPS.map(({ icon: Icon, title, desc }, idx) => (
                <div
                  key={title}
                  className="group flex items-start gap-3.5 rounded-xl bg-card/10 hover:bg-card/15 p-4 shadow-sm hover:shadow-md transition-all"
                >
                  <span className="h-9 w-9 shrink-0 rounded-xl bg-card text-primary grid place-items-center shadow-sm">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="space-y-0.5">
                    <div className="font-display font-bold text-sm text-primary-foreground">
                      {idx + 1}. {title}
                    </div>
                    <p className="text-xs text-primary-foreground/80 leading-relaxed">{desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}