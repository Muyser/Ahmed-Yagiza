import { useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  LogIn, Mail, Lock, Loader2, GraduationCap, Presentation, Eye, EyeOff, AlertCircle, CheckCircle2,
} from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import { safeReturnTo } from "@/lib/authReturnTo";

const ROLE_LABELS = {
  student: { label: "طالب", icon: GraduationCap },
  trainer: { label: "مدرب", icon: Presentation },
};

// The backend answers in English; show the student a clear Arabic message
const toArabicError = (msg = "") => {
  const m = String(msg).toLowerCase();
  if (m.includes("invalid email or password")) return "البريد الإلكتروني أو كلمة المرور غير صحيحة.";
  if (m.includes("failed to fetch") || m.includes("networkerror")) return "تعذر الاتصال بالخادم. تحقق من اتصالك بالإنترنت ثم حاول مجدداً.";
  return msg || "البريد الإلكتروني أو كلمة المرور غير صحيحة.";
};

const inputCls =
  "pr-10 h-12 rounded-xl border border-border/70 bg-secondary/40 focus-visible:bg-card focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:border-primary/50 text-sm";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const location = useLocation();
  const [searchParams] = useSearchParams();

  const successMessage = location.state?.message;
  const selectedRole = location.state?.role || searchParams.get("role") || "";
  const activeRole = ROLE_LABELS[selectedRole];

  const returnTo = safeReturnTo();

  const registerHref = (() => {
    const params = new URLSearchParams();
    if (returnTo !== "/") params.set("returnTo", returnTo);
    if (selectedRole) params.set("role", selectedRole);
    const qs = params.toString();
    return qs ? `/register?${qs}` : "/register";
  })();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
      const response = await fetch(`${apiUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          password,
          ...(selectedRole ? { role: selectedRole } : {}),
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.message || "البريد الإلكتروني أو كلمة المرور غير صحيحة");
      }

      // حفظ التوكن وبيانات المستخدم
      localStorage.setItem("token", data.access_token);
      localStorage.setItem("user", JSON.stringify(data.user));

      // التوجيه حسب الدور الفعلي للمستخدم
      const role = data.user?.role;
      let target = "/dashboard";
      if (role === "admin") {
        target = "/admin";
      } else if (role === "trainer") {
        target = "/trainer";
      } else if (role === "student") {
        target = "/student/dashboard";
      }

      window.location.replace(target);
    } catch (err) {
      setError(toArabicError(err.message));
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      icon={LogIn}
      title="مرحباً بعودتك"
      subtitle="سجّل الدخول إلى حسابك لمتابعة برامجك وجلساتك."
      footer={
        <>
          ليس لديك حساب؟{" "}
          <Link to={registerHref} className="text-primary font-bold hover:underline">
            أنشئ حساباً جديداً
          </Link>
        </>
      }
    >
      {activeRole && (
        <div className="mb-5 flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-primary/5 border border-primary/15 text-primary text-xs font-bold">
          <span className="inline-flex items-center gap-1.5">
            <activeRole.icon className="w-4 h-4 shrink-0" />
            الدخول كـ{activeRole.label}
          </span>
          <Link to="/register" className="underline hover:opacity-80">
            تغيير
          </Link>
        </div>
      )}

      {successMessage && (
        <div role="status" className="mb-5 flex items-start gap-2 p-3 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 text-sm font-medium">
          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          {successMessage}
        </div>
      )}

      {error && (
        <div role="alert" className="mb-5 flex items-start gap-2 p-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-sm font-medium">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="space-y-2">
          <Label htmlFor="email" className="text-sm font-bold">
            البريد الإلكتروني
          </Label>
          <div className="relative">
            <Mail className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" aria-hidden="true" />
            <Input
              id="email"
              type="email"
              dir="ltr"
              autoComplete="email"
              autoFocus
              placeholder="name@example.com"
              value={email}
              onChange={(e) => { setEmail(e.target.value); setError(""); }}
              className={`${inputCls} text-right placeholder:text-right`}
              required
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="password" className="text-sm font-bold">
              كلمة المرور
            </Label>
            <Link to="/forgot-password" className="text-xs font-bold text-primary hover:underline">
              نسيت كلمة المرور؟
            </Link>
          </div>
          <div className="relative">
            <Lock className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" aria-hidden="true" />
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => { setPassword(e.target.value); setError(""); }}
              className={`${inputCls} pl-11`}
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
        </div>

        <Button
          type="submit"
          className="w-full h-12 rounded-xl text-sm font-bold shadow-lg shadow-primary/20 gap-2"
          disabled={loading}
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              جارٍ تسجيل الدخول...
            </>
          ) : (
            <>
              <LogIn className="w-4 h-4" />
              تسجيل الدخول
            </>
          )}
        </Button>
      </form>
    </AuthLayout>
  );
}
