import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  CheckCircle,
  Clock,
  PlayCircle,
  Sparkles,
  ArrowLeft,
  Compass,
} from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import Panel from '@/components/shared/Panel';
import Skeleton from '@/components/shared/Skeleton';
import EmptyState from '@/components/shared/EmptyState';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

function readStoredUser() {
  for (const key of ['userInfo', 'user']) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return parsed.user && typeof parsed.user === 'object' ? parsed.user : parsed;
      }
    } catch {
      // ignore malformed JSON
    }
  }
  return {};
}

function getDisplayName(user, stored) {
  const candidates = [
    user?.full_name,
    user?.fullName,
    user?.name,
    user?.profile?.full_name,
    user?.profile?.name,
    [user?.first_name, user?.last_name].filter(Boolean).join(' '),
    [user?.firstName, user?.lastName].filter(Boolean).join(' '),
    stored?.full_name,
    stored?.fullName,
    stored?.name,
    stored?.profile?.full_name,
    stored?.profile?.name,
    [stored?.first_name, stored?.last_name].filter(Boolean).join(' '),
    [stored?.firstName, stored?.lastName].filter(Boolean).join(' '),
  ];

  for (const c of candidates) {
    const cleaned = String(c || '').trim();
    if (cleaned) return cleaned;
  }

  const email = user?.email || stored?.email || '';
  if (email.includes('@')) return email.split('@')[0];
  return 'طالبنا';
}

