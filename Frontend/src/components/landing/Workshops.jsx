import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'react-router-dom';
import { format, isBefore, startOfDay, isValid } from 'date-fns';
import { ar } from 'date-fns/locale';
import { Calendar, CalendarDays, Clock, Lock, Sparkles, Wallet, X, ZoomIn } from 'lucide-react';
import { stagger, viewportOnce, reveal } from '@/lib/motion';
import { cn } from '@/lib/utils';
import Skeleton from '@/components/shared/Skeleton';
import EmptyState from '@/components/shared/EmptyState';
import SectionTitle from './SectionTitle';
import { Image } from '@/components/ui/image';

const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const fallbackWorkshopImage = 'https://via.placeholder.com/1080x1080?text=Workshop';

const toLineItems = (value) => {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value
      .flatMap((entry) =>
        typeof entry === 'string' ? entry.split(/\r?\n/) : [entry]
      )
      .map((line) => String(line ?? '').trim())
      .filter(Boolean);
  }
  if (typeof value === 'string') {
    return value
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  }
  return [String(value).trim()].filter(Boolean);
};

const safeDate = (dateInput) => {
  if (!dateInput) return null;
  const d = new Date(
    String(dateInput).includes('T') ? dateInput : `${dateInput}T12:00:00`
  );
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
  const [previewWorkshop, setPreviewWorkshop] = useState(null);

  useEffect(() => {
    let isMounted = true;

    const fetchWorkshops = async () => {
      setIsLoading(true);
      try {
        const res = await fetch(`${apiUrl}/programs/public?type=ورشة_عمل`);
        if (!res.ok) throw new Error('فشل جلب الورش العملية');

        const data = await res.json();
        const items = Array.isArray(data)
          ? data
          : Array.isArray(data?.items)
            ? data.items
            : Array.isArray(data?.data)
              ? data.data
              : [];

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

  useEffect(() => {
    if (!previewWorkshop) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setPreviewWorkshop(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [previewWorkshop]);

  const safeWorkshops = Array.isArray(workshops) ? workshops : [];

  const upcoming = safeWorkshops
    .filter((w) => {
      if (!w || w.is_active === false) return false;

      const isPublished = w.status === 'منشور';
      const isWorkshopType = w.type === 'ورشة_عمل';

      const workshopDate = safeDate(w.date);
      const validDate = workshopDate || new Date();
      const notPassed = !isBefore(validDate, startOfDay(new Date()));

      return isPublished && isWorkshopType && notPassed;
    })
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))
    .slice(0, limit);

  const previewImageSrc = previewWorkshop?.image_url || fallbackWorkshopImage;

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
                <Skeleton className="aspect-square w-full rounded-none" />
                <div className="p-4 sm:p-5 space-y-3">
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
              className="max-w-6xl mx-auto grid sm:grid-cols-2 lg:grid-cols-3 gap-8 items-stretch"
            >
              {upcoming.map((w) => {
                const workshopDate = safeDate(w.date) || new Date();
                const isRegistrationOpen = w.is_registration_open !== false;
                const hasPrice =
                  w.price !== undefined && w.price !== null && w.price !== '';
                const formattedPrice =
                  Number(w.price) === 0
                    ? 'مجاني'
                    : `${w.price} ${w.currency || 'RWF'}`;
                const descriptionLines = toLineItems(w.description);

                return (
                  <motion.article
                    key={w._id || w.id}
                    variants={reveal}
                    whileHover={{ y: -4, scale: 1.005 }}
                    transition={{ duration: 0.2 }}
                    className={cn(
                      'group max-w-[310px] sm:max-w-none mx-auto w-full rounded-2xl bg-background border border-border/70 overflow-hidden flex flex-col justify-between transition-all duration-300',
                      isRegistrationOpen
                        ? 'shadow-md ring-2 ring-emerald-500/30 hover:ring-emerald-500/70 hover:shadow-xl'
                        : 'shadow-sm opacity-90 hover:opacity-100 hover:shadow-md'
                    )}
                  >
                    <div>
                      {/* صورة الورشة 1:1 (1080x1080) */}
                      <div className="aspect-square w-full overflow-hidden relative bg-muted/20">
                        <button
                          type="button"
                          onClick={() => setPreviewWorkshop(w)}
                          aria-label={`عرض صورة ${w.title || 'الورشة'} كاملة`}
                          className="block h-full w-full cursor-zoom-in text-right"
                        >
                          <Image
                            src={w.image_url || fallbackWorkshopImage}
                            alt={w.title || 'ورشة عملية'}
                            width={1080}
                            height={1080}
                            className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]"
                          />
                        </button>

                        {/* حالة التسجيل وزر التكبير أعلى الصورة */}
                        <div className="absolute top-3 right-3 left-3 flex items-start justify-between gap-2 pointer-events-none">
                          <WorkshopRegistrationBadge isOpen={isRegistrationOpen} />
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPreviewWorkshop(w);
                            }}
                            aria-label={`تكبير صورة ${w.title || 'الورشة'}`}
                            className="pointer-events-auto inline-flex items-center gap-1 rounded-full bg-black/70 hover:bg-black/85 text-white px-2.5 py-1 text-[11px] font-medium backdrop-blur-xs shadow-sm transition-colors cursor-pointer"
                          >
                            <ZoomIn className="h-3.5 w-3.5" />
                            <span>تكبير</span>
                          </button>
                        </div>
                      </div>

                      {/* محتوى الورشة */}
                      <div className="p-4 sm:p-5">
                        <h3 className="font-display text-base sm:text-lg font-bold line-clamp-1">
                          {w.title}
                        </h3>

                        {descriptionLines.length > 0 && (
                          <div className="mt-1.5 space-y-1 text-xs sm:text-sm text-muted-foreground leading-relaxed">
                            {descriptionLines.map((line, idx) => (
                              <p key={idx} className="line-clamp-2">
                                {line}
                              </p>
                            ))}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mt-3 text-[11px] sm:text-xs text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5" />
                            <bdi>
                              {format(workshopDate, 'd MMMM', { locale: ar })}
                            </bdi>
                          </span>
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
                        </div>

                        {hasPrice && (
                          <div className="mt-3 pt-3 border-t border-border/60 flex items-center justify-between text-xs">
                            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                              <Wallet className="h-3.5 w-3.5 text-brand" />
                              <span>الرسوم</span>
                            </span>
                            <span className="font-bold text-foreground bg-muted/60 px-2.5 py-0.5 rounded-full">
                              {formattedPrice}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* الفوتر */}
                    <div className="px-4 sm:px-5 pb-4 sm:pb-5 pt-0.5">
                      <Link
                        to={`/workshops/${w._id || w.id}`}
                        className={cn(
                          'inline-flex text-xs sm:text-sm font-semibold transition-colors',
                          isRegistrationOpen
                            ? 'text-emerald-700 hover:text-emerald-800'
                            : 'text-muted-foreground hover:text-foreground'
                        )}
                      >
                        {isRegistrationOpen
                          ? 'تفاصيل الورشة والتسجيل ←'
                          : 'عرض التفاصيل (التسجيل مغلق) ←'}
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

      {/* نافذة عرض الصورة الكاملة بوضوح */}
      <AnimatePresence>
        {previewWorkshop && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setPreviewWorkshop(null)}
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs p-4 sm:p-8 flex items-center justify-center"
            role="dialog"
            aria-modal="true"
            aria-label={previewWorkshop.title || 'معاينة صورة الورشة'}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-3xl w-full max-h-[90vh] flex flex-col items-center justify-center"
            >
              <button
                type="button"
                onClick={() => setPreviewWorkshop(null)}
                className="self-end mb-3 inline-flex items-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
                <span>إغلاق</span>
              </button>

              <div className="w-full max-h-[80vh] flex items-center justify-center overflow-hidden rounded-2xl bg-black/40 shadow-2xl">
                <img
                  src={previewImageSrc}
                  alt={previewWorkshop.title || 'ورشة عملية'}
                  className="max-w-full max-h-[80vh] w-auto h-auto object-contain"
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}