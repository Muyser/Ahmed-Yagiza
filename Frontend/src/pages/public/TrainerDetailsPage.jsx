import { useState, useEffect, useMemo } from "react";
import { useParams, useLocation, Link } from "react-router-dom";
import {
  ArrowRight,
  Heart,
  UserCheck,
  BookOpen,
  Presentation,
  Layers,
  Clock,
  MapPin,
  ShieldCheck,
  Award,
  Briefcase,
  ExternalLink,
  Mail,
  Phone,
  User,
} from "lucide-react";
import Skeleton from "@/components/shared/Skeleton";
import EmptyState from "@/components/shared/EmptyState";
import ProgramCard from "@/components/landing/ProgramCard";
import { cn } from "@/lib/utils";

const RAW_API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
const apiUrl = RAW_API_URL.replace(/\/+$/, "");
const BACKEND_ORIGIN = apiUrl.endsWith("/api") ? apiUrl.slice(0, -4) : apiUrl;

const DEFAULT_BIO =
  "مدرب متخصص يقدم دورات تدريبية تطبيقية ومحتوى عملي متدرج للطلاب والمتعلمين.";

const resolveAssetUrl = (url = "", size = 512) => {
  if (!url || typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("data:") || trimmed.startsWith("blob:")) {
    return trimmed;
  }

  let resolved = trimmed;
  if (!/^https?:\/\//i.test(resolved)) {
    const cleanPath = resolved.startsWith("/") ? resolved : `/${resolved}`;
    resolved = `${BACKEND_ORIGIN}${cleanPath}`;
  }

  if (resolved.includes("res.cloudinary.com") && resolved.includes("/image/upload/")) {
    const hasTransform =
      /\/image\/upload\/[^/]+,/.test(resolved) ||
      /\/image\/upload\/(c_|w_|h_|q_|f_|g_)/.test(resolved);
    if (!hasTransform) {
      return resolved.replace(
        "/image/upload/",
        `/image/upload/w_${size},h_${size},c_fill,g_face,q_100,f_auto/`
      );
    }
  }

  return resolved;
};

const isWorkshopProgram = (program) => {
  const rawType = String(program?.type || program?.program_type || "")
    .trim()
    .toLowerCase();
  return (
    rawType === "ورشة_عمل" ||
    rawType === "ورشة عمل" ||
    rawType === "workshop" ||
    rawType === "workshops"
  );
};

