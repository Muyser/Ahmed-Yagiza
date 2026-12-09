import { useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  Plus, Pencil, Trash2, Video, KeyRound, Copy, Check, DoorOpen, UserCheck, ShieldCheck,
  Clock, CalendarClock, History, CalendarDays, Radio, CheckCircle2, Ban, Search, User,
  Loader2, AlertTriangle, X, ChevronDown, ChevronUp, Users, AlertCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import SessionDialog from '@/components/admin/SessionDialog';

const LOCALE = 'ar-EG-u-nu-latn';

const getAuthHeaders = (isJson = false) => {
  const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
  const token = userInfo.token || localStorage.getItem('token');
  return {
    ...(isJson ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

const getBaseUrl = () => (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/+$/, '');

const fetchLiveSessions = async () => {
  const res = await fetch(`${getBaseUrl()}/live-sessions`, { headers: getAuthHeaders() });
  if (!res.ok) throw new Error('فشل في جلب الجلسات المباشرة');
  const data = await res.json();
  return Array.isArray(data) ? data : data.items || data.sessions || [];
};

const fetchRegisteredTrainers = async () => {
  const res = await fetch(`${getBaseUrl()}/auth?role=trainer`, { headers: getAuthHeaders() });
  if (!res.ok) return [];
  const users = await res.json();
  const list = Array.isArray(users) ? users : users?.users || users?.data || [];
  return list.filter((u) => (u._id || u.id) && u.role === 'trainer');
};

const fetchSessionAttendance = async (sessionId) => {
  const res = await fetch(`${getBaseUrl()}/live-sessions/${sessionId}/attendance`, { headers: getAuthHeaders() });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'فشل في جلب سجل حضور الطلاب');
  return data;
};

const deleteLiveSession = async (id) => {
  const res = await fetch(`${getBaseUrl()}/live-sessions/${id}`, { method: 'DELETE', headers: getAuthHeaders() });
  if (!res.ok) throw new Error('فشل في حذف الجلسة');
  return res.json();
};

const openRoomForAdminRequest = async (id, roomCode) => {
  const res = await fetch(`${getBaseUrl()}/live-sessions/${id}/admin-open`, {
    method: 'POST',
    headers: getAuthHeaders(true),
    body: JSON.stringify({ host_mode: 'self', ...(roomCode ? { room_code: roomCode } : {}) }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'فشل في فتح الغرفة للمدير');
  return data;
};

// ---- Session timing: based on the real date and time, not only the stored status ----
const STATUS_KEYS = {
  scheduled: 'scheduled', 'مجدولة': 'scheduled',
  ongoing: 'live', live: 'live', 'جارية': 'live', 'مباشرة': 'live',
  completed: 'completed', 'منتهية': 'completed',
  cancelled: 'cancelled', 'ملغية': 'cancelled',
};
const statusKey = (s) => STATUS_KEYS[String(s || '').trim()] || 'scheduled';

const sessionDay = (s) => String(s.date || '').slice(0, 10);
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const sessionStart = (s) => {
  const day = sessionDay(s);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const [y, m, d] = day.split('-').map(Number);
  const match = String(s.start_time || '').trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM|ص|م)?/i);
  if (!match) return null;
  let hours = Number(match[1]);
  const minutes = Number(match[2] || 0);
  const half = (match[3] || '').toUpperCase();
  if ((half === 'PM' || half === 'م') && hours < 12) hours += 12;
  if ((half === 'AM' || half === 'ص') && hours === 12) hours = 0;
  return new Date(y, m - 1, d, hours, minutes);
};

// phase: upcoming | live | ended | completed | cancelled
const sessionTiming = (s, now) => {
  const key = statusKey(s.status);
  if (key === 'cancelled' || key === 'completed') return { phase: key };
  const start = sessionStart(s);
  if (!start) {
    if (sessionDay(s) && sessionDay(s) < dayKey(new Date(now))) return { phase: 'ended' };
    return { phase: 'upcoming' };
  }
  const end = start.getTime() + (Number(s.duration_minutes) || 120) * 60000;
  if (now < start.getTime()) return { phase: 'upcoming', start, msLeft: start.getTime() - now };
  if (now <= end) return { phase: 'live', start, msToEnd: end - now };
  return { phase: 'ended', start };
};

const spanLabel = (ms) => {
  const totalMinutes = Math.max(1, Math.ceil(ms / 60000));
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  const dayText = days === 1 ? 'يوم' : days === 2 ? 'يومين' : days <= 10 ? `${days} أيام` : `${days} يوماً`;
  const hourText = hours === 1 ? 'ساعة' : hours === 2 ? 'ساعتين' : hours <= 10 ? `${hours} ساعات` : `${hours} ساعة`;
  const minuteText = minutes === 1 ? 'دقيقة' : minutes === 2 ? 'دقيقتين' : minutes <= 10 ? `${minutes} دقائق` : `${minutes} دقيقة`;
  // More than 2 days away: days only is clearer
  if (days > 2) return dayText;
  if (days > 0) return hours ? `${dayText} و${hourText}` : dayText;
  if (hours > 0) return minutes ? `${hourText} و${minuteText}` : hourText;
  return minuteText;
};

const countdownLabel = (timing) => {
  if (timing.phase === 'live') return `تنتهي بعد ${spanLabel(timing.msToEnd)}`;
  if (timing.phase !== 'upcoming' || !timing.msLeft) return '';
  if (timing.msLeft < 60000) return 'تبدأ خلال دقيقة';
  if (timing.msLeft < 24 * 3600000) return `تبدأ بعد ${spanLabel(timing.msLeft)}`;
  return `تبدأ بعد ${spanLabel(timing.msLeft - (timing.msLeft % 3600000))}`;
};

function useNow(intervalMs = 30000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

const PHASE_INFO = {
  upcoming: { label: 'مجدولة', icon: CalendarClock, cls: 'bg-primary/10 text-primary border-primary/20' },
  live: { label: 'مباشرة الآن', icon: Radio, cls: 'bg-emerald-600 text-white border-emerald-600' },
  ended: { label: 'انتهت', icon: History, cls: 'bg-slate-100 text-slate-500 border-slate-200' },
  completed: { label: 'منتهية', icon: CheckCircle2, cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  cancelled: { label: 'ملغية', icon: Ban, cls: 'bg-slate-100 text-slate-500 border-slate-200' },
};

const TABS = [
  { key: 'upcoming', label: 'القادمة والمباشرة', icon: CalendarClock },
  { key: 'past', label: 'السابقة', icon: History },
  { key: 'all', label: 'الكل', icon: CalendarDays },
];
const isActivePhase = (phase) => phase === 'upcoming' || phase === 'live';

const getMyId = () => {
  try {
    const info = JSON.parse(localStorage.getItem('userInfo') || '{}');
    const user = info.user || info;
    return String(user._id || user.id || '');
  } catch {
    return '';
  }
};
const idOf = (v) => String(v?._id || v?.id || v || '');

const fmtTime = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
};

export default function AdminSessions() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const now = useNow(30000);

  const { data: sessions = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['liveSessions'],
    queryFn: fetchLiveSessions,
  });

  const { data: trainers = [] } = useQuery({
    queryKey: ['adminRegisteredTrainers'],
    queryFn: fetchRegisteredTrainers,
  });

  const [dialog, setDialog] = useState({ open: false, session: null, defaultHostMode: 'trainer' });
  const [tab, setTab] = useState('upcoming');
  const [search, setSearch] = useState('');
  const [openingId, setOpeningId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [customKeys, setCustomKeys] = useState({});
  const [editingKeyId, setEditingKeyId] = useState(null);
  const [attendanceMap, setAttendanceMap] = useState({});
  const [attendanceOpenId, setAttendanceOpenId] = useState(null);
  const [loadingAttendanceId, setLoadingAttendanceId] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = () => qc.invalidateQueries({ queryKey: ['liveSessions'] });

  // A room the admin hosts is stored under the admin's own account, so compare the owner with the admin and the trainer list
  const myId = getMyId();
  const trainerIds = new Set(trainers.map((t) => idOf(t)));
  const isAdminHosted = (s) => {
    if (s.host_mode === 'self') return true;
    const owner = idOf(s.trainer_id);
    if (!owner) return true;
    if (myId && owner === myId) return true;
    return trainers.length > 0 && !trainerIds.has(owner);
  };

  const flash = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3000);
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    setError('');
    try {
      await deleteLiveSession(toDelete._id || toDelete.id);
      setToDelete(null);
      refresh();
      flash('تم حذف الجلسة.');
    } catch (err) {
      setError(err.message);
    } finally {
      setDeleting(false);
    }
  };

  const handleAdminOpenRoom = async (s, goToClassroom = true) => {
    const sessionId = s._id || s.id;
    const requestedKey = (customKeys[sessionId] ?? s.room_code ?? '').trim();
    setOpeningId(sessionId);
    setError('');
    try {
      const result = await openRoomForAdminRequest(sessionId, requestedKey);
      refresh();
      if (goToClassroom) {
        navigate(`/classroom/${sessionId}`, {
          state: {
            session: result.session,
            isAdminHost: true,
            hasFullAccess: true,
            studentRoomKey: result.room_key,
          },
        });
      } else {
        setEditingKeyId(null);
        flash('تم حفظ مفتاح دخول الطلاب.');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setOpeningId(null);
    }
  };

  const toggleAttendance = async (sessionId) => {
    if (attendanceOpenId === sessionId) {
      setAttendanceOpenId(null);
      return;
    }
    setAttendanceOpenId(sessionId);
    setLoadingAttendanceId(sessionId);
    setError('');
    try {
      const summary = await fetchSessionAttendance(sessionId);
      setAttendanceMap((prev) => ({ ...prev, [sessionId]: summary }));
    } catch (err) {
      setError(err.message);
      setAttendanceOpenId(null);
    } finally {
      setLoadingAttendanceId(null);
    }
  };

  const copyKey = async (sessionId, keyValue) => {
    if (!keyValue) return;
    try {
      await navigator.clipboard.writeText(keyValue);
      setCopiedId(sessionId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      flash(`مفتاح دخول الطلاب: ${keyValue}`);
    }
  };

  // Timing for every session, worked out from the real date and time
  const withTiming = sessions.map((s) => ({ s, timing: sessionTiming(s, now) }));
  const liveNow = withTiming.filter((x) => x.timing.phase === 'live');
  const counts = {
    upcoming: withTiming.filter((x) => isActivePhase(x.timing.phase)).length,
    past: withTiming.filter((x) => !isActivePhase(x.timing.phase)).length,
    all: withTiming.length,
  };

  const q = search.trim().toLowerCase();
  const visible = withTiming
    .filter(({ timing }) =>
      tab === 'all' ? true : tab === 'upcoming' ? isActivePhase(timing.phase) : !isActivePhase(timing.phase)
    )
    .filter(({ s }) => !q || `${s.title || ''} ${s.trainer_name || ''}`.toLowerCase().includes(q))
    .sort((a, b) => {
      const ka = `${sessionDay(a.s)}${a.s.start_time || ''}`;
      const kb = `${sessionDay(b.s)}${b.s.start_time || ''}`;
      // Live first, then soonest upcoming; past sessions newest first
      if (tab === 'upcoming') {
        if (a.timing.phase === 'live' && b.timing.phase !== 'live') return -1;
        if (b.timing.phase === 'live' && a.timing.phase !== 'live') return 1;
        return ka.localeCompare(kb);
      }
      return kb.localeCompare(ka);
    });

  return (
    <div className="space-y-6 text-right" dir="rtl">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-foreground">الجلسات المباشرة</h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            أنشئ غرفاً للمدربين أو للإدارة، وشارك مفتاح الدخول مع الطلاب، وتابع حضورهم.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            type="button"
            variant="outline"
            className="rounded-xl h-10 text-xs font-bold gap-1.5"
            onClick={() => setDialog({ open: true, session: null, defaultHostMode: 'self' })}
          >
            <ShieldCheck className="h-4 w-4 text-primary" /> غرفة للإدارة
          </Button>
          <Button
            type="button"
            className="rounded-xl h-10 text-xs font-extrabold gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground shadow-md"
            onClick={() => setDialog({ open: true, session: null, defaultHostMode: 'trainer' })}
            disabled={trainers.length === 0}
            title={trainers.length === 0 ? 'لا يوجد مدربون مسجلون بعد' : ''}
          >
            <Plus className="h-4 w-4" /> جدولة جلسة لمدرب
          </Button>
        </div>
      </div>

      {(error || notice) && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-bold flex items-center justify-between gap-3 ${
            error ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'
          }`}
        >
          <span className="flex items-center gap-2">
            {error ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
            {error || notice}
          </span>
          <button type="button" onClick={() => { setError(''); setNotice(''); }} aria-label="إغلاق">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Live now */}
      {liveNow.length > 0 && (
        <section className="rounded-2xl bg-gradient-to-l from-emerald-600 to-emerald-500 text-white p-4 sm:p-5 shadow-md space-y-3">
          <div className="flex items-center gap-2 text-sm font-extrabold">
            <span className="relative flex w-2.5 h-2.5">
              <span className="absolute inline-flex w-full h-full rounded-full bg-white opacity-75 animate-ping" />
              <span className="relative inline-flex w-2.5 h-2.5 rounded-full bg-white" />
            </span>
            {liveNow.length === 1 ? 'جلسة مباشرة الآن' : `${liveNow.length} جلسات مباشرة الآن`}
          </div>
          {liveNow.map(({ s, timing }) => {
            const id = s._id || s.id;
            return (
              <div key={id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-white/10 border border-white/15 p-3">
                <div className="min-w-0">
                  <div className="font-extrabold truncate">{s.title}</div>
                  <div className="text-[11px] text-white/80">
                    {isAdminHosted(s) ? 'الإدارة' : s.trainer_name || 'مدرب'} · {countdownLabel(timing)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleAdminOpenRoom(s, true)}
                  disabled={openingId === id}
                  className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-xl bg-white text-emerald-700 text-xs font-extrabold hover:bg-white/90 transition disabled:opacity-60 shrink-0"
                >
                  {openingId === id ? <Loader2 className="w-4 h-4 animate-spin" /> : <DoorOpen className="w-4 h-4" />}
                  دخول الغرفة
                </button>
              </div>
            );
          })}
        </section>
      )}

      {/* Toolbar */}
      <div className="bg-card rounded-2xl border border-border/60 shadow-sm p-2 flex flex-col md:flex-row md:items-center justify-between gap-2">
        <div role="tablist" className="flex items-center gap-1 overflow-x-auto">
          {TABS.map((t) => {
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.key)}
                className={`px-3.5 h-9 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center gap-2 ${
                  active ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                }`}
              >
                <t.icon className="w-3.5 h-3.5" />
                {t.label}
                <span className={`min-w-5 h-5 px-1.5 rounded-full text-[10px] flex items-center justify-center ${
                  active ? 'bg-white/20 text-white' : 'bg-secondary text-foreground/70'
                }`}>
                  {isLoading ? '–' : counts[t.key]}
                </span>
              </button>
            );
          })}
        </div>
        <div className="relative w-full md:w-64">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث بعنوان الجلسة أو المدرب..."
            className="w-full pr-9 pl-3 h-9 text-xs border border-border/60 bg-secondary/40 rounded-xl text-right outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>
      </div>

      {/* List */}
      {isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="bg-card rounded-2xl border border-border/60 p-4 flex gap-4 animate-pulse">
              <div className="w-14 h-16 rounded-xl bg-secondary shrink-0" />
              <div className="flex-1 space-y-2.5 py-1">
                <div className="h-4 w-1/3 bg-secondary rounded" />
                <div className="h-3 w-1/2 bg-secondary rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : isError ? (
        <div className="bg-card rounded-2xl border border-rose-200 p-8 text-center space-y-3">
          <p className="text-sm font-bold text-rose-700">تعذر تحميل الجلسات.</p>
          <Button onClick={() => refetch()} className="rounded-xl h-9 text-xs font-bold bg-primary text-primary-foreground">
            إعادة المحاولة
          </Button>
        </div>
      ) : visible.length === 0 ? (
        <div className="bg-card rounded-2xl border border-dashed border-border p-10 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
            <Video className="w-7 h-7" />
          </div>
          <h3 className="font-extrabold text-foreground">
            {sessions.length === 0 ? 'لا توجد جلسات بعد' : tab === 'upcoming' && !q ? 'لا توجد جلسات قادمة' : 'لا توجد نتائج'}
          </h3>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">
            {sessions.length === 0
              ? 'أنشئ غرفة للإدارة أو جدول جلسة لأحد المدربين المسجلين.'
              : 'جرّب تبويباً آخر أو كلمة بحث مختلفة.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map(({ s, timing }) => {
            const sessionId = s._id || s.id;
            const info = PHASE_INFO[timing.phase] || PHASE_INFO.upcoming;
            const PhaseIcon = info.icon;
            const isLive = timing.phase === 'live';
            const isActive = isActivePhase(timing.phase);
            const isOpening = openingId === sessionId;
            const isAdminHost = isAdminHosted(s);
            const start = timing.start || (sessionDay(s) ? new Date(`${sessionDay(s)}T12:00:00`) : null);
            const validStart = start && !isNaN(start.getTime());
            const currentKey = customKeys[sessionId] ?? s.room_code ?? '';
            const attendance = attendanceMap[sessionId];
            const showAttendance = attendanceOpenId === sessionId;

            return (
              <article
                key={sessionId}
                className={`bg-card rounded-2xl border shadow-sm transition overflow-hidden ${
                  isLive ? 'border-emerald-300 ring-1 ring-emerald-200' : isActive ? 'border-border/60 hover:border-primary/30 hover:shadow-md' : 'border-border/50 opacity-90'
                }`}
              >
                <div className="p-3 sm:p-4 flex flex-col lg:flex-row lg:items-center gap-4">
                  <div className="flex gap-3 sm:gap-4 flex-1 min-w-0">
                    {/* Date block */}
                    <div className={`w-14 h-16 rounded-xl flex flex-col items-center justify-center shrink-0 leading-none ${
                      isLive ? 'bg-emerald-600 text-white' : isActive ? 'bg-primary/10 text-primary' : 'bg-secondary text-muted-foreground'
                    }`}>
                      {validStart ? (
                        <>
                          <span className="text-xl font-extrabold">{start.getDate()}</span>
                          <span className="text-[10px] font-bold mt-1">{start.toLocaleDateString(LOCALE, { month: 'short' })}</span>
                        </>
                      ) : (
                        <CalendarDays className="w-5 h-5" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-extrabold text-foreground text-sm sm:text-base truncate">{s.title}</h3>
                        <span className={`inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full border shrink-0 ${info.cls}`}>
                          <PhaseIcon className="w-3 h-3" />
                          {info.label}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                        <span className={`inline-flex items-center gap-1 font-bold px-1.5 py-0.5 rounded-md ${
                          isAdminHost ? 'bg-primary/10 text-primary' : 'bg-violet-50 text-violet-700'
                        }`}>
                          {isAdminHost ? <ShieldCheck className="w-3 h-3" /> : <User className="w-3 h-3" />}
                          {isAdminHost ? 'الإدارة' : s.trainer_name || 'مدرب'}
                        </span>
                        {validStart && (
                          <span className="inline-flex items-center gap-1">
                            <CalendarDays className="w-3 h-3" />
                            {start.toLocaleDateString(LOCALE, { weekday: 'long' })}
                          </span>
                        )}
                        {s.start_time && (
                          <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" /><bdi>{s.start_time}</bdi></span>
                        )}
                        <span>{s.duration_minutes || 120} دقيقة</span>
                        {countdownLabel(timing) && (
                          <span className={`font-bold ${isLive ? 'text-emerald-700' : 'text-primary'}`}>{countdownLabel(timing)}</span>
                        )}
                      </div>

                      {/* Student key */}
                      <div className="flex items-center gap-2 flex-wrap pt-0.5">
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-muted-foreground">
                          <KeyRound className="h-3.5 w-3.5 text-primary" />
                          مفتاح الطلاب:
                        </span>
                        {editingKeyId === sessionId ? (
                          <>
                            <input
                              type="text"
                              autoFocus
                              value={currentKey}
                              onChange={(e) => setCustomKeys((prev) => ({ ...prev, [sessionId]: e.target.value }))}
                              onKeyDown={(e) => e.key === 'Enter' && handleAdminOpenRoom(s, false)}
                              placeholder="مفتاح الدخول"
                              dir="ltr"
                              className="h-7 w-32 px-2 rounded-lg border border-primary/40 bg-background text-xs font-mono font-bold outline-none focus:ring-2 focus:ring-primary/30"
                            />
                            <button
                              type="button"
                              onClick={() => handleAdminOpenRoom(s, false)}
                              disabled={isOpening}
                              className="h-7 px-2.5 rounded-lg bg-primary text-primary-foreground text-[11px] font-bold disabled:opacity-60"
                            >
                              {isOpening ? 'جارٍ الحفظ…' : 'حفظ'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingKeyId(null);
                                setCustomKeys((prev) => {
                                  const next = { ...prev };
                                  delete next[sessionId];
                                  return next;
                                });
                              }}
                              className="h-7 px-2 rounded-lg text-[11px] font-bold text-muted-foreground hover:bg-secondary"
                            >
                              إلغاء
                            </button>
                          </>
                        ) : (
                          <>
                            {s.room_code ? (
                              <button
                                type="button"
                                onClick={() => copyKey(sessionId, s.room_code)}
                                className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-secondary/70 hover:bg-secondary text-xs font-mono font-bold"
                                title="نسخ المفتاح لإرساله للطلاب"
                              >
                                {copiedId === sessionId ? (
                                  <>
                                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                                    <span className="font-sans">تم النسخ</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3.5 w-3.5" />
                                    <span dir="ltr">{s.room_code}</span>
                                  </>
                                )}
                              </button>
                            ) : (
                              <span className="text-[11px] text-amber-700 font-bold">لم يُحدد بعد</span>
                            )}
                            {isActive && (
                              <button
                                type="button"
                                onClick={() => setEditingKeyId(sessionId)}
                                className="text-[11px] font-bold text-primary hover:underline"
                              >
                                {s.room_code ? 'تغيير' : 'تحديد المفتاح'}
                              </button>
                            )}
                          </>
                        )}
                      </div>

                      {s.meeting_url && (
                        <a href={s.meeting_url} target="_blank" rel="noreferrer" className="text-[11px] text-primary hover:underline inline-block truncate max-w-full" dir="ltr">
                          {s.meeting_url}
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="grid grid-cols-[1fr_1fr_auto] gap-2 lg:flex lg:flex-wrap lg:items-center shrink-0 lg:border-r lg:border-border/50 lg:pr-4">
                    {isActive && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => handleAdminOpenRoom(s, true)}
                        disabled={isOpening}
                        className={`col-span-3 lg:col-span-1 h-10 lg:h-9 px-3.5 rounded-xl gap-1.5 text-xs font-bold whitespace-nowrap text-white ${
                          isLive ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-primary hover:bg-primary/90'
                        }`}
                      >
                        {isOpening ? <Loader2 className="h-4 w-4 animate-spin" /> : <DoorOpen className="h-4 w-4" />}
                        {isLive ? 'دخول الغرفة' : 'فتح الغرفة'}
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => toggleAttendance(sessionId)}
                      disabled={loadingAttendanceId === sessionId}
                      className={`h-9 px-3.5 rounded-xl gap-1.5 text-xs font-bold whitespace-nowrap ${showAttendance ? 'border-primary/40 text-primary bg-primary/5' : ''}`}
                    >
                      {loadingAttendanceId === sessionId ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserCheck className="h-3.5 w-3.5" />}
                      الحضور
                      {showAttendance ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setDialog({ open: true, session: s, defaultHostMode: 'trainer' })}
                      className="h-9 px-3.5 rounded-xl gap-1.5 text-xs font-bold whitespace-nowrap"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      تعديل
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      title="حذف الجلسة"
                      aria-label="حذف الجلسة"
                      onClick={() => setToDelete(s)}
                      className="h-9 w-9 p-0 rounded-xl text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                {/* Attendance */}
                {showAttendance && attendance && (
                  <div className="border-t border-border/50 bg-secondary/30 p-3 sm:p-4 space-y-3">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        داخل الغرفة الآن: {attendance.online_students_count ?? 0}
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-card border border-border/60 text-foreground/80">
                        <Users className="w-3 h-3" />
                        إجمالي من حضر: {attendance.total_students ?? 0}
                      </span>
                    </div>
                    {attendance.records?.length > 0 ? (
                      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {attendance.records.map((rec, idx) => (
                          <div key={rec._id || `${rec.user_id}-${idx}`} className="rounded-xl bg-card border border-border/60 px-3 py-2 flex items-center gap-2.5">
                            <div className="relative shrink-0">
                              <div className="w-8 h-8 rounded-full bg-primary/10 text-primary font-extrabold text-xs flex items-center justify-center">
                                {String(rec.user_name || 'ط').trim().charAt(0)}
                              </div>
                              <span className={`absolute -bottom-0.5 -left-0.5 w-2.5 h-2.5 rounded-full border-2 border-card ${rec.is_online ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-bold text-foreground truncate">{rec.user_name || 'طالب'}</div>
                              <div className="text-[10px] text-muted-foreground">
                                دخول <bdi>{fmtTime(rec.joined_at) || '—'}</bdi>
                                {' · '}
                                {rec.is_online ? (
                                  <span className="text-emerald-700 font-bold">ما زال داخل الغرفة</span>
                                ) : (
                                  <>خروج <bdi>{fmtTime(rec.left_at) || '—'}</bdi></>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">لم يدخل أي طالب هذه الجلسة بعد.</p>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Delete confirmation */}
      {toDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card rounded-3xl border border-border/50 max-w-sm w-full p-6 shadow-2xl space-y-4 text-center">
            <div className="w-12 h-12 rounded-full bg-destructive/15 text-destructive flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="font-extrabold text-foreground text-base">حذف الجلسة</h3>
            <p className="text-xs text-muted-foreground">
              سيتم حذف «{toDelete.title}» وسجل حضورها نهائياً. لا يمكن التراجع عن هذا الإجراء.
            </p>
            <div className="flex items-center gap-3 pt-1">
              <Button type="button" variant="outline" onClick={() => setToDelete(null)} className="flex-1 rounded-xl text-xs font-bold">
                إلغاء
              </Button>
              <Button
                type="button"
                disabled={deleting}
                onClick={confirmDelete}
                className="flex-1 bg-destructive hover:bg-destructive/90 text-white rounded-xl text-xs font-bold gap-2"
              >
                {deleting && <Loader2 className="w-4 h-4 animate-spin" />}
                حذف نهائي
              </Button>
            </div>
          </div>
        </div>
      )}

      <SessionDialog
        open={dialog.open}
        session={dialog.session}
        trainers={trainers}
        defaultHostMode={dialog.defaultHostMode}
        onOpenChange={(open) => setDialog((d) => ({ ...d, open }))}
      />
    </div>
  );
}
