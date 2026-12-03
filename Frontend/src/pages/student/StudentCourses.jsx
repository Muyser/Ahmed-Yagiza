import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Clock, CheckCircle2, XCircle, Lock, ArrowLeft } from 'lucide-react';
import PageHeader from '@/components/shared/PageHeader';
import Panel from '@/components/shared/Panel';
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
      badgeClass: 'bg-red-500/10 text-red-700',
      icon: XCircle,
    };
  }

  if (APPROVED_STATUSES.has(normalized)) {
    return {
      isApproved: true,
      isRejected: false,
      label: normalized === 'completed' || normalized === 'مكتمل' ? 'مكتمل' : 'معتمد / نشط',
      badgeClass: 'bg-emerald-500/10 text-emerald-700',
      icon: CheckCircle2,
    };
  }

  return {
    isApproved: false,
    isRejected: false,
    label: 'قيد الانتظار (بانتظار موافقة الإدارة)',
    badgeClass: 'bg-amber-500/15 text-amber-800',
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
    return Array.isArray(data) ? data : data.enrollments || data.courses || data.items || [];
  };

  const { data: enrollments = [], isLoading, error } = useQuery({
    queryKey: ['studentMyCourses'],
    queryFn: fetchMyCourses,
  });

  return (
    <div className="space-y-8 dir-rtl text-right">
      <PageHeader
        title="دوراتي التدريبية"
        subtitle="جميع الدورات التي قدمت طلب انضمام إليها أو انضممت إليها."
      />

      <Panel title={`الدورات (${enrollments.length})`}>
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2].map((i) => (
              <Skeleton key={i} className="h-16 rounded-2xl" />
            ))}
          </div>
        ) : error ? (
          <EmptyState message={error.message || 'تعذر تحميل دوراتك حالياً.'} />
        ) : enrollments.length === 0 ? (
          <EmptyState message="لا توجد دورات مسجلة." />
        ) : (
          <div className="divide-y divide-border/60">
            {enrollments.map((en) => {
              const course = en.course || en.program || {};
              const enrollmentId = en.id || en._id;
              const statusMeta = getStatusMeta(en.status || en.enrollment_status);
              const StatusIcon = statusMeta.icon;

              return (
                <div
                  key={enrollmentId}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-foreground">
                        {course.title || 'برنامج تدريبي'}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${statusMeta.badgeClass}`}
                      >
                        <StatusIcon className="h-3.5 w-3.5 shrink-0" />
                        <span>{statusMeta.label}</span>
                      </span>
                    </div>

                    {statusMeta.isApproved ? (
                      <div className="text-xs text-muted-foreground">
                        التقدم: {en.progress || 0}%
                      </div>
                    ) : statusMeta.isRejected ? (
                      <div className="text-xs text-red-600/90">
                        {en.rejection_reason || 'لم يتم اعتماد طلب التسجيل من الإدارة.'}
                      </div>
                    ) : (
                      <div className="text-xs text-muted-foreground">
                        تم استلام طلبك وهو بانتظار مراجعة الإدارة أو المدرب لتفعيل دخول الفصول.
                      </div>
                    )}
                  </div>

                  <div className="shrink-0">
                    {statusMeta.isApproved ? (
                      <Link
                        to={`/student/classroom/${enrollmentId}`}
                        className="inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline"
                      >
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
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-secondary/60 text-muted-foreground text-xs font-semibold cursor-not-allowed"
                      >
                        <Lock className="h-3.5 w-3.5" />
                        <span>{statusMeta.isRejected ? 'مرفوض' : 'بانتظار الموافقة'}</span>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Panel>
    </div>
  );
}