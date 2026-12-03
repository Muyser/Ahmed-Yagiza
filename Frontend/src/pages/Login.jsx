import { useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LogIn, Mail, Lock, Loader2, GraduationCap, Presentation } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import { safeReturnTo } from "@/lib/authReturnTo";

const ROLE_LABELS = {
  student: { label: "طالب", icon: GraduationCap },
  trainer: { label: "مدرب", icon: Presentation },
};

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email,
          password,
          ...(selectedRole ? { role: selectedRole } : {}),
        }),
      });

      const data = await response.json();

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
      setError(err.message || "البريد الإلكتروني أو كلمة المرور غير صحيحة");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = () => {
    console.log("Google login clicked", selectedRole ? `with role: ${selectedRole}` : "");
  };

  return (
    <AuthLayout
      icon={LogIn}
      title="مرحباً بعودتك"
      subtitle="سجّل الدخول إلى حسابك للمتابعة"
      footer={
        <>
          ليس لديك حساب؟{" "}
          <Link to={registerHref} className="text-primary font-medium hover:underline">
            إنشاء حساب جديد
          </Link>
        </>
      }
    >
      <div className="max-w-[340px] sm:max-w-none mx-auto w-full">
        {activeRole && (
          <div className="mb-4 flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-primary/10 text-primary text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5">
              <activeRole.icon className="w-4 h-4 shrink-0" />
              <span>الحساب المختار: {activeRole.label}</span>
            </span>
            <Link to="/register" className="underline hover:opacity-80">
              تغيير
            </Link>
          </div>
        )}


        {successMessage && (
          <div className="mb-4 p-3 rounded-xl bg-emerald-500/10 text-emerald-600 text-xs sm:text-sm font-medium shadow-sm">
            {successMessage}
          </div>
        )}

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-destructive/10 text-destructive text-xs sm:text-sm shadow-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5 sm:space-y-4">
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
                autoFocus
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="pr-10 h-11 sm:h-12 rounded-xl border-0 bg-secondary/50 focus-visible:ring-2 focus-visible:ring-primary text-xs sm:text-sm shadow-sm"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5 sm:space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="password" className="text-xs sm:text-sm">
                كلمة المرور
              </Label>
              <Link
                to="/forgot-password"
                className="text-[11px] sm:text-xs text-primary hover:underline"
              >
                نسيت كلمة المرور؟
              </Link>
            </div>
            <div className="relative">
              <Lock
                className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pr-10 h-11 sm:h-12 rounded-xl border-0 bg-secondary/50 focus-visible:ring-2 focus-visible:ring-primary text-xs sm:text-sm shadow-sm"
                required
              />
            </div>
          </div>

          <Button
            type="submit"
            className="w-full h-11 sm:h-12 rounded-xl text-xs sm:text-sm font-medium shadow-md hover:shadow-xl transition-all"
            disabled={loading}
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 ml-2 animate-spin" />
                جارٍ تسجيل الدخول...
              </>
            ) : (
              "تسجيل الدخول"
            )}
          </Button>
        </form>
      </div>
    </AuthLayout>
  );
}