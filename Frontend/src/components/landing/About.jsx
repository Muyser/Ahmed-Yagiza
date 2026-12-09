import { motion } from 'framer-motion';
import { Award, Briefcase, Phone, Mail, CheckCircle2, BadgeCheck, MessageCircle } from 'lucide-react';
import { Image } from '@/components/ui/image';
import Counter from '@/components/motion/Counter';
import SectionTitle from './SectionTitle';

const TRAINER_PHOTO = '/logoY.png';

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

// value: number that counts up; prefix/suffix are shown around it
const STATS = [
  { value: 2, suffix: '+', label: 'سنوات من الخبرة' },
  { value: 60, suffix: '+', label: 'جهة وشركة' },
  { value: 98, suffix: '%', label: 'رضا المتدربين' },
];

const PHONE_DISPLAY = '+250 722 164 601';
const PHONE_RAW = '250722164601';
const EMAIL = 'yageza9@gmail.com';

const fadeUp = {
  hidden: { opacity: 0, y: 24 },
  visible: (i = 0) => ({ opacity: 1, y: 0, transition: { duration: 0.6, delay: i * 0.08, ease: [0.16, 1, 0.3, 1] } }),
};

export default function About() {
  return (
    <section id="about" className="py-20 sm:py-28 px-4 sm:px-6 bg-card overflow-hidden">
      <div className="max-w-6xl mx-auto">
        <SectionTitle overline="عن المدرب" title="خبرة تُترجم إلى أثر حقيقي" />

        <div className="grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-10 lg:gap-16 items-start">
          {/* Photo */}
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-full max-w-[340px] sm:max-w-[400px] mx-auto lg:sticky lg:top-24"
          >
            {/* Offset frame behind the photo */}
            <div className="absolute inset-0 translate-x-3 translate-y-3 sm:translate-x-4 sm:translate-y-4 rounded-3xl border-2 border-primary/20" aria-hidden="true" />

            <div className="relative rounded-3xl overflow-hidden bg-black shadow-xl aspect-[4/5]">
              <Image
                src={TRAINER_PHOTO}
                alt="المدرب أحمد يقظة - T. Ahmed Yageza"
                className="w-full h-full object-cover"
              />
            </div>

            {/* Credential badge */}
            <div className="absolute -bottom-5 right-4 sm:right-6 flex items-center gap-2.5 rounded-2xl bg-card px-4 py-3 shadow-lg border border-border/60">
              <span className="w-9 h-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                <BadgeCheck className="w-5 h-5" />
              </span>
              <span className="leading-tight text-right">
                <span className="block text-xs font-extrabold text-foreground">مدرب معتمد</span>
                <span className="block text-[11px] text-muted-foreground">من {ACCREDITATIONS.length} جهات تدريبية</span>
              </span>
            </div>
          </motion.div>

          {/* Text */}
          <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.15 }}
            className="text-center lg:text-right space-y-7 pt-4 lg:pt-0"
          >
            <motion.div variants={fadeUp} custom={0}>
              <h3 className="font-display text-3xl sm:text-4xl font-bold text-foreground">أحمد يقظة</h3>
              <p className="text-primary font-semibold text-sm mt-2">
                <span dir="ltr">T. Ahmed Yageza</span> — مدرب معتمد في القيادة والتطوير المهني
              </p>
            </motion.div>

            <motion.div variants={fadeUp} custom={1} className="space-y-3 text-muted-foreground leading-loose">
              <p>
                أكثر من عامين في التدريب وتطوير الأفراد، العمل الإداري، والعمل الجماعي، حاضر وعن بُعد، في قطاعات متعددة.
                يؤمن أحمد أن التدريب الحقيقي لا ينتهي بشهادة حضور، بل بسلوك جديد يظهر في العمل من اليوم التالي.
              </p>
              <p className="border-r-4 border-primary/30 pr-4 text-foreground/80 font-medium text-right">
                لهذا صُممت جميع برامجه على قاعدة واحدة: محتوى عميق، تطبيق فوري، ومتابعة شخصية لكل متدرب.
              </p>
            </motion.div>

            {/* Areas */}
            <motion.div variants={fadeUp} custom={2} className="flex flex-wrap justify-center lg:justify-start gap-2">
              {CHIPS.map((c) => (
                <span key={c} className="rounded-full border border-primary/15 bg-primary/5 text-primary px-3.5 py-1.5 text-xs font-bold">
                  {c}
                </span>
              ))}
            </motion.div>

            {/* Stats */}
            <motion.div variants={fadeUp} custom={3} className="grid grid-cols-3 gap-3">
              {STATS.map((s) => (
                <div key={s.label} className="rounded-2xl border border-border/60 bg-background px-3 py-4 text-center">
                  <div className="font-display text-2xl sm:text-3xl font-bold text-primary">
                    <bdi dir="ltr">
                      <Counter value={s.value} />
                      {s.suffix}
                    </bdi>
                  </div>
                  <div className="text-[11px] sm:text-xs text-muted-foreground mt-1 font-medium">{s.label}</div>
                </div>
              ))}
            </motion.div>

            {/* Accreditations & experience */}
            <motion.div variants={fadeUp} custom={4} className="grid sm:grid-cols-2 gap-4 text-right">
              <div className="rounded-2xl border border-border/60 bg-background p-5 space-y-3">
                <h4 className="flex items-center gap-2 text-sm font-extrabold text-foreground">
                  <span className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                    <Award className="w-4 h-4" />
                  </span>
                  مدرب معتمد من
                </h4>
                <ul className="space-y-2.5 text-[13px] text-foreground/85">
                  {ACCREDITATIONS.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <BadgeCheck className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl border border-border/60 bg-background p-5 space-y-3">
                <h4 className="flex items-center gap-2 text-sm font-extrabold text-foreground">
                  <span className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                    <Briefcase className="w-4 h-4" />
                  </span>
                  خبرات أخرى
                </h4>
                <ul className="space-y-2.5 text-[13px] text-foreground/85">
                  {OTHER_EXPERIENCE.map((exp) => (
                    <li key={exp} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                      <span>{exp}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </motion.div>

            {/* Contact */}
            <motion.div variants={fadeUp} custom={5} className="rounded-2xl bg-primary text-primary-foreground p-5 space-y-4 text-right">
              <div>
                <h4 className="text-sm font-extrabold">تواصل مع إدارة التدريب</h4>
                <p className="text-xs text-primary-foreground/75 mt-0.5">للاستفسار عن البرامج أو التدريب المخصص للجهات والشركات.</p>
              </div>
              <div className="grid sm:grid-cols-3 gap-2">
                <a
                  href={`https://wa.me/${PHONE_RAW}`}
                  target="_blank"
                  rel="noreferrer"
                  className="h-11 rounded-xl bg-white text-primary font-bold text-xs flex items-center justify-center gap-2 hover:bg-white/90 transition"
                >
                  <MessageCircle className="w-4 h-4" />
                  واتساب
                </a>
                <a
                  href={`tel:+${PHONE_RAW}`}
                  className="h-11 rounded-xl bg-white/10 hover:bg-white/20 font-bold text-xs flex items-center justify-center gap-2 transition"
                >
                  <Phone className="w-4 h-4" />
                  <span dir="ltr">{PHONE_DISPLAY}</span>
                </a>
                <a
                  href={`mailto:${EMAIL}`}
                  className="h-11 rounded-xl bg-white/10 hover:bg-white/20 font-bold text-xs flex items-center justify-center gap-2 transition min-w-0 px-2"
                >
                  <Mail className="w-4 h-4 shrink-0" />
                  <span dir="ltr" className="truncate">{EMAIL}</span>
                </a>
              </div>
            </motion.div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
