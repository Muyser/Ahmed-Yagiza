import {
  LayoutDashboard, Users, GraduationCap, BookOpen, CalendarDays, Video,
  ClipboardList, CreditCard, Images, Inbox, Bell, Settings, CalendarPlus, User,
  Compass, Bookmark, UserCheck, DoorOpen,
} from 'lucide-react';


export const ADMIN_NAV = [
  { to: '/admin', label: 'نظرة عامة', icon: LayoutDashboard },
  { to: '/admin/users', label: 'المستخدمون', icon: Users },
  { to: '/admin/programs', label: 'البرامج', icon: BookOpen },
  { to: '/admin/enrollments', label: 'طلبات التسجيل', icon: UserCheck },
  { to: '/admin/sessions', label: 'الجلسات المباشرة', icon: Video },
  { to: '/admin/bookings', label: 'حجوزات القاعة', icon: ClipboardList },
  { to: '/admin/gallery', label: 'المعرض', icon: Images },
  { to: '/admin/notifications', label: 'الإشعارات', icon: Bell },
  { to: '/admin/settings', label: 'الإعدادات', icon: Settings },
];

export const TRAINER_NAV = [
  { to: '/trainer', label: 'لوحتي', icon: LayoutDashboard },
  { to: '/trainer/programs', label: 'برامجي', icon: Bookmark },
  { to: '/trainer/enrollments', label: 'طلبات التسجيل', icon: UserCheck },
  { to: '/trainer/book', label: 'حجز القاعة', icon: CalendarPlus },
  { to: '/trainer/bookings', label: 'حجوزاتي', icon: ClipboardList },
  { to: '/trainer/sessions', label: 'جلساتي المباشرة', icon: Video },
  { to: '/trainer/profile', label: 'ملفي الشخصي', icon: User },
  { to: '/trainer/notifications', label: 'إشعاراتي', icon: Bell },
];

export const USER_NAV = [
  { to: '/student/dashboard', label: 'لوحة التحكم', icon: BookOpen },
  { to: '/student/programs', label: 'دورات', icon: GraduationCap },
  { to: '/student/courses', label: 'دوراتي', icon: Bookmark },
  { to: '/student/classroom', label: 'القاعة المباشرة', icon: DoorOpen },
  // { to: '/student/notifications', label: 'إشعاراتي', icon: Bell },
];