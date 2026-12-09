import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Search, CheckCircle2, XCircle, Hourglass, Loader2, Phone, Mail, GraduationCap, Briefcase, MapPin,
  Heart, Calendar, Receipt, X, ExternalLink, AlertTriangle, AlertCircle, Inbox, ChevronLeft, Ban,
  Check, Copy, CreditCard, BookOpen, Award,
} from 'lucide-react';
import { Button } from '@/components/ui/button';

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/+$/, '');
const BACKEND_ORIGIN = API_URL.endsWith('/api') ? API_URL.slice(0, -4) : API_URL;
const LOCALE = 'ar-EG-u-nu-latn';

const getUserInfo = () => {
  try {
    return JSON.parse(localStorage.getItem('userInfo') || '{}');
  } catch {
    return {};
  }
};
const getToken = () => getUserInfo()?.token || localStorage.getItem('token') || localStorage.getItem('authToken') || '';

const resolveAssetUrl = (url = '') => {
  if (!url || typeof url !== 'string') return '';
  if (/^https?:\/\//i.test(url) || url.startsWith('data:') || url.startsWith('blob:')) return url;
  return `${BACKEND_ORIGIN}${url.startsWith('/') ? url : `/${url}`}`;
};

const idOf = (v) => {
  if (!v) return '';
  if (typeof v === 'string' || typeof v === 'number') return String(v);
  return String(v._id || v.id || '');
};

const readJson = async (res) => {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`الخادم أعاد استجابة غير متوقعة (الحالة: ${res.status}).`);
  }
};

const asList = (data) => (Array.isArray(data) ? data : data?.items || data?.enrollments || data?.programs || []);

// The backend lets you approve only enrollments in programs you own, so the list shows only those
const fetchEnrollments = async () => {
  const headers = { Authorization: `Bearer ${getToken()}` };
  const info = getUserInfo();
  const myId = idOf(info._id || info.id || info.user?._id);

  const [programsRes, enrollmentsRes] = await Promise.all([
    fetch(`${API_URL}/programs/my-programs`, { headers }),
    fetch(`${API_URL}/enrollments`, { headers }),
  ]);

  const ownedIds = new Set();
  if (programsRes.ok) {
    asList(await readJson(programsRes)).forEach((p) => {
      const owner = idOf(p.trainer_id || p.trainer);
      if (!myId || !owner || owner === myId) ownedIds.add(idOf(p));
    });
  }

  const data = await readJson(enrollmentsRes);
  if (!enrollmentsRes.ok) throw new Error(data.message || 'فشل في جلب طلبات التسجيل');

  return asList(data).filter((e) => {
    const course = e.course || e.program || {};
    if (course.type && !['دورة_تدريبية', 'ورشة_عمل', 'course', 'workshop'].includes(course.type)) return false;
    const pid = idOf(e.course) || idOf(e.program) || idOf(e.course_id) || idOf(e.program_id);
    if (pid && ownedIds.has(pid)) return true;
    const owner = idOf(course.trainer_id || course.trainer || e.trainer_id);
    return !!(myId && owner && owner === myId);
  });
};

const STATUS_KEYS = {
  pending_approval: 'pending', pending: 'pending', pending_verification: 'pending',
  active: 'active', completed: 'completed', rejected: 'rejected', cancelled: 'cancelled',
};
const statusKey = (s) => STATUS_KEYS[s] || 'pending';

