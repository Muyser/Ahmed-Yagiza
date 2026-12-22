import {
  LayoutDashboard, Users, GraduationCap, BookOpen, Video,
  ClipboardList, Images, Bell, Settings, CalendarPlus, User,
  Bookmark, UserCheck, DoorOpen, Compass,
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

// تُستخدم في هيدر الموقع العام (SiteLayout) وقائمة حساب الطالب بنمط Udemy
export const USER_NAV = [
  { to: '/student/dashboard', label: 'لوحة التحكم', icon: LayoutDashboard, showInDropdown: true },
  { to: '/student/courses', label: 'دوراتي', icon: Bookmark, showInHeader: true, showInDropdown: true },
  { to: '/student/programs', label: 'دورات', icon: GraduationCap, showInDropdown: true },
  { to: '/programs', label: 'استكشاف البرامج', icon: Compass, showInDropdown: true },
  { to: '/student/classroom', label: 'القاعة المباشرة', icon: DoorOpen, showInDropdown: true },
  // { to: '/student/notifications', label: 'إشعاراتي', icon: Bell, showInDropdown: true },
];