import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Users, GraduationCap, ShieldAlert, UserCheck } from 'lucide-react';
import PageHeader from '@/components/shared/PageHeader';
import Panel from '@/components/shared/Panel';
import StatCard from '@/components/shared/StatCard';
import Skeleton from '@/components/shared/Skeleton';
import EmptyState from '@/components/shared/EmptyState';

const fetchUsers = async () => {
  const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
  const token = userInfo.token || localStorage.getItem('token');
  const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

  const res = await fetch(`${baseUrl}/auth`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('فشل في جلب المستخدمين');
  return res.json();
};

export default function AdminUsers() {
  const [selectedRole, setSelectedRole] = useState('all');

  const { data: users = [], isLoading } = useQuery({
    queryKey: ['adminUsers'],
    queryFn: fetchUsers,
  });

  // حساب الأعداد
  const totalStudents = users.filter((u) => u.role === 'student' || (!u.role || u.role === 'user')).length;
  const totalTrainers = users.filter((u) => u.role === 'trainer').length;
  const totalAdmins = users.filter((u) => u.role === 'admin').length;

  // تصفية المستخدمين حسب الدور المحدد
  const filteredUsers = users.filter((u) => {
    if (selectedRole === 'all') return true;
    if (selectedRole === 'student') return u.role === 'student' || !u.role || u.role === 'user';
    return u.role === selectedRole;
  });

  return (
    <div className="space-y-8">
      <PageHeader title="المستخدمون" subtitle="عرض حسابات المنصة، الإحصائيات، وتصفية المستخدمين حسب الأدوار." />

      {/* بطاقات الإحصائيات */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard num={users.length} label="إجمالي المستخدمين" icon={Users} />
        <StatCard num={totalStudents} label="الطلاب" icon={UserCheck} />
        <StatCard num={totalTrainers} label="المدربون" icon={GraduationCap} />
        <StatCard num={totalAdmins} label="مديرو النظام" icon={ShieldAlert} />
      </div>

      <Panel title={`حسابات المستخدمين (${filteredUsers.length})`}>
        {/* أزرار التصفية */}
        <div className="flex flex-wrap gap-2 mb-6 border-b border-border/60 pb-4">
          <button
            onClick={() => setSelectedRole('all')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
              selectedRole === 'all'
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted/50 text-muted-foreground hover:bg-muted'
            }`}
          >
            الكل ({users.length})
          </button>
          <button
            onClick={() => setSelectedRole('student')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
              selectedRole === 'student'
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted/50 text-muted-foreground hover:bg-muted'
            }`}
          >
            الطلاب ({totalStudents})
          </button>
          <button
            onClick={() => setSelectedRole('trainer')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
              selectedRole === 'trainer'
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted/50 text-muted-foreground hover:bg-muted'
            }`}
          >
            المدربون ({totalTrainers})
          </button>
          <button
            onClick={() => setSelectedRole('admin')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
              selectedRole === 'admin'
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted/50 text-muted-foreground hover:bg-muted'
            }`}
          >
            مديرو النظام ({totalAdmins})
          </button>
        </div>

        {isLoading ? (
          <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}</div>
        ) : filteredUsers.length === 0 ? (
          <EmptyState message="لا يوجد مستخدمون مطابقون لهذه التصفية." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="border-b border-border/60 text-xs text-muted-foreground">
                  <th className="py-3 px-4 font-semibold">المستخدم</th>
                  <th className="py-3 px-4 font-semibold">البريد الإلكتروني</th>
                  <th className="py-3 px-4 font-semibold">الدور</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60 text-sm">
                {filteredUsers.map((u) => {
                  const userId = u._id || u.id;
                  const roleText = u.role === 'admin' ? 'مدير النظام' : u.role === 'trainer' ? 'مدرب' : 'طالب';

                  return (
                    <tr key={userId} className="hover:bg-muted/30 transition-colors">
                      <td className="py-3 px-4 font-semibold">{u.full_name || 'بدون اسم'}</td>
                      <td className="py-3 px-4 text-muted-foreground" dir="ltr">{u.email}</td>
                      <td className="py-3 px-4">
                        <span className={`inline-block rounded-full px-3 py-1 text-[11px] font-bold ${u.role === 'admin' ? 'bg-accent text-accent-foreground' : 'bg-secondary text-muted-foreground'}`}>
                          {roleText}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}