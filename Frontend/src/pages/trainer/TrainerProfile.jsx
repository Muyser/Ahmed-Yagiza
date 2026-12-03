import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Upload, ExternalLink, UserCheck } from 'lucide-react';
import useRole from '@/hooks/useRole';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import PageHeader from '@/components/shared/PageHeader';
import Panel from '@/components/shared/Panel';

const RAW_API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const API_URL = RAW_API_URL.replace(/\/+$/, '');
const BACKEND_ORIGIN = API_URL.endsWith('/api') ? API_URL.slice(0, -4) : API_URL;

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

export default function TrainerProfile() {
  const roleData = useRole();
  const qc = useQueryClient();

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
    setForm((f) => ({ ...f, [k]: e.target.value }));
  };

  const handleAvatarChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSaved(false);
    setError('');
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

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

      const data = await res.json();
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
    } catch (err) {
      setError(err.message || 'تعذر حفظ التعديلات، حاول مرة أخرى.');
    } finally {
      setSaving(false);
    }
  };

  if (roleData?.loading) return null;

  return (
    <div className="space-y-8 max-w-2xl dir-rtl text-right">
      <PageHeader
        title="ملفي الشخصي"
        subtitle="بياناتك التعريفية والمهنية كمدرب في المنصة."
      />
      <Panel
        title="بيانات المدرب"
        action={
          trainerId ? (
            <Link
              to={`/trainers/${trainerId}`}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>معاينة الملف العام</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
          ) : null
        }
      >
        <form onSubmit={submit} className="space-y-4">
          {/* الصورة الشخصية */}
          <div className="flex items-center gap-4 p-3 rounded-2xl bg-secondary/35 border border-border/50">
            {avatarPreview ? (
              <img
                src={avatarPreview}
                alt={form.full_name || 'صورة المدرب'}
                className="w-16 h-16 rounded-2xl object-cover border border-border/60 shrink-0"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-primary/15 text-primary font-extrabold text-xl flex items-center justify-center shrink-0">
                {(form.full_name || 'م').charAt(0)}
              </div>
            )}

            <div className="flex-1 space-y-1">
              <label className="text-xs font-semibold text-foreground block">
                الصورة الشخصية للمدرب
              </label>
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-card border border-border/60 hover:border-primary text-xs font-bold cursor-pointer transition-colors">
                <Upload className="w-3.5 h-3.5 text-primary" />
                <span>{avatarFile ? avatarFile.name : 'تغيير الصورة الشخصية'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarChange}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">الاسم الكامل *</label>
              <Input required value={form.full_name} onChange={set('full_name')} />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">البريد الإلكتروني</label>
              <Input value={profileSource?.email || ''} disabled />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">مجال التخصص *</label>
              <Input
                required
                value={form.specialty}
                onChange={set('specialty')}
                placeholder="مثال: تطوير الويب المتكامل، الذكاء الاصطناعي"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">سنوات الخبرة *</label>
              <Input
                type="number"
                min={0}
                required
                value={form.years_of_experience}
                onChange={set('years_of_experience')}
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">رقم الهاتف</label>
              <Input value={form.phone} onChange={set('phone')} />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">رابط LinkedIn</label>
              <Input
                type="url"
                value={form.linkedin_url}
                onChange={set('linkedin_url')}
                placeholder="https://linkedin.com/in/username"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground">نبذة تعريفية عنك *</label>
            <Textarea
              rows={3}
              required
              value={form.bio}
              onChange={set('bio')}
              placeholder="نبذة مختصرة تظهر للطلاب والزوار..."
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground">تفاصيل الخبرة والمشاريع</label>
            <Textarea
              rows={4}
              value={form.experience_details}
              onChange={set('experience_details')}
              placeholder="اذكر أبرز خبراتك التدريبية أو العملية والمشاريع التي عملت عليها..."
            />
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}
          {saved && <p className="text-sm text-emerald-700 font-semibold">تم حفظ التعديلات بنجاح.</p>}

          <Button type="submit" disabled={saving} className="rounded-xl px-6 font-semibold">
            {saving ? 'جارٍ الحفظ…' : 'حفظ التعديلات'}
          </Button>
        </form>
      </Panel>
    </div>
  );
}