const extractTrainerMeta = (program, fallbackIndex = 0) => {
  const candidateObj =
    (program?.trainer && typeof program.trainer === "object" ? program.trainer : null) ||
    (program?.instructor && typeof program.instructor === "object" ? program.instructor : null) ||
    (program?.coach && typeof program.coach === "object" ? program.coach : null) ||
    (program?.created_by && typeof program.created_by === "object" ? program.created_by : null);

  const rawId =
    candidateObj?._id ||
    candidateObj?.id ||
    (typeof program?.trainer === "string" && /^[a-f\d]{24}$/i.test(program.trainer.trim())
      ? program.trainer.trim()
      : "") ||
    (typeof program?.instructor === "string" && /^[a-f\d]{24}$/i.test(program.instructor.trim())
      ? program.instructor.trim()
      : "") ||
    program?.trainer_id ||
    program?.instructor_id ||
    "";

  const rawName =
    candidateObj?.full_name ||
    candidateObj?.name ||
    (typeof program?.trainer === "string" && !/^[a-f\d]{24}$/i.test(program.trainer.trim())
      ? program.trainer
      : "") ||
    (typeof program?.instructor === "string" && !/^[a-f\d]{24}$/i.test(program.instructor.trim())
      ? program.instructor
      : "") ||
    program?.trainer_name ||
    program?.instructor_name ||
    program?.coach_name ||
    "";

  const cleanId = String(rawId || "").trim();
  const cleanName = String(rawName || "").trim();
  const key = cleanId || (cleanName ? cleanName.toLowerCase() : "");

  const bio =
    candidateObj?.bio ||
    candidateObj?.about ||
    candidateObj?.description ||
    program?.trainer_bio ||
    program?.instructor_bio ||
    program?.about_trainer ||
    DEFAULT_BIO;

  const specialty =
    candidateObj?.specialty ||
    candidateObj?.title ||
    program?.specialty ||
    program?.trainer_role ||
    program?.instructor_title ||
    "مدرب معتمد";

  const yearsOfExperience =
    candidateObj?.years_of_experience ??
    program?.years_of_experience ??
    program?.trainer_experience_years ??
    0;

  const experienceDetails =
    candidateObj?.experience_details ||
    program?.experience_details ||
    program?.trainer_experience_details ||
    "";

  const linkedinUrl =
    candidateObj?.linkedin_url ||
    program?.linkedin_url ||
    program?.trainer_linkedin_url ||
    "";

  const email =
    candidateObj?.email ||
    program?.trainer_email ||
    program?.instructor_email ||
    "";

  const phone =
    candidateObj?.phone ||
    program?.trainer_phone ||
    program?.instructor_phone ||
    "";

  const role = candidateObj?.role || program?.trainer_role || "trainer";

  const avatar = resolveAssetUrl(
    candidateObj?.avatar ||
      candidateObj?.image_url ||
      candidateObj?.photo ||
      program?.trainer_avatar ||
      program?.instructor_avatar ||
      ""
  );

  return {
    key,
    trainerId: cleanId,
    name: cleanName || `مدرب #${fallbackIndex + 1}`,
    email: String(email || "").trim(),
    phone: String(phone || "").trim(),
    role: String(role || "trainer").trim(),
    bio,
    specialty,
    years_of_experience: Number(yearsOfExperience) || 0,
    experience_details: String(experienceDetails || "").trim(),
    linkedin_url: String(linkedinUrl || "").trim(),
    avatar,
  };
};

function StatusBadge({ status }) {
  if (status === "معتمد") {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-700 shadow-sm">
        <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
        معتمد
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-gray-50 text-gray-700 shadow-sm">
      {status}
    </span>
  );
}

