import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Camera, ExternalLink, User, Mail, Briefcase, Award, Phone, Linkedin,
  FileText, Sparkles, CheckCircle2, AlertCircle, Loader2, Save, ShieldCheck, Lock,
} from 'lucide-react';
import useRole from '@/hooks/useRole';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';

const RAW_API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const API_URL = RAW_API_URL.replace(/\/+$/, '');
const BACKEND_ORIGIN = API_URL.endsWith('/api') ? API_URL.slice(0, -4) : API_URL;
const MAX_AVATAR_MB = 5;
const BIO_LIMIT = 500;
// The public profile opens once the trainer has this many approved or published programs
const MIN_PROGRAMS_FOR_PUBLIC = 2;
const VISIBLE_PROGRAM_STATUSES = ['معتمد', 'منشور', 'approved', 'published'];

const resolveAssetUrl = (url = '') => {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return trimmed;
  }
  const cleanPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${BACKEND_ORIGIN}${cleanPath}`;
};

const readStoredUserInfo = () => {
  try {
    return JSON.parse(localStorage.getItem('userInfo') || '{}');
  } catch {
    return {};
  }
};

const getAuthToken = () => {
  const stored = readStoredUserInfo();
  return (
    stored?.token ||
    stored?.access_token ||
    localStorage.getItem('token') ||
    localStorage.getItem('authToken') ||
    ''
  );
};

const yearsLabel = (value) => {
  const n = Number(value) || 0;
  if (n === 0) return 'بدون خبرة مسجلة';
  if (n === 1) return 'سنة خبرة';
  if (n === 2) return 'سنتان خبرة';
  if (n <= 10) return `${n} سنوات خبرة`;
  return `${n} سنة خبرة`;
};

function Field({ icon: Icon, label, required, hint, children }) {
  return (
    <div className="space-y-1.5">
      <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
        <Icon className="w-3.5 h-3.5 text-primary" />
        {label}
        {required && <span className="text-rose-500">*</span>}
      </label>
      {children}
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Section({ title, subtitle, icon: Icon, children }) {
  return (
    <section className="rounded-3xl border border-border/70 bg-card shadow-sm p-5 sm:p-6 space-y-5">
      <div className="flex items-center gap-3">
        <span className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
          <Icon className="w-5 h-5" />
        </span>
        <div>
          <h2 className="font-extrabold text-slate-900">{title}</h2>
          {subtitle && <p className="text-[11px] text-muted-foreground">{subtitle}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

export default function TrainerProfile() {
  const roleData = useRole();
  const qc = useQueryClient();
  const avatarInputRef = useRef(null);

  const stored = readStoredUserInfo();
  const profileSource = roleData?.trainer || roleData?.user || stored?.user || stored || {};

  const trainerId = String(
    profileSource?._id ||
      profileSource?.id ||
      stored?._id ||
      stored?.id ||
      stored?.user?._id ||
      stored?.user?.id ||
      ''
  );

  const [form, setForm] = useState({
    full_name: '',
    specialty: '',
    bio: '',
    years_of_experience: 0,
    experience_details: '',
    phone: '',
    linkedin_url: '',
  });
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);

  const { data: myPrograms = [] } = useQuery({
    queryKey: ['myPrograms', trainerId],
    queryFn: async () => {
      const token = getAuthToken();
      const res = await fetch(`${API_URL}/programs/my-programs`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data : data.items || [];
    },
    enabled: Boolean(trainerId),
  });
  const visibleProgramsCount = myPrograms.filter((p) =>
    VISIBLE_PROGRAM_STATUSES.includes(String(p.status || '').trim())
  ).length;
  const canPreviewPublic = visibleProgramsCount >= MIN_PROGRAMS_FOR_PUBLIC;

  useEffect(() => {
    setForm({
      full_name: profileSource?.full_name || profileSource?.name || '',
      specialty: profileSource?.specialty || '',
      bio: profileSource?.bio || '',
      years_of_experience:
        profileSource?.years_of_experience !== undefined ? profileSource.years_of_experience : 0,
      experience_details: profileSource?.experience_details || '',
      phone: profileSource?.phone || '',
      linkedin_url: profileSource?.linkedin_url || '',
    });
    if (!avatarFile) {
      setAvatarPreview(resolveAssetUrl(profileSource?.avatar || ''));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    profileSource?._id,
    profileSource?.id,
    profileSource?.full_name,
    profileSource?.name,
    profileSource?.specialty,
    profileSource?.bio,
    profileSource?.years_of_experience,
    profileSource?.experience_details,
    profileSource?.phone,
    profileSource?.linkedin_url,
    profileSource?.avatar,
  ]);

  useEffect(() => {
    return () => {
      if (avatarPreview && avatarPreview.startsWith('blob:')) {
        URL.revokeObjectURL(avatarPreview);
      }
    };
  }, [avatarPreview]);

  const set = (k) => (e) => {
    setSaved(false);
    setError('');
    setDirty(true);
    setForm((f) => ({ ...f, [k]: e.target.value }));
  };

  const handleAvatarChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('الصورة الشخصية يجب أن تكون صورة (JPG أو PNG).');
      return;
    }
    if (file.size > MAX_AVATAR_MB * 1024 * 1024) {
      setError(`حجم الصورة كبير، الحد الأقصى ${MAX_AVATAR_MB} ميجابايت.`);
      return;
    }
    setSaved(false);
    setError('');
    setDirty(true);
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  // How complete the public profile is
  const checks = [
    { done: Boolean(avatarPreview), label: 'الصورة الشخصية' },
    { done: Boolean(form.full_name.trim()), label: 'الاسم الكامل' },
    { done: Boolean(form.specialty.trim()), label: 'مجال التخصص' },
    { done: Number(form.years_of_experience) > 0, label: 'سنوات الخبرة' },
    { done: form.bio.trim().length >= 30, label: 'نبذة تعريفية (30 حرفاً على الأقل)' },
    { done: Boolean(form.experience_details.trim()), label: 'تفاصيل الخبرة' },
    { done: Boolean(form.phone.trim()), label: 'رقم الهاتف' },
    { done: Boolean(form.linkedin_url.trim()), label: 'رابط LinkedIn' },
  ];
  const completeness = Math.round((checks.filter((c) => c.done).length / checks.length) * 100);
  const missing = checks.filter((c) => !c.done);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setSaved(false);

    if (!trainerId) {
      setError('تعذر تحديد معرف حساب المدرب، أعد تسجيل الدخول ثم حاول مرة أخرى.');
      return;
    }

    setSaving(true);
    try {
      const token = getAuthToken();
      const payload = new FormData();
      payload.append('full_name', form.full_name.trim());
      payload.append('specialty', form.specialty.trim());
      payload.append('bio', form.bio.trim());
      payload.append('years_of_experience', String(Number(form.years_of_experience) || 0));
      payload.append('experience_details', form.experience_details.trim());
      payload.append('phone', form.phone.trim());
      payload.append('linkedin_url', form.linkedin_url.trim());

      if (avatarFile) {
        payload.append('avatar', avatarFile);
      }

      const res = await fetch(`${API_URL}/auth/trainers/${trainerId}`, {
        method: 'PUT',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: payload,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || 'تعذر حفظ التعديلات، حاول مرة أخرى.');
      }

      const updatedTrainer = data.trainer || data.user || {};
      const currentStored = readStoredUserInfo();
      const nextStored = {
        ...currentStored,
        ...updatedTrainer,
        user: currentStored.user ? { ...currentStored.user, ...updatedTrainer } : updatedTrainer,
      };
      localStorage.setItem('userInfo', JSON.stringify(nextStored));

      if (updatedTrainer.avatar) {
        setAvatarPreview(resolveAssetUrl(updatedTrainer.avatar));
      }
      setAvatarFile(null);

      qc.invalidateQueries({ queryKey: ['myTrainer'] });
      qc.invalidateQueries({ queryKey: ['trainer', trainerId] });
      setSaved(true);
      setDirty(false);
      setTimeout(() => setSaved(false), 4000);
    } catch (err) {
      setError(err.message || 'تعذر حفظ التعديلات، حاول مرة أخرى.');
    } finally {
      setSaving(false);
    }
  };

  if (roleData?.loading) return null;

  const initial = (form.full_name || 'م').trim().charAt(0);

  return (
    <form onSubmit={submit} className="space-y-6 text-right" dir="rtl">
      {/* Profile header */}
      <section className="rounded-3xl border border-border/70 bg-card shadow-sm overflow-hidden">
        <div className="relative h-28 sm:h-32 bg-primary overflow-hidden">
          <div className="absolute -left-10 -top-16 w-56 h-56 rounded-full bg-white/10" />
          <div className="absolute left-40 -bottom-20 w-44 h-44 rounded-full bg-white/5" />
          <div className="absolute right-1/3 -top-10 w-32 h-32 rounded-full bg-white/5" />
        </div>
        <div className="px-5 sm:px-8 pb-6">
          <div className="flex flex-col sm:flex-row sm:items-end gap-4 -mt-12 sm:-mt-14">
            <div className="relative shrink-0 self-start">
              {avatarPreview ? (
                <img
                  src={avatarPreview}
                  alt={form.full_name || 'صورة المدرب'}
                  className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl object-cover border-4 border-white shadow-md bg-white"
                />
              ) : (
                <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl border-4 border-white shadow-md bg-white overflow-hidden">
                  <span className="w-full h-full bg-primary/10 text-primary font-extrabold text-4xl flex items-center justify-center">{initial}</span>
                </div>
              )}
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                title="تغيير الصورة الشخصية"
                className="absolute -bottom-1 -left-1 w-9 h-9 rounded-full bg-primary text-primary-foreground border-4 border-white flex items-center justify-center shadow hover:bg-primary/90 transition"
              >
                <Camera className="w-4 h-4" />
              </button>
              <input ref={avatarInputRef} type="file" accept="image/*" onChange={handleAvatarChange} className="hidden" />
            </div>

            <div className="flex-1 min-w-0 space-y-1.5 sm:pb-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 truncate">
                  {form.full_name || 'اسم المدرب'}
                </h1>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  مدرب
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5" />
                  {form.specialty || 'لم يتم تحديد التخصص'}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5" />
                  {yearsLabel(form.years_of_experience)}
                </span>
                {profileSource?.email && (
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5" />
                    <bdi>{profileSource.email}</bdi>
                  </span>
                )}
              </div>
              {avatarFile && (
                <p className="text-[11px] font-semibold text-amber-700">صورة جديدة مختارة، اضغط «حفظ التعديلات» لتطبيقها.</p>
              )}
            </div>

            {trainerId && !canPreviewPublic && (
              <div
                className="shrink-0 self-start sm:self-end inline-flex items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-[11px] text-slate-500"
                title="يظهر ملفك العام بعد اعتماد برنامجين على الأقل"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>
                  الملف العام يتاح بعد اعتماد برنامجين ({Math.min(visibleProgramsCount, MIN_PROGRAMS_FOR_PUBLIC)}/{MIN_PROGRAMS_FOR_PUBLIC})
                </span>
              </div>
            )}
            {trainerId && canPreviewPublic && (
              <Button asChild variant="outline" className="rounded-xl font-bold shrink-0 self-start sm:self-end">
                <Link to={`/trainers/${trainerId}`}>
                  <ExternalLink className="w-4 h-4" />
                  معاينة الملف العام
                </Link>
              </Button>
            )}
          </div>
        </div>
      </section>

      <div className="grid lg:grid-cols-[1fr_300px] gap-6 items-start">
        <div className="space-y-6">
          <Section icon={User} title="المعلومات الأساسية" subtitle="الاسم والتخصص كما يظهران للطلاب">
            <div className="grid sm:grid-cols-2 gap-4">
              <Field icon={User} label="الاسم الكامل" required>
                <Input required value={form.full_name} onChange={set('full_name')} className="h-11 rounded-xl" />
              </Field>
              <Field icon={Mail} label="البريد الإلكتروني" hint="لا يمكن تغيير البريد الإلكتروني من هنا">
                <Input value={profileSource?.email || ''} disabled dir="ltr" className="h-11 rounded-xl text-right bg-slate-50" />
              </Field>
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <Field icon={Briefcase} label="مجال التخصص" required>
                <Input
                  required
                  value={form.specialty}
                  onChange={set('specialty')}
                  placeholder="مثال: تطوير الويب، الذكاء الاصطناعي"
                  className="h-11 rounded-xl"
                />
              </Field>
              <Field icon={Award} label="سنوات الخبرة" required>
                <Input
                  type="number"
                  min={0}
                  max={60}
                  required
                  value={form.years_of_experience}
                  onChange={set('years_of_experience')}
                  className="h-11 rounded-xl"
                />
              </Field>
            </div>
          </Section>

          <Section icon={FileText} title="النبذة والخبرات" subtitle="عرّف الطلاب بك وبخبراتك">
            <Field
              icon={Sparkles}
              label="نبذة تعريفية عنك"
              required
              hint={`${form.bio.length} / ${BIO_LIMIT} حرف — تظهر في ملفك العام`}
            >
              <Textarea
                rows={4}
                required
                maxLength={BIO_LIMIT}
                value={form.bio}
                onChange={set('bio')}
                placeholder="نبذة مختصرة تظهر للطلاب والزوار..."
                className="rounded-xl"
              />
            </Field>
            <Field icon={Award} label="تفاصيل الخبرة والمشاريع">
              <Textarea
                rows={5}
                value={form.experience_details}
                onChange={set('experience_details')}
                placeholder="اذكر أبرز خبراتك التدريبية أو العملية والمشاريع التي عملت عليها..."
                className="rounded-xl"
              />
            </Field>
          </Section>

          <Section icon={Phone} title="معلومات التواصل" subtitle="طرق التواصل المهني معك">
            <div className="grid sm:grid-cols-2 gap-4">
              <Field icon={Phone} label="رقم الهاتف">
                <Input
                  type="tel"
                  dir="ltr"
                  value={form.phone}
                  onChange={set('phone')}
                  placeholder="+249 9X XXX XXXX"
                  className="h-11 rounded-xl text-right"
                />
              </Field>
              <Field icon={Linkedin} label="رابط LinkedIn">
                <Input
                  type="url"
                  dir="ltr"
                  value={form.linkedin_url}
                  onChange={set('linkedin_url')}
                  placeholder="https://linkedin.com/in/username"
                  className="h-11 rounded-xl text-right"
                />
              </Field>
            </div>
          </Section>
        </div>

        {/* Completeness */}
        <aside className="lg:sticky lg:top-6 space-y-4">
          <div className="rounded-3xl border border-border/70 bg-card shadow-sm p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-slate-900 text-sm">اكتمال الملف</h3>
              <span className={`text-lg font-extrabold ${completeness === 100 ? 'text-emerald-600' : 'text-primary'}`}>
                {completeness}%
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${completeness === 100 ? 'bg-emerald-500' : 'bg-primary'}`}
                style={{ width: `${completeness}%` }}
              />
            </div>
            {missing.length === 0 ? (
              <p className="flex items-center gap-2 text-xs font-bold text-emerald-700">
                <CheckCircle2 className="w-4 h-4" />
                ملفك مكتمل وجاهز للطلاب
              </p>
            ) : (
              <div className="space-y-2">
                <p className="text-[11px] text-muted-foreground">أكمل هذه البيانات ليظهر ملفك بشكل أفضل للطلاب:</p>
                <ul className="space-y-1.5">
                  {missing.map((item) => (
                    <li key={item.label} className="flex items-center gap-2 text-xs text-slate-600">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                      {item.label}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-primary/15 bg-primary/5 p-4 flex items-start gap-3">
            <Sparkles className="w-5 h-5 text-primary shrink-0 mt-0.5" />
            <p className="text-[11px] leading-relaxed text-slate-600">
              الملف المكتمل مع صورة واضحة ونبذة جيدة يزيد ثقة الطلاب ويساعدهم على التسجيل في برامجك.
            </p>
          </div>
        </aside>
      </div>

      {/* Save bar */}
      <div className="sticky bottom-4 z-30">
        <div>
          <div className="rounded-2xl border border-border/70 bg-white/95 backdrop-blur shadow-lg px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0 text-xs">
              {error ? (
                <p className="flex items-center gap-1.5 font-bold text-rose-700">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span className="truncate">{error}</span>
                </p>
              ) : saved ? (
                <p className="flex items-center gap-1.5 font-bold text-emerald-700">
                  <CheckCircle2 className="w-4 h-4" />
                  تم حفظ التعديلات بنجاح.
                </p>
              ) : dirty ? (
                <p className="font-semibold text-amber-700">لديك تعديلات غير محفوظة</p>
              ) : (
                <p className="text-muted-foreground">كل التعديلات محفوظة</p>
              )}
            </div>
            <Button
              type="submit"
              disabled={saving}
              className="rounded-xl px-6 h-10 font-bold bg-primary hover:bg-primary/90 text-primary-foreground shrink-0"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {saving ? 'جارٍ الحفظ…' : 'حفظ التعديلات'}
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}
