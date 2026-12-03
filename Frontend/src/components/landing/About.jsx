import { useRef } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import { Award, Briefcase, Phone, Mail, CheckCircle2 } from 'lucide-react';
import { Image } from '@/components/ui/image';
import Counter from '@/components/motion/Counter';
import SectionTitle from './SectionTitle';
import { TRAINER_IMG } from '@/lib/assets';

const CHIPS = ['القيادة', 'التواصل والإلقاء', 'التفاوض', 'التخطيط الاستراتيجي', 'بناء الفرق'];

const ACCREDITATIONS = [
  'مركز الثريا الدولي للتدريب',
  'المركز الأعلى للتدريب المتقدم',
  'مركز الشباب - كوستي',
];

const OTHER_EXPERIENCE = [
  'ممارس للبرمجة اللغوية العصبية',
  'ناشط في العمل الجماعي',
  'عضو فريق الحياة للاستشارات',
  'مؤسس فريق سديم لتنظيم الفعاليات والمؤتمرات',
  'عمل في عدد من الشركات ومراكز التدريب',
];

const STATS = [
  { v: '2+', l: 'عاماً من الخبرة' },
  { v: 60, l: 'جهة وشركة' },
  { v: 98, l: '% رضا المتدربين' },
];

export default function About() {
  const cardRef = useRef(null);

  // تتبع موقع المؤشر لإعطاء حركة 3D واقعية وبقعة إضاءة
  const mouseX = useMotionValue(0.5);
  const mouseY = useMotionValue(0.5);

  const smoothX = useSpring(mouseX, { stiffness: 180, damping: 22 });
  const smoothY = useSpring(mouseY, { stiffness: 180, damping: 22 });

  const rotateX = useTransform(smoothY, [0, 1], [7, -7]);
  const rotateY = useTransform(smoothX, [0, 1], [-7, 7]);
  const glowX = useTransform(smoothX, [0, 1], ['0%', '100%']);
  const glowY = useTransform(smoothY, [0, 1], ['0%', '100%']);

  const handleMouseMove = (e) => {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    mouseX.set((e.clientX - rect.left) / rect.width);
    mouseY.set((e.clientY - rect.top) / rect.height);
  };

  const handleMouseLeave = () => {
    mouseX.set(0.5);
    mouseY.set(0.5);
  };

  return (
    <section id="about" className="py-20 sm:py-28 px-4 sm:px-6 bg-card overflow-hidden">
      <div className="max-w-7xl mx-auto">
        <SectionTitle overline="عن المدرب" title="خبرة تُترجم إلى أثر حقيقي" />
        <div className="grid lg:grid-cols-2 gap-10 lg:gap-14 items-start">
          {/* حاوية الصورة بتأثير الكشف (Reveal) + تتبع المؤشر (3D Spotlight) */}
          <motion.div
            initial={{ opacity: 0, clipPath: 'inset(12% 12% 12% 12% round 2rem)', scale: 1.06 }}
            whileInView={{ opacity: 1, clipPath: 'inset(0% 0% 0% 0% round 2rem)', scale: 1 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
            className="relative max-w-[310px] sm:max-w-[380px] mx-auto w-full lg:sticky lg:top-24"
            style={{ perspective: 1100 }}
          >
            {/* هالة إضاءة خلفية ناعمة تتنفس بهدوء */}
            <motion.div
              animate={{ scale: [1, 1.06, 1], opacity: [0.35, 0.55, 0.35] }}
              transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
              className="pointer-events-none absolute -inset-4 rounded-3xl bg-gradient-to-tr from-brand/25 via-gold/20 to-primary/25 blur-2xl"
            />

            {/* بطاقة الصورة التفاعلية */}
            <motion.div
              ref={cardRef}
              onMouseMove={handleMouseMove}
              onMouseLeave={handleMouseLeave}
              style={{ rotateX, rotateY, transformStyle: 'preserve-3d' }}
              className="group relative rounded-2xl overflow-hidden shadow-xl cursor-pointer bg-background"
            >
              <Image
                src="./logoY.png"
                alt="المدرب أحمد يقظة - T. Ahmed Yageza"
                className="w-full h-[320px] sm:h-[400px] object-cover transition-transform duration-700 ease-out group-hover:scale-105"
              />

              {/* طبقة إضاءة تتبع حركة المؤشر */}
              <motion.div
                className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                style={{
                  background: useTransform(
                    [glowX, glowY],
                    ([x, y]) =>
                      `radial-gradient(circle 180px at ${x} ${y}, rgba(255,255,255,0.28), transparent 80%)`
                  ),
                }}
              />
            </motion.div>
          </motion.div>

          {/* عمود النصوص والاعتمادات والخبرات والتواصل */}
          <motion.div
            initial={{ opacity: 0, x: 40 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.7, ease: 'easeOut' }}
            className="max-w-xl mx-auto lg:mx-0 text-center lg:text-right space-y-6"
          >
            <div>
              <h3 className="font-display text-3xl font-bold">أحمد يقظة</h3>
              <p className="text-brand font-semibold text-sm mt-1">
                T. Ahmed Yageza — مدرب معتمد في القيادة والتطوير المهني
              </p>
              <p className="text-muted-foreground leading-relaxed mt-4">
                أكثر من عامين في التدريب وتطوير الأفراد، العمل الإداري، والعمل الجماعي، حاضر وعن بُعد، في قطاعات متعددة. يؤمن أحمد أن التدريب الحقيقي لا ينتهي بشهادة حضور، بل بسلوك جديد يظهر في العمل من اليوم التالي.
              </p>
              <p className="text-muted-foreground leading-relaxed mt-3">
                لهذا صُممت جميع برامجه على قاعدة واحدة: محتوى عميق، تطبيق فوري، ومتابعة شخصية لكل متدرب.
              </p>
            </div>

            {/* الوسوم */}
            <div className="flex flex-wrap justify-center lg:justify-start gap-2">
              {CHIPS.map((c) => (
                <span key={c} className="rounded-full bg-secondary px-4 py-1.5 text-xs font-semibold">
                  {c}
                </span>
              ))}
            </div>

            {/* الإحصائيات */}
            <div className="grid grid-cols-3 gap-6 pt-2 max-w-md mx-auto lg:mx-0">
              {STATS.map((s) => (
                <div key={s.l}>
                  <div className="font-display text-2xl sm:text-3xl font-bold text-primary" dir="ltr">
                    {typeof s.v === 'number' ? <Counter value={s.v} /> : s.v}
                    {s.l.startsWith('%') ? '%' : ''}
                  </div>
                  <div className="text-xs text-muted-foreground mt-1">
                    {s.l.replace('%', '').trim()}
                  </div>
                </div>
              ))}
            </div>

            {/* جهات الاعتماد والخبرات الأخرى */}
            <div className="grid sm:grid-cols-2 gap-4 pt-2 text-right">
              <div className="rounded-2xl bg-background/80 border border-border/60 p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-extrabold text-brand">
                  <Award className="w-4 h-4 shrink-0" />
                  <span>مدرب معتمد من</span>
                </div>
                <ul className="space-y-2 text-xs text-foreground/90">
                  {ACCREDITATIONS.map((item, idx) => (
                    <li key={item} className="flex items-start gap-2">
                      <span className="font-bold text-primary">{idx + 1}.</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl bg-background/80 border border-border/60 p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-extrabold text-brand">
                  <Briefcase className="w-4 h-4 shrink-0" />
                  <span>خبرات أخرى</span>
                </div>
                <ul className="space-y-2 text-xs text-foreground/90">
                  {OTHER_EXPERIENCE.map((exp) => (
                    <li key={exp} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" />
                      <span>{exp}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* أرقام التواصل والبريد الإلكتروني */}
            <div className="rounded-2xl bg-secondary/60 border border-border/60 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs">
              <a
                href="tel:+250722164601"
                className="flex items-center justify-center sm:justify-start gap-2 font-bold text-foreground hover:text-brand transition-colors"
              >
                <Phone className="w-4 h-4 text-brand shrink-0" />
                <span>إدارة التدريب:</span>
                <span dir="ltr">+250 722 164 601</span>
              </a>

              <a
                href="mailto:yageza9@gmail.com"
                className="flex items-center justify-center sm:justify-start gap-2 font-bold text-foreground hover:text-brand transition-colors"
              >
                <Mail className="w-4 h-4 text-brand shrink-0" />
                <span dir="ltr">yageza9@gmail.com</span>
              </a>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}