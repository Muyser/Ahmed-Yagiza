import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Pencil, Trash2, Video, KeyRound, Copy, Check, DoorOpen } from 'lucide-react';
import { fmtDate, SESSION_STATUS } from '@/lib/format';
import { Button } from '@/components/ui/button';
import PageHeader from '@/components/shared/PageHeader';
import Panel from '@/components/shared/Panel';
import StatusBadge from '@/components/shared/StatusBadge';
import Skeleton from '@/components/shared/Skeleton';
import EmptyState from '@/components/shared/EmptyState';
import SessionDialog from '@/components/admin/SessionDialog';

const getAuthHeaders = (isJson = false) => {
  const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
  const token = userInfo.token || localStorage.getItem('token');
  return {
    ...(isJson ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

const getBaseUrl = () => import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const fetchLiveSessions = async () => {
  const res = await fetch(`${getBaseUrl()}/live-sessions`, {
    headers: getAuthHeaders(),
  });
  if (!res.ok) throw new Error('فشل في جلب الجلسات المباشرة');
  return res.json();
};

const fetchApprovedTrainers = async () => {
  const res = await fetch(`${getBaseUrl()}/auth?role=trainer`, {
    headers: getAuthHeaders(),
  });
  if (!res.ok) return [];
  const users = await res.json();
  return users.filter(
    (u) => u.status === 'active' || u.status === 'approved' || u.role === 'trainer'
  );
};

const deleteLiveSession = async (id) => {
  const res = await fetch(`${getBaseUrl()}/live-sessions/${id}`, {
    method: 'DELETE',
    headers: getAuthHeaders(),
  });
  if (!res.ok) throw new Error('فشل في حذف الجلسة');
  return res.json();
};

const openRoomForAdminRequest = async (id, roomCode) => {
  const res = await fetch(`${getBaseUrl()}/live-sessions/${id}/admin-open`, {
    method: 'POST',
    headers: getAuthHeaders(true),
    body: JSON.stringify(roomCode ? { room_code: roomCode } : {}),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'فشل في فتح الغرفة للمدير');
  return data;
};

export default function AdminSessions() {
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data: sessions = [], isLoading } = useQuery({
    queryKey: ['liveSessions'],
    queryFn: fetchLiveSessions,
  });

  const { data: trainers = [] } = useQuery({
    queryKey: ['adminTrainers'],
    queryFn: fetchApprovedTrainers,
  });

  const [dialog, setDialog] = useState({ open: false, session: null });
  const [openingId, setOpeningId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [customKeys, setCustomKeys] = useState({});

  const refresh = () => qc.invalidateQueries({ queryKey: ['liveSessions'] });

  const remove = async (s) => {
    const sessionId = s._id || s.id;
    if (!window.confirm(`حذف الجلسة "${s.title}" نهائياً؟`)) return;
    try {
      await deleteLiveSession(sessionId);
      refresh();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleAdminOpenRoom = async (s, goToClassroom = true) => {
    const sessionId = s._id || s.id;
    const requestedKey = (customKeys[sessionId] ?? s.room_code ?? '').trim();
    setOpeningId(sessionId);
    try {
      const result = await openRoomForAdminRequest(sessionId, requestedKey);
      refresh();
      if (goToClassroom) {
        navigate(`/classroom/${sessionId}`, {
          state: {
            session: result.session,
            isAdminHost: true,
            studentRoomKey: result.room_key,
          },
        });
      }
    } catch (err) {
      alert(err.message);
    } finally {
      setOpeningId(null);
    }
  };

  const copyKey = async (sessionId, keyValue) => {
    if (!keyValue) return;
    try {
      await navigator.clipboard.writeText(keyValue);
      setCopiedId(sessionId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      alert(`مفتاح دخول الطلاب: ${keyValue}`);
    }
  };

  const sorted = [...sessions].sort((a, b) =>
    `${b.date}${b.start_time}`.localeCompare(`${a.date}${a.start_time}`)
  );
  const approvedTrainers = trainers.filter((t) => t._id || t.id);

  return (
    <div className="space-y-8">
      <PageHeader
        title="الجلسات المباشرة"
        subtitle="جدولة وإدارة جلسات القاعة المباشرة للمدربين، وفتح الغرفة وتزويد الطلاب بمفتاح الدخول."
        actions={
          <Button
            className="rounded-xl font-semibold"
            onClick={() => setDialog({ open: true, session: null })}
            disabled={approvedTrainers.length === 0}
          >
            <Plus className="h-4 w-4" /> جدولة جلسة
          </Button>
        }
      />

      <Panel title={`الجلسات (${sessions.length})`}>
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-16" />
            ))}
          </div>
        ) : sorted.length === 0 ? (
          <EmptyState message="لا توجد جلسات بعد. تُنشأ الجلسات تلقائياً عند تأكيد حجوزات المدربين، أو أضفها يدوياً." />
        ) : (
          <div className="divide-y divide-border/60">
            {sorted.map((s) => {
              const sessionId = s._id || s.id;
              const currentKey = customKeys[sessionId] ?? s.room_code ?? '';
              const isOpening = openingId === sessionId;

              return (
                <div
                  key={sessionId}
                  className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="font-semibold text-sm">{s.title}</div>
                    <div className="text-xs text-muted-foreground">
                      {s.trainer_name} · {fmtDate(s.date)} · <bdi>{s.start_time}</bdi> ·{' '}
                      {s.duration_minutes || 60} دقيقة
                    </div>

                    {/* مفتاح دخول الطلاب الذي يحدده أو يرسله المدير */}
                    <div className="flex items-center gap-2 flex-wrap pt-1">
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
                        <KeyRound className="h-3.5 w-3.5 text-primary" />
                        مفتاح الطلاب:
                      </span>
                      <input
                        type="text"
                        value={currentKey}
                        onChange={(e) =>
                          setCustomKeys((prev) => ({ ...prev, [sessionId]: e.target.value }))
                        }
                        placeholder="مفتاح الدخول"
                        dir="ltr"
                        className="h-7 w-28 px-2 rounded-md border border-border bg-background text-xs font-mono font-semibold"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-xs rounded-md"
                        onClick={() => handleAdminOpenRoom(s, false)}
                        disabled={isOpening}
                      >
                        حفظ المفتاح
                      </Button>
                      {s.room_code && (
                        <button
                          type="button"
                          onClick={() => copyKey(sessionId, s.room_code)}
                          className="inline-flex items-center gap-1 h-7 px-2 rounded-md bg-secondary/70 hover:bg-secondary text-xs font-semibold cursor-pointer"
                          title="نسخ مفتاح الدخول لإرساله للطلاب"
                        >
                          {copiedId === sessionId ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                              <span>تم النسخ</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span dir="ltr">{s.room_code}</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>

                    {s.meeting_url && (
                      <a
                        href={s.meeting_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-brand hover:text-primary mt-1 inline-block"
                        dir="ltr"
                      >
                        {s.meeting_url}
                      </a>
                    )}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <StatusBadge status={s.status} labels={SESSION_STATUS} />

                    <Button
                      size="sm"
                      className="rounded-lg h-8 gap-1.5 font-semibold"
                      onClick={() => handleAdminOpenRoom(s, true)}
                      disabled={isOpening}
                    >
                      <DoorOpen className="h-3.5 w-3.5" />
                      <span>{isOpening ? 'جاري الفتح...' : 'فتح الغرفة للمدير'}</span>
                    </Button>

                    <Link
                      to={`/classroom/${sessionId}`}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand hover:text-primary px-2"
                    >
                      <Video className="h-3.5 w-3.5" /> القاعة
                    </Link>

                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-lg h-8"
                      onClick={() => setDialog({ open: true, session: s })}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>

                    <Button
                      size="sm"
                      variant="ghost"
                      className="rounded-lg h-8 text-destructive hover:text-destructive"
                      onClick={() => remove(s)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Panel>

      <SessionDialog
        open={dialog.open}
        session={dialog.session}
        trainers={approvedTrainers}
        onOpenChange={(open) => setDialog((d) => ({ ...d, open }))}
      />
    </div>
  );
}