import { useState, useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  UserPlus, Mail, Lock, User, Loader2, GraduationCap, Presentation, ArrowRight, ArrowLeft, Check,
  Briefcase, Award, Phone, Linkedin, Camera, Eye, EyeOff, AlertCircle, X,
} from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import { safeReturnTo } from "@/lib/authReturnTo";

const ROLES = [
  {
    value: "student",
    label: "طالب",
    description: "الالتحاق بالبرامج التدريبية والورش ومتابعة تقدمك الدراسي.",
    icon: GraduationCap,
  },
  {
    value: "trainer",
    label: "مدرب",
    description: "إدارة البرامج والورش والجلسات التدريبية وتقديم المحتوى.",
    icon: Presentation,
  },
];

const MIN_PASSWORD = 6;
const MAX_AVATAR_MB = 5;

// The backend answers in English; show a clear Arabic message
const toArabicError = (msg = "") => {
  const m = String(msg).toLowerCase();
  if (m.includes("already exists")) return "يوجد حساب مسجل بهذا البريد الإلكتروني. سجّل الدخول أو استخدم بريداً آخر.";
  if (m.includes("email and password")) return "البريد الإلكتروني وكلمة المرور مطلوبان.";
  if (m.includes("full name")) return "الاسم الكامل مطلوب.";
  if (m.includes("specialty")) return "مجال التخصص مطلوب.";
  if (m.includes("bio")) return "النبذة التعريفية مطلوبة.";
  if (m.includes("years of experience")) return "يرجى إدخال سنوات الخبرة بشكل صحيح.";
  if (m.includes("failed to fetch") || m.includes("networkerror")) return "تعذر الاتصال بالخادم. تحقق من اتصالك ثم حاول مجدداً.";
  return msg || "فشل إنشاء الحساب";
};

const passwordStrength = (pw) => {
  if (!pw) return null;
  let score = 0;
  if (pw.length >= MIN_PASSWORD) score++;
  if (pw.length >= 10) score++;
  if (/[A-Za-z]/.test(pw) && /\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  if (pw.length < MIN_PASSWORD) return { level: 0, label: "قصيرة جداً", cls: "bg-rose-500", text: "text-rose-600" };
  if (score <= 1) return { level: 1, label: "ضعيفة", cls: "bg-amber-500", text: "text-amber-700" };
  if (score === 2) return { level: 2, label: "متوسطة", cls: "bg-sky-500", text: "text-sky-700" };
  return { level: 3, label: "قوية", cls: "bg-emerald-500", text: "text-emerald-700" };
};

const inputCls =
  "pr-10 h-12 rounded-xl border border-border/70 bg-secondary/40 focus-visible:bg-card focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:border-primary/50 text-sm";
const areaCls =
  "rounded-xl border border-border/70 bg-secondary/40 focus-visible:bg-card focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:border-primary/50 text-sm leading-relaxed";

function FieldIcon({ icon: Icon }) {
  return <Icon className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" aria-hidden="true" />;
}

function Steps({ step }) {
  const items = ["نوع الحساب", "بياناتك"];
  const current = step === "select-role" ? 0 : 1;
  return (
    <ol className="flex items-center gap-2 mb-6" aria-label="خطوات إنشاء الحساب">
      {items.map((label, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={label} className="flex items-center gap-2 flex-1">
            <span
              className={`w-7 h-7 rounded-full text-xs font-extrabold flex items-center justify-center shrink-0 ${
                done ? "bg-emerald-500 text-white" : active ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"
              }`}
            >
              {done ? <Check className="w-4 h-4" /> : i + 1}
            </span>
            <span className={`text-xs font-bold ${active ? "text-foreground" : "text-muted-foreground"}`}>{label}</span>
            {i < items.length - 1 && <span className={`flex-1 h-0.5 rounded-full ${done ? "bg-emerald-500" : "bg-border"}`} />}
          </li>
        );
      })}
    </ol>
  );
}

