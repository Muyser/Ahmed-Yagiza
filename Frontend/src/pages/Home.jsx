import { Navigate } from 'react-router-dom';
import useRole from '@/hooks/useRole';

// صفحة وسيطة: توجيه كل مستخدم إلى لوحته حسب دوره
export default function Home() {
  const { isAdmin, isTrainer, isLoading } = useRole();
  if (isLoading) return null;
  if (isAdmin) return <Navigate to="/admin" replace />;
  if (isTrainer) return <Navigate to="/trainer" replace />;
  return <Navigate to="/browse" replace />;
}