import { useQuery } from '@tanstack/react-query';
import PageHeader from '@/components/shared/PageHeader';
import Skeleton from '@/components/shared/Skeleton';
import EmptyState from '@/components/shared/EmptyState';
import Panel from '@/components/shared/Panel';
import NotificationForm, { NotificationList } from '@/components/admin/NotificationForm';

// جلب قائمة المستخدمين (تأكد أن المسار يطابق مسار الـ Users في الباك إند لديك)
const fetchUsers = async () => {
  const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
  const token = userInfo.token || localStorage.getItem('token');
  const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

  const res = await fetch(`${baseUrl}/users`, { // أو `${baseUrl}/auth` حسب مسار المستخدمين عندك
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data) ? data : (data.users || data.data || []);
};

// جلب الإشعارات المرسلة
const fetchNotifications = async () => {
  const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
  const token = userInfo.token || localStorage.getItem('token');
  const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

  const res = await fetch(`${baseUrl}/notifications`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('فشل في جلب الإشعارات');
  return res.json();
};

export default function AdminNotifications() {
  const { data: users = [], isLoading } = useQuery({
    queryKey: ['adminUsers'],
    queryFn: fetchUsers,
  });
  
  const { data: notifications = [], isLoading: loadingNotifs } = useQuery({
    queryKey: ['adminNotifications'],
    queryFn: fetchNotifications,
  });

  return (
    <div className="space-y-8">
      <PageHeader 
        title="إدارة الإشعارات" 
        subtitle="إرسال إشعارات مخصصة لمستخدمي المنصة (المدربين) ومتابعة سجل الإرسال الفوري." 
      />
      
      {isLoading ? (
        <Skeleton className="h-40" />
      ) : (
        <NotificationForm users={users} />
      )}

      {loadingNotifs ? (
        <Skeleton className="h-40" />
      ) : notifications.length === 0 ? (
        <Panel title="الإشعارات المرسلة">
          <EmptyState message="لم يتم إرسال إشعارات بعد." />
        </Panel>
      ) : (
        <NotificationList notifications={notifications} />
      )}
    </div>
  );
}