export default function TrainerDetailsPage() {
  const { trainerId } = useParams();
  const location = useLocation();
  const decodedKey = decodeURIComponent(trainerId || "").trim();

  const [programs, setPrograms] = useState(() =>
    Array.isArray(location.state?.allPrograms) ? location.state.allPrograms : []
  );
  const [remoteTrainer, setRemoteTrainer] = useState(null);
  const [isLoading, setIsLoading] = useState(() => !location.state?.trainer);
  const [activeTab, setActiveTab] = useState("about"); // 'about' | 'courses' | 'workshops' | 'more'
  const [likedTrainerIds, setLikedTrainerIds] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("likedTrainerSubsystems") || "[]");
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    let isMounted = true;

    const loadPrograms = async () => {
      try {
        const res = await fetch(`${apiUrl}/programs/public`);
        if (!res.ok) throw new Error("فشل جلب البرامج");
        const data = await res.json();
        const items = Array.isArray(data) ? data : data.items || data.data || [];
        if (isMounted) {
          setPrograms(items);
        }
      } catch (err) {
        console.error("Error loading trainer programs:", err);
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    loadPrograms();
    return () => {
      isMounted = false;
    };
  }, []);

  const candidateId = useMemo(() => {
    const stateId = String(
      location.state?.trainer?.trainerId || location.state?.trainer?._id || ""
    ).trim();
    if (/^[a-f\d]{24}$/i.test(stateId)) return stateId;
    if (/^[a-f\d]{24}$/i.test(decodedKey)) return decodedKey;
    return "";
  }, [location.state, decodedKey]);

  useEffect(() => {
    if (!candidateId) return;
    let active = true;

    fetch(`${apiUrl}/auth/trainers/${encodeURIComponent(candidateId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setRemoteTrainer(data.trainer || data.user || data);
      })
      .catch(() => {
        // Keep fallback data if request fails
      });

    return () => {
      active = false;
    };
  }, [candidateId]);

  const trainerData = useMemo(() => {
    const approved = programs.filter(
      (p) => p.is_active !== false && p.status === "معتمد"
    );

    const stateTrainer = location.state?.trainer || null;
    const normalizedParam = decodedKey.toLowerCase();
    const normalizedStateKey = String(stateTrainer?.key || "").toLowerCase();
    const normalizedStateName = String(stateTrainer?.name || "").trim().toLowerCase();

    let meta = stateTrainer
      ? {
          key: String(stateTrainer.key || decodedKey),
          trainerId: String(stateTrainer.trainerId || stateTrainer._id || ""),
          name: stateTrainer.name || stateTrainer.full_name || "",
          email: String(stateTrainer.email || "").trim(),
          phone: String(stateTrainer.phone || "").trim(),
          role: String(stateTrainer.role || "trainer").trim(),
          bio: stateTrainer.bio || DEFAULT_BIO,
          specialty: stateTrainer.specialty || stateTrainer.role || "مدرب معتمد",
          years_of_experience: Number(stateTrainer.years_of_experience) || 0,
          experience_details: String(stateTrainer.experience_details || "").trim(),
          linkedin_url: String(stateTrainer.linkedin_url || "").trim(),
          avatar: resolveAssetUrl(stateTrainer.avatar || ""),
        }
      : null;

    const courses = [];
    const workshops = [];
    const allPrograms = [];

    approved.forEach((prog, idx) => {
      const extracted = extractTrainerMeta(prog, idx);
      const matchesKey =
        (extracted.key && extracted.key.toLowerCase() === normalizedParam) ||
        (extracted.trainerId && extracted.trainerId.toLowerCase() === normalizedParam) ||
        (extracted.name && extracted.name.toLowerCase() === normalizedParam) ||
        (normalizedStateKey && extracted.key.toLowerCase() === normalizedStateKey) ||
        (normalizedStateName && extracted.name.toLowerCase() === normalizedStateName);

      if (matchesKey) {
        if (!meta) {
          meta = { ...extracted };
        } else {
          if (!meta.trainerId && extracted.trainerId) meta.trainerId = extracted.trainerId;
          if (!meta.avatar && extracted.avatar) meta.avatar = extracted.avatar;
          if (!meta.email && extracted.email) meta.email = extracted.email;
          if (!meta.phone && extracted.phone) meta.phone = extracted.phone;
          if (extracted.bio && extracted.bio.length > (meta.bio || "").length) {
            meta.bio = extracted.bio;
          }
          if (
            extracted.experience_details &&
            extracted.experience_details.length > (meta.experience_details || "").length
          ) {
            meta.experience_details = extracted.experience_details;
          }
          if (!meta.linkedin_url && extracted.linkedin_url) {
            meta.linkedin_url = extracted.linkedin_url;
          }
          if (extracted.years_of_experience > (meta.years_of_experience || 0)) {
            meta.years_of_experience = extracted.years_of_experience;
          }
        }

        allPrograms.push(prog);
        if (isWorkshopProgram(prog)) {
          workshops.push(prog);
        } else {
          courses.push(prog);
        }
      }
    });

    if (!meta && remoteTrainer) {
      meta = {
        key: String(remoteTrainer._id || decodedKey),
        trainerId: String(remoteTrainer._id || ""),
        name: remoteTrainer.full_name || remoteTrainer.name || "مدرب معتمد",
        email: String(remoteTrainer.email || "").trim(),
        phone: String(remoteTrainer.phone || "").trim(),
        role: String(remoteTrainer.role || "trainer").trim(),
        bio: remoteTrainer.bio || DEFAULT_BIO,
        specialty: remoteTrainer.specialty || "مدرب معتمد",
        years_of_experience: Number(remoteTrainer.years_of_experience) || 0,
        experience_details: String(remoteTrainer.experience_details || "").trim(),
        linkedin_url: String(remoteTrainer.linkedin_url || "").trim(),
        avatar: resolveAssetUrl(remoteTrainer.avatar || ""),
      };
    }

    if (!meta) return null;

    const mergedName = (remoteTrainer?.full_name || "").trim() || meta.name;
    const mergedEmail = (remoteTrainer?.email || "").trim() || meta.email;
    const mergedPhone = (remoteTrainer?.phone || "").trim() || meta.phone;
    const mergedRole = (remoteTrainer?.role || "").trim() || meta.role;
    const mergedSpecialty = (remoteTrainer?.specialty || "").trim() || meta.specialty;
    const mergedBio = (remoteTrainer?.bio || "").trim() || meta.bio;
    const mergedExperienceDetails =
      (remoteTrainer?.experience_details || "").trim() || meta.experience_details;
    const mergedLinkedin = (remoteTrainer?.linkedin_url || "").trim() || meta.linkedin_url;
    const mergedAvatar = resolveAssetUrl(remoteTrainer?.avatar || "") || meta.avatar;
    const mergedYears =
      remoteTrainer?.years_of_experience !== undefined && remoteTrainer?.years_of_experience !== null
        ? Number(remoteTrainer.years_of_experience) || 0
        : meta.years_of_experience;

    return {
      ...meta,
      name: mergedName,
      email: mergedEmail,
      phone: mergedPhone,
      role: mergedRole,
      specialty: mergedSpecialty,
      bio: mergedBio,
      years_of_experience: mergedYears,
      experience_details: mergedExperienceDetails,
      linkedin_url: mergedLinkedin,
      avatar: mergedAvatar,
      courses,
      workshops,
      allPrograms,
    };
  }, [programs, decodedKey, location.state, remoteTrainer]);

  const toggleLike = () => {
    if (!trainerData?.key) return;
    setLikedTrainerIds((prev) => {
      const exists = prev.includes(trainerData.key);
      const next = exists
        ? prev.filter((id) => id !== trainerData.key)
        : [...prev, trainerData.key];
      try {
        localStorage.setItem("likedTrainerSubsystems", JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const isLiked = trainerData ? likedTrainerIds.includes(trainerData.key) : false;

  return (
    <div className="min-h-screen py-14 sm:py-20 px-4 sm:px-6 dir-rtl text-right">
      <div className="max-w-6xl mx-auto space-y-8">
        <div>
          <Link
            to="/other-programs"
            className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowRight className="h-4 w-4" /> العودة إلى البرامج والمدربين
          </Link>
        </div>

        {isLoading && !trainerData ? (
          <div className="space-y-4">
            <Skeleton className="h-32 w-full rounded-3xl" />
            <Skeleton className="h-64 w-full rounded-3xl" />
          </div>
        ) : !trainerData ? (
          <EmptyState message="لم يتم العثور على بيانات هذا المدرب." />
        ) : (
          <div className="rounded-3xl bg-card border border-border/60 p-5 sm:p-8 shadow-md space-y-6">
            {/* رأس صفحة المدرب بصورة كبيرة وواضحة */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 border-b border-border/60 pb-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
              {trainerData.avatar ? (
                <img
                  src={resolveAssetUrl(trainerData.avatar, 512)}
                  alt={trainerData.name}
                  className="w-28 h-28 sm:w-36 sm:h-36 rounded-3xl object-cover object-top shrink-0 border-2 border-primary/20 shadow-md bg-secondary/40 [image-rendering:-webkit-optimize-contrast]"
                />
              ) : (
                <div className="w-28 h-28 sm:w-36 sm:h-36 rounded-3xl bg-primary text-primary-foreground font-extrabold text-4xl sm:text-5xl flex items-center justify-center shrink-0 shadow-md">
                  {trainerData.name.charAt(0)}
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-foreground">
                    {trainerData.name}
                  </h1>
                  {isLiked && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-500/15 text-rose-600">
                      مفضل لديك
                    </span>
                  )}
                </div>
                <p className="text-xs sm:text-sm font-semibold text-primary">
                  {trainerData.specialty}
                </p>
                {trainerData.linkedin_url && (
                  <a
                    href={trainerData.linkedin_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-primary transition-colors pt-0.5"
                  >
                    <span>حساب LinkedIn</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={toggleLike}
              className={cn(
                "h-10 px-4 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-all cursor-pointer self-start md:self-center shrink-0",
                isLiked
                  ? "bg-rose-500/15 text-rose-600"
                  : "bg-secondary hover:bg-secondary/80 text-foreground"
              )}
            >
              <Heart
                className={cn("h-4 w-4", isLiked && "fill-rose-500 text-rose-500")}
              />
              <span>{isLiked ? "تم الإعجاب" : "أعجبني"}</span>
            </button>
          </div>

            {/* تبويبات تفاصيل المدرب */}
            <div className="flex items-center gap-2 flex-wrap">
              {[
                { id: "about", label: "من هو المدرب", icon: UserCheck },
                {
                  id: "courses",
                  label: `الدورات التدريبية (${trainerData.courses.length})`,
                  icon: BookOpen,
                },
                {
                  id: "workshops",
                  label: `ورش العمل (${trainerData.workshops.length})`,
                  icon: Presentation,
                },
                { id: "more", label: "تفاصيل إضافية", icon: Layers },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={cn(
                      "h-10 px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer",
                      active
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "bg-secondary/60 text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* محتوى التبويب المحدد */}
            {activeTab === "about" && (
              <div className="space-y-4">
                <div className="rounded-2xl bg-secondary/35 p-5 space-y-2">
                  <h2 className="font-bold text-sm sm:text-base text-foreground">
                    نبذة عن المدرب
                  </h2>
                  <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed whitespace-pre-line">
                    {trainerData.bio}
                  </p>
                </div>

                {/* بطاقة البيانات الكاملة للمدرب */}
                <div className="rounded-2xl bg-secondary/25 border border-border/50 p-5 space-y-3">
                  <h3 className="font-bold text-sm text-foreground">
                    البيانات الكاملة للمدرب
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <User className="w-4 h-4 text-primary shrink-0" />
                      <span className="font-semibold text-foreground">الاسم الكامل:</span>
                      <span>{trainerData.name || "—"}</span>
                    </div>

                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Mail className="w-4 h-4 text-primary shrink-0" />
                      <span className="font-semibold text-foreground">البريد الإلكتروني:</span>
                      <span dir="ltr">{trainerData.email || "غير متوفر"}</span>
                    </div>

                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Phone className="w-4 h-4 text-primary shrink-0" />
                      <span className="font-semibold text-foreground">رقم الهاتف:</span>
                      <span dir="ltr">{trainerData.phone || "غير متوفر"}</span>
                    </div>

                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Briefcase className="w-4 h-4 text-primary shrink-0" />
                      <span className="font-semibold text-foreground">مجال التخصص:</span>
                      <span>{trainerData.specialty || "—"}</span>
                    </div>

                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Award className="w-4 h-4 text-amber-600 shrink-0" />
                      <span className="font-semibold text-foreground">سنوات الخبرة:</span>
                      <span>{trainerData.years_of_experience} سنوات</span>
                    </div>

                    <div className="flex items-center gap-2 text-muted-foreground sm:col-span-2">
                      <ExternalLink className="w-4 h-4 text-primary shrink-0" />
                      <span className="font-semibold text-foreground">رابط LinkedIn:</span>
                      {trainerData.linkedin_url ? (
                        <a
                          href={trainerData.linkedin_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-primary hover:underline truncate"
                          dir="ltr"
                        >
                          {trainerData.linkedin_url}
                        </a>
                      ) : (
                        <span>غير متوفر</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="rounded-2xl bg-secondary/35 p-5 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                      <Award className="w-4 h-4 text-amber-600" />
                      <span>سنوات الخبرة</span>
                    </div>
                    <p className="text-sm font-extrabold text-primary">
                      {trainerData.years_of_experience} سنوات خبرة
                    </p>
                  </div>

                  <div className="rounded-2xl bg-secondary/35 p-5 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                      <Briefcase className="w-4 h-4 text-primary" />
                      <span>تفاصيل الخبرة والمشاريع</span>
                    </div>
                    <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed whitespace-pre-line">
                      {trainerData.experience_details || "لم يتم إضافة تفاصيل خبرة إضافية بعد."}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="rounded-2xl bg-secondary/35 p-4">
                    <div className="text-xs text-muted-foreground">الدورات التدريبية</div>
                    <div className="font-display text-2xl font-extrabold text-foreground mt-1">
                      {trainerData.courses.length}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-secondary/35 p-4">
                    <div className="text-xs text-muted-foreground">ورش العمل</div>
                    <div className="font-display text-2xl font-extrabold text-foreground mt-1">
                      {trainerData.workshops.length}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-secondary/35 p-4">
                    <div className="text-xs text-muted-foreground">إجمالي البرامج المعتمدة</div>
                    <div className="font-display text-2xl font-extrabold text-primary mt-1">
                      {trainerData.allPrograms.length}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "courses" && (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {trainerData.courses.map((p) => (
                  <div
                    key={p._id || p.id}
                    className="relative flex flex-col rounded-2xl bg-card shadow-md hover:shadow-xl transition-all overflow-hidden"
                  >
                    <div className="absolute top-4 right-4 z-10">
                      <StatusBadge status={p.status} />
                    </div>
                    <div className="flex-1 flex flex-col">
                      <ProgramCard p={p} />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeTab === "workshops" &&
              (trainerData.workshops.length === 0 ? (
                <EmptyState message="لا توجد ورش عمل مرتبطة بهذا المدرب حالياً." />
              ) : (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {trainerData.workshops.map((p) => (
                    <div
                      key={p._id || p.id}
                      className="relative flex flex-col rounded-2xl bg-card shadow-md hover:shadow-xl transition-all overflow-hidden"
                    >
                      <div className="absolute top-4 right-4 z-10">
                        <StatusBadge status={p.status} />
                      </div>
                      <div className="flex-1 flex flex-col">
                        <ProgramCard p={p} />
                      </div>
                    </div>
                  ))}
                </div>
              ))}

            {activeTab === "more" && (
              <div className="divide-y divide-border/60 rounded-2xl bg-secondary/25 border border-border/50 px-4">
                {trainerData.allPrograms.map((item) => {
                  const itemId = item._id || item.id;
                  const isPaid = Number(item.price) > 0;
                  return (
                    <div
                      key={itemId}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm text-foreground">
                            {item.title}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/10 text-primary">
                            {isWorkshopProgram(item) ? "ورشة عمل" : "دورة تدريبية"}
                          </span>
                        </div>
                        <div className="flex items-center gap-4 text-xs text-muted-foreground flex-wrap">
                          {item.duration && (
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5 text-primary" />
                              {item.duration}
                            </span>
                          )}
                          {item.location && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5 text-primary" />
                              {item.location}
                            </span>
                          )}
                          <span>
                            {!isPaid ? "مجاني" : `${item.price} ${item.currency || "RWF"}`}
                          </span>
                        </div>
                      </div>

                      <Link
                        to={`/programs/${itemId}`}
                        className="text-xs font-bold text-primary hover:underline shrink-0"
                      >
                        عرض التفاصيل والتسجيل ←
                      </Link>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}