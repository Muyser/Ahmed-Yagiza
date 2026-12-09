import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check, X, Ban, Loader2, Search, Clock, CheckCircle2, XCircle, CalendarDays, User,
  Receipt, AlertTriangle, AlertCircle, ExternalLink, Hourglass, Inbox, FileText,
} from 'lucide-react';
import { Button } from '@/components/ui/button';

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/+$/, '');
const BACKEND_ORIGIN = API_URL.endsWith('/api') ? API_URL.slice(0, -4) : API_URL;
const LOCALE = 'ar-EG-u-nu-latn';

const getToken = () => {
  try {
    const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
    return userInfo.token || localStorage.getItem('token') || '';
  } catch {
    return localStorage.getItem('token') || '';
  }
};

const resolveAssetUrl = (url = '') => {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return trimmed;
  return `${BACKEND_ORIGIN}${trimmed.startsWith('/') ? trimmed : `/${trimmed}`}`;
};

const idOf = (v) => String(v?._id || v?.id || v || '');

const fetchBookings = async () => {
  const res = await fetch(`${API_URL}/bookings`, { headers: { Authorization: `Bearer ${getToken()}` } });
  if (!res.ok) throw new Error('فشل في جلب الحجوزات');
  const data = await res.json();
  return Array.isArray(data) ? data : data.items || data.bookings || data.data || [];
};

// Statuses are stored in Arabic or English
const STATUS_KEYS = {
  pending: 'pending', 'قيد الانتظار': 'pending', 'قيد_الانتظار': 'pending',
  confirmed: 'confirmed', 'مؤكد': 'confirmed',
  rejected: 'rejected', 'مرفوض': 'rejected',
  cancelled: 'cancelled', 'ملغي': 'cancelled',
};
const statusKey = (s) => STATUS_KEYS[String(s || '').trim()] || 'pending';

