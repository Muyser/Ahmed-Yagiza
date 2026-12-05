import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Video, KeyRound, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/use-toast';

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/+$/, '');

const getAuthToken = () => {
  try {
    const rawInfo = localStorage.getItem('userInfo');
    const parsedInfo = rawInfo ? JSON.parse(rawInfo) : {};
    const rawUser = localStorage.getItem('user');
    const parsedUser = rawUser ? JSON.parse(rawUser) : {};
    return (
      parsedInfo?.token ||
      parsedInfo?.accessToken ||
      parsedUser?.token ||
      localStorage.getItem('token') ||
      localStorage.getItem('authToken') ||
      ''
    );
  } catch {
    return localStorage.getItem('token') || localStorage.getItem('authToken') || '';
  }
};

export default function StudentClassroomEntry() {
  const navigate = useNavigate();
  const [roomCode, setRoomCode] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleEnterRoom = async (e) => {
    e.preventDefault();
    const cleanCode = String(roomCode || '').trim();

    if (!cleanCode) {
      toast({
        title: 'رمز الدخول مطلوب',
        description: 'يرجى إدخال رمز الدخول (PIN) الخاص بالقاعة.',
        variant: 'destructive',
      });
      return;
    }

    setSubmitting(true);
    try {
      const token = getAuthToken();
      const headers = token ? { Authorization: `Bearer ${token}` } : {};

      const res = await fetch(
        `${API_URL}/live-sessions/by-code/${encodeURIComponent(cleanCode)}`,
        { headers }
      );
      const data = await res.json();

      if (!res.ok) {
        toast({
          title: 'تعذر العثور على جلسة',
          description:
            data.message || 'تأكد من صحة رمز الدخول (PIN) وأن الجلسة نشطة أو مجدولة.',
          variant: 'destructive',
        });
        return;
      }

      const foundSession = data.session || data.data || null;
      const targetId = foundSession?._id || foundSession?.id || data.sessionId;

      if (!targetId) {
        toast({
          title: 'تعذر العثور على جلسة',
          description: 'لم يتم إرجاع معرف الجلسة من الخادم.',
          variant: 'destructive',
        });
        return;
      }

      navigate(`/classroom/${targetId}`, {
        state: {
          session: foundSession,
          studentRoomKey: cleanCode,
          hasFullAccess: false,
          isStudentView: true,
        },
      });
    } catch (err) {
      toast({
        title: 'خطأ في الاتصال',
        description: err.message || 'تعذر الاتصال بالخادم للتحقق من رمز الدخول.',
        variant: 'destructive',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto p-4 sm:p-6 space-y-6 text-right" dir="rtl">
      <div className="rounded-2xl bg-gradient-to-l from-blue-900 via-slate-900 to-slate-950 text-white p-6 sm:p-8 shadow-lg border border-slate-800">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 text-blue-300 text-xs font-bold mb-3">
          <Video className="w-3.5 h-3.5" />
          <span>دخول الطلاب إلى القاعة المباشرة</span>
        </div>
        <h1 className="text-xl sm:text-2xl font-extrabold">انضم إلى الجلسة التدريبية المباشرة</h1>
        <p className="text-xs sm:text-sm text-slate-300 mt-1.5">
          أدخل رمز الدخول (PIN) الخاص بك للانتقال مباشرة إلى غرفة التدريب.
        </p>
      </div>

      <form
        onSubmit={handleEnterRoom}
        className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-sm space-y-4"
      >
        <div className="flex items-center gap-2 font-extrabold text-sm text-slate-900">
          <KeyRound className="w-4 h-4 text-blue-600" />
          <span>بيانات الدخول للغرفة</span>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700">رمز الدخول (PIN)</label>
          <Input
            type="text"
            value={roomCode}
            onChange={(e) => setRoomCode(e.target.value)}
            placeholder="مثال: 7066"
            dir="ltr"
            className="h-11 text-center font-mono font-bold tracking-widest text-base"
            required
          />
        </div>

        <Button
          type="submit"
          disabled={submitting}
          className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold gap-2 cursor-pointer"
        >
          <span>{submitting ? 'جاري التحقق...' : 'الدخول إلى القاعة الآن'}</span>
          <ArrowLeft className="w-4 h-4" />
        </Button>
      </form>
    </div>
  );
}