import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Send } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import Panel from '@/components/shared/Panel';
import { fmtDateTime } from '@/lib/format';

const TYPE_OPTIONS = {
  general: 'عام',
  booking: 'حجز',
  payment: 'دفع',
  session: 'جلسة',
  account: 'حساب',
};

export default function NotificationForm({ users }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ user_id: '', title: '', body: '', type: 'general', link: '' });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setDone(false);
    if (!form.user_id || !form.title.trim() || !form.body.trim()) {
      setError('المستخدم والعنوان والنص مطلوبة.');
      return;
    }
    setBusy(true);
    try {
      const target = users.find((u) => u.id === form.user_id);
      await base44.entities.Notification.create({
        user_id: form.user_id,
        user_name: target?.full_name || target?.email || '',
        title: form.title,
        body: form.body,
        type: form.type,
        link: form.link,
      });
      setForm({ user_id: '', title: '', body: '', type: 'general', link: '' });
      setDone(true);
      qc.invalidateQueries({ queryKey: ['adminNotifications'] });
    } catch (err) {
      setError('تعذر إرسال الإشعار، حاول مرة أخرى.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title="إرسال إشعار جديد">
      <form onSubmit={submit} className="space-y-4">
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="space-y-1.5 sm:col-span-2">
            <label className="text-xs font-semibold text-muted-foreground">المستخدم المستهدف *</label>
            <Select value={form.user_id} onValueChange={(v) => setForm((f) => ({ ...f, user_id: v }))}>
              <SelectTrigger><SelectValue placeholder="اختر المستخدم" /></SelectTrigger>
              <SelectContent>
                {users.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.full_name || u.email} {u.role === 'admin' ? '(مدير)' : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground">نوع الإشعار</label>
            <Select value={form.type} onValueChange={(v) => setForm((f) => ({ ...f, type: v }))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(TYPE_OPTIONS).map(([k, label]) => (
                  <SelectItem key={k} value={k}>{label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-muted-foreground">عنوان الإشعار *</label>
          <Input value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-muted-foreground">نص الإشعار *</label>
          <Textarea rows={3} value={form.body} onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))} />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-muted-foreground">رابط داخلي (اختياري)</label>
          <Input dir="ltr" value={form.link} onChange={(e) => setForm((f) => ({ ...f, link: e.target.value }))} placeholder="/trainer/bookings" />
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
        {done && <p className="text-sm text-chart-2 font-semibold">تم إرسال الإشعار بنجاح.</p>}
        <Button type="submit" disabled={busy} className="rounded-xl px-6 font-semibold">
          <Send className="h-4 w-4" />
          {busy ? 'جارٍ الإرسال…' : 'إرسال الإشعار'}
        </Button>
      </form>
    </Panel>
  );
}

export function NotificationList({ notifications }) {
  return (
    <Panel title={`الإشعارات المرسلة (${notifications.length})`}>
      <div className="divide-y divide-border/60">
        {notifications.map((n) => (
          <div key={n.id} className="py-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-sm">{n.title}</span>
              <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                {TYPE_OPTIONS[n.type] || n.type}
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{n.body}</p>
            <p className="text-[11px] text-muted-foreground/70 mt-1">
              إلى: {n.user_name || n.user_id} · {fmtDateTime(n.created_date)}
            </p>
          </div>
        ))}
      </div>
    </Panel>
  );
}