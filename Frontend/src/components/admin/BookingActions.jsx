import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Check, X, Ban, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/use-toast';

const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export default function BookingActions({ booking }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);

  const bookingId = booking._id || booking.id;

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['adminBookings'] });
    qc.invalidateQueries({ queryKey: ['liveSessions'] });
    qc.invalidateQueries({ queryKey: ['adminDashboardOverview'] });
  };

  const updateBookingStatus = async (status, notificationData = null, createSession = false) => {
    setBusy(true);
    try {
      const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
      const token = userInfo.token || localStorage.getItem('token');

      // 1. تحديث حالة الحجز
      const res = await fetch(`${baseUrl}/bookings/${bookingId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'فشل في تحديث حالة الحجز');

      // 2. إرسال إشعار (الباك إند أصبح يرسل إشعارات تلقائياً، ولكن إن أردت إرساله يدوياً أو دعمه)
      if (notificationData) {
        await fetch(`${baseUrl}/notifications`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(notificationData),
        });
      }

      // 3. إنشاء جلسة مباشرة إذا تم تأكيد الحجز
      if (createSession) {
        await fetch(`${baseUrl}/live-sessions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            title: booking.topic,
            trainer: booking.trainer,
            trainer_name: booking.trainer_name,
            booking_id: bookingId,
            date: booking.date,
            start_time: (booking.time_slot || '').split(' - ')[0] || '09:00',
            duration_minutes: (booking.hours || 1) * 60,
            status: 'scheduled',
          }),
        }).catch(() => {
          // إن وجد مسار الجلسات أو تم إنشاؤه آلياً
        });
      }

      toast({
        title: 'تم بنجاح',
        description: 'تم تحديث حالة الحجز وإرسال الإشعار للمدرب.',
      });

      refresh();
    } catch (err) {
      toast({
        title: 'خطأ',
        description: err.message || 'حدث خطأ ما',
        variant: 'destructive',
      });
    } finally {
      setBusy(false);
    }
  };

  const confirm = () => {
    const trainerId = booking.trainer || booking.trainer_id;
    updateBookingStatus(
      'مؤكد',
      {
        user_id: trainerId,
        user_name: booking.trainer_name,
        title: 'تم تأكيد حجز القاعة',
        body: `تم تأكيد حجزك "${booking.topic}" بتاريخ ${booking.date} بإجمالي ${booking.amount || 0}$، وتم إنشاء جلستك المباشرة.`,
        type: 'حجز',
        link: '/trainer/sessions',
      },
      true
    );
  };

  const reject = () => {
    const trainerId = booking.trainer || booking.trainer_id;
    updateBookingStatus(
      'مرفوض',
      {
        user_id: trainerId,
        user_name: booking.trainer_name,
        title: 'تم رفض حجز القاعة',
        body: `لم تتم الموافقة على حجز "${booking.topic}" بتاريخ ${booking.date}. يمكنك مراجعة الإدارة لمعرفة التفاصيل.`,
        type: 'حجز',
        link: '/trainer/bookings',
      },
      false
    );
  };

  const cancel = () => {
    const trainerId = booking.trainer || booking.trainer_id;
    updateBookingStatus(
      'ملغي',
      {
        user_id: trainerId,
        user_name: booking.trainer_name,
        title: 'تم إلغاء حجز القاعة',
        body: `تم إلغاء الحجز المؤكد "${booking.topic}" بتاريخ ${booking.date}.`,
        type: 'حجز',
        link: '/trainer/bookings',
      },
      false
    );
  };

  // دعم الحالات باللغتين (العربية والإنجليزية) لضمان توافق الواجهة مع الـ Backend
  const status = booking.status;
  const isPending = status === 'قيد الانتظار' || status === 'pending';
  const isConfirmed = status === 'مؤكد' || status === 'confirmed';

  if (isPending) {
    return (
      <div className="flex items-center gap-2">
        <Button size="sm" className="rounded-lg h-8" onClick={confirm} disabled={busy}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} تأكيد
        </Button>
        <Button size="sm" variant="destructive" className="rounded-lg h-8" onClick={reject} disabled={busy}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <X className="h-3.5 w-3.5" />} رفض
        </Button>
      </div>
    );
  }

  if (isConfirmed) {
    return (
      <Button size="sm" variant="outline" className="rounded-lg h-8" onClick={cancel} disabled={busy}>
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Ban className="h-3.5 w-3.5" />} إلغاء
      </Button>
    );
  }

  return null;
}