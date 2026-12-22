import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Clock,
  CheckCircle2,
  XCircle,
  Lock,
  ArrowLeft,
  BookOpen,
  Compass,
  PlayCircle,
} from 'lucide-react';
import Skeleton from '@/components/shared/Skeleton';
import EmptyState from '@/components/shared/EmptyState';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const APPROVED_STATUSES = new Set([
  'approved',
  'active',
  'completed',
  'مقبول',
  'نشط',
  'مكتمل',
]);

const REJECTED_STATUSES = new Set([
  'rejected',
  'cancelled',
  'مرفوض',
  'ملغي',
]);

const getStatusMeta = (rawStatus) => {
  const normalized = String(rawStatus || 'pending_approval').toLowerCase().trim();

  if (REJECTED_STATUSES.has(normalized)) {
    return {
      isApproved: false,
      isRejected: true,
      label: 'مرفوض',
      badgeClass: 'bg-destructive/10 text-destructive border-destructive/20',
      icon: XCircle,
    };
  }

  if (APPROVED_STATUSES.has(normalized)) {
    return {
      isApproved: true,
      isRejected: false,
      label:
        normalized === 'completed' || normalized === 'مكتمل'
          ? 'مكتمل'
          : 'معتمد / نشط',
      badgeClass: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20',
      icon: CheckCircle2,
    };
  }

  return {
    isApproved: false,
    isRejected: false,
    label: 'قيد الانتظار (بانتظار موافقة الإدارة)',
    badgeClass: 'bg-amber-500/15 text-amber-800 border-amber-500/25',
    icon: Clock,
  };
};

export default function StudentCourses() {
  const fetchMyCourses = async () => {
    const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
    const token = userInfo.token || localStorage.getItem('token') || '';
    const res = await fetch(`${API_URL}/enrollments/my-courses`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('فشل في جلب الدورات');
    const data = await res.json();
    return Array.isArray(data)
      ? data
      : data.enrollments || data.courses || data.items || [];
  };

  const { data: enrollments = [], isLoading, error } = useQuery({
    queryKey: ['studentMyCourses'],
    queryFn: fetchMyCourses,
  });

  return (
    <div dir="rtl" className="text-right bg-background min-h-screen pb-14">
      {/* Header Strip */}
      <section className="bg-card border-b border-border/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-foreground flex items-center gap-2">
              <BookOpen className="h-6 w-6 text-primary" />
              دوراتي التدريبية
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              جميع الدورات التي قدمت طلب انضمام إليها أو انضممت إليها.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <Link
              to="/student/dashboard"
              className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl border border-border/60 bg-background text-foreground text-sm font-semibold hover:bg-secondary transition-colors"
            >
              لوحة التحكم
            </Link>
            <Link
              to="/programs"
              className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-brand transition-colors"
            >
              <Compass className="w-4 h-4" />
              استكشاف البرامج
            </Link>
          </div>
        </div>
      </section>

      {/* Main List */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-8">
        <section className="bg-card rounded-2xl border border-border/60 overflow-hidden shadow-xs">
          <div className="px-5 py-4 border-b border-border/60 flex items-center justify-between">
            <h2 className="text-base font-bold text-foreground">
              الدورات ({enrollments.length})
            </h2>
          </div>

          {isLoading ? (
            <div className="p-5 space-y-3">
              {[1, 2].map((i) => (
                <Skeleton key={i} className="h-20 rounded-xl" />
              ))}
            </div>
          ) : error ? (
            <div className="p-8 text-center">
              <EmptyState message={error.message || 'تعذر تحميل دوراتك حالياً.'} />
            </div>
          ) : enrollments.length === 0 ? (
            <div className="p-8 text-center space-y-4">
              <EmptyState message="لا توجد دورات مسجلة." />
              <Link
                to="/programs"
                className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl bg-primary text-primary-foreground text-sm font-bold hover:bg-brand transition-colors"
              >
                تصفح الدورات المتاحة
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-border/60">
              {enrollments.map((en) => {
                const course = en.course || en.program || {};
                const courseId = course.id || course._id;
                const enrollmentId = en.id || en._id;
                const statusMeta = getStatusMeta(en.status || en.enrollment_status);
                const StatusIcon = statusMeta.icon;
                const progress = Math.min(100, en.progress || 0);

                return (
                  <div
                    key={enrollmentId}
                    className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-secondary/40 transition-colors"
                  >
                    <div className="flex items-start gap-4 min-w-0 flex-1">
                      {course.image_url && (
                        <img
                          src={course.image_url}
                          alt={course.title || 'برنامج تدريبي'}
                          className="w-24 h-16 rounded-xl object-cover border border-border/60 shrink-0 hidden sm:block"
                        />
                      )}

                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm sm:text-base text-foreground">
                            {course.title || 'برنامج تدريبي'}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusMeta.badgeClass}`}
                          >
                            <StatusIcon className="h-3.5 w-3.5 shrink-0" />
                            <span>{statusMeta.label}</span>
                          </span>
                        </div>

                        {statusMeta.isApproved ? (
                          <div className="space-y-1 max-w-sm">
                            <div className="text-xs text-muted-foreground">
                              التقدم:{' '}
                              <span className="font-bold text-foreground">{progress}%</span>
                            </div>
                            <div className="w-full h-1.5 bg-secondary rounded-full overflow-hidden">
                              <div
                                className="h-full bg-primary rounded-full transition-all"
                                style={{ width: `${progress}%` }}
                              />
                            </div>
                          </div>
                        ) : statusMeta.isRejected ? (
                          <div className="text-xs text-destructive">
                            {en.rejection_reason ||
                              'لم يتم اعتماد طلب التسجيل من الإدارة.'}
                          </div>
                        ) : (
                          <div className="text-xs text-muted-foreground">
                            تم استلام طلبك وهو بانتظار مراجعة الإدارة أو المدرب لتفعيل دخول الفصول.
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      {courseId && (
                        <Link
                          to={`/programs/${courseId}`}
                          className="text-xs font-semibold text-muted-foreground hover:text-foreground px-2.5 py-1.5 rounded-xl hover:bg-secondary transition-colors"
                        >
                          صفحة الدورة
                        </Link>
                      )}

                      {statusMeta.isApproved ? (
                        <Link
                          to={`/student/classroom/${enrollmentId}`}
                          className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-brand transition-colors"
                        >
                          <PlayCircle className="h-4 w-4" />
                          <span>دخول الفصول</span>
                          <ArrowLeft className="h-3.5 w-3.5" />
                        </Link>
                      ) : (
                        <span
                          title={
                            statusMeta.isRejected
                              ? 'الطلب مرفوض'
                              : 'يتطلب موافقة الإدارة لدخول الفصول'
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-secondary text-muted-foreground text-xs font-semibold cursor-not-allowed"
                        >
                          <Lock className="h-3.5 w-3.5" />
                          <span>
                            {statusMeta.isRejected ? 'مرفوض' : 'بانتظار الموافقة'}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}