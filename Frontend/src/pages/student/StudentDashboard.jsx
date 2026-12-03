import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { BookOpen, CheckCircle, Clock, PlayCircle } from 'lucide-react';
import PageHeader from '@/components/shared/PageHeader';
import Panel from '@/components/shared/Panel';
import StatCard from '@/components/shared/StatCard';
import Skeleton from '@/components/shared/Skeleton';
import EmptyState from '@/components/shared/EmptyState';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export default function StudentDashboard() {
  const fetchStudentStats = async () => {
    const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
    const token = userInfo.token || localStorage.getItem('token') || '';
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

  return (
    <div className="space-y-8 dir-rtl text-right">
      <PageHeader title="لوحة تحكم الطالب" subtitle="متابعة دوراتك التدريبية ونسب إنجازك للمحتوى." />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard num={stats.total_enrollments || 0} label="إجمالي التسجيلات" icon={BookOpen} />
        <StatCard num={stats.active_courses || 0} label="الدورات النشطة" icon={Clock} />
        <StatCard num={stats.completed_courses || 0} label="الدورات المكتملة" icon={CheckCircle} />
      </div>

      <Panel title="دوراتي المسجلة">
        {isLoading ? (
          <div className="space-y-3">{[1, 2].map((i) => <Skeleton key={i} className="h-16" />)}</div>
        ) : myEnrollments.length === 0 ? (
          <EmptyState message="لم تقم بالتسجيل في أي دورة تدريبية بعد. استعرض الدورات المتاحة وانضم إليها." />
        ) : (
          <div className="divide-y divide-border/60">
            {myEnrollments.map((en) => {
              const course = en.course || {};
              const enrollmentId = en.id || en._id;
              return (
                <div key={enrollmentId} className="py-4 flex items-center justify-between gap-3 flex-wrap">
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-[#112d27]">{course.title}</div>
                    <div className="text-xs text-muted-foreground mt-1">
                      الحالة: <span className="font-bold">{en.status}</span> · نسبة الإنجاز: {en.progress || 0}%
                    </div>
                  </div>
                  <div>
                    {en.status === 'active' ? (
                      <Link
                        to={`/student/classroom/${enrollmentId}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#009688] text-white text-xs font-bold hover:bg-[#00796b] transition-colors"
                      >
                        <PlayCircle className="w-4 h-4" /> متابعة الدورة
                      </Link>
                    ) : (
                      <span className="text-xs font-bold text-amber-600 bg-amber-50 px-2.5 py-1 rounded-lg">
                        {en.status === 'pending_approval' ? 'قيد مراجعة الإرسال' : en.status}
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