const STATUS_INFO = {
  pending: { label: 'بانتظار المراجعة', icon: Hourglass, cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  confirmed: { label: 'مؤكد', icon: CheckCircle2, cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  rejected: { label: 'مرفوض', icon: XCircle, cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  cancelled: { label: 'ملغي', icon: Ban, cls: 'bg-slate-100 text-slate-600 border-slate-200' },
};

const TABS = [
  { key: 'pending', label: 'بانتظار المراجعة' },
  { key: 'confirmed', label: 'مؤكدة' },
  { key: 'closed', label: 'مرفوضة / ملغاة' },
  { key: 'all', label: 'الكل' },
];
const inTab = (b, tab) => {
  const k = statusKey(b.status);
  if (tab === 'all') return true;
  if (tab === 'closed') return k === 'rejected' || k === 'cancelled';
  return k === tab;
};

const parseDay = (value) => {
  if (!value) return null;
  const day = String(value).slice(0, 10);
  const d = /^\d{4}-\d{2}-\d{2}$/.test(day) ? new Date(`${day}T12:00:00`) : new Date(value);
  return isNaN(d.getTime()) ? null : d;
};

const fmtUSD = (n) => `$${new Intl.NumberFormat('en-US').format(Number(n) || 0)}`;

const api = async (path, options = {}) => {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}`, ...(options.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'حدث خطأ أثناء تنفيذ العملية');
  return data;
};

export default function AdminBookings() {
  const qc = useQueryClient();
  const { data: bookings = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['adminBookings'],
    queryFn: fetchBookings,
  });

  const [tab, setTab] = useState(null); // chosen automatically until the admin picks one
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [rejecting, setRejecting] = useState(null); // { booking, mode: 'reject' | 'cancel' }
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState(null); // { type: 'success' | 'error' | 'warning', text }

  const refreshAll = () => {
    qc.invalidateQueries({ queryKey: ['adminBookings'] });
    qc.invalidateQueries({ queryKey: ['liveSessions'] });
    qc.invalidateQueries({ queryKey: ['adminDashboardOverview'] });
  };

  const counts = {
    pending: bookings.filter((b) => inTab(b, 'pending')).length,
    confirmed: bookings.filter((b) => inTab(b, 'confirmed')).length,
    closed: bookings.filter((b) => inTab(b, 'closed')).length,
    all: bookings.length,
  };
  // Open on the pending tab when something is waiting, otherwise show everything
  const activeTab = tab || (counts.pending > 0 ? 'pending' : 'all');

  const confirmedRevenue = bookings
    .filter((b) => statusKey(b.status) === 'confirmed')
    .reduce((sum, b) => sum + (Number(b.amount) || 0), 0);

  // Confirm: one status update (the backend notifies the trainer), then create the trainer's live session
  const confirmBooking = async (b) => {
    const bookingId = idOf(b);
    setBusyId(bookingId);
    setMessage(null);
    try {
      await api(`/bookings/${bookingId}`, { method: 'PUT', body: JSON.stringify({ status: 'مؤكد' }) });

      try {
        await api('/live-sessions', {
          method: 'POST',
          body: JSON.stringify({
            title: b.topic || 'جلسة مباشرة',
            trainer_id: idOf(b.trainer || b.trainer_id),
            trainer_name: b.trainer_name,
            host_mode: 'trainer',
            booking_id: bookingId,
            date: String(b.date || '').slice(0, 10),
            start_time: (b.time_slot || '').split(' - ')[0].trim() || '09:00',
            duration_minutes: (Number(b.hours) || 1) * 60,
          }),
        });
        setMessage({ type: 'success', text: `تم تأكيد «${b.topic}» وإنشاء جلسة المدرب مع رمز الدخول.` });
      } catch (err) {
        setMessage({
          type: 'warning',
          text: `تم تأكيد الحجز، لكن تعذّر إنشاء الجلسة تلقائياً (${err.message}). أنشئها يدوياً من صفحة الجلسات المباشرة.`,
        });
      }
      refreshAll();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setBusyId(null);
    }
  };

  // Reject (pending) or cancel (confirmed), with a reason that is sent to the trainer
  const submitRejection = async (e) => {
    e.preventDefault();
    if (!rejecting) return;
    const { booking: b, mode } = rejecting;
    const bookingId = idOf(b);
    setBusyId(bookingId);
    setMessage(null);
    try {
      await api(`/bookings/${bookingId}`, {
        method: 'PUT',
        body: JSON.stringify({
          status: mode === 'cancel' ? 'ملغي' : 'مرفوض',
          ...(reason.trim() ? { rejection_reason: reason.trim() } : {}),
        }),
      });

      // A cancelled booking should not keep its live session
      if (mode === 'cancel') {
        try {
          const sessions = await api('/live-sessions');
          const list = Array.isArray(sessions) ? sessions : sessions.items || sessions.sessions || [];
          const linked = list.filter((s) => idOf(s.booking_id) === bookingId);
          await Promise.all(linked.map((s) => api(`/live-sessions/${idOf(s)}`, { method: 'DELETE' })));
        } catch {
          // The booking is cancelled either way; the session can be removed from the sessions page
        }
      }

      setMessage({ type: 'success', text: mode === 'cancel' ? 'تم إلغاء الحجز وإبلاغ المدرب.' : 'تم رفض الحجز وإبلاغ المدرب.' });
      setRejecting(null);
      setReason('');
      refreshAll();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setBusyId(null);
    }
  };

  const q = search.trim().toLowerCase();
  const visible = bookings
    .filter((b) => inTab(b, activeTab))
    .filter((b) => !q || `${b.topic || ''} ${b.trainer_name || ''}`.toLowerCase().includes(q))
    .sort((a, b) => {
      // Pending: oldest request first so nothing waits too long; others: newest first
      const ka = String(a.created_date || a.createdAt || a.date || '');
      const kb = String(b.created_date || b.createdAt || b.date || '');
      return activeTab === 'pending' ? ka.localeCompare(kb) : kb.localeCompare(ka);
    });

  return (
    <div className="space-y-6 text-right" dir="rtl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-foreground">حجوزات القاعة</h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            راجع إيصال الدفع ثم أكّد الحجز أو ارفضه. التأكيد يُنشئ جلسة المدرب ويُرسل له إشعاراً تلقائياً.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <div className="rounded-xl border border-border/60 bg-card px-3.5 py-2">
            <div className="text-[10px] font-bold text-muted-foreground">إيرادات الحجوزات المؤكدة</div>
            <div className="text-base font-extrabold text-emerald-700">{isLoading ? '…' : <bdi>{fmtUSD(confirmedRevenue)}</bdi>}</div>
          </div>
        </div>
      </div>

      {message && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-bold flex items-start justify-between gap-3 ${
            message.type === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-700'
              : message.type === 'warning'
              ? 'border-amber-200 bg-amber-50 text-amber-800'
              : 'border-emerald-200 bg-emerald-50 text-emerald-700'
          }`}
        >
          <span className="flex items-start gap-2">
            {message.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
            {message.text}
          </span>
          <button type="button" onClick={() => setMessage(null)} aria-label="إغلاق" className="shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Toolbar */}
      <div className="bg-card rounded-2xl border border-border/60 shadow-sm p-2 flex flex-col md:flex-row md:items-center justify-between gap-2">
        <div role="tablist" className="flex items-center gap-1 overflow-x-auto">
          {TABS.map((t) => {
            const active = activeTab === t.key;
            const urgent = t.key === 'pending' && counts.pending > 0;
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
                {t.label}
                <span
                  className={`min-w-5 h-5 px-1.5 rounded-full text-[10px] flex items-center justify-center ${
                    active ? 'bg-white/20 text-white' : urgent ? 'bg-amber-500 text-white' : 'bg-secondary text-foreground/70'
                  }`}
                >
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
            placeholder="ابحث بالموضوع أو المدرب..."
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
          <p className="text-sm font-bold text-rose-700">تعذر تحميل الحجوزات.</p>
          <Button onClick={() => refetch()} className="rounded-xl h-9 text-xs font-bold bg-primary text-primary-foreground">
            إعادة المحاولة
          </Button>
        </div>
      ) : visible.length === 0 ? (
        <div className="bg-card rounded-2xl border border-dashed border-border p-10 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
            <Inbox className="w-7 h-7" />
          </div>
          <h3 className="font-extrabold text-foreground">
            {bookings.length === 0 ? 'لا توجد حجوزات بعد' : activeTab === 'pending' && !q ? 'لا توجد حجوزات بانتظار المراجعة' : 'لا توجد نتائج'}
          </h3>
          <p className="text-xs text-muted-foreground">
            {bookings.length === 0 ? 'ستظهر هنا طلبات حجز القاعة التي يرسلها المدربون.' : 'جرّب تبويباً آخر أو كلمة بحث مختلفة.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((b) => {
            const bookingId = idOf(b);
            const key = statusKey(b.status);
            const info = STATUS_INFO[key];
            const StatusIcon = info.icon;
            const isPending = key === 'pending';
            const isConfirmed = key === 'confirmed';
            const busy = busyId === bookingId;
            const day = parseDay(b.date);
            const receiptUrl = resolveAssetUrl(b.payment_image || b.payment_proof?.screenshot_url || '');
            const hours = Number(b.hours) || 1;

            return (
              <article
                key={bookingId}
                className={`bg-card rounded-2xl border shadow-sm transition p-3 sm:p-4 ${
                  isPending ? 'border-amber-300' : 'border-border/60 hover:border-primary/30 hover:shadow-md'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center gap-4">
                  <div className="flex gap-3 sm:gap-4 flex-1 min-w-0">
                    {/* Date */}
                    <div className={`w-14 h-16 rounded-xl flex flex-col items-center justify-center shrink-0 leading-none ${
                      isPending ? 'bg-amber-50 text-amber-700' : isConfirmed ? 'bg-primary/10 text-primary' : 'bg-secondary text-muted-foreground'
                    }`}>
                      {day ? (
                        <>
                          <span className="text-xl font-extrabold">{day.getDate()}</span>
                          <span className="text-[10px] font-bold mt-1">{day.toLocaleDateString(LOCALE, { month: 'short' })}</span>
                        </>
                      ) : (
                        <CalendarDays className="w-5 h-5" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-extrabold text-foreground text-sm sm:text-base truncate">{b.topic || 'بدون عنوان'}</h3>
                        <span className={`inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full border shrink-0 ${info.cls}`}>
                          <StatusIcon className="w-3 h-3" />
                          {info.label}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                        <span className="inline-flex items-center gap-1 font-bold px-1.5 py-0.5 rounded-md bg-violet-50 text-violet-700">
                          <User className="w-3 h-3" />
                          {b.trainer_name || 'مدرب'}
                        </span>
                        {day && <span>{day.toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' })}</span>}
                        <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" /><bdi>{b.time_slot || 'وقت غير محدد'}</bdi></span>
                        <span>{hours === 1 ? 'ساعة واحدة' : hours === 2 ? 'ساعتان' : `${hours} ساعات`}</span>
                        <span className="font-extrabold text-primary"><bdi>{fmtUSD(b.amount)}</bdi></span>
                      </div>

                      {b.notes && (
                        <p className="text-[11px] text-muted-foreground/90 line-clamp-2 flex items-start gap-1">
                          <FileText className="w-3 h-3 mt-0.5 shrink-0" />
                          {b.notes}
                        </p>
                      )}

                      {(key === 'rejected' || key === 'cancelled') && b.rejection_reason && (
                        <p className="text-[11px] text-rose-700">
                          <span className="font-bold">السبب:</span> {b.rejection_reason}
                        </p>
                      )}
                    </div>

                    {/* Receipt */}
                    {receiptUrl ? (
                      <button
                        type="button"
                        onClick={() => setReceipt({ url: receiptUrl, booking: b })}
                        className="group relative w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden border border-border/60 shrink-0 bg-secondary"
                        title="معاينة إيصال الدفع"
                      >
                        <img src={receiptUrl} alt="إيصال الدفع" className="w-full h-full object-cover" />
                        <span className="absolute inset-x-0 bottom-0 bg-slate-900/60 text-white text-[9px] font-bold py-0.5 flex items-center justify-center gap-0.5">
                          <Receipt className="w-2.5 h-2.5" /> الإيصال
                        </span>
                      </button>
                    ) : (
                      <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl border border-dashed border-amber-300 bg-amber-50 text-amber-700 shrink-0 flex flex-col items-center justify-center text-center gap-0.5 px-1">
                        <AlertTriangle className="w-4 h-4" />
                        <span className="text-[9px] font-bold leading-tight">لا يوجد إيصال</span>
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  {(isPending || isConfirmed) && (
                    <div className="grid grid-cols-2 gap-2 lg:flex lg:items-center shrink-0 lg:border-r lg:border-border/50 lg:pr-4">
                      {isPending && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => confirmBooking(b)}
                            disabled={busy}
                            className="h-10 lg:h-9 px-4 rounded-xl gap-1.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white whitespace-nowrap"
                          >
                            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                            تأكيد الحجز
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => { setRejecting({ booking: b, mode: 'reject' }); setReason(''); }}
                            disabled={busy}
                            className="h-10 lg:h-9 px-4 rounded-xl gap-1.5 text-xs font-bold text-rose-700 border-rose-300 hover:bg-rose-50 whitespace-nowrap"
                          >
                            <X className="h-4 w-4" />
                            رفض
                          </Button>
                        </>
                      )}
                      {isConfirmed && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => { setRejecting({ booking: b, mode: 'cancel' }); setReason(''); }}
                          disabled={busy}
                          className="col-span-2 h-9 px-3 rounded-xl gap-1.5 text-[11px] font-bold text-muted-foreground hover:text-rose-700 hover:bg-rose-50 whitespace-nowrap"
                        >
                          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Ban className="h-3.5 w-3.5" />}
                          إلغاء الحجز
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Receipt preview */}
      {receipt && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setReceipt(null)}>
          <div className="bg-card rounded-3xl max-w-lg w-full p-5 shadow-2xl space-y-4 text-right" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-extrabold text-foreground text-sm">إيصال الدفع</h3>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {receipt.booking.trainer_name || 'مدرب'} · {receipt.booking.topic} · المبلغ المطلوب{' '}
                  <bdi className="font-bold text-primary">{fmtUSD(receipt.booking.amount)}</bdi>
                </p>
              </div>
              <button type="button" onClick={() => setReceipt(null)} className="text-muted-foreground hover:text-foreground p-1" aria-label="إغلاق">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex justify-center bg-secondary/50 p-2 rounded-2xl border border-border/60 max-h-[65vh] overflow-auto">
              <img src={receipt.url} alt="إيصال الدفع" className="max-h-[60vh] object-contain rounded-xl" />
            </div>
            <div className="flex items-center justify-between gap-2">
              <a href={receipt.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline">
                <ExternalLink className="w-3.5 h-3.5" />
                فتح بالحجم الكامل
              </a>
              <div className="flex items-center gap-2">
                {statusKey(receipt.booking.status) === 'pending' && (
                  <Button
                    onClick={() => { const b = receipt.booking; setReceipt(null); confirmBooking(b); }}
                    className="rounded-xl text-xs font-bold h-9 px-4 bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                  >
                    <Check className="w-4 h-4" />
                    الإيصال صحيح، تأكيد
                  </Button>
                )}
                <Button variant="outline" onClick={() => setReceipt(null)} className="rounded-xl text-xs font-bold h-9 px-4">
                  إغلاق
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reject / cancel with reason */}
      {rejecting && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={submitRejection} className="bg-card rounded-3xl border border-border/50 max-w-md w-full p-6 shadow-2xl space-y-4 text-right">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
                {rejecting.mode === 'cancel' ? <Ban className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}
              </span>
              <div>
                <h3 className="font-extrabold text-foreground text-base">
                  {rejecting.mode === 'cancel' ? 'إلغاء الحجز المؤكد' : 'رفض طلب الحجز'}
                </h3>
                <p className="text-[11px] text-muted-foreground">«{rejecting.booking.topic}» — {rejecting.booking.trainer_name || 'مدرب'}</p>
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-foreground">
                السبب {rejecting.mode === 'reject' && <span className="text-rose-500">*</span>}
              </label>
              <textarea
                rows={3}
                required={rejecting.mode === 'reject'}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={rejecting.mode === 'cancel' ? 'اختياري: سبب الإلغاء' : 'مثال: الإيصال غير واضح أو المبلغ غير مطابق'}
                className="w-full p-3 text-xs rounded-xl border border-border/60 bg-secondary/40 outline-none focus:ring-2 focus:ring-primary/30 text-right"
              />
              <p className="text-[11px] text-muted-foreground">
                {rejecting.mode === 'cancel'
                  ? 'سيُبلَّغ المدرب بالإلغاء، وستُحذف الجلسة المرتبطة بهذا الحجز.'
                  : 'سيصل السبب إلى المدرب في إشعار حتى يتمكن من التصحيح.'}
              </p>
            </div>
            <div className="flex items-center gap-3 pt-1">
              <Button type="button" variant="outline" onClick={() => setRejecting(null)} className="flex-1 rounded-xl text-xs font-bold">
                رجوع
              </Button>
              <Button
                type="submit"
                disabled={busyId === idOf(rejecting.booking)}
                className="flex-1 bg-destructive hover:bg-destructive/90 text-white rounded-xl text-xs font-bold gap-2"
              >
                {busyId === idOf(rejecting.booking) && <Loader2 className="w-4 h-4 animate-spin" />}
                {rejecting.mode === 'cancel' ? 'تأكيد الإلغاء' : 'تأكيد الرفض'}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
