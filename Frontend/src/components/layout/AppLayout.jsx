import { Outlet, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import useRole from '@/hooks/useRole';
import Sidebar from './Sidebar';
import MobileBar from './MobileBar';
import PendingAccess from './PendingAccess';
import ErrorBoundary from '@/components/shared/ErrorBoundary';
import { ADMIN_NAV, TRAINER_NAV, USER_NAV } from './navItems';

export default function AppLayout() {
  const { isAdmin, isTrainer, trainer, isLoading } = useRole();

  if (isLoading) {
    return (
      <div className="min-h-screen grid place-items-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin" />
      </div>
    );
  }

  // يتم فحص حالة المدرب فقط إذا كان المستخدم مسجلاً كمدرب وليس طالباً أو مستخدماً عادياً
  if (isTrainer && !isAdmin) {
    if (trainer?.status === 'pending') {
      return (
        <PendingAccess
          title="بانتظار موافقة الإدارة"
          message={`مرحباً ${trainer.name || 'المدرب'}. تم استلام طلب انضمامك كمدرب، وسيتم إشعارك فور اعتماد حسابك من إدارة المنصة.`}
        />
      );
    }
    if (trainer?.status === 'rejected') {
      return (
        <PendingAccess
          title="تم رفض طلب الانضمام"
          message={`مرحباً ${trainer.name || 'المدرب'}. لم يتم اعتماد طلب الانضمام كمدرب هذه المرة. يمكنك التواصل مع الإدارة للمزيد من التفاصيل.`}
        />
      );
    }
  }

  // تحديد القائمة الجانبية بناءً على دور المستخدم (Admin / Trainer فقط)
  let navItems = USER_NAV;
  if (isAdmin) {
    navItems = ADMIN_NAV;
  } else if (isTrainer) {
    navItems = TRAINER_NAV;
  }

  return (
    <div className="min-h-screen bg-background flex">
      <motion.aside
        initial={{ x: 30, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ duration: 0.4, ease: 'easeOut' }}
        className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen"
      >
        <Sidebar navItems={navItems} />
      </motion.aside>
      <div className="flex-1 min-w-0">
        <MobileBar navItems={navItems} />
        <main className="px-4 py-6 sm:px-6 lg:px-10 lg:py-10 max-w-[1400px] mx-auto">
          <PageTransition />
        </main>
      </div>
    </div>
  );
}

function PageTransition() {
  const location = useLocation();
  return (
    <motion.div
      key={location.pathname}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
    >
      <ErrorBoundary key={location.pathname}>
        <Outlet />
      </ErrorBoundary>
    </motion.div>
  );
}