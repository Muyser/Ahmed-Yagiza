import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import {
  Video, KeyRound, CalendarDays, Clock, Timer, Radio, CheckCircle2, Ban,
  CalendarClock, Copy, Check, Users, StickyNote, CalendarPlus, History, Plus,
} from 'lucide-react';
import useRole from '@/hooks/useRole';
import PageHeader from '@/components/shared/PageHeader';
import Skeleton from '@/components/shared/Skeleton';
import { Button } from '@/components/ui/button';

const RAW_API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const API_URL = RAW_API_URL.replace(/\/+$/, '');
const LOCALE = 'ar-EG-u-nu-latn';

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

// Sessions are stored with Arabic or English status names
const STATUS_KEYS = {
  scheduled: 'scheduled', 'مجدولة': 'scheduled',
  ongoing: 'live', live: 'live', 'جارية': 'live', 'مباشرة': 'live',
  completed: 'completed', 'منتهية': 'completed',
  cancelled: 'cancelled', 'ملغية': 'cancelled',
};
const statusKey = (s) => STATUS_KEYS[String(s || '').trim()] || 'scheduled';

const STATUS_INFO = {
  upcoming: { label: 'مجدولة', icon: CalendarClock, badge: 'bg-primary/10 text-primary border-primary/20', bar: 'bg-primary' },
  ended: { label: 'انتهت صلاحيتها', icon: History, badge: 'bg-slate-100 text-slate-500 border-slate-200', bar: 'bg-slate-300' },
  scheduled: { label: 'مجدولة', icon: CalendarClock, badge: 'bg-primary/10 text-primary border-primary/20', bar: 'bg-primary' },
  live: { label: 'مباشرة الآن', icon: Radio, badge: 'bg-emerald-600 text-white border-emerald-600', bar: 'bg-emerald-500' },
  completed: { label: 'منتهية', icon: CheckCircle2, badge: 'bg-sky-50 text-sky-700 border-sky-200', bar: 'bg-sky-400' },
  cancelled: { label: 'ملغية', icon: Ban, badge: 'bg-slate-100 text-slate-600 border-slate-200', bar: 'bg-slate-300' },
};

const TABS = [
  { key: 'upcoming', label: 'القادمة', icon: CalendarClock },
  { key: 'past', label: 'السابقة', icon: History },
  { key: 'all', label: 'الكل', icon: CalendarDays },
];

const parseDate = (value) => {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const sessionDay = (s) => String(s.date || '').slice(0, 10);
const sortKey = (s) => `${sessionDay(s)}${s.start_time || ''}`;

// ---- Session timing: based on the real date and time, not only the stored status ----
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
    const today = dayKey(new Date(now));
    if (sessionDay(s) && sessionDay(s) < today) return { phase: 'ended' };
    return { phase: 'upcoming', start: null };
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
  const dayText = days === 1 ? 'يوم' : days === 2 ? 'يومين' : `${days} أيام`;
  const hourText = hours === 1 ? 'ساعة' : hours === 2 ? 'ساعتين' : `${hours} ساعات`;
  const minuteText = minutes === 1 ? 'دقيقة' : minutes === 2 ? 'دقيقتين' : `${minutes} دقيقة`;
  if (days > 0) return hours ? `${dayText} و${hourText}` : dayText;
  if (hours > 0) return minutes ? `${hourText} و${minuteText}` : hourText;
  return minuteText;
};

// "تبدأ بعد ساعتين و15 دقيقة" / "تبدأ غداً الساعة 18:00"
const countdownLabel = (timing) => {
  if (timing.phase === 'live') return `تنتهي بعد ${spanLabel(timing.msToEnd)}`;
  if (timing.phase !== 'upcoming' || !timing.msLeft) return '';
  if (timing.msLeft < 60000) return 'تبدأ خلال دقيقة';
  if (timing.msLeft < 24 * 3600000) return `تبدأ بعد ${spanLabel(timing.msLeft)}`;
  return `تبدأ بعد ${spanLabel(timing.msLeft - (timing.msLeft % 3600000))}`;
};

