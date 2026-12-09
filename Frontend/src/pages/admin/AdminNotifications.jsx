import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Loader2, Search, X, Check, Bell, CalendarCheck, Video, AlertTriangle, Settings2,
  User, Users, Trash2, CheckCircle2, AlertCircle, Inbox,
} from 'lucide-react';
import { Button } from '@/components/ui/button';

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/+$/, '');
const LOCALE = 'ar-EG-u-nu-latn';

const getToken = () => {
  try {
    const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
    return userInfo.token || localStorage.getItem('token') || '';
  } catch {
    return localStorage.getItem('token') || '';
  }
};

const api = async (path, options = {}) => {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}`, ...(options.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'حدث خطأ أثناء تنفيذ العملية');
  return data;
};

const asList = (data) => (Array.isArray(data) ? data : data?.users || data?.items || data?.data || []);
const idOf = (v) => String(v?._id || v?.id || v || '');
const nameOf = (u) => u?.full_name || u?.name || u?.email || 'مستخدم';

// The users list lives on /auth (admin only)
const fetchUsers = async () => asList(await api('/auth'));
const fetchNotifications = async () => asList(await api('/notifications'));

// Only values your Notification model accepts
const TYPES = [
  { value: 'عام', label: 'عام', icon: Bell, cls: 'bg-primary/10 text-primary' },
  { value: 'session', label: 'جلسة', icon: Video, cls: 'bg-emerald-50 text-emerald-700' },
  { value: 'حجز', label: 'حجز', icon: CalendarCheck, cls: 'bg-violet-50 text-violet-700' },
  { value: 'alert', label: 'تنبيه', icon: AlertTriangle, cls: 'bg-amber-50 text-amber-700' },
  { value: 'system', label: 'النظام', icon: Settings2, cls: 'bg-slate-100 text-slate-700' },
];
const TYPE_ALIASES = { booking: 'حجز', info: 'عام', general: 'عام' };
const typeInfo = (t) => {
  const v = TYPE_ALIASES[t] || t;
  return TYPES.find((x) => x.value === v) || TYPES[0];
};

const timeAgo = (iso) => {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60) return 'الآن';
  if (diff < 3600) return `منذ ${Math.floor(diff / 60)} د`;
  if (diff < 86400) return `منذ ${Math.floor(diff / 3600)} س`;
  return d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' });
};

export default function AdminNotifications() {
  const qc = useQueryClient();
  const { data: users = [] } = useQuery({ queryKey: ['adminUsers'], queryFn: fetchUsers });
  const { data: notifications = [], isLoading: loadingNotifs, isError } = useQuery({
    queryKey: ['adminNotifications'],
    queryFn: fetchNotifications,
  });

  const [message, setMessage] = useState(null);
  const [historyType, setHistoryType] = useState('all');
  const [historySearch, setHistorySearch] = useState('');
  const [deleting, setDeleting] = useState(null); // a history group
  const [deleteBusy, setDeleteBusy] = useState(false);

  const userById = useMemo(() => new Map(users.map((u) => [idOf(u), u])), [users]);

  // One broadcast creates many rows: group rows with the same content sent within a minute
  const groups = useMemo(() => {
    const sorted = [...notifications].sort((a, b) => String(b.created_date || '').localeCompare(String(a.created_date || '')));
    const out = [];
    for (const n of sorted) {
      const t = new Date(n.created_date).getTime() || 0;
      const last = out[out.length - 1];
      if (last && last.title === n.title && last.body === n.body && Math.abs(last.time - t) < 60000) {
        last.items.push(n);
      } else {
        out.push({ key: idOf(n), title: n.title, body: n.body, type: n.type, link: n.link, time: t, created: n.created_date, items: [n] });
      }
    }
    return out;
  }, [notifications]);

  const hq = historySearch.trim().toLowerCase();
  const visibleGroups = groups
    .filter((g) => historyType === 'all' || typeInfo(g.type).value === historyType)
    .filter(
      (g) =>
        !hq ||
        `${g.title} ${g.body} ${g.items.map((n) => n.user_name || nameOf(userById.get(idOf(n.user_id)))).join(' ')}`
          .toLowerCase()
          .includes(hq)
    );

  const recipientLabel = (g) => {
    if (g.items.length > 1) return `${g.items.length} مستخدم`;
    const n = g.items[0];
    return n.user_name || nameOf(userById.get(idOf(n.user_id)));
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await Promise.all(deleting.items.map((n) => api(`/notifications/${idOf(n)}`, { method: 'DELETE' })));
      const ids = new Set(deleting.items.map(idOf));
      qc.setQueryData(['adminNotifications'], (old) => asList(old).filter((n) => !ids.has(idOf(n))));
      setDeleting(null);
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
      setDeleting(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-6 text-right" dir="rtl">
      <div>
        <h1 className="text-xl sm:text-2xl font-extrabold text-foreground">الإشعارات</h1>
        <p className="text-xs sm:text-sm text-muted-foreground mt-1">
          سجل الإشعارات التي وصلت للمدربين والطلاب، مع إمكانية البحث والحذف.
        </p>
      </div>

      {message && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-bold flex items-start justify-between gap-3 ${
            message.type === 'error' ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'
          }`}
        >
          <span className="flex items-start gap-2">
            {message.type === 'error' ? <AlertCircle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
            {message.text}
          </span>
          <button type="button" onClick={() => setMessage(null)} aria-label="إغلاق" className="shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* History */}
      <section className="space-y-3">
        <div className="bg-card rounded-2xl border border-border/60 shadow-sm p-2 flex flex-col md:flex-row md:items-center justify-between gap-2">
          <div className="flex items-center gap-1 overflow-x-auto">
                        {[{ value: 'all', label: 'الكل' }, ...TYPES].map((t) => {
              const active = historyType === t.value;
              return (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => setHistoryType(t.value)}
                  className={`px-3 h-8 rounded-lg text-[11px] font-bold whitespace-nowrap transition ${
                    active ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
          <div className="relative w-full md:w-64">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder="ابحث بالعنوان أو المستلم..."
              className="w-full pr-9 pl-3 h-9 text-xs border border-border/60 bg-secondary/40 rounded-xl text-right outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
        </div>

        {loadingNotifs ? (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="bg-card rounded-2xl border border-border/60 p-4 flex gap-3 animate-pulse">
                <div className="w-9 h-9 rounded-xl bg-secondary" />
                <div className="flex-1 space-y-2"><div className="h-3.5 w-1/3 bg-secondary rounded" /><div className="h-3 w-2/3 bg-secondary rounded" /></div>
              </div>
            ))}
          </div>
        ) : isError ? (
          <div className="bg-card rounded-2xl border border-rose-200 p-6 text-center text-sm font-bold text-rose-700">تعذر تحميل الإشعارات.</div>
        ) : visibleGroups.length === 0 ? (
          <div className="bg-card rounded-2xl border border-dashed border-border p-10 text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto"><Inbox className="w-6 h-6" /></div>
            <p className="text-sm font-extrabold text-foreground">{notifications.length === 0 ? 'لم تُرسل إشعارات بعد' : 'لا توجد نتائج'}</p>
          </div>
        ) : (
          <div className="bg-card rounded-2xl border border-border/60 shadow-sm divide-y divide-border/50">
            {visibleGroups.map((g) => {
              const info = typeInfo(g.type);
              const Icon = info.icon;
              const many = g.items.length > 1;
              return (
                <div key={g.key} className="p-3 sm:p-4 flex items-start gap-3">
                  <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${info.cls}`}>
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-sm font-bold text-foreground">{g.title}</h4>
                      <span className="text-[10px] text-muted-foreground whitespace-nowrap">{timeAgo(g.created)}</span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed line-clamp-2">{g.body}</p>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5 text-[10px]">
                      <span className={`inline-flex items-center gap-1 font-bold px-1.5 py-0.5 rounded-md ${many ? 'bg-primary/10 text-primary' : 'bg-secondary text-foreground/70'}`}>
                        {many ? <Users className="w-3 h-3" /> : <User className="w-3 h-3" />}
                        إلى: {recipientLabel(g)}
                      </span>
                      <span className="font-bold text-muted-foreground">{info.label}</span>
                      {g.link && <span className="text-muted-foreground/80" dir="ltr">{g.link}</span>}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeleting(g)}
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-rose-600 hover:bg-rose-50 shrink-0"
                    aria-label="حذف"
                    title="حذف"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Delete confirmation */}
      {deleting && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card rounded-3xl max-w-sm w-full p-6 shadow-2xl space-y-4 text-right">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center"><Trash2 className="w-5 h-5" /></span>
              <div>
                <h3 className="font-extrabold text-foreground text-base">حذف الإشعار</h3>
                <p className="text-[11px] text-muted-foreground">«{deleting.title}»</p>
              </div>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {deleting.items.length > 1
                ? `سيُحذف من صندوق ${deleting.items.length} مستخدم. لا يمكن التراجع.`
                : 'سيُحذف من صندوق المستخدم. لا يمكن التراجع.'}
            </p>
            <div className="flex gap-3">
              <Button type="button" variant="outline" onClick={() => setDeleting(null)} className="flex-1 rounded-xl text-xs font-bold">رجوع</Button>
              <Button
                type="button"
                onClick={confirmDelete}
                disabled={deleteBusy}
                className="flex-1 bg-destructive hover:bg-destructive/90 text-white rounded-xl text-xs font-bold gap-2"
              >
                {deleteBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                حذف
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