export default function Register() {
  const [searchParams] = useSearchParams();
  const roleFromLink = ROLES.some((r) => r.value === searchParams.get("role")) ? searchParams.get("role") : "";

  // A link with ?role=student|trainer skips straight to the form
  const [step, setStep] = useState(roleFromLink ? "form" : "select-role");
  const [role, setRole] = useState(roleFromLink);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [confirmTouched, setConfirmTouched] = useState(false);

  // حقول إضافية خاصة بالمدرب
  const [specialty, setSpecialty] = useState("");
  const [yearsOfExperience, setYearsOfExperience] = useState("");
  const [phone, setPhone] = useState("");
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [bio, setBio] = useState("");
  const [experienceDetails, setExperienceDetails] = useState("");
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState("");

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    return () => {
      if (avatarPreview && avatarPreview.startsWith("blob:")) {
        URL.revokeObjectURL(avatarPreview);
      }
    };
  }, [avatarPreview]);

  const handleSelectRole = (selectedRole) => {
    setRole(selectedRole);
    setError("");
    setStep("form");
  };

  const handleAvatarChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("يرجى اختيار ملف صورة صالح للصورة الشخصية");
      return;
    }
    if (file.size > MAX_AVATAR_MB * 1024 * 1024) {
      setError(`حجم الصورة يجب ألا يتجاوز ${MAX_AVATAR_MB} MB`);
      return;
    }
    setError("");
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const removeAvatar = () => {
    setAvatarFile(null);
    setAvatarPreview("");
  };

  const strength = passwordStrength(password);
  const mismatch = confirmTouched && confirmPassword && password !== confirmPassword;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!role) {
      setError("يرجى اختيار نوع الحساب أولاً: طالب أو مدرب");
      setStep("select-role");
      return;
    }

    if (password.length < MIN_PASSWORD) {
      setError(`كلمة المرور يجب أن تكون ${MIN_PASSWORD} أحرف على الأقل`);
      return;
    }

    if (password !== confirmPassword) {
      setConfirmTouched(true);
      setError("كلمتا المرور غير متطابقتين");
      return;
    }

    const parsedExp = Number(yearsOfExperience);

    if (role === "trainer") {
      if (!specialty.trim()) {
        setError("يرجى إدخال مجال التخصص للمدرب");
        return;
      }
      if (yearsOfExperience === "" || Number.isNaN(parsedExp) || parsedExp < 0) {
        setError("يرجى إدخال سنوات الخبرة بشكل صحيح");
        return;
      }
      if (!bio.trim()) {
        setError("يرجى كتابة نبذة تعريفية عنك كمدرب");
        return;
      }
    }

    setLoading(true);
    try {
      const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
      let response;

      if (role === "trainer") {
        const formData = new FormData();
        formData.append("full_name", fullName.trim());
        formData.append("email", email.trim());
        formData.append("password", password);
        formData.append("role", "trainer");
        formData.append("specialty", specialty.trim());
        formData.append("bio", bio.trim());
        formData.append("years_of_experience", String(parsedExp));
        formData.append("experience_details", experienceDetails.trim());
        formData.append("phone", phone.trim());
        formData.append("linkedin_url", linkedinUrl.trim());
        if (avatarFile) {
          formData.append("avatar", avatarFile);
        }

        response = await fetch(`${apiUrl}/auth/register`, {
          method: "POST",
          body: formData,
        });
      } else {
        response = await fetch(`${apiUrl}/auth/register`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            full_name: fullName.trim(),
            email: email.trim(),
            password,
            role: "student",
          }),
        });
      }

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.message || "فشل إنشاء الحساب");
      }

      const returnUrl = safeReturnTo();
      const loginPath = "/login" + (returnUrl !== "/" ? "?returnTo=" + encodeURIComponent(returnUrl) : "");

      navigate(loginPath, {
        state: { message: "تم إنشاء الحساب بنجاح! يمكنك تسجيل الدخول الآن." },
      });
    } catch (err) {
      setError(toArabicError(err.message));
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setLoading(false);
    }
  };

  const loginLink = "/login" + (safeReturnTo() !== "/" ? "?returnTo=" + encodeURIComponent(safeReturnTo()) : "");

  const activeRoleObj = ROLES.find((r) => r.value === role);
  const isTrainer = role === "trainer";

  return (
    <AuthLayout
      icon={UserPlus}
      title={step === "select-role" ? "أنشئ حسابك" : `حساب ${activeRoleObj?.label || ""} جديد`}
      subtitle={
        step === "select-role"
          ? "اختر نوع الحساب المناسب لك للمتابعة."
          : isTrainer
          ? "أكمل بياناتك وملفك المهني ليظهر للطلاب."
          : "أدخل بياناتك لإنشاء الحساب، ولن يستغرق ذلك دقيقة."
      }
      footer={
        <>
          لديك حساب بالفعل؟{" "}
          <Link to={loginLink} className="text-primary font-bold hover:underline">
            سجّل الدخول
          </Link>
        </>
      }
    >
      <Steps step={step} />

      {error && (
        <div role="alert" className="mb-5 flex items-start gap-2 p-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-sm font-medium">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          {error}
        </div>
      )}

      {step === "select-role" ? (
        <div className="space-y-3" role="radiogroup" aria-label="نوع الحساب">
          {ROLES.map(({ value, label, description, icon: Icon }) => {
            const selected = role === value;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => handleSelectRole(value)}
                className={`group w-full text-right p-4 sm:p-5 rounded-2xl border-2 transition-all ${
                  selected ? "border-primary bg-primary/5" : "border-border/70 hover:border-primary/40 hover:bg-secondary/40"
                }`}
              >
                <div className="flex items-center gap-4">
                  <span
                    className={`h-12 w-12 rounded-xl grid place-items-center shrink-0 transition-colors ${
                      selected ? "bg-primary text-primary-foreground" : "bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground"
                    }`}
                  >
                    <Icon className="w-6 h-6" />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block font-extrabold text-base text-foreground">{label}</span>
                    <span className="block text-xs text-muted-foreground leading-relaxed mt-1">{description}</span>
                  </span>
                  <ArrowLeft className="w-5 h-5 text-muted-foreground group-hover:text-primary group-hover:-translate-x-1 transition shrink-0" />
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div>
          <div className="flex items-center justify-between gap-2 mb-5 rounded-xl bg-secondary/50 px-3.5 py-2.5">
            <span className="inline-flex items-center gap-2 text-sm font-bold text-foreground">
              {activeRoleObj && <activeRoleObj.icon className="w-4 h-4 text-primary" />}
              حساب {activeRoleObj?.label}
            </span>
            <button
              type="button"
              onClick={() => setStep("select-role")}
              className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              تغيير
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Account details */}
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="fullname" className="text-sm font-bold">الاسم الكامل</Label>
                <div className="relative">
                  <FieldIcon icon={User} />
                  <Input
                    id="fullname"
                    type="text"
                    autoComplete="name"
                    autoFocus
                    placeholder="اكتب اسمك الكامل"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className={inputCls}
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="email" className="text-sm font-bold">البريد الإلكتروني</Label>
                <div className="relative">
                  <FieldIcon icon={Mail} />
                  <Input
                    id="email"
                    type="email"
                    dir="ltr"
                    autoComplete="email"
                    placeholder="name@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={`${inputCls} text-right placeholder:text-right`}
                    required
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="password" className="text-sm font-bold">كلمة المرور</Label>
                  <div className="relative">
                    <FieldIcon icon={Lock} />
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className={`${inputCls} pl-11`}
                      minLength={MIN_PASSWORD}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-secondary"
                      aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {strength ? (
                    <div className="space-y-1">
                      <div className="flex gap-1">
                        {[1, 2, 3].map((i) => (
                          <span key={i} className={`h-1 flex-1 rounded-full ${strength.level >= i ? strength.cls : "bg-border"}`} />
                        ))}
                      </div>
                      <p className={`text-[11px] font-bold ${strength.text}`}>قوة كلمة المرور: {strength.label}</p>
                    </div>
                  ) : (
                    <p className="text-[11px] text-muted-foreground">{MIN_PASSWORD} أحرف على الأقل</p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="confirm" className="text-sm font-bold">تأكيد كلمة المرور</Label>
                  <div className="relative">
                    <FieldIcon icon={Lock} />
                    <Input
                      id="confirm"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder="••••••••"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      onBlur={() => setConfirmTouched(true)}
                      className={`${inputCls} ${mismatch ? "border-rose-300 focus-visible:ring-rose-200" : ""}`}
                      aria-invalid={mismatch || undefined}
                      required
                    />
                    {confirmPassword && password === confirmPassword && (
                      <Check className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-600" aria-hidden="true" />
                    )}
                  </div>
                  {mismatch && <p className="text-[11px] font-bold text-rose-600">كلمتا المرور غير متطابقتين</p>}
                </div>
              </div>
            </div>

            {isTrainer && (
              <div className="space-y-4 pt-5 border-t border-border/60">
                <div>
                  <h2 className="text-sm font-extrabold text-foreground">الملف المهني</h2>
                  <p className="text-xs text-muted-foreground mt-0.5">يظهر للطلاب في صفحتك العامة.</p>
                </div>

                {/* Photo */}
                <div className="flex items-center gap-4">
                  <label htmlFor="avatar" className="relative cursor-pointer group shrink-0">
                    {avatarPreview ? (
                      <img src={avatarPreview} alt="معاينة الصورة الشخصية" className="w-20 h-20 rounded-full object-cover border-2 border-border" />
                    ) : (
                      <span className="w-20 h-20 rounded-full bg-primary/10 text-primary font-extrabold text-2xl flex items-center justify-center border-2 border-dashed border-primary/30">
                        {(fullName.trim() || "م").charAt(0)}
                      </span>
                    )}
                    <span className="absolute -bottom-0.5 -left-0.5 w-8 h-8 rounded-full bg-primary text-primary-foreground border-2 border-card flex items-center justify-center group-hover:scale-110 transition">
                      <Camera className="w-4 h-4" />
                    </span>
                  </label>
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-bold text-foreground">الصورة الشخصية</p>
                    <p className="text-xs text-muted-foreground">صورة واضحة للوجه تزيد ثقة الطلاب. حتى {MAX_AVATAR_MB} MB.</p>
                    {avatarFile && (
                      <button type="button" onClick={removeAvatar} className="inline-flex items-center gap-1 text-xs font-bold text-rose-600 hover:underline">
                        <X className="w-3 h-3" /> إزالة الصورة
                      </button>
                    )}
                  </div>
                  <input id="avatar" type="file" accept="image/*" onChange={handleAvatarChange} className="hidden" />
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="specialty" className="text-sm font-bold">
                      مجال التخصص <span className="text-rose-500">*</span>
                    </Label>
                    <div className="relative">
                      <FieldIcon icon={Briefcase} />
                      <Input
                        id="specialty"
                        type="text"
                        placeholder="مثال: القيادة، تطوير الويب"
                        value={specialty}
                        onChange={(e) => setSpecialty(e.target.value)}
                        className={inputCls}
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="years_of_experience" className="text-sm font-bold">
                      سنوات الخبرة <span className="text-rose-500">*</span>
                    </Label>
                    <div className="relative">
                      <FieldIcon icon={Award} />
                      <Input
                        id="years_of_experience"
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={60}
                        placeholder="مثال: 3"
                        value={yearsOfExperience}
                        onChange={(e) => setYearsOfExperience(e.target.value)}
                        className={inputCls}
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="phone" className="text-sm font-bold">
                      رقم الهاتف <span className="text-muted-foreground font-normal text-xs">(اختياري)</span>
                    </Label>
                    <div className="relative">
                      <FieldIcon icon={Phone} />
                      <Input
                        id="phone"
                        type="tel"
                        dir="ltr"
                        autoComplete="tel"
                        placeholder="+250 788 000 000"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className={`${inputCls} text-right placeholder:text-right`}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="linkedin_url" className="text-sm font-bold">
                      رابط LinkedIn <span className="text-muted-foreground font-normal text-xs">(اختياري)</span>
                    </Label>
                    <div className="relative">
                      <FieldIcon icon={Linkedin} />
                      <Input
                        id="linkedin_url"
                        type="url"
                        dir="ltr"
                        placeholder="https://linkedin.com/in/username"
                        value={linkedinUrl}
                        onChange={(e) => setLinkedinUrl(e.target.value)}
                        className={`${inputCls} text-right placeholder:text-right`}
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="bio" className="text-sm font-bold">
                      نبذة تعريفية <span className="text-rose-500">*</span>
                    </Label>
                    <span className="text-[11px] text-muted-foreground">{bio.length}/500</span>
                  </div>
                  <Textarea
                    id="bio"
                    rows={3}
                    maxLength={500}
                    placeholder="نبذة مختصرة عن خلفيتك وما تقدمه للمتدربين..."
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    className={areaCls}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="experience_details" className="text-sm font-bold">
                    الخبرات والمشاريع السابقة <span className="text-muted-foreground font-normal text-xs">(اختياري)</span>
                  </Label>
                  <Textarea
                    id="experience_details"
                    rows={3}
                    placeholder="اذكر أبرز خبراتك التدريبية أو العملية والمشاريع التي عملت عليها..."
                    value={experienceDetails}
                    onChange={(e) => setExperienceDetails(e.target.value)}
                    className={areaCls}
                  />
                </div>
              </div>
            )}

            <Button
              type="submit"
              className="w-full h-12 rounded-xl text-sm font-bold shadow-lg shadow-primary/20 gap-2"
              disabled={loading}
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  جارٍ إنشاء الحساب...
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  إنشاء حساب {activeRoleObj?.label || ""}
                </>
              )}
            </Button>
          </form>
        </div>
      )}
    </AuthLayout>
  );
}
