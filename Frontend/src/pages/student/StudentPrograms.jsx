import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  Clock,
  Calendar,
  ArrowLeft,
  Loader2,
  GraduationCap,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const TYPE_CHIPS = [
  { key: 'all', label: 'الكل' },
  { key: 'دورة_تدريبية', label: 'دورات تدريبية' },
  { key: 'ورشة_عمل', label: 'ورش عمل' },
];

export default function StudentPrograms() {
  const [programs, setPrograms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [selectedType, setSelectedType] = useState('all');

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

  return (
    <div className="space-y-5 dir-rtl text-right">
      {/* العنوان والبحث والفلترة */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-extrabold text-foreground flex items-center gap-2">
            <GraduationCap className="h-5 w-5 text-primary" />
            جميع الدورات والبرامج
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            استعرض البرامج والدورات المعتمدة والمنشورة وسجل في البرنامج المناسب لك.
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="h-4 w-4 text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث عن دورة أو برنامج..."
            className="w-full h-9 pr-9 pl-3 rounded-xl bg-card border border-border/60 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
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
              'h-8 px-3.5 rounded-xl text-xs font-bold transition-all cursor-pointer',
              selectedType === chip.key
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'bg-card text-muted-foreground hover:text-foreground border border-border/50'
            )}
          >
            {chip.label}
          </button>
        ))}
      </div>

      {/* شبكة البطاقات المدمجة */}
      {loading ? (
        <div className="py-12 flex items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      ) : error ? (
        <div className="rounded-2xl bg-card p-6 text-center shadow-xs">
          <p className="text-xs sm:text-sm font-bold text-destructive">{error}</p>
        </div>
      ) : programs.length === 0 ? (
        <div className="rounded-2xl bg-card p-8 text-center shadow-xs">
          <p className="text-xs font-semibold text-muted-foreground">
            لا توجد برامج متاحة حالياً.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {programs.map((prog) => {
            const progId = prog._id || prog.id;
            const isPaid = Number(prog.price) > 0;
            const currencyLabel = prog.currency || 'RWF';

            return (
              <div
                key={progId}
                className="rounded-2xl bg-card border border-border/50 overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="h-32 sm:h-36 w-full overflow-hidden bg-secondary/40">
                    <img
                      src={prog.image_url || 'https://via.placeholder.com/600x400?text=Program'}
                      alt={prog.title}
                      className="h-full w-full object-cover"
                    />
                  </div>

                  <div className="p-3.5 sm:p-4 pb-2 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-foreground" dir="ltr">
                        {!isPaid ? 'مجاني' : `${currencyLabel} ${prog.price}`}
                      </span>

                      <div className="flex items-center gap-1 flex-wrap justify-end">
                        {prog.type && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/10 text-primary">
                            {prog.type === 'دورة_تدريبية'
                              ? 'دورة تدريبية'
                              : prog.type === 'ورشة_عمل'
                              ? 'ورشة عمل'
                              : prog.type}
                          </span>
                        )}
                        {prog.modality && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-secondary text-muted-foreground">
                            {prog.modality}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="space-y-0.5">
                      <h2 className="font-display font-bold text-sm text-foreground line-clamp-1">
                        {prog.title}
                      </h2>
                      <p className="text-[11px] text-muted-foreground line-clamp-1">
                        {prog.description}
                      </p>
                    </div>

                    <div className="pt-1 flex items-center justify-between gap-2 text-[11px] text-muted-foreground font-medium">
                      {prog.date && (
                        <span className="inline-flex items-center gap-1 truncate">
                          <bdi>{prog.date}</bdi>
                          <Calendar className="h-3 w-3 text-muted-foreground/80 shrink-0" />
                        </span>
                      )}
                      {prog.duration && (
                        <span className="inline-flex items-center gap-1 truncate">
                          <span>{prog.duration}</span>
                          <Clock className="h-3 w-3 text-muted-foreground/80 shrink-0" />
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="px-3.5 sm:px-4 pb-3.5 sm:pb-4 pt-1.5">
                  <Link
                    to={`/programs/${progId}`}
                    className="w-full h-9 px-3 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all"
                  >
                    <span>عرض التفاصيل والتسجيل</span>
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}