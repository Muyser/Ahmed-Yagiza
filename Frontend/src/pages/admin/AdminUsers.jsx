import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Users, GraduationCap, ShieldCheck, UserCog, Search, X, Mail, Phone, Copy, Check, Briefcase,
  CalendarDays, ExternalLink, Linkedin, ChevronLeft, Inbox, ArrowDownUp,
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

const fetchUsers = async () => {
  const res = await fetch(`${API_URL}/auth`, { headers: { Authorization: `Bearer ${getToken()}` } });
  if (!res.ok) throw new Error('فشل في جلب المستخدمين');
  const data = await res.json();
  return Array.isArray(data) ? data : data.users || data.data || [];
};

const resolveAssetUrl = (url = '') => {
  if (!url || typeof url !== 'string') return '';
  const u = url.trim();
  if (!u) return '';
  if (/^https?:\/\//i.test(u) || u.startsWith('data:') || u.startsWith('blob:')) return u;
  return `${BACKEND_ORIGIN}${u.startsWith('/') ? u : `/${u}`}`;
};

const idOf = (v) => String(v?._id || v?.id || v || '');
const roleOf = (u) => (u.role === 'admin' || u.role === 'trainer' ? u.role : 'student');
const nameOf = (u) => u.full_name || u.name || 'بدون اسم';

const ROLES = {
  student: { label: 'طالب', plural: 'الطلاب', icon: GraduationCap, chip: 'bg-sky-50 text-sky-700', avatar: 'bg-sky-100 text-sky-700' },
  trainer: { label: 'مدرب', plural: 'المدربون', icon: UserCog, chip: 'bg-violet-50 text-violet-700', avatar: 'bg-violet-100 text-violet-700' },
  admin: { label: 'مدير النظام', plural: 'المديرون', icon: ShieldCheck, chip: 'bg-primary/10 text-primary', avatar: 'bg-primary/15 text-primary' },
};

const joinedAt = (u) => u.createdAt || u.created_date || '';
const fmtDate = (iso) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' });
};
const isNew = (iso) => {
  const d = new Date(iso).getTime();
  return !isNaN(d) && Date.now() - d < 7 * 864e5;
};

function Avatar({ user, size = 'w-10 h-10 text-sm' }) {
  const [broken, setBroken] = useState(false);
  const src = resolveAssetUrl(user.avatar);
  const role = ROLES[roleOf(user)];
  if (src && !broken) {
    return <img src={src} alt="" onError={() => setBroken(true)} className={`${size} rounded-full object-cover bg-white border border-border/60 shrink-0`} />;
  }
  return (
    <span className={`${size} rounded-full font-extrabold flex items-center justify-center shrink-0 ${role.avatar}`}>
      {nameOf(user).trim().charAt(0) || '؟'}
    </span>
  );
}

function CopyButton({ value, label }) {
  const [done, setDone] = useState(false);
  if (!value) return null;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        navigator.clipboard?.writeText(value);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
      className="w-7 h-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-primary hover:bg-primary/10 shrink-0"
      title={`نسخ ${label}`}
      aria-label={`نسخ ${label}`}
    >
      {done ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
    </button>
  );
}

