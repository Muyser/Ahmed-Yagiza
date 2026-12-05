import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SESSION_STATUS } from '@/lib/format';

const getBaseUrl = () =>
  (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/+$/, '');

const getAuthHeaders = () => {
  let token = '';
  try {
    const rawInfo = localStorage.getItem('userInfo');
    const parsedInfo = rawInfo ? JSON.parse(rawInfo) : {};
    token =
      parsedInfo?.token ||
      localStorage.getItem('token') ||
      localStorage.getItem('authToken') ||
      '';
  } catch {
    token = localStorage.getItem('token') || localStorage.getItem('authToken') || '';
  }
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

const getTrainerId = (t) => String(t?._id || t?.id || t?.user_id || '');
const getTrainerName = (t) =>
  t?.full_name || t?.fullName || t?.name || t?.user_name || 'مدرب';

export default function SessionDialog({
  open,
  onOpenChange,
  session,
  trainers = [],
  defaultHostMode = 'trainer',
}) {
  const qc = useQueryClient();
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;

    if (session) {
      setForm({
        ...session,
        host_mode: session.host_mode || 'trainer',
        trainer_id: String(session.trainer_id || ''),
        room_code: session.room_code || '',
        status: session.status || 'scheduled',
      });
    } else {
      const initialMode =
        defaultHostMode === 'self' || trainers.length === 0 ? 'self' : 'trainer';
      setForm({
        title: '',
        host_mode: initialMode,
        trainer_id: '',
        room_code: '',
        date: '',
        start_time: '',
        duration_minutes: 120,
        meeting_url: '',
        notes: '',
        status: 'scheduled',
      });
    }
    setError('');
  }, [open, session, trainers, defaultHostMode]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const isSelfRoom = form.host_mode === 'self';
  const sessionId = session?._id || session?.id;

  const save = async () => {
    setError('');

    if (!form.title?.trim() || !form.date || !form.start_time) {
      setError('العنوان والتاريخ ووقت البدء مطلوبة.');
      return;
    }

    if (!isSelfRoom && !form.trainer_id) {
      setError('يرجى اختيار مدرب مسجل أو اختيار إنشاء غرفة للمدير.');
      return;
    }

    setSaving(true);
    try {
      const selectedTrainer = trainers.find((t) => getTrainerId(t) === String(form.trainer_id));
      const payload = {
        title: form.title.trim(),
        host_mode: isSelfRoom ? 'self' : 'trainer',
        trainer_id: isSelfRoom ? undefined : form.trainer_id,
        trainer_name: isSelfRoom
          ? undefined
          : selectedTrainer
            ? getTrainerName(selectedTrainer)
            : form.trainer_name || '',
        room_code: form.room_code ? String(form.room_code).trim() : undefined,
        date: form.date,
        start_time: form.start_time,
        duration_minutes: Number(form.duration_minutes) || 120,
        meeting_url: form.meeting_url || '',
        notes: form.notes || '',
        status: form.status || 'scheduled',
      };

      const url = sessionId
        ? `${getBaseUrl()}/live-sessions/${sessionId}`
        : `${getBaseUrl()}/live-sessions`;
      const method = sessionId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'تعذر الحفظ، حاول مرة أخرى.');
      }

      qc.invalidateQueries({ queryKey: ['liveSessions'] });
      onOpenChange(false);
    } catch (err) {
      setError(err.message || 'تعذر الحفظ، حاول مرة أخرى.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {sessionId
              ? 'تعديل جلسة'
              : isSelfRoom
                ? 'إنشاء غرفة مباشرة للمدير'
                : 'جدولة جلسة لمدرب مسجل'}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground">
              نوع المضيف
            </label>
            <Select
              value={form.host_mode || 'trainer'}
              onValueChange={(v) =>
                setForm((f) => ({
                  ...f,
                  host_mode: v,
                  trainer_id: v === 'self' ? '' : f.trainer_id,
                }))
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="trainer">مدرب مسجل في النظام</SelectItem>
                <SelectItem value="self">غرفة للمدير (إدارة مباشرة)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground">
              عنوان الجلسة *
            </label>
            <Input value={form.title || ''} onChange={set('title')} />
          </div>

          <div className="grid grid-cols-2 gap-4">
            {!isSelfRoom ? (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">
                  المدرب المسجل *
                </label>
                <Select
                  value={form.trainer_id || ''}
                  onValueChange={(v) => setForm((f) => ({ ...f, trainer_id: v }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="اختر المدرب" />
                  </SelectTrigger>
                  <SelectContent>
                    {trainers.map((t) => {
                      const tId = getTrainerId(t);
                      return (
                        <SelectItem key={tId} value={tId}>
                          {getTrainerName(t)}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">
                  رمز دخول الطلاب (اختياري)
                </label>
                <Input
                  value={form.room_code || ''}
                  onChange={set('room_code')}
                  placeholder="توليد تلقائي إذا تُرك فارغاً"
                  dir="ltr"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">
                الحالة
              </label>
              <Select
                value={form.status || 'scheduled'}
                onValueChange={(v) => setForm((f) => ({ ...f, status: v }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(SESSION_STATUS).map(([k, label]) => (
                    <SelectItem key={k} value={k}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {!isSelfRoom && (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">
                رمز دخول الطلاب (اختياري)
              </label>
              <Input
                value={form.room_code || ''}
                onChange={set('room_code')}
                placeholder="توليد تلقائي إذا تُرك فارغاً"
                dir="ltr"
              />
            </div>
          )}

          <div className="grid grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">
                التاريخ *
              </label>
              <Input
                type="date"
                value={form.date?.slice(0, 10) || ''}
                onChange={set('date')}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">
                وقت البدء *
              </label>
              <Input
                value={form.start_time || ''}
                onChange={set('start_time')}
                placeholder="17:00"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">
                المدة (دقيقة)
              </label>
              <Input
                type="number"
                value={form.duration_minutes || ''}
                onChange={set('duration_minutes')}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground">
              رابط اجتماع خارجي (اختياري)
            </label>
            <Input
              value={form.meeting_url || ''}
              onChange={set('meeting_url')}
              placeholder="https://…"
              dir="ltr"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground">
              ملاحظات
            </label>
            <Textarea rows={2} value={form.notes || ''} onChange={set('notes')} />
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>

        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            className="rounded-xl"
            onClick={() => onOpenChange(false)}
          >
            إلغاء
          </Button>
          <Button
            type="button"
            className="rounded-xl"
            onClick={save}
            disabled={saving}
          >
            {saving ? 'جارٍ الحفظ…' : 'حفظ'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}