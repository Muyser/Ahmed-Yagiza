import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  UserPlus,
  Mail,
  Lock,
  User,
  Loader2,
  GraduationCap,
  Presentation,
  ArrowRight,
  Check,
  Briefcase,
  Award,
  Phone,
  Linkedin,
  Upload,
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

export default function Register() {
  const [step, setStep] = useState("select-role"); // "select-role" | "form"
  const [role, setRole] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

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
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("يرجى اختيار ملف صورة صالح للصورة الشخصية");
      return;
    }
    setError("");
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!role) {
      setError("يرجى اختيار نوع الحساب أولاً: طالب أو مدرب");
      setStep("select-role");
      return;
    }

    if (password !== confirmPassword) {
      setError("كلمتا المرور غير متطابقتين");
      return;
    }

    const parsedExp = Number(yearsOfExperience);

    if (role === "trainer") {
      if (!specialty.trim()) {
        setError("يرجى إدخال مجال التخصص للمدرب");
        return;
      }
      if (!bio.trim()) {
        setError("يرجى كتابة نبذة تعريفية عنك كمدرب");
        return;
      }
      if (
        yearsOfExperience === "" ||
        Number.isNaN(parsedExp) ||
        parsedExp < 0
      ) {
        setError("يرجى إدخال سنوات الخبرة بشكل صحيح");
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
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            full_name: fullName.trim(),
            email: email.trim(),
            password,
            role: "student",
          }),
        });
      }

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "فشل إنشاء الحساب");
      }

      const returnUrl = safeReturnTo();
      const loginPath =
        "/login" + (returnUrl !== "/" ? "?returnTo=" + encodeURIComponent(returnUrl) : "");

      navigate(loginPath, {
        state: { message: "تم إنشاء الحساب بنجاح! يمكنك تسجيل الدخول الآن." },
      });
    } catch (err) {
      setError(err.message || "فشل إنشاء الحساب");
    } finally {
      setLoading(false);
    }
  };

  const loginLink =
    "/login" + (safeReturnTo() !== "/" ? "?returnTo=" + encodeURIComponent(safeReturnTo()) : "");

  const activeRoleObj = ROLES.find((r) => r.value === role);
  const isTrainer = role === "trainer";

  return (
    <AuthLayout
      icon={UserPlus}
      title={step === "select-role" ? "اختر نوع الحساب للبدء" : "إنشاء حساب جديد"}
      subtitle={
        step === "select-role"
          ? "حدد ما إذا كنت ستسجل كطالب أو مدرب للمتابعة"
          : `إنشاء حساب بصفتك: ${activeRoleObj?.label || "طالب"}`
      }
      footer={
        <>
          لديك حساب بالفعل؟{" "}
          <Link to={loginLink} className="text-primary font-medium hover:underline">
            تسجيل الدخول
          </Link>
        </>
      }
    >
      <div className="max-w-[340px] sm:max-w-none mx-auto w-full">
        {error && (
          <div className="mb-4 p-3 rounded-xl bg-destructive/10 text-destructive text-xs sm:text-sm shadow-sm">
            {error}
          </div>
        )}

        {step === "select-role" ? (
          <div className="space-y-3 sm:space-y-3.5">
            {ROLES.map(({ value, label, description, icon: Icon }) => {
              const selected = role === value;
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => handleSelectRole(value)}
                  className={`w-full text-right p-4 sm:p-5 rounded-2xl transition-all cursor-pointer shadow-md hover:shadow-xl hover:-translate-y-0.5 ${
                    selected
                      ? "bg-primary/10 ring-2 ring-primary"
                      : "bg-secondary/60 hover:bg-secondary/85"
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <div className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl bg-primary text-primary-foreground grid place-items-center shrink-0 shadow-sm">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm sm:text-base text-foreground">
                          {label}
                        </span>
                        {selected && <Check className="w-4 h-4 text-primary shrink-0" />}
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed mt-1">
                        {description}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <button
                type="button"
                onClick={() => setStep("select-role")}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                تغيير نوع الحساب
              </button>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-primary/10 text-primary">
                {activeRoleObj?.label}
              </span>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5 sm:space-y-4">
              <div className="space-y-1.5 sm:space-y-2">
                <Label htmlFor="fullname" className="text-xs sm:text-sm">
                  الاسم الكامل
                </Label>
                <div className="relative">
                  <User
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    id="fullname"
                    type="text"
                    autoFocus
                    placeholder="اكتب اسمك الكامل"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="pr-10 h-11 sm:h-12 rounded-xl border-0 bg-secondary/50 focus-visible:ring-2 focus-visible:ring-primary text-xs sm:text-sm shadow-sm"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5 sm:space-y-2">
                <Label htmlFor="email" className="text-xs sm:text-sm">
                  البريد الإلكتروني
                </Label>
                <div className="relative">
                  <Mail
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="name@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="pr-10 h-11 sm:h-12 rounded-xl border-0 bg-secondary/50 focus-visible:ring-2 focus-visible:ring-primary text-xs sm:text-sm shadow-sm"
                    required
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5 sm:space-y-2">
                  <Label htmlFor="password" className="text-xs sm:text-sm">
                    كلمة المرور
                  </Label>
                  <div className="relative">
                    <Lock
                      className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <Input
                      id="password"
                      type="password"
                      autoComplete="new-password"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pr-10 h-11 sm:h-12 rounded-xl border-0 bg-secondary/50 focus-visible:ring-2 focus-visible:ring-primary text-xs sm:text-sm shadow-sm"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1.5 sm:space-y-2">
                  <Label htmlFor="confirm" className="text-xs sm:text-sm">
                    تأكيد كلمة المرور
                  </Label>
                  <div className="relative">
                    <Lock
                      className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <Input
                      id="confirm"
                      type="password"
                      autoComplete="new-password"
                      placeholder="••••••••"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="pr-10 h-11 sm:h-12 rounded-xl border-0 bg-secondary/50 focus-visible:ring-2 focus-visible:ring-primary text-xs sm:text-sm shadow-sm"
                      required
                    />
                  </div>
                </div>
              </div>

              {isTrainer && (
                <div className="space-y-3.5 pt-2 border-t border-border/50">
                  <div className="text-xs font-bold text-primary">
                    بيانات ملف المدرب
                  </div>

                  {/* الصورة الشخصية */}
                  <div className="flex items-center gap-3 p-3 rounded-xl bg-secondary/40">
                    {avatarPreview ? (
                      <img
                        src={avatarPreview}
                        alt="معاينة الصورة الشخصية"
                        className="w-12 h-12 rounded-xl object-cover shrink-0 border border-border/50"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-primary/15 text-primary font-extrabold text-sm flex items-center justify-center shrink-0">
                        {(fullName || "م").charAt(0)}
                      </div>
                    )}
                    <div className="flex-1 min-w-0 space-y-1">
                      <Label htmlFor="avatar" className="text-xs font-medium block">
                        الصورة الشخصية للمدرب
                      </Label>
                      <label
                        htmlFor="avatar"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-card text-xs font-semibold text-foreground hover:bg-accent cursor-pointer transition-colors shadow-sm"
                      >
                        <Upload className="w-3.5 h-3.5 text-primary shrink-0" />
                        <span className="truncate">
                          {avatarFile ? avatarFile.name : "اختر صورة شخصية"}
                        </span>
                      </label>
                      <input
                        id="avatar"
                        type="file"
                        accept="image/*"
                        onChange={handleAvatarChange}
                        className="hidden"
                      />
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3.5">
                    <div className="space-y-1.5">
                      <Label htmlFor="specialty" className="text-xs sm:text-sm">
                        مجال التخصص *
                      </Label>
                      <div className="relative">
                        <Briefcase
                          className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <Input
                          id="specialty"
                          type="text"
                          placeholder="مثال: تطوير الويب، الذكاء الاصطناعي"
                          value={specialty}
                          onChange={(e) => setSpecialty(e.target.value)}
                          className="pr-10 h-11 rounded-xl border-0 bg-secondary/50 focus-visible:ring-2 focus-visible:ring-primary text-xs sm:text-sm shadow-sm"
                          required
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="years_of_experience" className="text-xs sm:text-sm">
                        سنوات الخبرة *
                      </Label>
                      <div className="relative">
                        <Award
                          className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <Input
                          id="years_of_experience"
                          type="number"
                          min={0}
                          placeholder="مثال: 3"
                          value={yearsOfExperience}
                          onChange={(e) => setYearsOfExperience(e.target.value)}
                          className="pr-10 h-11 rounded-xl border-0 bg-secondary/50 focus-visible:ring-2 focus-visible:ring-primary text-xs sm:text-sm shadow-sm"
                          required
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3.5">
                    <div className="space-y-1.5">
                      <Label htmlFor="phone" className="text-xs sm:text-sm">
                        رقم الهاتف
                      </Label>
                      <div className="relative">
                        <Phone
                          className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <Input
                          id="phone"
                          type="tel"
                          placeholder="+250 788 000 000"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          className="pr-10 h-11 rounded-xl border-0 bg-secondary/50 focus-visible:ring-2 focus-visible:ring-primary text-xs sm:text-sm shadow-sm"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="linkedin_url" className="text-xs sm:text-sm">
                        رابط LinkedIn
                      </Label>
                      <div className="relative">
                        <Linkedin
                          className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <Input
                          id="linkedin_url"
                          type="url"
                          placeholder="https://linkedin.com/in/username"
                          value={linkedinUrl}
                          onChange={(e) => setLinkedinUrl(e.target.value)}
                          className="pr-10 h-11 rounded-xl border-0 bg-secondary/50 focus-visible:ring-2 focus-visible:ring-primary text-xs sm:text-sm shadow-sm"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="bio" className="text-xs sm:text-sm">
                      نبذة تعريفية عنك *
                    </Label>
                    <Textarea
                      id="bio"
                      rows={3}
                      placeholder="نبذة مختصرة عن خلفيتك وما تقدمه للمتدربين..."
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      className="rounded-xl border-0 bg-secondary/50 focus-visible:ring-2 focus-visible:ring-primary text-xs sm:text-sm shadow-sm"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="experience_details" className="text-xs sm:text-sm">
                      تفاصيل الخبرة والمشاريع السابقة
                    </Label>
                    <Textarea
                      id="experience_details"
                      rows={3}
                      placeholder="اذكر أبرز خبراتك التدريبية أو العملية والمشاريع التي عملت عليها..."
                      value={experienceDetails}
                      onChange={(e) => setExperienceDetails(e.target.value)}
                      className="rounded-xl border-0 bg-secondary/50 focus-visible:ring-2 focus-visible:ring-primary text-xs sm:text-sm shadow-sm"
                    />
                  </div>
                </div>
              )}

              <Button
                type="submit"
                className="w-full h-11 sm:h-12 rounded-xl text-xs sm:text-sm font-medium shadow-md hover:shadow-xl transition-all"
                disabled={loading}
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 ml-2 animate-spin" />
                    جارٍ إنشاء الحساب...
                  </>
                ) : (
                  `إنشاء حساب ${activeRoleObj?.label || ""}`
                )}
              </Button>
            </form>
          </div>
        )}
      </div>
    </AuthLayout>
  );
}