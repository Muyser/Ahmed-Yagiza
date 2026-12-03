import { format } from 'date-fns';
import { ar } from 'date-fns/locale';

export const ROLE_LABELS = {
  admin: 'مدير النظام',
  trainer: 'مدرب',
  user: 'مستخدم',
};

export const BOOKING_STATUS = {
  pending: 'بانتظار المراجعة',
  confirmed: 'مؤكد',
  cancelled: 'ملغي',
  rejected: 'مرفوض',
};

export const PAYMENT_STATUS = {
  pending: 'بانتظار التحقق',
  verified: 'تم التحقق',
  rejected: 'مرفوض',
};

export const SESSION_STATUS = {
  scheduled: 'مجدولة',
  live: 'مباشرة الآن',
  completed: 'منتهية',
};

export const TRAINER_STATUS = {
  pending: 'بانتظار الموافقة',
  approved: 'معتمد',
  rejected: 'مرفوض',
};

export const PAYMENT_METHOD = {
  bank_transfer: 'تحويل بنكي',
  momo: 'محفظة إلكترونية',
  cash: 'نقدي',
};

export const PROGRAM_STATUS = {
  draft: 'مسودة',
  pending: 'بانتظار الموافقة',
  approved: 'معتمد',
  rejected: 'مرفوض',
  published: 'منشور',
};

export const PROGRAM_TYPE = {
  course: 'دورة تدريبية',
  workshop: 'ورشة عمل',
};

export const ATTENDANCE_LABELS = {
  in_person: 'حضوري',
  online: 'عن بُعد (مباشر)',
  hybrid: 'مختلط',
};

export const ENROLLMENT_STATUS = {
  pending: 'بانتظار التأكيد',
  confirmed: 'مؤكد',
  rejected: 'مرفوض',
  cancelled: 'ملغي',
};

export const TIME_SLOTS = [
  '09:00 - 11:00',
  '11:00 - 13:00',
  '13:00 - 15:00',
  '15:00 - 17:00',
  '17:00 - 19:00',
  '19:00 - 21:00',
];

export const fmtDate = (d) => (d ? format(new Date(`${d}T12:00:00`), 'd MMMM yyyy', { locale: ar }) : '');

export const fmtDateTime = (d) => (d ? format(new Date(d), 'd MMMM yyyy · HH:mm', { locale: ar }) : '');

export const fmtMoney = (n) => (n != null ? `${new Intl.NumberFormat('ar-EG').format(n)} RWF` : '');