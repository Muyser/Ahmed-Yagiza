import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Video, KeyRound, ArrowLeft, Compass, BookOpen, ShieldCheck } from 'lucide-react';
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
    <div dir="rtl" className="text-right bg-background min-h-screen pb-14">
      {/* Header Strip */}
      <section className="bg-card border-b border-border/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-7 sm:py-9 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold">
              <Video className="w-3.5 h-3.5" />
              <span>دخول الطلاب إلى القاعة المباشرة</span>
            </div>
            <h1 className="text-xl sm:text-2xl lg:text-[28px] font-extrabold text-foreground tracking-tight">
              انضم إلى الجلسة التدريبية المباشرة
            </h1>
            <p className="text-sm text-muted-foreground">
              أدخل رمز الدخول (PIN) الخاص بك للانتقال مباشرة إلى غرفة التدريب.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap shrink-0">
            <Link
              to="/student/courses"
              className="inline-flex items-center gap-1.5 px-4 h-11 rounded-xl border border-border/70 bg-background text-foreground text-sm font-semibold hover:bg-secondary transition-colors"
            >
              <BookOpen className="w-4 h-4 text-primary" />
              <span>دوراتي</span>
            </Link>
            <Link
              to="/programs"
              className="inline-flex items-center gap-1.5 px-4 h-11 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-brand transition-colors"
            >
              <Compass className="w-4 h-4" />
              <span>استكشاف البرامج</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Entry Form Card */}
      <div className="max-w-xl mx-auto px-4 sm:px-6 pt-10 space-y-5">
        <form
          onSubmit={handleEnterRoom}
          className="rounded-2xl bg-card border border-border/60 p-6 sm:p-7 shadow-xs space-y-5"
        >
          <div className="flex items-center gap-2 font-extrabold text-sm sm:text-base text-foreground">
            <KeyRound className="w-4 h-4 text-primary" />
            <span>بيانات الدخول للغرفة</span>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold text-foreground">رمز الدخول (PIN)</label>
            <Input
              type="text"
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value)}
              placeholder="مثال: 7066"
              dir="ltr"
              className="h-12 text-center font-mono font-bold tracking-widest text-base rounded-xl bg-background border-border/70 focus-visible:ring-primary"
              required
            />
          </div>

          <Button
            type="submit"
            disabled={submitting}
            className="w-full h-11 rounded-xl bg-primary hover:bg-brand text-primary-foreground text-sm font-bold gap-2 cursor-pointer transition-colors"
          >
            <span>{submitting ? 'جاري التحقق...' : 'الدخول إلى القاعة الآن'}</span>
            <ArrowLeft className="w-4 h-4" />
          </Button>

          <div className="pt-3 border-t border-border/60 flex items-center gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
            <span>يتم التحقق من الجلسة النشطة أو المجدولة قبل نقلك إلى القاعة.</span>
          </div>
        </form>
      </div>
    </div>
  );
}