import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Clock,
  Users,
  Calendar,
  MapPin,
  CheckCircle2,
  BookOpen,
  Video,
  FileText,
  ArrowRight,
  Tag,
  ChevronDown,
  Lock,
  Sparkles,
  X,
  ZoomIn,
} from 'lucide-react';
import Skeleton from '@/components/shared/Skeleton';
import EmptyState from '@/components/shared/EmptyState';
import ProgramEnrollmentModal from '@/components/programs/ProgramEnrollmentModal';
import { toast } from '@/components/ui/use-toast';

const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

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

const hasAuthToken = () => {
  try {
    const raw = localStorage.getItem('userInfo');
    const parsed = raw ? JSON.parse(raw) : {};
    return Boolean(
      parsed?.token ||
        localStorage.getItem('token') ||
        localStorage.getItem('authToken')
    );
  } catch {
    return Boolean(localStorage.getItem('token') || localStorage.getItem('authToken'));
  }
};

export default function ProgramDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [program, setProgram] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [openSections, setOpenSections] = useState({ 0: true });
  const [enrollModalOpen, setEnrollModalOpen] = useState(false);
  const [imagePreviewOpen, setImagePreviewOpen] = useState(false);

  const toggleSection = (idx) => {
    setOpenSections((prev) => ({
      ...prev,
      [idx]: !prev[idx],
    }));
  };

  useEffect(() => {
    if (!imagePreviewOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setImagePreviewOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [imagePreviewOpen]);

  useEffect(() => {
    let isMounted = true;

    const fetchProgramDetails = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const res = await fetch(`${apiUrl}/programs/public/${id}`);
        if (!res.ok) throw new Error('فشل في جلب تفاصيل البرنامج');

        const data = await res.json();
        const item = data.program || data.item || data;
        if (isMounted) {
          setProgram(item);
        }
      } catch (err) {
        console.error('Error fetching program details:', err);
        if (isMounted) setError(err.message);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    if (id) {
      fetchProgramDetails();
    }

    return () => {
      isMounted = false;
    };
  }, [id]);

  const handleOpenEnrollModal = () => {
    if (program?.is_registration_open === false) {
      toast({
        title: 'التسجيل مغلق',
        description: 'التسجيل مغلق حالياً لهذا البرنامج.',
        variant: 'destructive',
      });
      return;
    }

    if (!hasAuthToken()) {
      toast({
        title: 'تسجيل الدخول مطلوب',
        description: 'يرجى تسجيل الدخول أولاً لإتمام طلب التسجيل في البرنامج.',
        variant: 'destructive',
      });
      navigate('/login', { state: { from: `/programs/${id}` } });
      return;
    }
    setEnrollModalOpen(true);
  };

  if (isLoading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24 space-y-8">
        <div className="max-w-[340px] sm:max-w-none mx-auto w-full space-y-8">
          <Skeleton className="h-64 sm:h-80 w-full rounded-2xl shadow-md" />
          <div className="grid lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 space-y-4">
              <Skeleton className="h-9 w-3/4 rounded-xl" />
              <Skeleton className="h-24 w-full rounded-xl" />
              <Skeleton className="h-52 w-full rounded-2xl shadow-md" />
            </div>
            <div className="space-y-4">
              <Skeleton className="h-72 w-full rounded-2xl shadow-md" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error || !program) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-24 sm:py-28 text-center">
        <EmptyState message="عذراً، لم يتم العثور على هذا البرنامج أو حدث خطأ في التحميل." />
        <Link
          to="/"
          className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-brand hover:underline"
        >
          <ArrowRight className="h-4 w-4" /> العودة للرئيسية
        </Link>
      </div>
    );
  }

  const totalLectures =
    program.sections?.reduce((acc, sec) => acc + (sec.lectures?.length || 0), 0) || 0;
  const isPaid = Number(program.price) > 0;
  const currencyLabel = program.currency || 'RWF';
  const isRegistrationOpen = program.is_registration_open !== false;
  const displayImage =
    program.image_url || 'https://via.placeholder.com/1080x1080?text=Program';

  const descriptionLines = toLineItems(program.description);
  const outcomeLines = toLineItems(program.outcomes);
  const requirementLines = toLineItems(program.requirements);

  return (
    <div className="min-h-screen py-14 sm:py-24 px-4 sm:px-6">
      <div className="max-w-6xl mx-auto space-y-8 sm:space-y-12">
        {/* زر العودة */}
        <div className="max-w-[340px] sm:max-w-none mx-auto w-full">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowRight className="h-4 w-4" /> العودة للبرامج
          </Link>
        </div>

        {/* قسم الهيدر والتفاصيل وبطاقة التسجيل */}
        <div className="grid lg:grid-cols-3 gap-6 sm:gap-8 items-start">
          {/* التفاصيل الكبرى */}
          <div className="lg:col-span-2 max-w-[340px] sm:max-w-none mx-auto w-full space-y-6">
            <div className="space-y-3 text-center sm:text-right">
              <div className="flex flex-wrap justify-center sm:justify-start items-center gap-2">
                {program.type && (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-accent text-accent-foreground shadow-sm">
                    <Tag className="h-3.5 w-3.5" /> {program.type}
                  </span>
                )}
                {program.modality && (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-primary/10 text-primary shadow-sm">
                    {program.modality}
                  </span>
                )}
                {isRegistrationOpen ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-600 text-white shadow-sm">
                    <Sparkles className="h-3.5 w-3.5" /> التسجيل مفتوح
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 shadow-sm">
                    <Lock className="h-3.5 w-3.5 text-rose-600" /> التسجيل مغلق
                  </span>
                )}
              </div>

              <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight">
                {program.title}
              </h1>

              {descriptionLines.length > 0 && (
                <ul className="space-y-2 text-sm sm:text-lg text-muted-foreground leading-relaxed text-right">
                  {descriptionLines.map((line, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="h-2 w-2 rounded-full bg-brand mt-2.5 shrink-0" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* معلومات سريعة */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
              {program.duration && (
                <div className="flex items-center sm:flex-col sm:items-start gap-3.5 sm:gap-3 p-4 sm:p-5 rounded-2xl bg-card shadow-md hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300">
                  <div className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl bg-brand/10 text-brand grid place-items-center shrink-0">
                    <Clock className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-[11px] sm:text-xs font-medium text-muted-foreground">
                      المدة الزمنية
                    </div>
                    <div className="font-display font-bold text-sm sm:text-base text-foreground truncate">
                      {program.duration}
                    </div>
                  </div>
                </div>
              )}

              {program.audience && (
                <div className="flex items-center sm:flex-col sm:items-start gap-3.5 sm:gap-3 p-4 sm:p-5 rounded-2xl bg-card shadow-md hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300">
                  <div className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl bg-primary/10 text-primary grid place-items-center shrink-0">
                    <Users className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-[11px] sm:text-xs font-medium text-muted-foreground">
                      الجمهور المستهدف
                    </div>
                    <div className="font-display font-bold text-sm sm:text-base text-foreground truncate">
                      {program.audience}
                    </div>
                  </div>
                </div>
              )}

              {program.date && (
                <div className="flex items-center sm:flex-col sm:items-start gap-3.5 sm:gap-3 p-4 sm:p-5 rounded-2xl bg-card shadow-md hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300">
                  <div className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl bg-gold/15 text-amber-700 grid place-items-center shrink-0">
                    <Calendar className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-[11px] sm:text-xs font-medium text-muted-foreground">
                      تاريخ البدء
                    </div>
                    <div className="font-display font-bold text-sm sm:text-base text-foreground truncate">
                      <bdi>{program.date}</bdi>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* المخرجات والمتطلبات */}
            <div className="grid sm:grid-cols-2 gap-6">
              {outcomeLines.length > 0 && (
                <div className="p-5 sm:p-6 rounded-2xl bg-card shadow-md hover:shadow-xl transition-shadow duration-300 space-y-4">
                  <h3 className="font-display font-bold text-base sm:text-lg flex items-center gap-2">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" /> ماذا ستتعلم؟
                  </h3>
                  <ul className="space-y-2.5 text-xs sm:text-sm text-muted-foreground">
                    {outcomeLines.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 mt-2 shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {requirementLines.length > 0 && (
                <div className="p-5 sm:p-6 rounded-2xl bg-card shadow-md hover:shadow-xl transition-shadow duration-300 space-y-4">
                  <h3 className="font-display font-bold text-base sm:text-lg flex items-center gap-2">
                    <BookOpen className="h-5 w-5 text-brand shrink-0" /> متطلبات البرنامج
                  </h3>
                  <ul className="space-y-2.5 text-xs sm:text-sm text-muted-foreground">
                    {requirementLines.map((req, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-brand mt-2 shrink-0" />
                        <span>{req}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* محاور أو أقسام البرنامج */}
            {program.sections && program.sections.length > 0 && (
              <div className="space-y-4 pt-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-xl sm:text-2xl font-bold">محتوى البرنامج</h2>
                  <span className="text-xs sm:text-sm text-muted-foreground font-medium">
                    {program.sections.length} أقسام • {totalLectures} دروس
                  </span>
                </div>

                <div className="space-y-3">
                  {program.sections.map((sec, sIdx) => {
                    const isOpen = !!openSections[sIdx];
                    return (
                      <div
                        key={sec._id || sIdx}
                        className="rounded-2xl bg-card shadow-md hover:shadow-xl transition-shadow duration-300 overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => toggleSection(sIdx)}
                          aria-expanded={isOpen}
                          className="w-full p-4 sm:p-5 flex items-center justify-between gap-3 text-right hover:bg-accent/30 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 sm:gap-3">
                            <ChevronDown
                              className={`h-4 w-4 sm:h-5 sm:w-5 text-brand shrink-0 transition-transform duration-300 ${
                                isOpen ? 'rotate-180' : ''
                              }`}
                            />
                            <span className="font-display font-bold text-sm sm:text-base text-foreground">
                              القسم {sIdx + 1}: {sec.title}
                            </span>
                          </div>
                          <span className="text-xs font-medium text-muted-foreground shrink-0 bg-accent/60 px-2.5 py-1 rounded-full">
                            {sec.lectures?.length || 0} دروس
                          </span>
                        </button>

                        <AnimatePresence initial={false}>
                          {isOpen && sec.lectures && sec.lectures.length > 0 && (
                            <motion.div
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: 'auto', opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              transition={{ duration: 0.25, ease: 'easeInOut' }}
                              className="overflow-hidden"
                            >
                              <div className="px-4 sm:px-5 pb-4 sm:pb-5 pt-1 space-y-2">
                                {sec.lectures.map((lec, lIdx) => (
                                  <div
                                    key={lec._id || lIdx}
                                    className="flex items-center justify-between gap-2 text-xs sm:text-sm py-2.5 px-3.5 rounded-xl bg-accent/45 hover:bg-accent/70 transition-colors"
                                  >
                                    <span className="flex items-center gap-2.5 text-foreground/90 font-medium">
                                      {lec.type === 'فيديو' ? (
                                        <Video className="h-4 w-4 text-brand shrink-0" />
                                      ) : (
                                        <FileText className="h-4 w-4 text-blue-600 shrink-0" />
                                      )}
                                      <span>{lec.title}</span>
                                    </span>
                                    {lec.duration && (
                                      <span className="text-xs text-muted-foreground shrink-0">
                                        <bdi>{lec.duration}</bdi>
                                      </span>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* بطاقة التسجيل الجانبية */}
          <div className="lg:sticky lg:top-24 max-w-[340px] sm:max-w-none mx-auto w-full space-y-6">
            <div className="rounded-2xl bg-card p-5 sm:p-6 space-y-5 shadow-md hover:shadow-xl transition-shadow duration-300">
              <button
                type="button"
                onClick={() => setImagePreviewOpen(true)}
                className="group/img block aspect-square w-full overflow-hidden rounded-xl relative shadow-sm bg-muted/20 cursor-zoom-in text-right"
                aria-label="عرض الصورة الكاملة للبرنامج"
              >
                <img
                  src={displayImage}
                  alt={program.title}
                  width={1080}
                  height={1080}
                  className="h-full w-full object-cover object-center transition-transform duration-300 group-hover/img:scale-[1.03]"
                />
                <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-black/70 text-white px-3 py-1 text-xs font-medium backdrop-blur-xs">
                  <ZoomIn className="h-3.5 w-3.5" />
                  <span>عرض الصورة كاملة</span>
                </span>
              </button>

              <div className="flex items-center justify-between">
                <span className="text-xs sm:text-sm text-muted-foreground">تكلفة البرنامج</span>
                <span className="font-display text-xl sm:text-2xl font-bold text-foreground">
                  {!isPaid ? 'مجاني' : `${program.price} ${currencyLabel}`}
                </span>
              </div>

              {program.trainer_name && (
                <div className="pt-3 text-xs sm:text-sm flex items-center justify-between">
                  <span className="text-muted-foreground">المدرب المشرف</span>
                  <span className="font-semibold">{program.trainer_name}</span>
                </div>
              )}

              {program.location && (
                <div className="text-xs sm:text-sm flex items-center justify-between">
                  <span className="text-muted-foreground">المكان / المنصة</span>
                  <span className="font-semibold flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-brand" /> {program.location}
                  </span>
                </div>
              )}

              <div className="pt-2">
                {!isRegistrationOpen ? (
                  <div className="w-full py-3.5 px-4 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 font-semibold text-xs sm:text-sm text-center inline-flex items-center justify-center gap-2">
                    <Lock className="h-4 w-4 text-rose-600 shrink-0" />
                    <span>التسجيل مغلق حالياً لهذا البرنامج</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleOpenEnrollModal}
                    className="w-full py-3.5 px-4 rounded-xl bg-brand text-white font-semibold text-sm text-center inline-flex items-center justify-center gap-2 hover:bg-brand/90 transition-all shadow-md hover:shadow-lg cursor-pointer"
                  >
                    سجل في البرنامج الآن
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* نافذة عرض الصورة الكاملة بوضوح */}
      <AnimatePresence>
        {imagePreviewOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setImagePreviewOpen(false)}
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs p-4 sm:p-8 flex items-center justify-center"
            role="dialog"
            aria-modal="true"
            aria-label={program.title || 'معاينة صورة البرنامج'}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-3xl w-full max-h-[90vh] flex flex-col items-center justify-center"
            >
              <button
                type="button"
                onClick={() => setImagePreviewOpen(false)}
                className="self-end mb-3 inline-flex items-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
                <span>إغلاق</span>
              </button>

              <div className="w-full max-h-[80vh] flex items-center justify-center overflow-hidden rounded-2xl bg-black/40 shadow-2xl">
                <img
                  src={displayImage}
                  alt={program.title}
                  className="max-w-full max-h-[80vh] w-auto h-auto object-contain"
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <ProgramEnrollmentModal
        isOpen={enrollModalOpen}
        onClose={() => setEnrollModalOpen(false)}
        program={program}
        programId={id}
      />
    </div>
  );
}