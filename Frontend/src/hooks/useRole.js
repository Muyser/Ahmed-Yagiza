import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';

// تحديد دور المستخدم الحالي: مدير النظام أو مدرب معتمد
export default function useRole() {
  const { user, authChecked } = useAuth();
  const isAdmin = user?.role === 'admin';

  const { data: trainers = [], isLoading } = useQuery({
    queryKey: ['myTrainer', user?.id],
    queryFn: () => base44.entities.Trainer.filter({ user_id: user.id }, '-created_date', 5),
    enabled: !!user?.id,
  });

  const trainer = trainers[0] || null;
  return {
    user,
    isAdmin,
    trainer,
    // المدرب: دور trainer على الحساب + ملف مدرب معتمد من الإدارة
    isTrainer: !isAdmin && user?.role === 'trainer' && trainer?.status === 'approved',
    isLoading: !authChecked || (!!user?.id && isLoading),
  };
}