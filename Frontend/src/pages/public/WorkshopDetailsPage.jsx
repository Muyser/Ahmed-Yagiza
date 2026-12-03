import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  Clock, Users, Calendar, MapPin, CheckCircle2,
  BookOpen, ArrowRight, ShieldCheck, Tag, Lock, Sparkles
} from 'lucide-react';
import { format, isValid } from 'date-fns';
import { ar } from 'date-fns/locale';
import Skeleton from '@/components/shared/Skeleton';
import EmptyState from '@/components/shared/EmptyState';
import ProgramEnrollmentModal from '@/components/programs/ProgramEnrollmentModal';
import { toast } from '@/components/ui/use-toast';

const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const safeDate = (dateInput) => {
  if (!dateInput) return null;
  const d = new Date(dateInput.includes('T') ? dateInput : `${dateInput}T12:00:00`);
  return isValid(d) ? d : null;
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

export default function WorkshopDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [workshop, setWorkshop] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [enrollModalOpen, setEnrollModalOpen] = useState(false);

  useEffect(() => {
    let isMounted = true;

    const fetchWorkshopDetails = async () => {
      setIsLoading(true);
      try {
        const res = await fetch(`${apiUrl}/programs/public/${id}`);
        if (!res.ok) throw new Error('فشل في جلب تفاصيل الورشة');

        const data = await res.json();
        const item = data.workshop || data.program || data.item || data;
        if (isMounted) {
          setWorkshop(item);
        }
      } catch (err) {
        console.error('Error fetching workshop details:', err);
        if (isMounted) setError(err.message);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    if (id) {
      fetchWorkshopDetails();
    }

    return () => {
      isMounted = false;
    };
  }, [id]);

  const handleOpenEnrollModal = () => {
    if (workshop?.is_registration_open === false) {
      toast({
        title: 'التسجيل مغلق',
        description: 'التسجيل مغلق حالياً لهذه الورشة.',
        variant: 'destructive',
      });
      return;
    }

    if (!hasAuthToken()) {
      toast({
        title: 'تسجيل الدخول مطلوب',
        description: 'يرجى تسجيل الدخول أولاً لإتمام طلب التسجيل في الورشة.',
        variant: 'destructive',
      });
      navigate('/login', { state: { from: `/workshops/${id}` } });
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

  if (error || !workshop) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-24 sm:py-28 text-center">
        <EmptyState message="عذراً، لم يتم العثور على هذه الورشة أو حدث خطأ في التحميل." />
        <Link
          to="/"
          className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-brand hover:underline"
        >
          <ArrowRight className="h-4 w-4" /> العودة للرئيسية
        </Link>
      </div>
    );
  }

  const workshopDate = safeDate(workshop.date);
  const isRegistrationOpen = workshop.is_registration_open !== false;

  return (
    <div className="min-h-screen py-14 sm:py-24 px-4 sm:px-6">
      <div className="max-w-6xl mx-auto space-y-8 sm:space-y-12">
        {/* زر العودة */}
        <div className="max-w-[340px] sm:max-w-none mx-auto w-full">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowRight className="h-4 w-4" /> العودة للرئيسية
          </Link>
        </div>

        {/* قسم الهيدر والتفاصيل وبطاقة التسجيل */}
        <div className="grid lg:grid-cols-3 gap-6 sm:gap-8 items-start">
          {/* التفاصيل الكبرى (يمين) */}
          <div className="lg:col-span-2 max-w-[340px] sm:max-w-none mx-auto w-full space-y-6">
            <div className="space-y-3 text-center sm:text-right">
              <div className="flex flex-wrap justify-center sm:justify-start items-center gap-2">
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-accent text-accent-foreground shadow-sm">
                  <Tag className="h-3.5 w-3.5" /> {workshop.type || 'ورشة_عمل'}
                </span>
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-primary/10 text-primary shadow-sm">
                  {workshop.modality || 'حضوري / عن بعد'}
                </span>
                {workshop.status && (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 shadow-sm">
                    <ShieldCheck className="h-3.5 w-3.5" /> {workshop.status}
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
                {workshop.title}
              </h1>

              <p className="text-sm sm:text-lg text-muted-foreground leading-relaxed">
                {workshop.description}
              </p>
            </div>

            {/* معلومات سريعة */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
              {workshop.duration && (
                <div className="flex items-center sm:flex-col sm:items-start gap-3.5 sm:gap-3 p-4 sm:p-5 rounded-2xl bg-card shadow-md hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300">
                  <div className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl bg-brand/10 text-brand grid place-items-center shrink-0">
                    <Clock className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-[11px] sm:text-xs font-medium text-muted-foreground">
                      المدة الزمنية
                    </div>
                    <div className="font-display font-bold text-sm sm:text-base text-foreground truncate">
                      {workshop.duration}
                    </div>
                  </div>
                </div>
              )}

              {workshop.audience && (
                <div className="flex items-center sm:flex-col sm:items-start gap-3.5 sm:gap-3 p-4 sm:p-5 rounded-2xl bg-card shadow-md hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300">
                  <div className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl bg-primary/10 text-primary grid place-items-center shrink-0">
                    <Users className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-[11px] sm:text-xs font-medium text-muted-foreground">
                      الجمهور المستهدف
                    </div>
                    <div className="font-display font-bold text-sm sm:text-base text-foreground truncate">
                      {workshop.audience}
                    </div>
                  </div>
                </div>
              )}

              {workshopDate && (
                <div className="flex items-center sm:flex-col sm:items-start gap-3.5 sm:gap-3 p-4 sm:p-5 rounded-2xl bg-card shadow-md hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300">
                  <div className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl bg-gold/15 text-amber-700 grid place-items-center shrink-0">
                    <Calendar className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-[11px] sm:text-xs font-medium text-muted-foreground">
                      تاريخ الانعقاد
                    </div>
                    <div className="font-display font-bold text-sm sm:text-base text-foreground truncate">
                      <bdi>{format(workshopDate, 'd MMMM yyyy', { locale: ar })}</bdi>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* المخرجات والمتطلبات */}
            <div className="grid sm:grid-cols-2 gap-6">
              {workshop.outcomes && workshop.outcomes.length > 0 && (
                <div className="p-5 sm:p-6 rounded-2xl bg-card shadow-md hover:shadow-xl transition-shadow duration-300 space-y-4">
                  <h3 className="font-display font-bold text-base sm:text-lg flex items-center gap-2">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" /> ماذا ستتعلم في هذه الورشة؟
                  </h3>
                  <ul className="space-y-2.5 text-xs sm:text-sm text-muted-foreground">
                    {workshop.outcomes.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 mt-2 shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {workshop.requirements && workshop.requirements.length > 0 && (
                <div className="p-5 sm:p-6 rounded-2xl bg-card shadow-md hover:shadow-xl transition-shadow duration-300 space-y-4">
                  <h3 className="font-display font-bold text-base sm:text-lg flex items-center gap-2">
                    <BookOpen className="h-5 w-5 text-brand shrink-0" /> المتطلبات والأدوات
                  </h3>
                  <ul className="space-y-2.5 text-xs sm:text-sm text-muted-foreground">
                    {workshop.requirements.map((req, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-brand mt-2 shrink-0" />
                        <span>{req}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          {/* بطاقة التسجيل الجانبية (يسار) */}
          <div className="lg:sticky lg:top-24 max-w-[340px] sm:max-w-none mx-auto w-full space-y-6">
            <div className="rounded-2xl bg-card p-5 sm:p-6 space-y-5 shadow-md hover:shadow-xl transition-shadow duration-300">
              <div className="h-44 sm:h-48 overflow-hidden rounded-xl relative shadow-sm">
                <img
                  src={workshop.image_url || 'https://via.placeholder.com/600x400?text=Workshop'}
                  alt={workshop.title}
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs sm:text-sm text-muted-foreground">تكلفة الورشة</span>
                <span className="font-display text-xl sm:text-2xl font-bold text-foreground">
                  {workshop.price === 0 ? 'مجاني' : `${workshop.price} ${workshop.currency || 'RWF'}`}
                </span>
              </div>

              {workshop.trainer_name && (
                <div className="pt-3 text-xs sm:text-sm flex items-center justify-between">
                  <span className="text-muted-foreground">المدرب المحاضر</span>
                  <span className="font-semibold">{workshop.trainer_name}</span>
                </div>
              )}

              {workshop.location && (
                <div className="text-xs sm:text-sm flex items-center justify-between">
                  <span className="text-muted-foreground">المكان / المنصة</span>
                  <span className="font-semibold flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-brand" /> {workshop.location}
                  </span>
                </div>
              )}

              <div className="pt-2">
                {!isRegistrationOpen ? (
                  <div className="w-full py-3.5 px-4 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 font-semibold text-xs sm:text-sm text-center inline-flex items-center justify-center gap-2">
                    <Lock className="h-4 w-4 text-rose-600 shrink-0" />
                    <span>التسجيل مغلق حالياً لهذه الورشة</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleOpenEnrollModal}
                    className="w-full py-3.5 px-4 rounded-xl bg-brand text-white font-semibold text-sm text-center inline-flex items-center justify-center gap-2 hover:bg-brand/90 transition-all shadow-md hover:shadow-lg cursor-pointer"
                  >
                    سجل في الورشة الآن
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <ProgramEnrollmentModal
        isOpen={enrollModalOpen}
        onClose={() => setEnrollModalOpen(false)}
        program={workshop}
        programId={id}
      />
    </div>
  );
}