export default function StudentDashboard() {
  const { user } = useAuth();
  const [storageTick, setStorageTick] = useState(0);

  useEffect(() => {
    const onStorage = () => setStorageTick((t) => t + 1);
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const fetchStudentStats = async () => {
    const stored = readStoredUser();
    const token =
      stored?.token ||
      stored?.accessToken ||
      localStorage.getItem('token') ||
      localStorage.getItem('authToken') ||
      '';
    const res = await fetch(`${API_URL}/enrollments/stats`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('فشل في جلب إحصائيات الطالب');
    return res.json();
  };

  const { data = {}, isLoading } = useQuery({
    queryKey: ['studentDashboardStats'],
    queryFn: fetchStudentStats,
  });

  const stats = data.stats || {};
  const myEnrollments = data.my_enrollments || [];

  const displayName = useMemo(() => {
    void storageTick;
    return getDisplayName(user, readStoredUser());
  }, [user, storageTick]);

  const activeEnrollment =
    myEnrollments.find((en) => en.status === 'active') || myEnrollments[0];

  const getStatusLabel = (status) => {
    if (status === 'active') return 'نشط';
    if (status === 'completed') return 'مكتمل';
    if (status === 'pending_approval') return 'قيد مراجعة الإرسال';
    return status || 'غير محدد';
  };

  const statItems = [
    {
      label: 'إجمالي التسجيلات',
      shortLabel: 'التسجيلات',
      value: stats.total_enrollments || 0,
      icon: BookOpen,
    },
    {
      label: 'الدورات النشطة',
      shortLabel: 'النشطة',
      value: stats.active_courses || 0,
      icon: Clock,
    },
    {
      label: 'الدورات المكتملة',
      shortLabel: 'المكتملة',
      value: stats.completed_courses || 0,
      icon: CheckCircle,
    },
  ];

  return (
    <div dir="rtl" className="text-right bg-background min-h-screen pb-14 overflow-x-hidden">
      {/* Welcome Strip (Identity & dropdown live in the global header) */}
      <section className="bg-card border-b border-border/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-7 sm:py-9 flex flex-col md:flex-row md:items-center md:justify-between gap-5">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl lg:text-[28px] font-extrabold text-foreground leading-snug tracking-tight">
              مرحباً بعودتك، <bdi>{displayName}</bdi>
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1.5 leading-relaxed">
              تابع دوراتك وبرامجك أو استمر في استكشاف الموقع العام.
            </p>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 flex-wrap shrink-0">
            <Link
              to="/programs"
              className="inline-flex items-center gap-2 px-4 sm:px-5 h-11 rounded-xl border border-border/70 bg-background text-foreground text-xs sm:text-sm font-semibold hover:bg-secondary transition-colors whitespace-nowrap shadow-2xs"
            >
              <Compass className="w-4 h-4 text-primary shrink-0" />
              <span>استكشاف البرامج</span>
            </Link>
            <Link
              to="/student/programs"
              className="inline-flex items-center gap-2 px-4 sm:px-5 h-11 rounded-xl bg-primary text-primary-foreground text-xs sm:text-sm font-semibold hover:bg-brand transition-colors whitespace-nowrap shadow-xs"
            >
              <span>برامجي</span>
              <ArrowLeft className="w-4 h-4 shrink-0" />
            </Link>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 space-y-8">
        {/* Stats Row (stays in 1 row on small phones) */}
        <div className="grid grid-cols-3 gap-2 sm:gap-4">
          {statItems.map(({ label, shortLabel, value, icon: Icon }) => (
            <div
              key={label}
              className="rounded-2xl bg-card border border-border/60 px-2.5 py-3 sm:p-5 flex items-center justify-between gap-1.5 min-w-0 shadow-xs"
            >
              <div className="min-w-0">
                <div className="text-[10px] sm:text-xs font-medium text-muted-foreground truncate">
                  <span className="sm:hidden">{shortLabel}</span>
                  <span className="hidden sm:inline">{label}</span>
                </div>
                <div className="text-base sm:text-2xl font-extrabold text-foreground leading-tight mt-0.5 tabular-nums">
                  {value}
                </div>
              </div>
              <div className="h-7 w-7 sm:h-10 sm:w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Icon className="h-3.5 w-3.5 sm:h-5 sm:w-5" />
              </div>
            </div>
          ))}
        </div>

        {/* Continue Learning Spotlight */}
        {!isLoading && activeEnrollment && (
          <Panel title="متابعة التعلم">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-primary">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>متابعة التعلم</span>
                </div>
                <h2 className="text-base sm:text-lg font-bold text-foreground">
                  {activeEnrollment.course?.title || 'دورة تدريبية'}
                </h2>
                <div className="flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
                  <span>الحالة: {getStatusLabel(activeEnrollment.status)}</span>
                  <span>•</span>
                  <span>نسبة الإنجاز: {activeEnrollment.progress || 0}%</span>
                </div>
                <div className="w-full sm:w-72 h-2 bg-secondary rounded-full overflow-hidden mt-2">
                  <div
                    className="h-full bg-primary rounded-full transition-all"
                    style={{ width: `${Math.min(100, activeEnrollment.progress || 0)}%` }}
                  />
                </div>
              </div>

              {activeEnrollment.status === 'active' ? (
                <Link
                  to={`/student/classroom/${activeEnrollment.id || activeEnrollment._id}`}
                  className="inline-flex items-center justify-center gap-2 px-5 h-11 rounded-xl bg-primary text-primary-foreground text-sm font-bold hover:bg-brand transition-colors shrink-0"
                >
                  <PlayCircle className="w-4 h-4" />
                  <span>متابعة الدورة</span>
                </Link>
              ) : (
                <Link
                  to="/student/courses"
                  className="inline-flex items-center justify-center gap-2 px-4 h-11 rounded-xl border border-border/60 bg-background text-foreground text-sm font-bold hover:bg-secondary transition-colors shrink-0"
                >
                  <span>عرض التفاصيل</span>
                </Link>
              )}
            </div>
          </Panel>
        )}

        {/* Enrolled Courses Grid */}
        <Panel title="دوراتي المسجلة">
          <div className="flex items-center justify-between gap-3 mb-5">
            <span className="text-xs text-muted-foreground">آخر التسجيلات النشطة</span>
            <Link
              to="/student/courses"
              className="text-xs font-bold text-primary hover:underline"
            >
              عرض كل الدورات
            </Link>
          </div>

          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[1, 2].map((i) => (
                <Skeleton key={i} className="h-32 rounded-2xl" />
              ))}
            </div>
          ) : myEnrollments.length === 0 ? (
            <div className="py-6 text-center space-y-4">
              <EmptyState message="لم تقم بالتسجيل في أي دورة تدريبية بعد. استعرض الدورات المتاحة وانضم إليها." />
              <Link
                to="/programs"
                className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl bg-primary text-primary-foreground text-sm font-bold hover:bg-brand transition-colors"
              >
                <span>تصفح البرامج والدورات</span>
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {myEnrollments.map((en) => {
                const course = en.course || {};
                const enrollmentId = en.id || en._id;
                const progress = Math.min(100, en.progress || 0);

                return (
                  <div
                    key={enrollmentId}
                    className="rounded-2xl bg-background border border-border/60 p-4 flex flex-col justify-between gap-4 hover:border-primary/40 transition-colors"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-bold text-sm sm:text-base text-foreground line-clamp-2">
                          {course.title || 'دورة تدريبية'}
                        </h3>
                        <span
                          className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full shrink-0 ${
                            en.status === 'active'
                              ? 'bg-emerald-500/10 text-emerald-700'
                              : 'bg-amber-500/15 text-amber-800'
                          }`}
                        >
                          {getStatusLabel(en.status)}
                        </span>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>نسبة الإنجاز</span>
                          <span className="font-bold text-foreground">{progress}%</span>
                        </div>
                        <div className="w-full h-1.5 bg-secondary rounded-full overflow-hidden">
                          <div
                            className="h-full bg-primary rounded-full transition-all"
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-border/60">
                      {en.status === 'active' ? (
                        <Link
                          to={`/student/classroom/${enrollmentId}`}
                          className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-brand transition-colors"
                        >
                          <PlayCircle className="w-4 h-4" />
                          <span>متابعة الدورة</span>
                        </Link>
                      ) : (
                        <span className="text-xs font-bold text-amber-700">
                          بانتظار التفعيل
                        </span>
                      )}

                      {(course.id || course._id) && (
                        <Link
                          to={`/programs/${course.id || course._id}`}
                          className="text-xs font-semibold text-muted-foreground hover:text-foreground"
                        >
                          صفحة البرنامج
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>

        {/* Quick Site Links */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Link
            to="/programs"
            className="rounded-2xl bg-card border border-border/60 p-4 hover:border-primary/40 transition-colors"
          >
            <div className="font-bold text-sm text-foreground">برامجي والدورات</div>
            <div className="text-xs text-muted-foreground mt-1">استعرض جميع البرامج المتاحة للتسجيل.</div>
          </Link>
          <Link
            to="/workshops"
            className="rounded-2xl bg-card border border-border/60 p-4 hover:border-primary/40 transition-colors"
          >
            <div className="font-bold text-sm text-foreground">الورش التدريبية</div>
            <div className="text-xs text-muted-foreground mt-1">انضم إلى الورش التطبيقية والجلسات القادمة.</div>
          </Link>
          <Link
            to="/live"
            className="rounded-2xl bg-card border border-border/60 p-4 hover:border-primary/40 transition-colors"
          >
            <div className="font-bold text-sm text-foreground">القاعة المباشرة</div>
            <div className="text-xs text-muted-foreground mt-1">تحقق من البث المباشر والقاعات المتاحة.</div>
          </Link>
        </section>
      </div>
    </div>
  );
}