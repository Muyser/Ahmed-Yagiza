import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import {
  Video, VideoOff, Mic, MicOff, MessageSquare,
  Clock, Play, Square, ShieldCheck, FileText, Send,
  Upload, Eye, EyeOff, Loader2, MonitorUp, MonitorOff
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/use-toast';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const readStoredRole = () => {
  try {
    const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
    const nestedUser = userInfo.user || {};
    return (
      userInfo.role ||
      nestedUser.role ||
      localStorage.getItem('role') ||
      'student'
    ).toLowerCase();
  } catch {
    return 'student';
  }
};

export default function Classroom() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const [loading, setLoading] = useState(false);
  const [session, setSession] = useState(location.state?.session || null);
  const [roomCodeInput, setRoomCodeInput] = useState(location.state?.studentRoomKey || '');
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [userRole, setUserRole] = useState(readStoredRole);

  const isHost = userRole === 'trainer' || userRole === 'admin';

  // Camera & Mic state (camera starts off so it doesn't open big)
  const [isVideoOn, setIsVideoOn] = useState(false);
  const [isAudioOn, setIsAudioOn] = useState(true);

  // Screen share state
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const screenVideoRef = useRef(null);
  const screenStreamRef = useRef(null);

  // Chat & Messages
  const [chatMessages, setChatMessages] = useState([
    { sender: 'النظام', text: 'مرحباً بك في القاعة المباشرة. يمكنك طرح أسئلتك هنا.', time: 'الآن' }
  ]);
  const [newMessage, setNewMessage] = useState('');

  // Task Timer (Host only)
  const [taskTitle, setTaskTitle] = useState('');
  const [timerMinutes, setTimerMinutes] = useState(2);
  const [timeLeft, setTimeLeft] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);

  // Session controls
  const [isChatEnabled, setIsChatEnabled] = useState(true);
  const [isAudioMutedForAll, setIsAudioMutedForAll] = useState(false);

  // Shared files (Host only)
  const [sharedFiles, setSharedFiles] = useState([]);
  const [uploadingFile, setUploadingFile] = useState(false);

  // Recording (Host only)
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef(null);
  const recordedChunksRef = useRef([]);
  const localVideoRef = useRef(null);
  const mediaStreamRef = useRef(null);

  const getToken = () => {
    const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
    return userInfo.token || userInfo.accessToken || localStorage.getItem('token') || '';
  };

  useEffect(() => {
    setUserRole(readStoredRole());
  }, [id]);

  const handleJoinRoom = async (e, overrideCode) => {
    if (e) e.preventDefault();
    setLoading(true);
    try {
      const token = getToken();
      const resolvedRole = readStoredRole();
      setUserRole(resolvedRole);

      const codeToSend =
        typeof overrideCode === 'string' ? overrideCode : roomCodeInput;

      const res = await fetch(`${API_URL}/live-sessions/join/${id}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ room_code: codeToSend })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'فشل الانضمام إلى القاعة');

      const joinedSession = data.session || data.data || session;
      setSession(joinedSession);
      if (joinedSession) {
        setIsChatEnabled(joinedSession.is_chat_enabled ?? true);
        setIsAudioMutedForAll(joinedSession.is_audio_muted_for_all ?? false);
      }
      setIsAuthorized(true);

      toast({ title: 'تم الدخول بنجاح', description: 'أهلاً بك في قاعة التدريب المباشر' });
      startLocalCamera(false, true);
    } catch (err) {
      toast({ title: 'خطأ في المصادقة', description: err.message, variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  // Auto-join when student arrives with a PIN from StudentClassroomEntry
  useEffect(() => {
    const initialPin = location.state?.studentRoomKey;
    if (initialPin && !isAuthorized && id) {
      handleJoinRoom(null, initialPin);
    }
  }, [id]);

  const startLocalCamera = async (videoState, audioState) => {
    try {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach(track => track.stop());
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: videoState,
        audio: audioState
      });
      mediaStreamRef.current = stream;
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }
    } catch (err) {
      console.warn('تعذر الوصول إلى الكاميرا أو الميكروفون:', err);
    }
  };

  useEffect(() => {
    if (isVideoOn && localVideoRef.current && mediaStreamRef.current) {
      localVideoRef.current.srcObject = mediaStreamRef.current;
    }
  }, [isVideoOn]);

  const toggleVideo = async () => {
    const nextState = !isVideoOn;
    if (nextState) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getVideoTracks().forEach(track => track.stop());
        }
        mediaStreamRef.current = stream;
        setIsVideoOn(true);
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
      } catch (err) {
        toast({ title: 'تعذر تشغيل الكاميرا', description: 'يرجى السماح بالوصول للكاميرا.', variant: 'destructive' });
      }
    } else {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getVideoTracks().forEach(track => track.stop());
      }
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = null;
      }
      setIsVideoOn(false);
    }
  };

  const toggleAudio = () => {
    const nextState = !isAudioOn;
    setIsAudioOn(nextState);
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getAudioTracks().forEach(track => {
        track.enabled = nextState;
      });
    }
  };

  const syncScreenShareBackend = async (sharing) => {
    try {
      const res = await fetch(`${API_URL}/live-sessions/${id}/screen-share`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`
        },
        body: JSON.stringify({
          is_sharing: sharing,
          share_type: sharing ? 'screen' : 'none'
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.data) setSession(data.data);
      }
    } catch (err) {
      console.warn('تعذر مزامنة مشاركة الشاشة:', err);
    }
  };

  const stopScreenShare = async () => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach(track => track.stop());
      screenStreamRef.current = null;
    }
    if (screenVideoRef.current) {
      screenVideoRef.current.srcObject = null;
    }
    setIsScreenSharing(false);
    await syncScreenShareBackend(false);
  };

  const toggleScreenShare = async () => {
    if (isScreenSharing) {
      await stopScreenShare();
      toast({ title: 'تم إيقاف مشاركة الشاشة' });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true
      });
      screenStreamRef.current = stream;
      setIsScreenSharing(true);

      if (screenVideoRef.current) {
        screenVideoRef.current.srcObject = stream;
      }

      const [videoTrack] = stream.getVideoTracks();
      if (videoTrack) {
        videoTrack.onended = () => {
          stopScreenShare();
        };
      }

      await syncScreenShareBackend(true);
      toast({ title: 'بدأت مشاركة الشاشة', description: 'شاشتك معروضة الآن في القاعة.' });
    } catch (err) {
      toast({
        title: 'تعذر مشاركة الشاشة',
        description: 'تم إلغاء المشاركة أو لم يتم منح الإذن.',
        variant: 'destructive'
      });
    }
  };

  useEffect(() => {
    if (isScreenSharing && screenVideoRef.current && screenStreamRef.current) {
      screenVideoRef.current.srcObject = screenStreamRef.current;
    }
  }, [isScreenSharing]);

  useEffect(() => {
    let interval = null;
    if (isTimerRunning && timeLeft > 0) {
      interval = setInterval(() => {
        setTimeLeft((prev) => prev - 1);
      }, 1000);
    } else if (timeLeft === 0 && isTimerRunning) {
      setIsTimerRunning(false);
      toast({ title: 'انتهى الوقت!', description: 'انتهى وقت التمرين المخصص للمهارة.' });
    }
    return () => clearInterval(interval);
  }, [isTimerRunning, timeLeft]);

  const startTaskTimer = async () => {
    if (!isHost) return;
    const secs = timerMinutes * 60;
    setTimeLeft(secs);
    setIsTimerRunning(true);
    try {
      await fetch(`${API_URL}/live-sessions/${id}/timer`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`
        },
        body: JSON.stringify({
          title: taskTitle.trim() || 'مهمة تدريبية',
          duration_minutes: timerMinutes,
          action: 'start'
        })
      });
    } catch (err) {
      console.warn('تعذر مزامنة المؤقت مع الخادم:', err);
    }
  };

  const stopTaskTimer = async () => {
    if (!isHost) return;
    setIsTimerRunning(false);
    setTimeLeft(0);
    try {
      await fetch(`${API_URL}/live-sessions/${id}/timer`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`
        },
        body: JSON.stringify({ action: 'stop' })
      });
    } catch (err) {
      console.warn('تعذر إيقاف المؤقت في الخادم:', err);
    }
  };

  const startRecording = async () => {
    if (!isHost) return;
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      recordedChunksRef.current = [];
      mediaRecorderRef.current = new MediaRecorder(stream, { mimeType: 'video/webm' });

      mediaRecorderRef.current.ondataavailable = (event) => {
        if (event.data.size > 0) {
          recordedChunksRef.current.push(event.data);
        }
      };

      mediaRecorderRef.current.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = url;
        a.download = `live-session-${id}-${Date.now()}.webm`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        toast({ title: 'تم حفظ التسجيل', description: 'تم تحميل ملف الفيديو بنجاح على جهازك.' });
      };

      mediaRecorderRef.current.start();
      setIsRecording(true);
      toast({ title: 'بدء التسجيل', description: 'جاري تسجيل شاشة الحصة الآن على جهازك.' });
    } catch (err) {
      toast({ title: 'خطأ في التسجيل', description: 'لم يتم منح إذن تسجيل الشاشة.', variant: 'destructive' });
    }
  };

  const stopRecording = () => {
    if (!isHost) return;
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const sendChatMessage = (e) => {
    e.preventDefault();
    if (!newMessage.trim()) return;
    if (!isChatEnabled && !isHost) {
      toast({ title: 'الدردشة مغلقة', description: 'تم تعطيل الدردشة المؤقتة من قبل المدرب.', variant: 'destructive' });
      return;
    }
    setChatMessages([...chatMessages, { sender: 'أنت', text: newMessage, time: 'الآن' }]);
    setNewMessage('');
  };

  const updateSessionControls = async (updatedFields) => {
    if (!isHost) return;
    try {
      const res = await fetch(`${API_URL}/live-sessions/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`
        },
        body: JSON.stringify(updatedFields)
      });
      if (!res.ok) throw new Error('فشل تحديث إعدادات القاعة');
      toast({ title: 'تم التحديث بنجاح' });
    } catch (err) {
      toast({ title: 'خطأ', description: err.message, variant: 'destructive' });
    }
  };

  const handleFileUpload = (e) => {
    if (!isHost) return;
    const file = e.target.files[0];
    if (!file) return;
    setUploadingFile(true);
    setTimeout(() => {
      setSharedFiles((prev) => [...prev, { name: file.name, size: (file.size / 1024).toFixed(1) + ' KB', url: URL.createObjectURL(file) }]);
      setUploadingFile(false);
      toast({ title: 'تم رفع الملف بنجاح', description: `الملف "${file.name}" متاح الآن لجميع الحاضرين.` });
    }, 1000);
  };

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
                placeholder="مثال: 7066"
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
    <div className="min-h-screen bg-gray-900 text-white flex flex-col justify-between text-right" dir="rtl">
      {/* شريط العنوان العلوي */}
      <header className="bg-gray-800/80 backdrop-blur border-b border-gray-700/60 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="w-3 h-3 rounded-full bg-red-500 animate-pulse" />
          <h1 className="font-extrabold text-sm sm:text-base">{session?.title || 'القاعة التدريبية المباشرة'}</h1>
        </div>
        <div className="flex items-center gap-4 text-xs">
          {isHost && session?.room_code && (
            <span className="bg-blue-600/20 text-blue-400 border border-blue-500/30 px-3 py-1 rounded-full font-bold">
              رمز الغرفة: {session?.room_code}
            </span>
          )}
          <Button
            variant="destructive"
            size="sm"
            onClick={async () => {
              await stopScreenShare();
              navigate(isHost ? '/trainer' : '/student/classroom');
            }}
            className="h-8 text-xs font-bold rounded-xl"
          >
            مغادرة القاعة
          </Button>
        </div>
      </header>

      {/* محتوى الشاشة الوسطى */}
      <div className="flex-1 grid lg:grid-cols-4 gap-4 p-4 overflow-hidden">
        {/* مساحة العرض الرئيسية */}
        <div className="lg:col-span-3 flex flex-col gap-4">
          <div className="flex-1 bg-gray-950 rounded-3xl border border-gray-800 relative overflow-hidden flex items-center justify-center min-h-[380px]">
            {isScreenSharing ? (
              <video
                ref={screenVideoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-contain bg-black"
              />
            ) : (
              !isTimerRunning && (
                <div className="text-center space-y-2 px-4 text-gray-400">
                  <MonitorUp className="w-8 h-8 mx-auto text-blue-400" />
                  <div className="text-xs sm:text-sm font-bold text-gray-300">
                    {session?.title || 'القاعة التدريبية المباشرة'}
                  </div>
                  <p className="text-xs text-gray-500">
                    استخدم زر «مشاركة الشاشة» في الأسفل لعرض شاشتك أو اطرح سؤالك في الدردشة.
                  </p>
                </div>
              )
            )}

            {/* بطاقة المهمة والمؤقت في منتصف الشاشة (للمدرب/المشرف فقط) */}
            {isHost && isTimerRunning && (
              <div className="inset-0 absolute flex items-center justify-center pointer-events-none p-4 z-20">
                <div className="bg-gray-900/90 backdrop-blur-md border-2 border-blue-500/60 text-white px-7 py-5 rounded-3xl flex flex-col items-center gap-2 shadow-2xl text-center max-w-sm">
                  <span className="text-xs font-bold text-blue-300">
                    {taskTitle.trim() || 'مهمة تدريبية'}
                  </span>
                  <div className="flex items-center gap-2.5 text-2xl sm:text-3xl font-extrabold font-mono text-blue-100">
                    <Clock className="w-6 h-6 text-blue-400 animate-spin" />
                    <span>
                      {Math.floor(timeLeft / 60)}:{timeLeft % 60 < 10 ? '0' : ''}{timeLeft % 60}
                    </span>
                  </div>
                  <span className="text-[11px] text-blue-200/80 font-semibold">
                    الوقت المتبقي لإتمام المهمة
                  </span>
                </div>
              </div>
            )}

            {/* معاينة صغيرة للكاميرا عند تشغيلها */}
            {isVideoOn && (
              <div className="absolute bottom-4 left-4 w-36 h-24 sm:w-40 sm:h-28 rounded-2xl overflow-hidden border border-gray-700 bg-black shadow-xl z-10">
                <video
                  ref={localVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
              </div>
            )}
          </div>

          {/* لوحة تحكم المدرب / المشرف فقط (مؤقت التمرين، رفع ملف/PDF، تسجيل الحصة) */}
          {isHost && (
            <div className="bg-gray-800/80 backdrop-blur rounded-2xl p-3 border border-gray-700/60 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-gray-300">المهمة والمؤقت:</span>
                <Input
                  type="text"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="عنوان المهمة (اختياري)"
                  className="h-8 w-40 bg-gray-900 border-gray-700 text-xs text-white rounded-xl"
                />
                <select
                  value={timerMinutes}
                  onChange={(e) => setTimerMinutes(Number(e.target.value))}
                  className="bg-gray-900 border border-gray-700 rounded-xl px-2 py-1 text-white font-bold h-8"
                >
                  <option value={1}>دقيقة واحدة</option>
                  <option value={2}>دقيقتان</option>
                  <option value={5}>5 دقائق</option>
                  <option value={10}>10 دقائق</option>
                </select>
                {isTimerRunning ? (
                  <Button size="sm" onClick={stopTaskTimer} className="bg-amber-600 hover:bg-amber-700 text-white h-8 rounded-xl font-bold">
                    إيقاف المؤقت
                  </Button>
                ) : (
                  <Button size="sm" onClick={startTaskTimer} className="bg-blue-600 hover:bg-blue-700 text-white h-8 rounded-xl font-bold gap-1">
                    <Play className="w-3.5 h-3.5" /> بدء التمرين
                  </Button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <label className="cursor-pointer bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5 text-xs">
                  <Upload className="w-3.5 h-3.5" /> {uploadingFile ? 'جاري الرفع...' : 'رفع ملف/PDF'}
                  <input type="file" onChange={handleFileUpload} className="hidden" accept=".pdf,.doc,.docx,.png,.jpg" />
                </label>

                {!isRecording ? (
                  <Button size="sm" onClick={startRecording} className="bg-emerald-600 hover:bg-emerald-700 text-white h-8 rounded-xl font-bold gap-1">
                    <Video className="w-3.5 h-3.5" /> تسجيل الحصة
                  </Button>
                ) : (
                  <Button size="sm" onClick={stopRecording} className="bg-red-600 hover:bg-red-700 text-white h-8 rounded-xl font-bold gap-1 animate-pulse">
                    <Square className="w-3.5 h-3.5" /> إيقاف وتحميل
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* لوحة الدردشة والأسئلة الجانبية */}
        <div className="bg-gray-800/80 backdrop-blur rounded-3xl border border-gray-700/65 flex flex-col h-[500px] lg:h-auto overflow-hidden">
          <div className="p-3.5 border-b border-gray-700 font-extrabold text-xs flex items-center justify-between text-blue-400">
            <span className="flex items-center gap-2"><MessageSquare className="w-4 h-4" /> درشة الغرفة</span>

            {isHost && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    const next = !isChatEnabled;
                    setIsChatEnabled(next);
                    updateSessionControls({ is_chat_enabled: next });
                  }}
                  title="فتح/قفل الدردشة للطلاب"
                  className="text-gray-300 hover:text-white"
                >
                  {isChatEnabled ? <Eye className="w-4 h-4 text-emerald-400" /> : <EyeOff className="w-4 h-4 text-red-400" />}
                </button>
              </div>
            )}
          </div>

          {isHost && sharedFiles.length > 0 && (
            <div className="p-2.5 bg-gray-900/40 border-b border-gray-700 space-y-1.5 text-xs">
              <div className="font-bold text-gray-400 text-[10px]">الملفات المشتركة:</div>
              {sharedFiles.map((file, idx) => (
                <a key={idx} href={file.url} target="_blank" rel="noreferrer" className="flex items-center justify-between p-1.5 rounded-lg bg-gray-900 hover:bg-gray-700 text-blue-400">
                  <span className="truncate flex items-center gap-1"><FileText className="w-3.5 h-3.5" /> {file.name}</span>
                  <span className="text-[10px] text-gray-400">{file.size}</span>
                </a>
              ))}
            </div>
          )}

          <div className="flex-1 p-3 overflow-y-auto space-y-3 text-xs">
            {chatMessages.map((msg, i) => (
              <div key={i} className="bg-gray-900/60 p-2.5 rounded-xl border border-gray-700/50">
                <span className="font-extrabold text-blue-400">{msg.sender}: </span>
                <span className="text-gray-200">{msg.text}</span>
              </div>
            ))}
          </div>

          <form onSubmit={sendChatMessage} className="p-3 border-t border-gray-700 flex gap-2">
            <Input
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              placeholder={isChatEnabled || isHost ? "اكتب سؤالك أو رسالتك..." : "الدردشة مقفلة من المدرب"}
              disabled={!isChatEnabled && !isHost}
              className="h-9 bg-gray-900 border-gray-700 text-xs text-white rounded-xl"
            />
            <Button type="submit" disabled={!isChatEnabled && !isHost} size="sm" className="bg-blue-600 hover:bg-blue-700 text-white h-9 px-3 rounded-xl">
              <Send className="w-3.5 h-3.5" />
            </Button>
          </form>
        </div>
      </div>

      {/* شريط التحكم السفلي */}
      <footer className="bg-gray-800/90 backdrop-blur border-t border-gray-700/60 py-3 px-6 flex flex-wrap items-center justify-center gap-3 sm:gap-4">
        <Button
          variant={isAudioOn ? 'default' : 'destructive'}
          onClick={toggleAudio}
          className="rounded-2xl h-11 px-5 text-xs font-bold gap-2"
        >
          {isAudioOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
          {isAudioOn ? 'الميكروفون مفعل' : 'الميكروفون مكتوم'}
        </Button>

        <Button
          variant={isVideoOn ? 'default' : 'destructive'}
          onClick={toggleVideo}
          className="rounded-2xl h-11 px-5 text-xs font-bold gap-2"
        >
          {isVideoOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
          {isVideoOn ? 'الكاميرا مفعلة' : 'الكاميرا مغلقة'}
        </Button>

        <Button
          type="button"
          onClick={toggleScreenShare}
          className={`rounded-2xl h-11 px-5 text-xs font-bold gap-2 ${
            isScreenSharing
              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
              : 'bg-blue-600 hover:bg-blue-700 text-white'
          }`}
        >
          {isScreenSharing ? <MonitorOff className="w-4 h-4" /> : <MonitorUp className="w-4 h-4" />}
          {isScreenSharing ? 'إيقاف مشاركة الشاشة' : 'مشاركة الشاشة'}
        </Button>
      </footer>
    </div>
  );
}