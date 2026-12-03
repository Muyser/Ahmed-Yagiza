import { useState, useEffect } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Mic, Radio, MessageSquare, ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Image } from '@/components/ui/image';
import Reveal from '@/components/motion/Reveal';
import { TRAINER_IMG } from '@/lib/assets';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const PARTICIPANTS = ['س', 'خ', 'م', 'ي', '+8'];
const CHAT = [
  { n: 'سارة', t: 'هذا المحتوى سيغير طريقة عملي بالكامل!' },
  { n: 'خالد', t: 'شكراً على هذا الشرح الواضح.' },
  { n: 'منى', t: 'متحمسون جداً للجزء العملي.' },
];

function extractSessionsArray(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.sessions)) return payload.sessions;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.data?.sessions)) return payload.data.sessions;
  return [];
}

export default function LiveSection() {
  const reduce = useReducedMotion();
  const navigate = useNavigate();
  const [activeSession, setActiveSession] = useState(null);

  useEffect(() => {
    let isMounted = true;

    const fetchActiveSession = async () => {
      try {
        let token = '';
        try {
          const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
          token = userInfo?.token || localStorage.getItem('token') || '';
        } catch {
          token = '';
        }

        const headers = token ? { Authorization: `Bearer ${token}` } : {};
        const endpoints = token
          ? [`${API_URL}/live-sessions`, `${API_URL}/live-sessions/public`]
          : [`${API_URL}/live-sessions/public`];

        let sessions = [];

        for (const url of endpoints) {
          const res = await fetch(url, { headers });
          if (!res.ok) continue;

          const payload = await res.json().catch(() => null);
          const list = extractSessionsArray(payload);
          if (list.length > 0) {
            sessions = list;
            break;
          }
        }

        if (isMounted && Array.isArray(sessions) && sessions.length > 0) {
          const ongoingOrScheduled =
            sessions.find((s) =>
              ['ongoing', 'scheduled', 'active', 'live', 'جارية', 'مجدولة'].includes(
                String(s?.status || '').toLowerCase()
              )
            ) || sessions[0];
          setActiveSession(ongoingOrScheduled || null);
        }
      } catch (err) {
        console.error('فشل جلب الجلسة المباشرة:', err);
      }
    };

    fetchActiveSession();
    return () => {
      isMounted = false;
    };
  }, []);

  const nextSessionId = activeSession?._id || activeSession?.id || null;

  const handleJoinClick = (e) => {
    e.preventDefault();
    if (nextSessionId) {
      navigate(`/classroom/${nextSessionId}`, {
        state: { session: activeSession },
      });
    } else {
      navigate('/student/classroom');
    }
  };

  const presenterName = activeSession?.trainer_name || 'أحمد يقظه';
  const sessionLabel = activeSession?.title || 'يتحدث الآن';
  const isLiveNow = ['ongoing', 'live', 'جارية'].includes(
    String(activeSession?.status || '').toLowerCase()
  );

  return (
    <section id="live" className="py-20 sm:py-28 px-4 sm:px-6">
      <div className="relative max-w-6xl mx-auto rounded-2xl bg-foreground text-primary-foreground px-6 sm:px-12 py-14 sm:py-20 overflow-hidden shadow-xl">
        <motion.div
          className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-brand/25 blur-3xl"
          animate={reduce ? undefined : { x: [0, 18, 0] }}
          transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }}
        />
        <motion.div
          className="pointer-events-none absolute -bottom-28 -left-20 h-72 w-72 rounded-full bg-gold/15 blur-3xl"
          animate={reduce ? undefined : { x: [0, -16, 0] }}
          transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
        />

        <div className="relative z-10 grid lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <Reveal className="lg:col-span-6 space-y-5">
            <span className="inline-flex items-center gap-2 rounded-full bg-brand/15 text-brand px-4 py-1.5 text-xs font-semibold shadow-sm">
              القاعة الإلكترونية
            </span>

            <h2 className="font-display text-3xl sm:text-4xl font-bold leading-snug">
              قاعة تدريب حيّة، من أي مكان
            </h2>

            <p className="text-primary-foreground/75 text-sm sm:text-base leading-relaxed max-w-lg">
              جلسات مباشرة تفاعلية: عرض مباشر، نقاش مفتوح، أسئلة وأجوبة لحظية، ومؤقت مهام واستطلاعات ومتابعة دقيقة لحضور كل مشارك — كل ذلك من داخل المنصة.
            </p>

            <ul className="pt-1 space-y-3 text-sm text-primary-foreground/85">
              <li className="flex items-center gap-2.5">
                <span className="h-7 w-7 rounded-lg bg-chart-2/15 text-chart-2 grid place-items-center shrink-0">
                  <Mic className="h-4 w-4" />
                </span>
                <span>مشاركة شاشة وعرض ملفات وصوت مع إدارة كاملة للمشاركين</span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="h-7 w-7 rounded-lg bg-chart-2/15 text-chart-2 grid place-items-center shrink-0">
                  <MessageSquare className="h-4 w-4" />
                </span>
                <span>دردشة مباشرة، استطلاعات سريعة، ورفع اليد للأسئلة</span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="h-7 w-7 rounded-lg bg-chart-2/15 text-chart-2 grid place-items-center shrink-0">
                  <Radio className="h-4 w-4" />
                </span>
                <span>تسجيل أوقات الدخول والخروج وملخص الجلسات</span>
              </li>
            </ul>

            <div className="pt-3">
              <button
                type="button"
                onClick={handleJoinClick}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand text-white px-6 h-12 text-sm font-bold hover:bg-brand/90 transition-all shadow-md hover:shadow-xl cursor-pointer"
              >
                <span>انضم إلى القاعة المباشرة</span>
                <ArrowLeft className="h-4 w-4" />
              </button>
            </div>
          </Reveal>

          <Reveal className="lg:col-span-6 max-w-[310px] sm:max-w-md mx-auto w-full space-y-4">
            <div className="relative rounded-2xl overflow-hidden shadow-md hover:shadow-xl transition-shadow duration-300">
              <Image
                src={TRAINER_IMG}
                alt="جلسة تدريب مباشرة"
                className="w-full h-36 sm:h-40 object-cover object-top"
              />
              <span className="absolute top-3 right-3 rounded-full bg-destructive px-2.5 py-0.5 text-[11px] font-bold flex items-center gap-1.5 shadow-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-card animate-pulse" />
                {isLiveNow ? 'مباشر الآن' : 'مباشر'}
              </span>
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-foreground/95 via-foreground/65 to-transparent p-3.5 pt-10 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-sm">{presenterName}</div>
                  <div className="text-[11px] text-primary-foreground/70 flex items-center gap-1 mt-0.5">
                    <Mic className="h-3 w-3 text-chart-2" />
                    <span>{sessionLabel}</span>
                  </div>
                </div>
                <div className="flex -space-x-2" dir="ltr">
                  {PARTICIPANTS.map((c, i) => (
                    <span
                      key={i}
                      className={`h-7 w-7 rounded-full grid place-items-center text-[11px] font-bold ${
                        i === 0
                          ? 'bg-chart-2 text-foreground ring-2 ring-chart-2/60'
                          : 'bg-brand/80'
                      }`}
                    >
                      {c}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-card/10 backdrop-blur-sm divide-y divide-card/10 shadow-md overflow-hidden">
              {CHAT.map((m) => (
                <div key={m.n} className="px-4 py-3 text-xs hover:bg-card/5 transition-colors">
                  <span className="font-bold text-brand">{m.n}: </span>
                  <span className="text-primary-foreground/80">{m.t}</span>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}