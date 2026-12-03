import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '@/lib/AuthContext';
import LoadingState from '@/components/shared/LoadingState';

// حارس الأدوار: يعرض الصفحات المتداخلة للمصرّح لهم فقط، ويعيد توجيه غيرهم
export default function RoleGate({ allow, children }) {
  const { user, isLoadingAuth } = useAuth();

  if (isLoadingAuth) return <LoadingState />;

  const userRole = user?.role;
  const ok = allow.includes(userRole);

  if (!ok) {
    // إعادة توجيه ذكية بناءً على الدور الحالي لتجنب حلقة التحويل
    if (userRole === 'admin') return <Navigate to="/admin" replace />;
    if (userRole === 'trainer') return <Navigate to="/trainer" replace />;
    if (userRole === 'student') return <Navigate to="/student/dashboard" replace />;
    return <Navigate to="/dashboard" replace />;
  }

  return children ?? <Outlet />;
}