const STATUS_INFO = {
  pending: { label: 'بانتظار المراجعة', icon: Hourglass, cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  active: { label: 'مقبول', icon: CheckCircle2, cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  completed: { label: 'أكمل البرنامج', icon: Award, cls: 'bg-primary/10 text-primary border-primary/20' },
  rejected: { label: 'مرفوض', icon: XCircle, cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  cancelled: { label: 'ملغي', icon: Ban, cls: 'bg-slate-100 text-slate-600 border-slate-200' },
};

const TABS = [
  { key: 'pending', label: 'بانتظار المراجعة' },
  { key: 'accepted', label: 'المقبولون' },
  { key: 'closed', label: 'مرفوض / ملغي' },
  { key: 'all', label: 'الكل' },
];
const inTab = (e, tab) => {
  const k = statusKey(e.status);
  if (tab === 'all') return true;
  if (tab === 'accepted') return k === 'active' || k === 'completed';
  if (tab === 'closed') return k === 'rejected' || k === 'cancelled';
  return k === tab;
};

const PAYMENT_LABELS = {
  bank_transfer: 'تحويل بنكي',
  bank_transfer_sudan: 'تحويل بنكي',
  mtn_momo: 'MTN MoMo',
  free: 'مجاني',
};

const REJECT_REASONS = ['صورة الإيصال غير واضحة', 'المبلغ غير مطابق لسعر البرنامج', 'لم يُرفق إيصال الدفع', 'اكتمل عدد المقاعد'];

const fmtPrice = (course = {}) =>
  Number(course.price) > 0 ? `${new Intl.NumberFormat('en-US').format(course.price)} ${course.currency || 'RWF'}` : 'مجاني';

const fmtDate = (iso, opts = { day: 'numeric', month: 'short', year: 'numeric' }) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString(LOCALE, opts);
};

const applicant = (e) => {
  const info = e.applicant_info || {};
  return {
    name: info.full_name || e.student?.full_name || e.student?.name || 'طالب',
    email: info.email || e.student?.email || '',
    whatsapp: info.whatsapp || e.student?.phone || '',
    residence: info.current_residence || '',
    info,
  };
};

const typeLabel = (t) => (t === 'ورشة_عمل' || t === 'workshop' ? 'ورشة عمل' : 'دورة تدريبية');

function CopyButton({ value }) {
  const [done, setDone] = useState(false);
  if (!value) return null;
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard?.writeText(value);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
      className="w-7 h-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-primary hover:bg-primary/10 shrink-0"
      aria-label="نسخ"
      title="نسخ"
    >
      {done ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
    </button>
  );
}

export default function AdminEnrollments() {
  const qc = useQueryClient();
  const { data: enrollments = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ['adminEnrollments'],
    queryFn: fetchEnrollments,
  });

  const [tab, setTab] = useState(null);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [reason, setReason] = useState('');
  const [processingId, setProcessingId] = useState(null);
  const [message, setMessage] = useState(null);

  const counts = {
    pending: enrollments.filter((e) => inTab(e, 'pending')).length,
    accepted: enrollments.filter((e) => inTab(e, 'accepted')).length,
    closed: enrollments.filter((e) => inTab(e, 'closed')).length,
    all: enrollments.length,
  };
  const activeTab = tab || (counts.pending > 0 ? 'pending' : 'all');

  const refreshAll = () => {
    qc.invalidateQueries({ queryKey: ['adminEnrollments'] });
    qc.invalidateQueries({ queryKey: ['adminDashboardOverview'] });
  };

  const call = async (e, action, body) => {
    const res = await fetch(`${API_URL}/enrollments/${idOf(e)}/${action}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const data = await readJson(res);
    if (!res.ok) throw new Error(data.message || 'تعذر تنفيذ العملية');
    return data;
  };

  const approve = async (e) => {
    setProcessingId(idOf(e));
    setMessage(null);
    try {
      await call(e, 'approve');
      setMessage({ type: 'success', text: `تم قبول ${applicant(e).name} في «${(e.course || e.program)?.title || 'البرنامج'}».` });
      setSelected(null);
      refreshAll();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setProcessingId(null);
    }
  };

  const submitReject = async (ev) => {
    ev.preventDefault();
    if (!rejecting || !reason.trim()) return;
    setProcessingId(idOf(rejecting));
    setMessage(null);
    try {
      await call(rejecting, 'reject', { reason: reason.trim() });
      setMessage({ type: 'success', text: `تم رفض طلب ${applicant(rejecting).name}.` });
      setRejecting(null);
      setSelected(null);
      setReason('');
      refreshAll();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setProcessingId(null);
    }
  };

  const q = search.trim().toLowerCase();
  const visible = enrollments
    .filter((e) => inTab(e, activeTab))
    .filter((e) => {
      if (!q) return true;
      const a = applicant(e);
      return `${a.name} ${a.email} ${a.whatsapp} ${(e.course || e.program)?.title || ''}`.toLowerCase().includes(q);
    })
    .sort((a, b) => {
      const ka = String(a.enrolled_date || a.createdAt || '');
      const kb = String(b.enrolled_date || b.createdAt || '');
      // Pending: oldest first so nobody waits too long
      return activeTab === 'pending' ? ka.localeCompare(kb) : kb.localeCompare(ka);
    });

  return (
    <div className="space-y-6 text-right" dir="rtl">
      <div>
        <h1 className="text-xl sm:text-2xl font-extrabold text-foreground">طلبات التسجيل</h1>
        <p className="text-xs sm:text-sm text-muted-foreground mt-1">
          طلبات الطلاب في برامجك وورشك. راجع الإيصال ثم اقبل الطالب أو ارفض الطلب مع ذكر السبب.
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
        <div className="relative w-full md:w-72">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث بالاسم أو الواتساب أو البرنامج..."
            className="w-full pr-9 pl-3 h-9 text-xs border border-border/60 bg-secondary/40 rounded-xl text-right outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>
      </div>

      {/* List */}
      {isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="bg-card rounded-2xl border border-border/60 p-4 flex gap-3 animate-pulse">
              <div className="w-10 h-10 rounded-full bg-secondary" />
              <div className="flex-1 space-y-2"><div className="h-4 w-1/4 bg-secondary rounded" /><div className="h-3 w-1/2 bg-secondary rounded" /></div>
            </div>
          ))}
        </div>
      ) : isError ? (
        <div className="bg-card rounded-2xl border border-rose-200 p-8 text-center space-y-3">
          <p className="text-sm font-bold text-rose-700">{error?.message || 'تعذر تحميل طلبات التسجيل.'}</p>
          <Button onClick={() => refetch()} className="rounded-xl h-9 text-xs font-bold bg-primary text-primary-foreground">إعادة المحاولة</Button>
        </div>
      ) : visible.length === 0 ? (
        <div className="bg-card rounded-2xl border border-dashed border-border p-10 text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto"><Inbox className="w-6 h-6" /></div>
          <p className="text-sm font-extrabold text-foreground">
            {enrollments.length === 0 ? 'لا توجد طلبات تسجيل بعد' : activeTab === 'pending' && !q ? 'لا توجد طلبات بانتظار المراجعة' : 'لا توجد نتائج'}
          </p>
          <p className="text-xs text-muted-foreground">
            {enrollments.length === 0 ? 'ستظهر هنا طلبات الطلاب في برامجك وورشك.' : 'جرّب تبويباً آخر أو كلمة بحث مختلفة.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {visible.map((e) => {
            const id = idOf(e);
            const a = applicant(e);
            const course = e.course || e.program || {};
            const k = statusKey(e.status);
            const st = STATUS_INFO[k];
            const StIcon = st.icon;
            const isPending = k === 'pending';
            const isFree = e.payment_method === 'free' || !(Number(course.price) > 0);
            const hasReceipt = Boolean(e.payment_proof?.screenshot_url);
            const busy = processingId === id;

            return (
              <article
                key={id}
                className={`bg-card rounded-2xl border shadow-sm transition ${isPending ? 'border-amber-300' : 'border-border/60 hover:border-primary/30'}`}
              >
                <div className="p-3 sm:p-4 flex flex-col lg:flex-row lg:items-center gap-3">
                  <button type="button" onClick={() => setSelected(e)} className="flex items-start gap-3 flex-1 min-w-0 text-right group">
                    <span className="w-10 h-10 rounded-full bg-primary/10 text-primary font-extrabold text-sm flex items-center justify-center shrink-0">
                      {a.name.trim().charAt(0)}
                    </span>
                    <span className="flex-1 min-w-0 space-y-1">
                      <span className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-extrabold text-foreground group-hover:text-primary truncate">{a.name}</span>
                        <span className={`inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${st.cls}`}>
                          <StIcon className="w-3 h-3" />
                          {st.label}
                        </span>
                      </span>
                      <span className="flex items-center gap-1.5 text-xs text-foreground/80 min-w-0">
                        <BookOpen className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                        <span className="font-bold truncate">{course.title || 'برنامج محذوف'}</span>
                        <span className="text-primary font-extrabold shrink-0"><bdi>{fmtPrice(course)}</bdi></span>
                      </span>
                      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                        {a.whatsapp && <span className="inline-flex items-center gap-1"><Phone className="w-3 h-3" /><bdi dir="ltr">{a.whatsapp}</bdi></span>}
                        {a.residence && <span className="inline-flex items-center gap-1"><MapPin className="w-3 h-3" />{a.residence}</span>}
                        <span className="inline-flex items-center gap-1"><Calendar className="w-3 h-3" />{fmtDate(e.enrolled_date || e.createdAt) || '—'}</span>
                        <span className="inline-flex items-center gap-1 font-bold text-foreground/70">
                          <CreditCard className="w-3 h-3" />
                          {PAYMENT_LABELS[e.payment_method] || e.payment_method || 'مجاني'}
                        </span>
                        {!isFree && (hasReceipt ? (
                          <span className="inline-flex items-center gap-1 font-bold text-emerald-700"><Receipt className="w-3 h-3" />إيصال مرفق</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-bold text-amber-700"><AlertTriangle className="w-3 h-3" />بدون إيصال</span>
                        ))}
                      </span>
                    </span>
                    <ChevronLeft className="w-4 h-4 text-muted-foreground/50 self-center shrink-0 hidden sm:block lg:hidden" />
                  </button>

                  <div className="grid grid-cols-[1fr_1fr_auto] gap-2 lg:flex lg:items-center shrink-0 lg:border-r lg:border-border/50 lg:pr-4">
                    {isPending ? (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          disabled={busy}
                          onClick={() => approve(e)}
                          className="h-10 lg:h-9 px-4 rounded-xl gap-1.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white whitespace-nowrap"
                        >
                          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                          قبول
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => { setRejecting(e); setReason(''); }}
                          className="h-10 lg:h-9 px-4 rounded-xl gap-1.5 text-xs font-bold text-rose-700 border-rose-300 hover:bg-rose-50 whitespace-nowrap"
                        >
                          <X className="w-4 h-4" />
                          رفض
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setSelected(e)}
                          className="h-10 lg:h-9 px-3 rounded-xl text-xs font-bold text-primary hover:bg-primary/10 whitespace-nowrap"
                        >
                          {hasReceipt ? 'الإيصال' : 'التفاصيل'}
                        </Button>
                      </>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setSelected(e)}
                        className="col-span-3 h-9 px-3 rounded-xl text-xs font-bold text-primary hover:bg-primary/10 whitespace-nowrap"
                      >
                        التفاصيل
                      </Button>
                    )}
                  </div>
                </div>
                {k === 'rejected' && e.rejection_reason && (
                  <div className="px-4 pb-3 -mt-1 text-[11px] text-rose-700">
                    <span className="font-bold">سبب الرفض:</span> {e.rejection_reason}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Details drawer */}
      {selected && (() => {
        const e = selected;
        const a = applicant(e);
        const info = a.info;
        const course = e.course || e.program || {};
        const k = statusKey(e.status);
        const st = STATUS_INFO[k];
        const StIcon = st.icon;
        const receipt = resolveAssetUrl(e.payment_proof?.screenshot_url || '');
        const isFree = e.payment_method === 'free' || !(Number(course.price) > 0);
        const busy = processingId === idOf(e);
        const rows = [
          { icon: Calendar, label: 'العمر', value: info.age ? `${info.age} سنة` : '' },
          { icon: GraduationCap, label: 'المستوى الأكاديمي', value: info.academic_level },
          { icon: Briefcase, label: 'مجال الدراسة / العمل', value: info.field_of_study_or_work },
          { icon: MapPin, label: 'الإقامة الحالية', value: info.current_residence },
        ].filter((r) => r.value);

        return (
          <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex justify-start" onClick={() => setSelected(null)}>
            <aside onClick={(ev) => ev.stopPropagation()} className="h-full w-full max-w-lg bg-card shadow-2xl flex flex-col text-right" dir="rtl">
              <div className="px-5 py-4 border-b border-border/50 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-base font-extrabold text-foreground truncate">{a.name}</h2>
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    <span className={`inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${st.cls}`}>
                      <StIcon className="w-3 h-3" />
                      {st.label}
                    </span>
                    <span className="text-[11px] text-muted-foreground">قدّم في {fmtDate(e.enrolled_date || e.createdAt, { day: 'numeric', month: 'long', year: 'numeric' }) || '—'}</span>
                  </div>
                </div>
                <button type="button" onClick={() => setSelected(null)} className="w-8 h-8 rounded-lg bg-secondary hover:bg-secondary/70 flex items-center justify-center shrink-0" aria-label="إغلاق">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-5">
                {/* Program */}
                <div className="rounded-2xl bg-primary/5 border border-primary/15 p-3.5 flex items-center gap-3">
                  <span className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0"><BookOpen className="w-5 h-5" /></span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-bold text-muted-foreground">{typeLabel(course.type)}</div>
                    <div className="text-sm font-extrabold text-foreground truncate">{course.title || 'برنامج محذوف'}</div>
                  </div>
                  <span className="text-sm font-extrabold text-primary shrink-0"><bdi>{fmtPrice(course)}</bdi></span>
                </div>

                {/* Payment */}
                <section className="space-y-2.5">
                  <h3 className="text-xs font-extrabold text-foreground flex items-center gap-1.5">
                    <CreditCard className="w-4 h-4 text-primary" /> الدفع
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-secondary text-foreground/70">
                      {PAYMENT_LABELS[e.payment_method] || e.payment_method || 'مجاني'}
                    </span>
                  </h3>
                  {e.payment_proof?.transaction_id && (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-border/60 px-3 py-2">
                      <span className="text-[11px] text-muted-foreground">رقم العملية</span>
                      <span className="flex items-center gap-1">
                        <span className="text-xs font-extrabold text-foreground" dir="ltr">{e.payment_proof.transaction_id}</span>
                        <CopyButton value={e.payment_proof.transaction_id} />
                      </span>
                    </div>
                  )}
                  {e.payment_proof?.notes && (
                    <p className="text-xs text-muted-foreground rounded-xl bg-secondary/50 px-3 py-2">
                      <span className="font-bold text-foreground">ملاحظة الطالب: </span>{e.payment_proof.notes}
                    </p>
                  )}
                  {receipt ? (
                    <div className="space-y-1.5">
                      <a href={receipt} target="_blank" rel="noopener noreferrer" className="block rounded-2xl overflow-hidden border border-border/60 bg-secondary/40">
                        <img src={receipt} alt="إيصال الدفع" className="w-full max-h-80 object-contain" />
                      </a>
                      <a href={receipt} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:underline">
                        <ExternalLink className="w-3 h-3" /> فتح الإيصال بالحجم الكامل
                      </a>
                    </div>
                  ) : (
                    <p className={`text-xs rounded-xl px-3 py-2 font-bold ${isFree ? 'bg-secondary/50 text-muted-foreground' : 'bg-amber-50 text-amber-800 border border-amber-200'}`}>
                      {isFree ? 'برنامج مجاني — لا يحتاج إيصال دفع.' : 'لم يُرفق الطالب صورة إيصال.'}
                    </p>
                  )}
                </section>

                {/* Contact */}
                <section className="space-y-2.5">
                  <h3 className="text-xs font-extrabold text-foreground">التواصل</h3>
                  <div className="rounded-2xl border border-border/60 divide-y divide-border/50">
                    {a.whatsapp && (
                      <div className="flex items-center gap-3 px-3.5 py-2.5">
                        <Phone className="w-4 h-4 text-muted-foreground shrink-0" />
                        <a
                          href={`https://wa.me/${a.whatsapp.replace(/[^\d]/g, '')}`}
                          target="_blank"
                          rel="noreferrer"
                          className="flex-1 text-xs font-bold text-foreground hover:text-primary"
                          dir="ltr"
                          style={{ textAlign: 'right' }}
                        >
                          {a.whatsapp}
                        </a>
                        <CopyButton value={a.whatsapp} />
                      </div>
                    )}
                    {a.email && (
                      <div className="flex items-center gap-3 px-3.5 py-2.5">
                        <Mail className="w-4 h-4 text-muted-foreground shrink-0" />
                        <a href={`mailto:${a.email}`} className="flex-1 min-w-0 truncate text-xs font-bold text-foreground hover:text-primary" dir="ltr" style={{ textAlign: 'right' }}>
                          {a.email}
                        </a>
                        <CopyButton value={a.email} />
                      </div>
                    )}
                  </div>
                </section>

                {/* About */}
                {(rows.length > 0 || info.interests?.length > 0) && (
                  <section className="space-y-2.5">
                    <h3 className="text-xs font-extrabold text-foreground">عن الطالب</h3>
                    <div className="grid grid-cols-2 gap-2">
                      {rows.map((r) => {
                        const Icon = r.icon;
                        return (
                          <div key={r.label} className="rounded-xl bg-secondary/50 p-3">
                            <div className="text-[10px] font-bold text-muted-foreground flex items-center gap-1"><Icon className="w-3 h-3" />{r.label}</div>
                            <div className="text-xs font-bold text-foreground mt-0.5">{r.value}</div>
                          </div>
                        );
                      })}
                    </div>
                    {Array.isArray(info.interests) && info.interests.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Heart className="w-3.5 h-3.5 text-muted-foreground" />
                        {info.interests.map((t, i) => (
                          <span key={i} className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/10 text-primary">{t}</span>
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {k === 'rejected' && e.rejection_reason && (
                  <p className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700">سبب الرفض: {e.rejection_reason}</p>
                )}
              </div>

              {k === 'pending' && (
                <div className="p-4 border-t border-border/50 grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => { setRejecting(e); setReason(''); }}
                    className="h-11 rounded-xl text-xs font-bold text-rose-700 border-rose-300 hover:bg-rose-50 gap-1.5"
                  >
                    <X className="w-4 h-4" /> رفض الطلب
                  </Button>
                  <Button
                    type="button"
                    disabled={busy}
                    onClick={() => approve(e)}
                    className="h-11 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                  >
                    {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                    قبول الطالب
                  </Button>
                </div>
              )}
            </aside>
          </div>
        );
      })()}

      {/* Reject */}
      {rejecting && (
        <div className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={submitReject} className="bg-card rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 text-right">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center"><XCircle className="w-5 h-5" /></span>
              <div className="min-w-0">
                <h3 className="font-extrabold text-foreground text-base">رفض طلب التسجيل</h3>
                <p className="text-[11px] text-muted-foreground truncate">
                  {applicant(rejecting).name} — {(rejecting.course || rejecting.program)?.title}
                </p>
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-foreground">السبب <span className="text-rose-500">*</span></label>
              <div className="flex flex-wrap gap-1.5">
                {REJECT_REASONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setReason(r)}
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-bold border transition ${
                      reason === r ? 'bg-rose-50 text-rose-700 border-rose-300' : 'border-border/60 text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <textarea
                rows={3}
                required
                value={reason}
                onChange={(ev) => setReason(ev.target.value)}
                placeholder="اختر سبباً أو اكتبه هنا..."
                className="w-full p-3 text-xs rounded-xl border border-border/60 bg-secondary/40 outline-none focus:ring-2 focus:ring-primary/30 text-right"
              />
              <p className="text-[11px] text-muted-foreground">سيظهر السبب للطالب في لوحته.</p>
            </div>
            <div className="flex items-center gap-3">
              <Button type="button" variant="outline" onClick={() => setRejecting(null)} className="flex-1 rounded-xl text-xs font-bold h-10">رجوع</Button>
              <Button
                type="submit"
                disabled={!reason.trim() || processingId === idOf(rejecting)}
                className="flex-1 h-10 bg-destructive hover:bg-destructive/90 text-white rounded-xl text-xs font-bold gap-2"
              >
                {processingId === idOf(rejecting) && <Loader2 className="w-4 h-4 animate-spin" />}
                تأكيد الرفض
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
