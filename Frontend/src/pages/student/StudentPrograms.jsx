import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  Clock,
  Users,
  Tag,
  Wallet,
  Calendar,
  ArrowLeft,
  Loader2,
  GraduationCap,
  Lock,
  Sparkles,
  X,
  ZoomIn,
} from 'lucide-react';
import { stagger, viewportOnce, reveal } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { Image } from '@/components/ui/image';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const FALLBACK_IMAGE = 'https://via.placeholder.com/1080x1080?text=Program';

const TYPE_CHIPS = [
  { key: 'all', label: 'الكل' },
  { key: 'دورة_تدريبية', label: 'دورات تدريبية' },
  { key: 'ورشة_عمل', label: 'ورش عمل' },
];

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

export function RegistrationStatusBadge({ isOpen }) {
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
    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 shadow-sm">
      <Lock className="w-3.5 h-3.5 text-rose-600" />
      التسجيل مغلق
    </span>
  );
}

export default function StudentPrograms() {
  const [programs, setPrograms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [selectedType, setSelectedType] = useState('all');
  const [previewProgram, setPreviewProgram] = useState(null);

  useEffect(() => {
    let isMounted = true;

    const fetchPublicPrograms = async () => {
      setLoading(true);
      setError('');

      try {
        const params = new URLSearchParams();
        if (selectedType && selectedType !== 'all') {
          params.set('type', selectedType);
        }
        if (search.trim()) {
          params.set('search', search.trim());
        }

        const queryString = params.toString();
        const endpoint = `${API_URL}/programs/public${queryString ? `?${queryString}` : ''}`;

        const res = await fetch(endpoint);
        const rawText = await res.text();

        let data;
        try {
          data = rawText ? JSON.parse(rawText) : [];
        } catch {
          throw new Error(`تعذر قراءة البيانات من (${endpoint}). تحقق من VITE_API_URL.`);
        }

        if (!res.ok) {
          throw new Error(data.message || 'فشل في جلب البرامج');
        }

        const list = Array.isArray(data)
          ? data
          : data.programs || data.items || data.courses || [];

        if (isMounted) {
          setPrograms(list);
        }
      } catch (err) {
        if (isMounted) {
          setError(err.message || 'حدث خطأ أثناء تحميل البرامج.');
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    const timer = setTimeout(fetchPublicPrograms, 200);
    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [selectedType, search]);

  useEffect(() => {
    if (!previewProgram) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setPreviewProgram(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [previewProgram]);

  const handleCardImageClick = (e, program) => {
    const clickedImage = e.target.closest('img');
    if (!clickedImage) return;
    e.preventDefault();
    e.stopPropagation();
    setPreviewProgram(program);
  };

  const previewImageSrc = previewProgram?.image_url || FALLBACK_IMAGE;

  return (
    <div dir="rtl" className="text-right bg-background min-h-screen pb-14">
      {/* Header Strip */}
      <section className="bg-card border-b border-border/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-foreground flex items-center gap-2">
                <GraduationCap className="h-6 w-6 text-primary" />
                جميع الدورات والبرامج
              </h1>
              <p className="text-sm text-muted-foreground mt-1">
                استعرض البرامج والدورات المعتمدة والمنشورة وسجل في البرنامج المناسب لك.
              </p>
            </div>

            <div className="relative w-full sm:w-80">
              <Search className="h-4 w-4 text-muted-foreground absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ابحث عن دورة أو برنامج..."
                className="w-full h-10 pr-10 pl-4 rounded-xl bg-background border border-border/60 text-sm font-medium text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 transition-all"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {TYPE_CHIPS.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={() => setSelectedType(chip.key)}
                className={cn(
                  'h-8 px-4 rounded-full text-xs font-bold transition-all cursor-pointer border',
                  selectedType === chip.key
                    ? 'bg-primary text-primary-foreground border-primary shadow-xs'
                    : 'bg-card text-muted-foreground border-border/60 hover:bg-secondary hover:text-foreground'
                )}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-8">
        {loading ? (
          <div className="max-w-6xl mx-auto grid sm:grid-cols-2 lg:grid-cols-3 gap-8">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="max-w-[310px] sm:max-w-none mx-auto w-full rounded-2xl bg-card border border-border/70 overflow-hidden shadow-md"
              >
                <div className="aspect-square w-full bg-muted/40 animate-pulse" />
                <div className="p-4 sm:p-5 space-y-3">
                  <div className="h-5 w-2/3 rounded bg-muted/50 animate-pulse" />
                  <div className="h-4 w-full rounded bg-muted/40 animate-pulse" />
                  <div className="h-4 w-1/2 rounded bg-muted/40 animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="rounded-2xl bg-card border border-destructive/30 p-6 text-center shadow-xs">
            <p className="text-sm font-bold text-destructive">{error}</p>
          </div>
        ) : programs.length === 0 ? (
          <div className="rounded-2xl bg-card border border-border/60 p-10 text-center shadow-xs">
            <p className="text-sm font-semibold text-muted-foreground">
              لا توجد برامج متاحة حالياً.
            </p>
          </div>
        ) : (
          <motion.div
            variants={stagger(0.08)}
            initial="hidden"
            animate="visible"
            viewport={viewportOnce}
            className="max-w-6xl mx-auto grid sm:grid-cols-2 lg:grid-cols-3 gap-8 items-stretch"
          >
            {programs.map((p) => {
              const programId = p?._id || p?.id;
              const isRegistrationOpen = p?.is_registration_open !== false;
              const hasPrice = p?.price !== undefined && p?.price !== null && p?.price !== '';
              const numericPrice = Number(p?.price);
              const formattedPrice =
                numericPrice === 0 ? 'مجاني' : `${p?.price} ${p?.currency || 'RWF'}`;
              const descriptionLines = toLineItems(p?.description);

              return (
                <motion.article
                  key={programId}
                  variants={reveal}
                  whileHover={{ y: -4, scale: 1.005 }}
                  transition={{ duration: 0.2 }}
                  className={cn(
                    'group relative max-w-[310px] sm:max-w-none mx-auto w-full rounded-2xl bg-card border border-border/70 overflow-hidden flex flex-col justify-between transition-all duration-300',
                    isRegistrationOpen
                      ? 'shadow-md ring-2 ring-emerald-500/30 hover:ring-emerald-500/70 hover:shadow-xl'
                      : 'shadow-sm opacity-90 hover:opacity-100 hover:shadow-md'
                  )}
                >
                  <div className="absolute top-4 right-4 left-4 z-10 flex items-center justify-between gap-2 pointer-events-none">
                    <RegistrationStatusBadge isOpen={isRegistrationOpen} />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPreviewProgram(p);
                      }}
                      aria-label={`عرض صورة ${p?.title || 'البرنامج'} كاملة`}
                      className="pointer-events-auto inline-flex items-center gap-1 rounded-full bg-black/70 hover:bg-black/85 text-white px-2.5 py-1 text-[11px] font-medium backdrop-blur-xs shadow-sm transition-colors cursor-pointer"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                      <span>تكبير</span>
                    </button>
                  </div>

                  <div>
                    <div
                      onClickCapture={(e) => handleCardImageClick(e, p)}
                      className="aspect-square w-full overflow-hidden relative bg-muted/20 cursor-pointer"
                    >
                      <Image
                        src={p?.image_url || FALLBACK_IMAGE}
                        alt={p?.title || 'برنامج تدريبي'}
                        width={1080}
                        height={1080}
                        className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                    </div>

                    <div className="p-4 sm:p-5">
                      <h2 className="font-display text-base sm:text-lg font-bold line-clamp-1 text-foreground">
                        {p?.title}
                      </h2>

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
                        {p?.date && (
                          <span className="flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5" />
                            <bdi>{p.date}</bdi>
                          </span>
                        )}
                        {p?.duration && (
                          <span className="flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" />
                            {p.duration}
                          </span>
                        )}
                        {p?.audience && (
                          <span className="flex items-center gap-1">
                            <Users className="h-3.5 w-3.5" />
                            {p.audience}
                          </span>
                        )}
                        {p?.type && (
                          <span className="flex items-center gap-1">
                            <Tag className="h-3.5 w-3.5" />
                            {p.type === 'دورة_تدريبية'
                              ? 'دورة تدريبية'
                              : p.type === 'ورشة_عمل'
                              ? 'ورشة عمل'
                              : p.type}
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

                  <div className="px-4 sm:px-5 pb-4 sm:pb-5 pt-0.5">
                    <Link
                      to={programId ? `/programs/${programId}` : '/programs'}
                      className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-brand hover:text-primary transition-colors"
                    >
                      <span>تفاصيل البرنامج والتسجيل</span>
                      <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-1" />
                    </Link>
                  </div>
                </motion.article>
              );
            })}
          </motion.div>
        )}
      </div>

      {/* Lightbox Image Preview */}
      <AnimatePresence>
        {previewProgram && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setPreviewProgram(null)}
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs p-4 sm:p-8 flex items-center justify-center"
            role="dialog"
            aria-modal="true"
            aria-label={previewProgram.title || 'معاينة صورة البرنامج'}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-3xl w-full max-h-[90vh] flex flex-col items-center justify-center"
            >
              <button
                type="button"
                onClick={() => setPreviewProgram(null)}
                className="self-end mb-3 inline-flex items-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
                <span>إغلاق</span>
              </button>

              <div className="w-full max-h-[80vh] flex items-center justify-center overflow-hidden rounded-2xl bg-black/40 shadow-2xl">
                <img
                  src={previewImageSrc}
                  alt={previewProgram.title || 'برنامج تدريبي'}
                  className="max-w-full max-h-[80vh] w-auto h-auto object-contain"
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}