import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, CalendarDays, Clock, MapPin, Tag, Users, Video, Ban } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Image } from '@/components/ui/image';
import useRole from '@/hooks/useRole';
import Skeleton from '@/components/shared/Skeleton';
import StatusBadge from '@/components/shared/StatusBadge';
import { fmtMoney, fmtDate, PROGRAM_TYPE, PROGRAM_STATUS, ATTENDANCE_LABELS, ENROLLMENT_STATUS } from '@/lib/format';

export default function ProgramDetails() {
  const { id } = useParams();
  const qc = useQueryClient();
  const { user, isAdmin } = useRole();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const { data: program, isLoading, isError, refetch } = useQuery({
    queryKey: ['program', id],
    queryFn: () => base44.entities.Program.get(id),
    retry: false,
  });

  const { data: enrollPage } = useQuery({
    queryKey: ['myEnrollment', id, user?.id],
    queryFn: () => base44.entities.Enrollment.filter({ program_id: id, user_id: user.id }, { limit: 5 }),
    enabled: !!user?.id,
  });
  const enrollment = enrollPage?.items?.[0] || null;

  const isOwner = !!program && program.trainer_id === user?.id;
  const canSeeMeeting = !!program?.meeting_url && (enrollment?.status === 'confirmed' || isOwner || isAdmin);

  const enroll = async () => {
    setBusy(true);
    setError('');
    try {
      await base44.entities.Enrollment.create({
        user_id: user.id,
        user_name: user?.full_name || user?.email || '',
        program_id: program.id,
        program_title: program.title,
        trainer_id: program.trainer_id || '',
        trainer_name: program.trainer_name || '',
        status: 'pending',
      });
      qc.invalidateQueries({ queryKey: ['myEnrollment', id] });
      qc.invalidateQueries({ queryKey: ['myEnrollments'] });
    } catch (e) {
      setError('تعذر إتمام التسجيل. حاول مرة أخرى.');
    } finally {
      setBusy(false);
    }
  };

  const cancelEnroll = async () => {
    setBusy(true);
    setError('');
    try {
      await base44.functions.invoke('memberActions', { action: 'cancel_enrollment', enrollment_id: enrollment.id });
      qc.invalidateQueries({ queryKey: ['myEnrollment', id] });
      qc.invalidateQueries({ queryKey: ['myEnrollments'] });
    } catch (e) {
      setError('تعذر إلغاء التسجيل. حاول مرة أخرى.');
    } finally {
      setBusy(false);
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto space-y-5">
        <Skeleton className="h-64 rounded-2xl" />
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-3/4" />
      </div>
    );
  }

  if (isError || !program) {
    return (
      <div className="text-center py-16 space-y-4">
        <p className="text-sm text-destructive">تعذر العثور على البرنامج أو لا يمكنك الوصول إليه.</p>
        <div className="flex justify-center gap-2">
          <Button variant="outline" className="rounded-xl" onClick={() => refetch()}>إعادة المحاولة</Button>
          <Button variant="ghost" className="rounded-xl" asChild>
            <Link to="/browse"><ArrowRight className="h-4 w-4" /> العودة إلى البرامج</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <Link to="/browse" className="inline-flex items-center gap-2 text-sm font-semibold text-brand hover:text-primary transition-colors">
        <ArrowRight className="h-4 w-4" /> العودة إلى البرامج
      </Link>

      <div className="rounded-3xl overflow-hidden border border-border/70 bg-card">
        <div className="h-56 sm:h-72">
          <Image src={program.image_url} alt={program.title} className="h-56 sm:h-72 w-full" />
        </div>
        <div className="p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="rounded-full bg-secondary px-3 py-1 text-[11px] font-bold text-secondary-foreground">
              {PROGRAM_TYPE[program.type] || 'برنامج'}
            </span>
            {program.trainer_name && (
              <span className="rounded-full bg-accent px-3 py-1 text-[11px] font-bold text-accent-foreground">
                المدرب: {program.trainer_name}
              </span>
            )}
            {program.status !== 'published' && (
              <StatusBadge status={program.status} labels={PROGRAM_STATUS} />
            )}
          </div>

          <h1 className="font-display text-2xl sm:text-3xl font-bold">{program.title}</h1>

          <div className="grid sm:grid-cols-2 gap-3 text-sm">
            {program.price > 0 && (
              <div className="flex items-center gap-2 rounded-xl bg-secondary/60 px-4 py-3">
                <Tag className="h-4 w-4 text-muted-foreground" />
                <span className="font-bold">{program.price > 0 ? fmtMoney(program.price) : 'مجاني'}</span>
              </div>
            )}
            {program.duration && (
              <div className="flex items-center gap-2 rounded-xl bg-secondary/60 px-4 py-3">
                <Clock className="h-4 w-4 text-muted-foreground" /> {program.duration}
              </div>
            )}
            {program.date && (
              <div className="flex items-center gap-2 rounded-xl bg-secondary/60 px-4 py-3">
                <CalendarDays className="h-4 w-4 text-muted-foreground" />
                {fmtDate(program.date)}{program.time ? ` · ${program.time}` : ''}
              </div>
            )}
            <div className="flex items-center gap-2 rounded-xl bg-secondary/60 px-4 py-3">
              <MapPin className="h-4 w-4 text-muted-foreground" /> {ATTENDANCE_LABELS[program.attendance] || 'حضوري'}
            </div>
            {program.audience && (
              <div className="flex items-center gap-2 rounded-xl bg-secondary/60 px-4 py-3">
                <Users className="h-4 w-4 text-muted-foreground" /> {program.audience}
              </div>
            )}
          </div>

          <div>
            <h2 className="font-semibold text-sm mb-2">عن البرنامج</h2>
            <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-line">{program.description}</p>
          </div>

          {program.meeting_url && ['online', 'hybrid'].includes(program.attendance) && (
            <div className="rounded-xl border border-border/70 p-4">
              {canSeeMeeting ? (
                <a
                  href={program.meeting_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 text-sm font-semibold text-brand hover:text-primary transition-colors"
                >
                  <Video className="h-4 w-4" /> رابط القاعة المباشرة
                </a>
              ) : (
                <p className="text-xs text-muted-foreground flex items-center gap-2">
                  <Video className="h-4 w-4" /> يظهر رابط القاعة المباشرة هنا بعد تأكيد الإدارة لتسجيلك.
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {!isOwner && (
        <div className="rounded-2xl bg-card border border-border/70 p-6 space-y-4">
          {enrollment ? (
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-sm">تسجيلك في هذا البرنامج</span>
                  <StatusBadge status={enrollment.status} labels={ENROLLMENT_STATUS} />
                </div>
                <p className="text-xs text-muted-foreground">
                  {enrollment.status === 'pending' && 'تم استلام طلب تسجيلك وسيتم إشعارك فور تأكيده من الإدارة.'}
                  {enrollment.status === 'confirmed' && 'تم تأكيد تسجيلك في البرنامج.'}
                  {enrollment.status === 'rejected' && 'لم تتم الموافقة على تسجيلك هذه المرة.'}
                  {enrollment.status === 'cancelled' && 'ألغيت تسجيلك في هذا البرنامج.'}
                </p>
              </div>
              {['pending', 'confirmed'].includes(enrollment.status) && (
                <Button variant="outline" className="rounded-xl" disabled={busy} onClick={cancelEnroll}>
                  <Ban className="h-4 w-4" /> إلغاء التسجيل
                </Button>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <p className="text-sm text-muted-foreground">سجّل الآن — ستتم مراجعة طلبك وتأكيده من إدارة المنصة.</p>
              <Button className="rounded-xl font-semibold" disabled={busy} onClick={enroll}>
                {busy ? 'جارٍ التسجيل…' : 'التسجيل في البرنامج'}
              </Button>
            </div>
          )}
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
      )}
    </div>
  );
}