// Re-render every 30 seconds so the countdown stays current
function useNow(intervalMs = 30000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

const formatDate = (value) => {
  const d = parseDate(value);
  if (!d) return value || 'تاريخ غير محدد';
  return d.toLocaleDateString(LOCALE, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
};

const whenLabel = (value) => {
  const d = parseDate(value);
  if (!d) return '';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(d);
  target.setHours(0, 0, 0, 0);
  const days = Math.round((target - today) / 86400000);
  if (days === 0) return 'اليوم';
  if (days === 1) return 'غداً';
  if (days === 2) return 'بعد يومين';
  if (days > 2 && days <= 10) return `بعد ${days} أيام`;
  if (days > 10) return `بعد ${days} يوماً`;
  return '';
};

const durationLabel = (minutes) => {
  const m = Number(minutes) || 120;
  if (m < 60) return `${m} دقيقة`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  const hours = h === 1 ? 'ساعة' : h === 2 ? 'ساعتان' : `${h} ساعات`;
  return rest ? `${hours} و${rest} دقيقة` : hours;
};

function StatCard({ icon: Icon, label, value, tone }) {
  return (
    <div className="rounded-2xl border border-border/70 bg-card p-4 flex items-center gap-3 shadow-sm">
      <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${tone}`}>
        <Icon className="w-5 h-5" />
      </div>
      <div className="min-w-0">
        <div className="text-[11px] font-semibold text-muted-foreground">{label}</div>
        <div className="text-lg font-extrabold text-foreground leading-tight">{value}</div>
      </div>
    </div>
  );
}

function RoomCode({ code, light = false }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard can be blocked; the code is still visible
    }
  };
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs border ${
        light ? 'bg-white/15 border-white/20 text-primary-foreground' : 'bg-slate-50 border-slate-200 text-slate-700'
      }`}
    >
      <KeyRound className="w-3.5 h-3.5" />
      رمز الغرفة:
      <bdi className="font-mono font-bold tracking-wider">{code}</bdi>
      <button
        type="button"
        onClick={copy}
        title="نسخ الرمز"
        className={`w-6 h-6 rounded-md flex items-center justify-center transition ${light ? 'hover:bg-white/20' : 'hover:bg-slate-200'}`}
      >
        {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
      </button>
    </span>
  );
}

function SessionCard({ session, timing, onEnter }) {
  const info = STATUS_INFO[timing.phase];
  const StatusIcon = info.icon;
  const d = parseDate(session.date);
  const isLive = timing.phase === 'live';
  const isUpcoming = timing.phase === 'upcoming';
  const isPast = !isUpcoming && !isLive;
  // Once its time has passed the room code is expired: book again to get a new one
  const canEnter = isUpcoming || isLive;
  const countdown = countdownLabel(timing);
  const attendees = Array.isArray(session.attendance) ? session.attendance.length : 0;

  return (
    <article
      className={`relative rounded-2xl border bg-card shadow-sm hover:shadow-md transition overflow-hidden ${
        isLive ? 'border-emerald-200 ring-2 ring-emerald-100' : isPast ? 'border-border/60 opacity-90' : 'border-border/70'
      }`}
    >
      <span className={`absolute inset-y-0 right-0 w-1 ${info.bar}`} />
      <div className="p-4 sm:p-5 flex flex-col sm:flex-row gap-4">
        <div
          className={`w-16 h-16 rounded-2xl border flex flex-col items-center justify-center shrink-0 ${
            isUpcoming || isLive ? 'bg-primary/10 border-primary/15 text-primary' : 'bg-slate-50 border-slate-100 text-slate-500'
          }`}
        >
          <span className="text-xl font-extrabold leading-none">{d ? d.toLocaleDateString(LOCALE, { day: 'numeric' }) : '--'}</span>
          <span className="text-[11px] font-bold mt-1">{d ? d.toLocaleDateString(LOCALE, { month: 'short' }) : ''}</span>
        </div>

        <div className="flex-1 min-w-0 space-y-2.5">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <h3 className="font-bold text-base text-foreground leading-snug break-words">{session.title || 'جلسة مباشرة'}</h3>
            <div className="flex items-center gap-2">
              {countdown && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold ${
                    isLive ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'
                  }`}
                >
                  <Timer className="w-3 h-3" />
                  {countdown}
                </span>
              )}
              <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold ${info.badge}`}>
                <StatusIcon className={`w-3.5 h-3.5 ${isLive ? 'animate-pulse' : ''}`} />
                {info.label}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="w-3.5 h-3.5" />
              {formatDate(session.date)}
            </span>
            {session.start_time && (
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                <bdi>{session.start_time}</bdi>
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <Timer className="w-3.5 h-3.5" />
              {durationLabel(session.duration_minutes)}
            </span>
            {timing.phase === 'completed' && attendees > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                {attendees} حضور
              </span>
            )}
          </div>

          {session.notes && (
            <p className="flex items-start gap-1.5 text-xs text-slate-600 bg-slate-50 rounded-xl px-3 py-2">
              <StickyNote className="w-3.5 h-3.5 shrink-0 mt-px text-slate-400" />
              <span className="break-words">{session.notes}</span>
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            {session.room_code ? (
              isPast ? (
                <span className="inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs border bg-slate-50 border-slate-200 text-slate-400">
                  <KeyRound className="w-3.5 h-3.5" />
                  رمز الغرفة:
                  <bdi className="font-mono font-bold tracking-wider line-through">{session.room_code}</bdi>
                  <span className="text-[10px] font-bold text-slate-500 bg-slate-200/70 rounded-md px-1.5 py-0.5">منتهي</span>
                </span>
              ) : (
                <RoomCode code={session.room_code} />
              )
            ) : (
              <span />
            )}
            {canEnter ? (
              <Button
                type="button"
                onClick={() => onEnter(session)}
                className={`rounded-xl gap-2 font-bold h-9 px-4 ${
                  isLive
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm shadow-emerald-600/20'
                    : 'bg-primary hover:bg-primary/90 text-primary-foreground'
                }`}
              >
                <Video className="w-4 h-4" />
                {isLive ? 'انضم الآن' : 'دخول القاعة'}
              </Button>
            ) : timing.phase !== 'cancelled' ? (
              <Button asChild variant="outline" className="rounded-xl gap-2 font-bold h-9 px-4 text-primary border-primary/30 hover:bg-primary/5">
                <Link to="/trainer/book">
                  <CalendarPlus className="w-4 h-4" />
                  احجز مرة أخرى
                </Link>
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </article>
  );
}

export default function TrainerSessions() {
  const { user } = useRole();
  const navigate = useNavigate();
  const userId = user?.id || user?._id;
  const [tab, setTab] = useState('upcoming');
  const now = useNow();

  const { data: sessions = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['trainerSessions', userId],
    queryFn: async () => {
      const token = getAuthToken();
      const res = await fetch(`${API_URL}/live-sessions`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('فشل في جلب الجلسات المباشرة');
      const data = await res.json();
      return Array.isArray(data) ? data : data?.sessions || data?.data || [];
    },
    enabled: Boolean(userId),
  });

  const handleEnterRoom = (s) => {
    navigate(`/classroom/${s._id || s.id}`, {
      state: { session: s, hasFullAccess: true, studentRoomKey: s.room_code || '' },
    });
  };

  const view = useMemo(() => {
    const today = dayKey(new Date(now));
    const timings = new Map();
    const upcoming = [];
    const past = [];
    sessions.forEach((s) => {
      const timing = sessionTiming(s, now);
      timings.set(s, timing);
      if (timing.phase === 'live' || timing.phase === 'upcoming') upcoming.push(s);
      else past.push(s);
    });
    // Live first, then the nearest start; past sessions newest first
    upcoming.sort((a, b) => {
      const liveA = timings.get(a).phase === 'live' ? 0 : 1;
      const liveB = timings.get(b).phase === 'live' ? 0 : 1;
      return liveA - liveB || sortKey(a).localeCompare(sortKey(b));
    });
    past.sort((a, b) => sortKey(b).localeCompare(sortKey(a)));
    // Finished = marked completed, or its time has passed (not cancelled)
    const completed = sessions.filter((s) => ['completed', 'ended'].includes(timings.get(s).phase));
    const hours = completed.reduce((sum, s) => sum + (Number(s.duration_minutes) || 120), 0) / 60;
    const todayCount = upcoming.filter((s) => sessionDay(s) === today).length;
    return { upcoming, past, all: [...upcoming, ...past], timings, completed: completed.length, hours, todayCount };
  }, [sessions, now]);

  const shown = view[tab];
  const next = view.upcoming[0];
  const nextTiming = next ? view.timings.get(next) : null;
  const nextIsLive = nextTiming?.phase === 'live';

  return (
    <div className="space-y-6 text-right" dir="rtl">
      <PageHeader
        title="جلساتي المباشرة"
        subtitle="ادخل القاعة في موعد جلستك لإدارة الحضور وعرض الملفات ومشاركة الشاشة."
        actions={
          <Button asChild className="rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-bold">
            <Link to="/trainer/book">
              <Plus className="w-4 h-4" />
              حجز جلسة جديدة
            </Link>
          </Button>
        }
      />

      {/* Next session */}
      {!isLoading && next && (
        <section
          className={`relative overflow-hidden rounded-3xl p-6 sm:p-7 text-white shadow-lg ${
            nextIsLive ? 'bg-gradient-to-l from-emerald-600 to-teal-600 shadow-emerald-600/20' : 'bg-primary text-primary-foreground shadow-primary/20'
          }`}
        >
          <div className="absolute -left-14 -top-14 w-48 h-48 rounded-full bg-white/10" />
          <div className="absolute left-28 -bottom-16 w-36 h-36 rounded-full bg-white/5" />
          <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
            <div className="space-y-2.5 min-w-0">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold bg-white/15 rounded-full px-3 py-1">
                {nextIsLive ? <Radio className="w-3.5 h-3.5 animate-pulse" /> : <CalendarClock className="w-3.5 h-3.5" />}
                {nextIsLive ? 'جلستك مباشرة الآن' : `جلستك القادمة · ${whenLabel(next.date) || formatDate(next.date)}`}
              </p>
              <h2 className="text-xl sm:text-2xl font-extrabold break-words">{next.title || 'جلسة مباشرة'}</h2>
              {countdownLabel(nextTiming) && (
                <p className="inline-flex items-center gap-2 text-lg sm:text-xl font-extrabold">
                  <Timer className="w-5 h-5" />
                  {countdownLabel(nextTiming)}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs opacity-85">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="w-3.5 h-3.5" />
                  {formatDate(next.date)}
                </span>
                {next.start_time && (
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    <bdi>{next.start_time}</bdi>
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <Timer className="w-3.5 h-3.5" />
                  {durationLabel(next.duration_minutes)}
                </span>
              </div>
              {next.room_code && <RoomCode code={next.room_code} light />}
            </div>
            <button
              type="button"
              onClick={() => handleEnterRoom(next)}
              className={`shrink-0 inline-flex items-center justify-center gap-2 h-12 px-6 rounded-xl bg-white text-sm font-extrabold shadow-sm hover:bg-white/90 transition ${
                nextIsLive ? 'text-emerald-700' : 'text-primary'
              }`}
            >
              <Video className="w-5 h-5" />
              {nextIsLive ? 'انضم الآن' : 'دخول القاعة'}
            </button>
          </div>
        </section>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard icon={CalendarClock} label="جلسات قادمة" value={view.upcoming.length} tone="bg-primary/10 text-primary" />
        <StatCard icon={CalendarDays} label="جلسات اليوم" value={view.todayCount} tone="bg-amber-50 text-amber-700" />
        <StatCard icon={CheckCircle2} label="جلسات منتهية" value={view.completed} tone="bg-emerald-50 text-emerald-700" />
        <StatCard
          icon={Timer}
          label="ساعات التدريب"
          value={Number.isInteger(view.hours) ? view.hours : view.hours.toFixed(1)}
          tone="bg-violet-50 text-violet-700"
        />
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {TABS.map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`shrink-0 inline-flex items-center gap-2 h-9 px-4 rounded-full text-xs font-bold border transition ${
                active ? 'bg-primary text-primary-foreground border-primary' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <t.icon className="w-3.5 h-3.5" />
              {t.label}
              <span className={`min-w-5 h-5 px-1.5 rounded-full text-[10px] flex items-center justify-center ${active ? 'bg-white/20' : 'bg-slate-100'}`}>
                {view[t.key].length}
              </span>
            </button>
          );
        })}
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-32 rounded-2xl" />)}
        </div>
      ) : isError ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center space-y-3">
          <p className="text-sm font-bold text-rose-700">تعذر تحميل الجلسات.</p>
          <Button variant="outline" onClick={() => refetch()} className="rounded-xl">إعادة المحاولة</Button>
        </div>
      ) : shown.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
            <CalendarPlus className="w-7 h-7" />
          </div>
          <p className="font-bold text-slate-800">
            {tab === 'past' ? 'لا توجد جلسات سابقة' : 'لا توجد جلسات قادمة'}
          </p>
          {tab !== 'past' && (
            <>
              <p className="text-xs text-muted-foreground">تُنشأ جلساتك تلقائياً عند تأكيد الإدارة لحجزك.</p>
              <Button asChild className="rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-bold">
                <Link to="/trainer/book">احجز القاعة الآن</Link>
              </Button>
            </>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {shown.map((s) => (
            <SessionCard key={s._id || s.id} session={s} timing={view.timings.get(s)} onEnter={handleEnterRoom} />
          ))}
        </div>
      )}
    </div>
  );
}