export default function AdminUsers() {
  const { data: users = [], isLoading, isError, refetch } = useQuery({ queryKey: ['adminUsers'], queryFn: fetchUsers });

  const [role, setRole] = useState('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('newest');
  const [selected, setSelected] = useState(null);

  const counts = useMemo(() => {
    const c = { all: users.length, student: 0, trainer: 0, admin: 0, newThisWeek: 0 };
    users.forEach((u) => {
      c[roleOf(u)] += 1;
      if (isNew(joinedAt(u))) c.newThisWeek += 1;
    });
    return c;
  }, [users]);

  const q = search.trim().toLowerCase();
  const visible = users
    .filter((u) => role === 'all' || roleOf(u) === role)
    .filter((u) => !q || `${nameOf(u)} ${u.email || ''} ${u.phone || ''} ${u.specialty || ''}`.toLowerCase().includes(q))
    .sort((a, b) =>
      sort === 'name'
        ? nameOf(a).localeCompare(nameOf(b), 'ar')
        : String(joinedAt(b)).localeCompare(String(joinedAt(a)))
    );

  // The counts double as filters, so the numbers are not shown twice
  const FILTERS = [
    { key: 'all', label: 'الكل', icon: Users },
    { key: 'student', label: ROLES.student.plural, icon: ROLES.student.icon },
    { key: 'trainer', label: ROLES.trainer.plural, icon: ROLES.trainer.icon },
    { key: 'admin', label: ROLES.admin.plural, icon: ROLES.admin.icon },
  ];

  return (
    <div className="space-y-6 text-right" dir="rtl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-foreground">المستخدمون</h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">كل حسابات المنصة. اضغط على أي مستخدم لعرض تفاصيله.</p>
        </div>
        {!isLoading && counts.newThisWeek > 0 && (
          <span className="self-start sm:self-auto text-[11px] font-bold px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">
            +{counts.newThisWeek} انضموا هذا الأسبوع
          </span>
        )}
      </div>

      {/* Counts that filter the list */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {FILTERS.map((f) => {
          const active = role === f.key;
          const Icon = f.icon;
          return (
            <button
              key={f.key}
              type="button"
              onClick={() => setRole(f.key)}
              aria-pressed={active}
              className={`rounded-2xl border p-3 sm:p-4 flex items-center gap-3 text-right transition ${
                active ? 'border-primary bg-primary text-primary-foreground shadow-md' : 'border-border/60 bg-card hover:border-primary/40 hover:shadow-sm'
              }`}
            >
              <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${active ? 'bg-white/15' : 'bg-primary/10 text-primary'}`}>
                <Icon className="w-5 h-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-xl sm:text-2xl font-extrabold leading-none">{isLoading ? '–' : counts[f.key]}</span>
                <span className={`block text-[11px] font-bold mt-1 truncate ${active ? 'text-white/80' : 'text-muted-foreground'}`}>{f.label}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Search & sort */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث بالاسم أو البريد أو الهاتف أو التخصص..."
            className="w-full pr-9 pl-9 h-10 text-xs border border-border/60 bg-card rounded-xl text-right outline-none focus:ring-2 focus:ring-primary/30"
          />
          {search && (
            <button type="button" onClick={() => setSearch('')} className="absolute left-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground" aria-label="مسح البحث">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => setSort((s) => (s === 'newest' ? 'name' : 'newest'))}
          className="h-10 px-3.5 rounded-xl border border-border/60 bg-card text-xs font-bold text-foreground flex items-center justify-center gap-1.5 hover:border-primary/40 shrink-0"
        >
          <ArrowDownUp className="w-3.5 h-3.5" />
          {sort === 'newest' ? 'الأحدث أولاً' : 'حسب الاسم'}
        </button>
      </div>

      {/* List */}
      {isLoading ? (
        <div className="bg-card rounded-2xl border border-border/60 divide-y divide-border/50">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="p-4 flex items-center gap-3 animate-pulse">
              <div className="w-10 h-10 rounded-full bg-secondary" />
              <div className="flex-1 space-y-2"><div className="h-3.5 w-1/4 bg-secondary rounded" /><div className="h-3 w-1/3 bg-secondary rounded" /></div>
            </div>
          ))}
        </div>
      ) : isError ? (
        <div className="bg-card rounded-2xl border border-rose-200 p-8 text-center space-y-3">
          <p className="text-sm font-bold text-rose-700">تعذر تحميل المستخدمين.</p>
          <Button onClick={() => refetch()} className="rounded-xl h-9 text-xs font-bold bg-primary text-primary-foreground">إعادة المحاولة</Button>
        </div>
      ) : visible.length === 0 ? (
        <div className="bg-card rounded-2xl border border-dashed border-border p-10 text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto"><Inbox className="w-6 h-6" /></div>
          <p className="text-sm font-extrabold text-foreground">{users.length === 0 ? 'لا يوجد مستخدمون بعد' : 'لا يوجد مستخدم مطابق'}</p>
          {q && <p className="text-xs text-muted-foreground">جرّب كلمة بحث أخرى.</p>}
        </div>
      ) : (
        <div className="bg-card rounded-2xl border border-border/60 shadow-sm overflow-hidden">
          <div className="hidden md:grid grid-cols-[minmax(0,2fr)_minmax(0,2fr)_minmax(0,1.2fr)_auto] gap-4 px-4 py-2.5 bg-secondary/50 text-[11px] font-bold text-muted-foreground border-b border-border/50">
            <span>المستخدم</span>
            <span>التواصل</span>
            <span>تاريخ الانضمام</span>
            <span className="w-4" />
          </div>
          <ul className="divide-y divide-border/50">
            {visible.map((u) => {
              const r = ROLES[roleOf(u)];
              const joined = joinedAt(u);
              return (
                <li key={idOf(u)}>
                  <button
                    type="button"
                    onClick={() => setSelected(u)}
                    className="w-full text-right px-3 sm:px-4 py-3 grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,2fr)_minmax(0,2fr)_minmax(0,1.2fr)_auto] gap-x-4 gap-y-1 items-center hover:bg-secondary/40 transition"
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Avatar user={u} />
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5 min-w-0">
                          <span className="text-sm font-bold text-foreground truncate">{nameOf(u)}</span>
                          {isNew(joined) && <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 shrink-0">جديد</span>}
                        </span>
                        <span className="flex items-center gap-1.5 mt-0.5 min-w-0">
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md shrink-0 ${r.chip}`}>{r.label}</span>
                          {roleOf(u) === 'trainer' && u.specialty && <span className="text-[11px] text-muted-foreground truncate">{u.specialty}</span>}
                        </span>
                        {/* Phones: email under the name */}
                        <span className="md:hidden block text-[11px] text-muted-foreground truncate mt-0.5" dir="ltr" style={{ textAlign: 'right' }}>{u.email}</span>
                      </span>
                    </span>

                    <span className="hidden md:block min-w-0 text-xs text-muted-foreground space-y-0.5">
                      <span className="block truncate" dir="ltr" style={{ textAlign: 'right' }}>{u.email}</span>
                      {u.phone && <span className="block truncate" dir="ltr" style={{ textAlign: 'right' }}>{u.phone}</span>}
                    </span>

                    <span className="hidden md:block text-xs text-muted-foreground">{fmtDate(joined) || '—'}</span>

                    <ChevronLeft className="w-4 h-4 text-muted-foreground/60" />
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="px-4 py-2.5 border-t border-border/50 text-[11px] text-muted-foreground">
            يعرض {visible.length} من {users.length} مستخدم
          </div>
        </div>
      )}

      {/* Details drawer */}
      {selected && (() => {
        const u = selected;
        const r = ROLES[roleOf(u)];
        const isTrainer = roleOf(u) === 'trainer';
        return (
          <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex justify-start" onClick={() => setSelected(null)}>
            <aside
              onClick={(e) => e.stopPropagation()}
              className="h-full w-full max-w-md bg-card shadow-2xl overflow-y-auto text-right"
              dir="rtl"
            >
              <div className="relative bg-gradient-to-l from-primary to-primary/80 px-5 pt-5 pb-14">
                <button type="button" onClick={() => setSelected(null)} className="absolute top-4 left-4 w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 text-white flex items-center justify-center" aria-label="إغلاق">
                  <X className="w-4 h-4" />
                </button>
                <span className="text-[11px] font-bold text-white/80">تفاصيل المستخدم</span>
              </div>
              <div className="relative px-5 -mt-10 space-y-5 pb-6">
                <div className="space-y-2">
                  <span className="inline-block rounded-full ring-4 ring-card bg-card">
                    <Avatar user={u} size="w-20 h-20 text-2xl" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-lg font-extrabold text-foreground truncate">{nameOf(u)}</h3>
                    <span className={`inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded-md ${r.chip}`}>{r.label}</span>
                  </div>
                </div>

                <div className="rounded-2xl border border-border/60 divide-y divide-border/50">
                  <div className="flex items-center gap-3 px-3.5 py-2.5">
                    <Mail className="w-4 h-4 text-muted-foreground shrink-0" />
                    <a href={`mailto:${u.email}`} className="flex-1 min-w-0 text-xs font-bold text-foreground truncate hover:text-primary" dir="ltr" style={{ textAlign: 'right' }}>{u.email}</a>
                    <CopyButton value={u.email} label="البريد" />
                  </div>
                  {u.phone && (
                    <div className="flex items-center gap-3 px-3.5 py-2.5">
                      <Phone className="w-4 h-4 text-muted-foreground shrink-0" />
                      <a href={`tel:${u.phone}`} className="flex-1 min-w-0 text-xs font-bold text-foreground truncate hover:text-primary" dir="ltr" style={{ textAlign: 'right' }}>{u.phone}</a>
                      <CopyButton value={u.phone} label="الهاتف" />
                    </div>
                  )}
                  <div className="flex items-center gap-3 px-3.5 py-2.5">
                    <CalendarDays className="w-4 h-4 text-muted-foreground shrink-0" />
                    <span className="flex-1 text-xs text-muted-foreground">انضم في <span className="font-bold text-foreground">{fmtDate(joinedAt(u)) || 'غير معروف'}</span></span>
                  </div>
                </div>

                {isTrainer && (
                  <div className="space-y-3">
                    <h4 className="text-xs font-extrabold text-foreground">الملف المهني</h4>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-xl bg-secondary/50 p-3">
                        <div className="text-[10px] font-bold text-muted-foreground">التخصص</div>
                        <div className="text-xs font-bold text-foreground mt-0.5 truncate">{u.specialty || '—'}</div>
                      </div>
                      <div className="rounded-xl bg-secondary/50 p-3">
                        <div className="text-[10px] font-bold text-muted-foreground">سنوات الخبرة</div>
                        <div className="text-xs font-bold text-foreground mt-0.5">{Number(u.years_of_experience) > 0 ? `${u.years_of_experience} سنوات` : '—'}</div>
                      </div>
                    </div>
                    {u.bio && <p className="text-xs text-muted-foreground leading-relaxed whitespace-pre-line">{u.bio}</p>}
                    {u.experience_details && (
                      <div className="rounded-xl border border-border/60 p-3">
                        <div className="text-[10px] font-bold text-muted-foreground flex items-center gap-1 mb-1"><Briefcase className="w-3 h-3" /> الخبرات</div>
                        <p className="text-xs text-foreground/80 leading-relaxed whitespace-pre-line">{u.experience_details}</p>
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <Button asChild className="h-9 rounded-xl text-xs font-bold bg-primary text-primary-foreground gap-1.5">
                        <Link to={`/trainers/${idOf(u)}`} target="_blank">
                          <ExternalLink className="w-3.5 h-3.5" /> الملف العام
                        </Link>
                      </Button>
                      {u.linkedin_url && (
                        <Button asChild variant="outline" className="h-9 rounded-xl text-xs font-bold gap-1.5">
                          <a href={u.linkedin_url} target="_blank" rel="noreferrer">
                            <Linkedin className="w-3.5 h-3.5" /> LinkedIn
                          </a>
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </aside>
          </div>
        );
      })()}
    </div>
  );
}
