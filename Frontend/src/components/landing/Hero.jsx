import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, Radio, Star } from 'lucide-react';
import { Image } from '@/components/ui/image';
import Counter from '@/components/motion/Counter';
import { fadeUp, stagger } from '@/lib/motion';

const STATS = [
  { v: 2, l: 'سنة خبرة تدريبية' },
  { v: 5000, l: 'متدرب ومتدربة' },
  { v: 120, l: 'ورشة وبرنامج' },
];

export default function Hero() {
  const reduce = useReducedMotion();

  return (
    <section id="top" className="relative overflow-hidden pt-14 sm:pt-20 pb-16 sm:pb-24 px-4 sm:px-6">
      {/* إضاءات خلفية */}
      <motion.div
        className="pointer-events-none absolute -top-32 -left-32 h-96 w-96 rounded-full bg-brand/15 blur-3xl"
        animate={reduce ? undefined : { x: [0, 30, 0], y: [0, 20, 0] }}
        transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        className="pointer-events-none absolute top-40 -right-24 h-80 w-80 rounded-full bg-gold/15 blur-3xl"
        animate={reduce ? undefined : { x: [0, -24, 0], y: [0, 18, 0] }}
        transition={{ duration: 16, repeat: Infinity, ease: 'easeInOut' }}
      />

      <div className="relative max-w-6xl mx-auto grid lg:grid-cols-2 gap-12 lg:gap-10 items-center">
        {/* العمود النصي */}
        <motion.div variants={stagger(0.12)} initial={reduce ? false : 'hidden'} animate="visible">
          <motion.span
            variants={fadeUp}
            className="inline-flex items-center gap-2.5 rounded-full bg-accent text-accent-foreground border border-border/60 px-5 py-2 text-xs sm:text-sm font-semibold shadow-sm"
          >
            <span className="h-2.5 w-2.5 rounded-full bg-gold" />
            منصة تدريب احترافية بإشراف أحمد يقظة
          </motion.span>

          <motion.h1
            variants={fadeUp}
            className="font-display text-5xl sm:text-6xl lg:text-7xl font-extrabold leading-[1.18] mt-6 tracking-tight"
          >
            طوّر مهاراتك،
            <br />
            <span className="text-brand">وابنِ مستقبلك</span>
          </motion.h1>

          <motion.p
            variants={fadeUp}
            className="mt-6 text-muted-foreground text-lg sm:text-xl leading-relaxed max-w-xl"
          >
            برامج تدريبية وورش عملية تجمع بين عمق المحتوى وواقعية التطبيق، لتخرج منها بقدرات قابلة للقياس، لا بمعلومات فقط.
          </motion.p>

          <motion.div variants={fadeUp} className="mt-9 flex flex-wrap gap-3.5">
            <Link
              to="/programs"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary text-primary-foreground hover:bg-brand shadow-md hover:shadow-lg px-7 h-12 sm:h-13 text-sm sm:text-base font-semibold transition-all"
            >
              <span>استكشف البرامج</span>
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <Link
              to="/register"
              className="inline-flex items-center justify-center rounded-xl bg-card text-foreground border border-border/80 hover:bg-secondary shadow-sm px-7 h-12 sm:h-13 text-sm sm:text-base font-semibold transition-colors"
            >
              انضم الآن
            </Link>
          </motion.div>

          <motion.div variants={fadeUp} className="mt-10 grid grid-cols-3 gap-3.5 sm:gap-4 max-w-lg">
            {STATS.map((s) => (
              <div
                key={s.l}
                className="rounded-2xl bg-card/80 border border-border/70 p-3.5 shadow-sm hover:shadow-md transition-shadow"
              >
                <div className="font-display text-xl sm:text-2xl font-bold text-primary">
                  <Counter value={s.v} />+
                </div>
                <div className="text-[11px] sm:text-xs text-muted-foreground mt-1 leading-snug">
                  {s.l}
                </div>
              </div>
            ))}
          </motion.div>
        </motion.div>

        {/* عمود الصورة والبطاقات العائمة */}
        <motion.div
          initial={reduce ? false : { opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.7, ease: 'easeOut' }}
          className="relative max-w-[340px] sm:max-w-[460px] lg:max-w-[500px] mx-auto w-full"
        >
          <div className="pointer-events-none absolute -inset-4 sm:-inset-5 bg-gradient-to-tr from-brand/25 via-transparent to-gold/20 blur-2xl rounded-[3rem]" />

          <div className="relative aspect-square w-full rounded-[2rem] sm:rounded-[2.5rem] overflow-hidden border border-border/60 shadow-2xl bg-card">
            <Image
              src="./logoY.png"
              alt="المدرب أحمد يقظة"
              width={1080}
              height={1080}
              className="h-full w-full object-cover object-center transition-transform duration-700 ease-out hover:scale-105"
            />
          </div>

          <motion.div
            animate={reduce ? undefined : { y: [0, -8, 0] }}
            transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute top-4 right-2 sm:top-6 sm:right-5 rounded-2xl bg-card/95 backdrop-blur-md border border-border/70 shadow-xl px-3 py-2 sm:px-4 sm:py-3 flex items-center gap-2"
          >
            <span className="relative flex h-2 w-2 sm:h-2.5 sm:w-2.5">
              <span className="absolute inline-flex h-full w-full rounded-full bg-chart-2 opacity-60 animate-ping" />
              <span className="relative inline-flex h-2 w-2 sm:h-2.5 sm:w-2.5 rounded-full bg-chart-2" />
            </span>
            <Radio className="h-3.5 w-3.5 text-brand" />
            <span className="text-[11px] sm:text-xs font-semibold">جلسة مباشرة قادمة</span>
          </motion.div>

          <motion.div
            animate={reduce ? undefined : { y: [0, 8, 0] }}
            transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut', delay: 1 }}
            className="absolute -bottom-3 -left-2 sm:bottom-6 sm:left-5 rounded-2xl bg-card/95 backdrop-blur-md border border-border/70 shadow-xl px-3 py-2 sm:px-4 sm:py-3 flex items-center gap-2.5 sm:gap-3"
          >
            <span className="h-8 w-8 sm:h-9 sm:w-9 rounded-xl bg-accent text-accent-foreground grid place-items-center">
              <Star className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-gold fill-gold" />
            </span>
            <div>
              <div className="font-display text-xs sm:text-sm font-bold leading-none">
                <bdi dir="ltr">4.9 / 5</bdi>
              </div>
              <div className="text-[10px] sm:text-[11px] text-muted-foreground mt-1">
                تقييم المتدربين
              </div>
            </div>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}