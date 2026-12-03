import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { format, isBefore, startOfDay, isValid } from 'date-fns';
import { ar } from 'date-fns/locale';
import { CalendarDays, Clock, Lock, Sparkles } from 'lucide-react';
import { stagger, viewportOnce, reveal } from '@/lib/motion';
import { cn } from '@/lib/utils';
import Skeleton from '@/components/shared/Skeleton';
import EmptyState from '@/components/shared/EmptyState';
import SectionTitle from './SectionTitle';
import { Image } from '@/components/ui/image';

const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const safeDate = (dateInput) => {
  if (!dateInput) return null;
  const d = new Date(dateInput.includes('T') ? dateInput : `${dateInput}T12:00:00`);
  return isValid(d) ? d : null;
};

function WorkshopRegistrationBadge({ isOpen }) {
  if (isOpen) {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-600 text-white shadow-sm">
        <span className="relative flex h-2 w-2">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-200 opacity-80" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-white" />
        </span>
        <Sparkles className="w-3.5 h-3.5" />
        التسجيل مفتوح
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-50/95 text-rose-700 border border-rose-200 shadow-sm">
      <Lock className="w-3.5 h-3.5 text-rose-600" />
      التسجيل مغلق
    </span>
  );
}

export default function Workshops({ limit }) {
  const [workshops, setWorkshops] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    const fetchWorkshops = async () => {
      setIsLoading(true);
      try {
        const res = await fetch(`${apiUrl}/programs/public`);
        if (!res.ok) throw new Error('فشل جلب الورش العملية');

        const data = await res.json();
        const items = Array.isArray(data) ? data : data.items || data.data || [];

        if (isMounted) {
          setWorkshops(items);
        }
      } catch (error) {
        console.error('Error fetching workshops:', error);
        if (isMounted) setWorkshops([]);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    fetchWorkshops();
    return () => {
      isMounted = false;
    };
  }, []);

  const upcoming = workshops
    .filter((w) => {
      if (w.is_active === false) return false;

      const isStatusValid =
        w.status === 'منشور' ||
        w.status === 'معتمد' ||
        w.status === 'published' ||
        w.status === 'approved';

      const isTypeValid =
        !w.type ||
        w.type.includes('ورشة') ||
        w.type === 'ورشة_عمل' ||
        w.type === 'workshop';

      const workshopDate = safeDate(w.date);
      const validDate = workshopDate || new Date();

      const notPassed = !isBefore(validDate, startOfDay(new Date()));
      return isStatusValid && isTypeValid && notPassed;
    })
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''))
    .slice(0, limit);

  return (
    <section id="workshops" className="py-20 sm:py-28 px-4 sm:px-6 bg-card">
      <div className="max-w-7xl mx-auto">
        <SectionTitle
          overline="الورش العملية"
          title="ورش قصيرة، أثر طويل"
          subtitle="جلسات مكثفة تركز على مهارة واحدة وتخرج منها بأدوات جاهزة للتطبيق مباشرة."
        />
        {isLoading ? (
          <div className="max-w-6xl mx-auto grid sm:grid-cols-2 lg:grid-cols-3 gap-8">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="max-w-[310px] sm:max-w-none mx-auto w-full rounded-2xl bg-background overflow-hidden shadow-md"
              >
                <Skeleton className="h-44 sm:h-48 w-full rounded-none" />
                <div className="p-4 sm:p-6 space-y-3">
                  <Skeleton className="h-4 sm:h-5 w-2/3" />
                  <Skeleton className="h-3.5 sm:h-4 w-full" />
                </div>
              </div>
            ))}
          </div>
        ) : upcoming.length === 0 ? (
          <EmptyState message="لا توجد ورشة عمل قادمة مجدولة حالياً." />
        ) : (
          <>
            <motion.div
              variants={stagger(0.1)}
              initial="hidden"
              whileInView="visible"
              viewport={viewportOnce}
              className="max-w-6xl mx-auto grid sm:grid-cols-2 lg:grid-cols-3 gap-8"
            >
              {upcoming.map((w) => {
                const workshopDate = safeDate(w.date) || new Date();
                const isRegistrationOpen = w.is_registration_open !== false;

                return (
                  <motion.article
                    key={w._id || w.id}
                    variants={reveal}
                    whileHover={{ y: -6, scale: 1.01 }}
                    transition={{ duration: 0.25 }}
                    className={cn(
                      'group max-w-[310px] sm:max-w-none mx-auto w-full rounded-2xl bg-background overflow-hidden flex flex-col justify-between transition-all duration-300',
                      isRegistrationOpen
                        ? 'shadow-md ring-2 ring-emerald-500/30 hover:ring-emerald-500/70 hover:shadow-xl'
                        : 'shadow-sm opacity-90 hover:opacity-100 hover:shadow-md'
                    )}
                  >
                    <div>
                      {/* صورة الورشة */}
                      <div className="h-40 sm:h-48 overflow-hidden relative">
                        <Image
                          src={w.image_url || 'https://via.placeholder.com/600x400?text=Workshop'}
                          alt={w.title}
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                        />
                        {w.price !== undefined && (
                          <span className="absolute bottom-3 left-3 bg-background/95 backdrop-blur-md px-3 py-1 rounded-full text-xs font-bold text-foreground shadow-sm">
                            {w.price === 0 ? 'مجاني' : `${w.price} ${w.currency || 'RWF'}`}
                          </span>
                        )}
                        {/* شارة التاريخ وحالة التسجيل العائمة فوق الصورة */}
                        <div className="absolute top-3 right-3 left-3 flex items-start justify-between gap-2 pointer-events-none">
                          <div className="bg-background/95 backdrop-blur-md rounded-xl text-center px-3 py-1.5 shadow-sm">
                            <div className="font-display text-base sm:text-lg font-bold text-foreground leading-none">
                              {format(workshopDate, 'd')}
                            </div>
                            <div className="text-[10px] font-semibold text-muted-foreground mt-0.5">
                              {format(workshopDate, 'MMMM', { locale: ar })}
                            </div>
                          </div>
                          <WorkshopRegistrationBadge isOpen={isRegistrationOpen} />
                        </div>
                      </div>

                      {/* محتوى الورشة */}
                      <div className="p-4 sm:p-6 space-y-2 sm:space-y-3">
                        <h3 className="font-display text-base sm:text-lg font-bold line-clamp-1">
                          {w.title}
                        </h3>
                        <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed line-clamp-2">
                          {w.description}
                        </p>
                      </div>
                    </div>

                    {/* الفوتر والسفل للبطاقة */}
                    <div className="px-4 sm:px-6 pb-4 sm:pb-6 pt-3 flex flex-wrap items-center justify-between gap-2 mt-1">
                      <span className="flex items-center gap-2.5 sm:gap-3 text-[11px] sm:text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <CalendarDays className="h-3.5 w-3.5" />
                          {format(workshopDate, 'EEEE', { locale: ar })}
                        </span>
                        {w.time && (
                          <span className="flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" />
                            <bdi>{w.time}</bdi>
                          </span>
                        )}
                      </span>
                      <Link
                        to={`/workshops/${w._id || w.id}`}
                        className={cn(
                          'inline-flex text-xs sm:text-sm font-semibold transition-colors',
                          isRegistrationOpen
                            ? 'text-emerald-700 hover:text-emerald-800'
                            : 'text-muted-foreground hover:text-foreground'
                        )}
                      >
                        {isRegistrationOpen ? 'تفاصيل الورشة والتسجيل ←' : 'عرض التفاصيل (التسجيل مغلق) ←'}
                      </Link>
                    </div>
                  </motion.article>
                );
              })}
            </motion.div>
            {limit && (
              <div className="text-center mt-10">
                <Link
                  to="/workshops"
                  className="inline-flex items-center gap-2 text-sm font-semibold text-brand hover:text-primary transition-colors"
                >
                  عرض جميع الورش
                </Link>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}