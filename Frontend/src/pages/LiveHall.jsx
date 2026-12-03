import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { 
  Mic, MicOff, Video as VideoIcon, VideoOff, MonitorUp, Hand, 
  PhoneOff, Send, MessageSquare, HelpCircle, Check, Clock, Play, Square, ShieldCheck, Loader2 
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/use-toast';
import { TRAINER_IMG } from '@/lib/assets';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export default function Classroom() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState(null);
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [userRole, setUserRole] = useState('student');

  // حالات التحكم بالصوت والكاميرا
  const [mic, setMic] = useState(true);
  const [cam, setCam] = useState(true);
  const [tab, setTab] = useState('chat');
  
  const [messages, setMessages] = useState([
    { n: 'النظام', t: 'مرحباً بك في القاعة المباشرة. يرجى الالتزام بآداب النقاش.' }
  ]);
  const [draft, setDraft] = useState('');

  // مؤقت المهام (Task Timer)
  const [timerMinutes, setTimerMinutes] = useState(2);
  const [timeLeft, setTimeLeft] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);

  // تسجيل الفيديو والشاشة على اللابتوب (MediaRecorder)
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef(null);
  const recordedChunksRef = useRef([]);
  const localVideoRef = useRef(null);
  const mediaStreamRef = useRef(null);

  // جلب بيانات الجلسة والتحقق من الصلاحيات ورمز الدخول
  const handleJoinRoom = async (e) => {
    if (e) e.preventDefault();
    setLoading(true);
    try {
      const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
      const token = userInfo.token || localStorage.getItem('token') || '';
      setUserRole(userInfo.role || 'student');

      const res = await fetch(`${API_URL}/live-sessions/join/${id}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ room_code: roomCodeInput })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'فشل الانضمام إلى القاعة');

      setSession(data.session);
      setIsAuthorized(true);
      toast({ title: 'تم الدخول بنجاح', description: 'أهلاً بك في قاعة التدريب المباشر' });

      startLocalCamera(true, true);
    } catch (err) {
      toast({ title: 'خطأ في المصادقة', description: err.message, variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  // تشغيل الكاميرا والميكروفون الحقيقي للمتصفح
  const startLocalCamera = async (videoState, audioState) => {
    try {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach(track => track.stop());
      }
      const stream = await navigator.mediaDevices.getUserMedia({ video: videoState, audio: audioState });
      mediaStreamRef.current = stream;
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }
    } catch (err) {
      console.warn('تعذر الوصول إلى الكاميرا:', err);
    }
  };

  const toggleMic = () => {
    const next = !mic;
    setMic(next);
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getAudioTracks().forEach(t => t.enabled = next);
    }
  };

  const toggleCam = () => {
    const next = !cam;
    setCam(next);
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getVideoTracks().forEach(t => t.enabled = next);
    }
  };

  // مؤقت المهام العد التنازلي
  useEffect(() => {
    let interval = null;
    if (isTimerRunning && timeLeft > 0) {
      interval = setInterval(() => setTimeLeft(prev => prev - 1), 1000);
    } else if (timeLeft === 0 && isTimerRunning) {
      setIsTimerRunning(false);
      toast({ title: 'انتهى الوقت!', description: 'انتهى وقت التمرين المخصص للمهارة.' });
    }
    return () => clearInterval(interval);
  }, [isTimerRunning, timeLeft]);

  const startTaskTimer = () => {
    setTimeLeft(timerMinutes * 60);
    setIsTimerRunning(true);
  };

  // تسجيل الفيديو والشاشة على اللابتوب
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      recordedChunksRef.current = [];
      mediaRecorderRef.current = new MediaRecorder(stream, { mimeType: 'video/webm' });

      mediaRecorderRef.current.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunksRef.current.push(e.data);
      };

      mediaRecorderRef.current.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `live-session-${id}-${Date.now()}.webm`;
        a.click();
        window.URL.revokeObjectURL(url);
        toast({ title: 'تم حفظ التسجيل', description: 'تم تحميل الفيديو بنجاح على جهازك.' });
      };

      mediaRecorderRef.current.start();
      setIsRecording(true);
      toast({ title: 'بدء التسجيل', description: 'جاري تسجيل شاشة الحصة الآن.' });
    } catch (err) {
      toast({ title: 'خطأ', description: 'لم يتم منح إذن تسجيل الشاشة.', variant: 'destructive' });
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const send = (e) => {
    e.preventDefault();
    if (!draft.trim()) return;
    setMessages((m) => [...m, { n: 'أنت', t: draft.trim() }]);
    setDraft('');
  };

  const Ctrl = ({ on, On: OnIcon, Off: OffIcon, label, danger, onClick }) => (
    <motion.button
      whileTap={{ scale: 0.9 }}
      onClick={onClick}
      title={label}
      className={`h-11 w-11 rounded-xl grid place-items-center transition-colors ${
        danger ? 'bg-destructive text-white hover:bg-destructive/90'
        : on ? 'bg-brand text-white'
        : 'bg-card/10 text-primary-foreground hover:bg-card/20'
      }`}
    >
      {on ? <OnIcon className="h-5 w-5" /> : <OffIcon className="h-5 w-5" />}
    </motion.button>
  );

  // نافذة إدخال رمز الدخول (PIN Code)
  if (!isAuthorized) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4 text-right" dir="rtl">
        <div className="bg-white rounded-3xl border border-gray-100 max-w-md w-full p-8 shadow-xl space-y-6">
          <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-700 flex items-center justify-center mx-auto">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <div className="text-center space-y-2">
            <h2 className="text-lg font-extrabold text-gray-900">بوابة الدخول للقاعة المباشرة</h2>
            <p className="text-xs text-gray-500">أدخل رمز الدخول (PIN Code) الذي زودتك به الإدارة للوصول إلى الجلسة.</p>
          </div>

          <form onSubmit={handleJoinRoom} className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-bold text-gray-700">رمز الدخول للغرفة</label>
              <Input
                type="text"
                value={roomCodeInput}
                onChange={(e) => setRoomCodeInput(e.target.value)}
                placeholder="مثال: 4892"
                className="h-11 text-center font-bold tracking-widest text-lg rounded-xl"
                required
              />
            </div>
            <Button type="submit" disabled={loading} className="w-full bg-blue-700 hover:bg-blue-800 text-white h-11 rounded-xl text-xs font-bold gap-2">
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              دخول القاعة الآن
            </Button>
          </form>

          <Button variant="ghost" onClick={() => navigate(-1)} className="w-full text-xs text-gray-500">
            العودة للخلف
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 text-right" dir="rtl">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="font-display text-2xl sm:text-3xl font-bold">{session?.title || 'القاعة المباشرة'}</h1>
        <div className="flex items-center gap-3">
          <span className="bg-blue-600/20 text-blue-400 border border-blue-500/30 px-3 py-1.5 rounded-full text-xs font-bold">
            رمز الغرفة: {session?.room_code}
          </span>
          <span className="inline-flex items-center gap-2 rounded-full bg-destructive/10 text-destructive px-3.5 py-1.5 text-xs font-bold">
            <span className="h-1.5 w-1.5 rounded-full bg-destructive animate-pulse" />جلسة مباشرة الآن
          </span>
        </div>
      </div>

      <div className="rounded-3xl bg-foreground text-primary-foreground p-4 sm:p-6 grid lg:grid-cols-[1fr_320px] gap-4">
        <div className="flex flex-col gap-4 min-w-0">
          <div className="relative flex-1 rounded-2xl overflow-hidden min-h-[350px] bg-foreground flex items-center justify-center">
            <video ref={localVideoRef} autoPlay playsInline muted className={`absolute inset-0 h-full w-full object-cover ${cam ? 'block' : 'hidden'}`} />
            
            {!cam && (
              <div className="absolute inset-0 grid place-items-center bg-gray-900">
                <span className="h-20 w-20 rounded-full bg-brand grid place-items-center font-display text-2xl font-bold">أ</span>
              </div>
            )}

            {/* مؤقت المهام الظاهر على الشاشة إن كان مفعلاً */}
            {isTimerRunning && (
              <div className="absolute top-4 left-4 bg-blue-900/80 backdrop-blur border border-blue-500/50 text-blue-200 px-4 py-2 rounded-2xl flex items-center gap-2 shadow-2xl z-10">
                <Clock className="w-4 h-4 animate-spin" />
                <span className="text-xs font-extrabold">
                  متبقي للمهمة: {Math.floor(timeLeft / 60)}:{timeLeft % 60 < 10 ? '0' : ''}{timeLeft % 60}
                </span>
              </div>
            )}

            <div className="absolute top-4 right-4 rounded-full bg-destructive px-3 py-1 text-[11px] font-bold flex items-center gap-1.5 z-10">
              <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />مباشر
            </div>
          </div>

          {/* لوحة تحكم المدرب الخاصة (مؤقت التمرين وتسجيل الحصة) */}
          {(userRole === 'trainer' || userRole === 'admin') && (
            <div className="bg-card/10 rounded-2xl p-3 border border-card/10 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-bold text-primary-foreground/80">مؤقت تمرين الطلاب:</span>
                <select 
                  value={timerMinutes} 
                  onChange={(e) => setTimerMinutes(Number(e.target.value))}
                  className="bg-foreground border border-card/20 rounded-xl px-2 py-1 text-primary-foreground font-bold"
                >
                  <option value={1}>دقيقة واحدة</option>
                  <option value={2}>دقيقتان</option>
                  <option value={5}>5 دقائق</option>
                  <option value={10}>10 دقائق</option>
                </select>
                {isTimerRunning ? (
                  <Button size="sm" onClick={() => setIsTimerRunning(false)} className="bg-amber-600 hover:bg-amber-700 text-white h-8 rounded-xl font-bold">
                    إيقاف
                  </Button>
                ) : (
                  <Button size="sm" onClick={startTaskTimer} className="bg-brand hover:bg-brand/90 text-white h-8 rounded-xl font-bold gap-1">
                    <Play className="w-3.5 h-3.5" /> بدء
                  </Button>
                )}
              </div>

              <div>
                {!isRecording ? (
                  <Button size="sm" onClick={startRecording} className="bg-emerald-600 hover:bg-emerald-700 text-white h-8 rounded-xl font-bold gap-1">
                    تسجيل الحصة (لجهازك)
                  </Button>
                ) : (
                  <Button size="sm" onClick={stopRecording} className="bg-red-600 hover:bg-red-700 text-white h-8 rounded-xl font-bold gap-1 animate-pulse">
                    <Square className="w-3.5 h-3.5" /> إيقاف وتحميل
                  </Button>
                )}
              </div>
            </div>
          )}

          {/* أزرار التحكم السفلية */}
          <div className="flex items-center justify-center gap-2.5 rounded-2xl bg-card/5 border border-card/10 py-3">
            <Ctrl on={mic} On={Mic} Off={MicOff} label="الميكروفون" onClick={toggleMic} />
            <Ctrl on={cam} On={VideoIcon} Off={VideoOff} label="الكاميرا" onClick={toggleCam} />
            <Ctrl on={false} On={PhoneOff} Off={PhoneOff} label="مغادرة" danger onClick={() => navigate('/trainer')} />
          </div>
        </div>

        {/* لوحة الدردشة الجانبية */}
        <aside className="flex flex-col rounded-2xl bg-card/5 border border-card/10 overflow-hidden min-h-[420px]">
          <div className="flex border-b border-card/10">
            {[
              { k: 'chat', label: 'الدردشة', icon: MessageSquare },
            ].map(({ k, label, icon: Icon }) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                className="flex-1 flex items-center justify-center gap-2 py-3.5 text-xs font-semibold text-brand border-b-2 border-brand"
              >
                <Icon className="h-3.5 w-3.5" />{label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4 max-h-[380px]">
            {messages.map((m, i) => (
              <motion.div key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
                <div className="text-xs font-bold text-brand">{m.n}</div>
                <div className="text-xs text-primary-foreground/80 mt-1 leading-relaxed bg-card/5 rounded-xl px-3 py-2">{m.t}</div>
              </motion.div>
            ))}
          </div>
          
          <form onSubmit={send} className="p-3 border-t border-card/10 flex gap-2">
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="اكتب رسالتك…"
              className="flex-1 bg-card/10 rounded-xl px-3.5 h-10 text-xs text-primary-foreground placeholder:text-primary-foreground/40 outline-none focus:ring-2 focus:ring-brand/50 transition-all"
            />
            <motion.button whileTap={{ scale: 0.9 }} type="submit" className="h-10 w-10 rounded-xl bg-brand grid place-items-center shrink-0">
              <Send className="h-4 w-4" />
            </motion.button>
          </form>
        </aside>
      </div>
    </div>
  );
}