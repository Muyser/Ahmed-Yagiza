import { format, isBefore, startOfDay } from 'date-fns';
import { ar } from 'date-fns/locale';
import { CalendarDays, Clock, Video } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLiveSessions } from '@/hooks/useData';
import { useAuth } from '@/lib/AuthContext';
import { SESSION_STATUS } from '@/lib/format';
import Skeleton from '@/components/shared/Skeleton';
import EmptyState from '@/components/shared/EmptyState';
import SectionTitle from './SectionTitle';
import Reveal from '@/components/motion/Reveal';

const STATUS_STYLE = {
  scheduled: 'bg-accent text-accent-foreground',
  live: 'bg-destructive/10 text-destructive',
  completed: 'bg-secondary text-muted-foreground',
};

export default function UpcomingSessions() {
  const { data: sessions = [], isLoading } = useLiveSessions();
  const { user } = useAuth();
  const upcoming = sessions
    .filter((s) => !isBefore(new Date(`${s.date}T12:00:00`), startOfDay(new Date())))
    .sort((a, b) => `${a.date}${a.start_time}`.localeCompare(`${b.date}${b.start_time}`));

  return (
    <section id="schedule" className="py-20 sm:py-28 px-4 sm:px-6 bg-card">
      <div className="max-w-7xl mx-auto">
        <SectionTitle overline="الجدول" title="الجلسات المباشرة القادمة" subtitle="تابع جدول الجلسات المباشرة وانضم في موعدها." />
        {isLoading ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6 max-w-5xl mx-auto">
            {[1, 2, 3].map((i) => <Skeleton key={i} className="h-36" />)}
          </div>
        ) : upcoming.length === 0 ? (
          <EmptyState message="لا توجد جلسات مباشرة مجدولة حالياً." />
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6 max-w-5xl mx-auto">
            {upcoming.map((s) => {
              const canEnter = user && (user.role === 'admin' || s.trainer_id === user.id);
              return (
                <Reveal key={s.id} className="rounded-3xl border border-border/70 p-6 flex flex-col">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-display font-bold leading-snug">{s.title}</h3>
                    <span className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold ${STATUS_STYLE[s.status] || ''}`}>
                      {SESSION_STATUS[s.status] || s.status}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground mt-2">المدرب: {s.trainer_name}</p>
                  <div className="flex items-center gap-4 mt-4 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <CalendarDays className="h-3.5 w-3.5" />
                      {format(new Date(`${s.date}T12:00:00`), 'EEEE d MMMM', { locale: ar })}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      <bdi>{s.start_time}</bdi>
                    </span>
                  </div>
                  {canEnter && (
                    <Link to={`/classroom/${s.id}`} className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-brand hover:text-primary transition-colors">
                      <Video className="h-4 w-4" />
                      دخول القاعة المباشرة
                    </Link>
                  )}
                </Reveal>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}