import { useState, useEffect, useMemo, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ShieldCheck,
  Heart,
  UserCheck,
  Sparkles,
  Search,
  ChevronLeft,
  ChevronRight,
  Lock,
  Award,
  Briefcase,
  ExternalLink,
  X,
  ZoomIn,
} from "lucide-react";
import { stagger, viewportOnce, reveal } from "@/lib/motion";
import Skeleton from "@/components/shared/Skeleton";
import EmptyState from "@/components/shared/EmptyState";
import ProgramCard from "@/components/landing/ProgramCard";
import { cn } from "@/lib/utils";

const RAW_API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
const apiUrl = RAW_API_URL.replace(/\/+$/, "");
const BACKEND_ORIGIN = apiUrl.endsWith("/api") ? apiUrl.slice(0, -4) : apiUrl;
const fallbackProgramImage =
  "https://via.placeholder.com/1080x1080?text=Program";

const DEFAULT_BIO =
  "مدرب متخصص يقدم دورات تدريبية تطبيقية ومحتوى عملي متدرج للطلاب والمتعلمين.";

const resolveAssetUrl = (url = "") => {
  if (!url || typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed) return "";
  if (
    /^https?:\/\//i.test(trimmed) ||
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:")
  ) {
    return trimmed;
  }
  const cleanPath = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return `${BACKEND_ORIGIN}${cleanPath}`;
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

// برامج الإدارة لا تظهر في هذه الصفحة
const isAdminProgram = (program) => {
  const role = String(
    program?.created_by_role ||
      program?.creator_role ||
      program?.trainer_id?.role ||
      program?.trainer?.role ||
      program?.created_by?.role ||
      ""
  ).toLowerCase();
  if (role) return role === "admin";

  const trainerName = String(program?.trainer_name || "").trim();
  if (["الإدارة", "المدير"].includes(trainerName)) return true;
  return !trainerName && !program?.trainer_id && !program?.trainer && !program?.instructor;
};

// يظهر هنا فقط برنامج المدرب الذي يظهر (معتمد) في صفحة المدير،
// وهو محفوظ في الخادم بحالة (معتمد) أو (منشور)
const isApprovedTrainerProgram = (program) =>
  Boolean(program) &&
  program.is_active !== false &&
  ["معتمد", "منشور"].includes(String(program.status || "").trim()) &&
  !isAdminProgram(program);

const getOwnerId = (program) => {
  const owners = [
    program?.trainer_id,
    program?.trainer,
    program?.instructor_id,
    program?.instructor,
    program?.created_by,
  ];
  for (const owner of owners) {
    const id = String(owner?._id || owner?.id || owner || "").trim();
    if (/^[a-f\d]{24}$/i.test(id)) return id;
  }
  return "";
};

// التأكد من الخادم أن صاحب كل برنامج مدرب وليس مديراً
const keepTrainerPrograms = async (items) => {
  const candidates = items.filter(isApprovedTrainerProgram);
  const ownerIds = [...new Set(candidates.map(getOwnerId).filter(Boolean))];
  const profiles = {};
  const notTrainers = new Set();

  await Promise.all(
    ownerIds.map(async (ownerId) => {
      try {
        const res = await fetch(`${apiUrl}/auth/trainers/${encodeURIComponent(ownerId)}`);
        if (res.status === 404) {
          notTrainers.add(ownerId);
          return;
        }
        if (!res.ok) return;
        const data = await res.json();
        const profile = data.trainer || data.user || data;
        const role = String(profile?.role || "").toLowerCase();
        if (role && role !== "trainer") {
          notTrainers.add(ownerId);
        } else {
          profiles[ownerId] = profile;
        }
      } catch {
        // Keep the program when the check itself cannot be completed
      }
    })
  );

  return {
    profiles,
    programs: candidates.filter((program) => !notTrainers.has(getOwnerId(program))),
  };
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
    bio,
    role: specialty,
    specialty,
    years_of_experience: Number(yearsOfExperience) || 0,
    experience_details: String(experienceDetails || "").trim(),
    linkedin_url: String(linkedinUrl || "").trim(),
    avatar,
  };
};

// مكون فرعي لعرض شارة الحالة
export function ProgramStatusBadge({ status }) {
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

// شارة تفاعلية توضح حالة التسجيل (مفتوح / مغلق)
export function RegistrationStatusBadge({ isOpen }) {
  if (isOpen) {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-600 text-white shadow-sm">
        <span className="relative flex h-2 w-2">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-200 opacity-80" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-white" />
        </span>
        <Sparkles className="w-3.5 h-3.5" />
        التسجيل مفتوح
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 shadow-sm">
      <Lock className="w-3.5 h-3.5 text-rose-600" />
      التسجيل مغلق
    </span>
  );
}

export default function OtherPrograms() {
  const [programs, setPrograms] = useState([]);
  const [trainerProfilesById, setTrainerProfilesById] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [trainerQuery, setTrainerQuery] = useState("");
  const [onlyLiked, setOnlyLiked] = useState(false);
  const [previewProgram, setPreviewProgram] = useState(null);
  const stripRef = useRef(null);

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

    const fetchOtherPrograms = async () => {
      setIsLoading(true);
      try {
        const res = await fetch(`${apiUrl}/programs/public`);
        if (!res.ok) throw new Error("فشل جلب البرامج");

        const data = await res.json();
        const items = Array.isArray(data)
          ? data
          : Array.isArray(data?.items)
            ? data.items
            : Array.isArray(data?.data)
              ? data.data
              : [];

        const result = await keepTrainerPrograms(items);
        if (isMounted) {
          setTrainerProfilesById((prev) => ({ ...prev, ...result.profiles }));
          setPrograms(result.programs);
        }
      } catch (error) {
        console.error("Error fetching other programs:", error);
        if (isMounted) setPrograms([]);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    fetchOtherPrograms();
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (!previewProgram) return;

    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setPreviewProgram(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [previewProgram]);

  const handleCardImageClick = (e, program) => {
    const clickedImage = e.target.closest("img");
    if (!clickedImage) return;
    e.preventDefault();
    e.stopPropagation();
    setPreviewProgram(program);
  };

  const toggleLikeTrainer = (trainerKey) => {
    setLikedTrainerIds((prev) => {
      const exists = prev.includes(trainerKey);
      const next = exists ? prev.filter((id) => id !== trainerKey) : [...prev, trainerKey];
      try {
        localStorage.setItem("likedTrainerSubsystems", JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  const scrollStrip = (direction) => {
    if (!stripRef.current) return;
    const offset = direction === "next" ? -360 : 360;
    stripRef.current.scrollBy({ left: offset, behavior: "smooth" });
  };

  const safePrograms = useMemo(
    () => (Array.isArray(programs) ? programs : []),
    [programs]
  );

  // برامج المدربين المعتمدة فقط
  const approvedPrograms = useMemo(
    () => safePrograms.filter(isApprovedTrainerProgram),
    [safePrograms]
  );

  // تجميع المدربين الذين يمتلكون دورتين تدريبيتين أو أكثر (غير ورش العمل)
  const qualifyingTrainers = useMemo(() => {
    const groupsMap = new Map();

    approvedPrograms.forEach((prog, idx) => {
      const meta = extractTrainerMeta(prog, idx);
      if (!meta.key) return;

      if (!groupsMap.has(meta.key)) {
        groupsMap.set(meta.key, {
          ...meta,
          courses: [],
          workshops: [],
          allPrograms: [],
        });
      }

      const entry = groupsMap.get(meta.key);
      entry.allPrograms.push(prog);
      if (isWorkshopProgram(prog)) {
        entry.workshops.push(prog);
      } else {
        entry.courses.push(prog);
      }

      if (!entry.trainerId && meta.trainerId) entry.trainerId = meta.trainerId;
      if (!entry.avatar && meta.avatar) entry.avatar = meta.avatar;
      if (meta.bio && meta.bio.length > entry.bio.length) entry.bio = meta.bio;
      if (
        meta.experience_details &&
        meta.experience_details.length > entry.experience_details.length
      ) {
        entry.experience_details = meta.experience_details;
      }
      if (!entry.linkedin_url && meta.linkedin_url) entry.linkedin_url = meta.linkedin_url;
      if (meta.years_of_experience > entry.years_of_experience) {
        entry.years_of_experience = meta.years_of_experience;
      }
    });

    return Array.from(groupsMap.values())
      .filter((t) => t.courses.length >= 2)
      .map((t) => {
        const remote = t.trainerId ? trainerProfilesById[t.trainerId] : null;
        if (!remote) return t;

        const mergedName = (remote.full_name || "").trim() || t.name;
        const mergedSpecialty = (remote.specialty || "").trim() || t.specialty;
        const mergedBio = (remote.bio || "").trim() || t.bio;
        const mergedExperienceDetails =
          (remote.experience_details || "").trim() || t.experience_details;
        const mergedLinkedin = (remote.linkedin_url || "").trim() || t.linkedin_url;
        const mergedAvatar = resolveAssetUrl(remote.avatar || "") || t.avatar;
        const mergedYears =
          remote.years_of_experience !== undefined && remote.years_of_experience !== null
            ? Number(remote.years_of_experience) || 0
            : t.years_of_experience;

        return {
          ...t,
          name: mergedName,
          role: mergedSpecialty,
          specialty: mergedSpecialty,
          bio: mergedBio,
          years_of_experience: mergedYears,
          experience_details: mergedExperienceDetails,
          linkedin_url: mergedLinkedin,
          avatar: mergedAvatar,
        };
      });
  }, [approvedPrograms, trainerProfilesById]);

  useEffect(() => {
    const idsToFetch = qualifyingTrainers
      .map((t) => t.trainerId)
      .filter((id) => id && /^[a-f\d]{24}$/i.test(id) && !trainerProfilesById[id]);

    if (idsToFetch.length === 0) return;

    let active = true;
    Promise.all(
      idsToFetch.map(async (trainerId) => {
        try {
          const res = await fetch(`${apiUrl}/auth/trainers/${encodeURIComponent(trainerId)}`);
          if (!res.ok) return null;
          const data = await res.json();
          return [trainerId, data.trainer || data.user || data];
        } catch {
          return null;
        }
      })
    ).then((entries) => {
      if (!active) return;
      const updates = {};
      entries.forEach((pair) => {
        if (pair && pair[1]) {
          updates[pair[0]] = pair[1];
        }
      });
      if (Object.keys(updates).length > 0) {
        setTrainerProfilesById((prev) => ({ ...prev, ...updates }));
      }
    });

    return () => {
      active = false;
    };
  }, [qualifyingTrainers, trainerProfilesById]);

  const displayedTrainers = useMemo(() => {
    const q = trainerQuery.trim().toLowerCase();
    return qualifyingTrainers.filter((t) => {
      if (onlyLiked && !likedTrainerIds.includes(t.key)) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.role.toLowerCase().includes(q) ||
        t.bio.toLowerCase().includes(q) ||
        t.experience_details.toLowerCase().includes(q)
      );
    });
  }, [qualifyingTrainers, trainerQuery, onlyLiked, likedTrainerIds]);

  const previewImageSrc = previewProgram?.image_url || fallbackProgramImage;

  return (
    <div className="min-h-screen py-16 sm:py-24 px-4 sm:px-6 dir-rtl text-right">
      <div className="max-w-6xl mx-auto space-y-10 sm:space-y-12">
        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowRight className="h-4 w-4" /> العودة للرئيسية
          </Link>
        </div>

        {/* القسم العلوي: شريط مدمج لأنظمة المدربين لدعم أعداد كبيرة */}
        {!isLoading && qualifyingTrainers.length > 0 && (
          <section className="rounded-3xl bg-card border border-border/60 p-4 sm:p-6 shadow-md space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-primary/10 text-primary">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>أنظمة المدربين المتكاملة ({qualifyingTrainers.length})</span>
                </div>
                <h2 className="font-display text-lg sm:text-xl font-extrabold text-foreground">
                  مسارات المدربين المميزين
                </h2>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <div className="relative w-full sm:w-56">
                  <Search className="w-3.5 h-3.5 text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={trainerQuery}
                    onChange={(e) => setTrainerQuery(e.target.value)}
                    placeholder="ابحث عن مدرب أو تخصص..."
                    className="w-full h-9 pr-8 pl-3 rounded-xl bg-secondary/50 text-xs font-semibold text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setOnlyLiked((prev) => !prev)}
                  className={cn(
                    "h-9 px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer",
                    onlyLiked
                      ? "bg-rose-500/15 text-rose-600"
                      : "bg-secondary/60 text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Heart className={cn("h-3.5 w-3.5", onlyLiked && "fill-rose-500 text-rose-500")} />
                  <span>المفضل ({likedTrainerIds.length})</span>
                </button>

                <div className="hidden sm:flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => scrollStrip("prev")}
                    aria-label="تمرير لليمين"
                    className="h-9 w-9 rounded-xl bg-secondary/60 hover:bg-secondary flex items-center justify-center text-foreground cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollStrip("next")}
                    aria-label="تمرير لليسار"
                    className="h-9 w-9 rounded-xl bg-secondary/60 hover:bg-secondary flex items-center justify-center text-foreground cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {displayedTrainers.length === 0 ? (
              <p className="text-xs text-muted-foreground py-3">
                لا يوجد مدرب مطابق للبحث أو التصفية الحالية.
              </p>
            ) : (
              <div
                ref={stripRef}
                className="flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory"
              >
                {displayedTrainers.map((trainer) => {
                  const isLiked = likedTrainerIds.includes(trainer.key);
                  const targetParam = trainer.trainerId || trainer.key;
                  const detailsPath = `/trainers/${encodeURIComponent(targetParam)}`;

                  return (
                    <div
                      key={trainer.key}
                      className="snap-start shrink-0 w-[300px] sm:w-[340px] rounded-2xl bg-secondary/35 border border-border/50 hover:shadow-md p-4 flex flex-col justify-between gap-3.5 transition-all"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {trainer.avatar ? (
                              <img
                                src={trainer.avatar}
                                alt={trainer.name}
                                className="w-11 h-11 rounded-xl object-cover shrink-0 border border-border/50"
                              />
                            ) : (
                              <div className="w-11 h-11 rounded-xl bg-primary/15 text-primary font-extrabold text-sm flex items-center justify-center shrink-0">
                                {trainer.name.charAt(0)}
                              </div>
                            )}

                            <div className="min-w-0">
                              <h3 className="font-display font-bold text-sm text-foreground truncate">
                                {trainer.name}
                              </h3>
                              <p className="text-[11px] font-semibold text-primary truncate">
                                {trainer.specialty}
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => toggleLikeTrainer(trainer.key)}
                            aria-label={isLiked ? "إلغاء الإعجاب بالمدرب" : "إعجاب بالمدرب"}
                            className={cn(
                              "h-8 px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-all cursor-pointer shrink-0",
                              isLiked
                                ? "bg-rose-500/15 text-rose-600"
                                : "bg-card text-muted-foreground hover:text-rose-600 border border-border/50"
                            )}
                          >
                            <Heart
                              className={cn("h-3.5 w-3.5", isLiked && "fill-rose-500 text-rose-500")}
                            />
                            <span>{isLiked ? "معجب" : "أعجبني"}</span>
                          </button>
                        </div>

                        {/* نبذة المدرب */}
                        <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">
                          {trainer.bio}
                        </p>

                        {/* تفاصيل الخبرة ورابط LinkedIn */}
                        <div className="space-y-1.5 text-[11px] text-foreground/85 bg-card/70 rounded-xl p-2.5 border border-border/40">
                          <div className="flex items-center gap-1.5 font-semibold">
                            <Award className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            <span>سنوات الخبرة: {trainer.years_of_experience} سنوات</span>
                          </div>

                          {trainer.experience_details && (
                            <div className="flex items-start gap-1.5 text-muted-foreground">
                              <Briefcase className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                              <span className="line-clamp-2">{trainer.experience_details}</span>
                            </div>
                          )}

                          {trainer.linkedin_url && (
                            <a
                              href={trainer.linkedin_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-primary hover:underline font-semibold pt-0.5"
                            >
                              <span>حساب LinkedIn</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-primary/10 text-primary">
                            {trainer.courses.length} دورات تدريبية
                          </span>
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-secondary text-foreground">
                            {trainer.workshops.length} ورش عمل
                          </span>
                        </div>
                      </div>

                      <Link
                        to={detailsPath}
                        state={{
                          trainer: { ...trainer, _id: trainer.trainerId || trainer.key },
                          allPrograms: approvedPrograms,
                        }}
                        className="w-full h-9 px-3 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        <span>استعراض نظام المدرب ودوراته</span>
                      </Link>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* عنوان الصفحة */}
        <div className="space-y-3 text-center sm:text-right">
          <span className="text-xs font-bold uppercase tracking-wider text-brand">
            برامج إضافية
          </span>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight">
            برامج أخرى
          </h1>
          <p className="text-sm sm:text-base text-muted-foreground max-w-2xl mx-auto sm:mx-0">
            قائمة البرامج والمسارات المعتمدة المتاحة حالياً.
          </p>
        </div>

        {isLoading ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-8">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="max-w-[310px] sm:max-w-none mx-auto w-full rounded-2xl bg-card overflow-hidden shadow-md"
              >
                <Skeleton className="aspect-square w-full rounded-none" />
                <div className="p-4 sm:p-6 space-y-3">
                  <Skeleton className="h-4 sm:h-5 w-2/3" />
                  <Skeleton className="h-3.5 sm:h-4 w-full" />
                  <Skeleton className="h-3.5 sm:h-4 w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : approvedPrograms.length === 0 ? (
          <EmptyState message="لا توجد برامج معتمدة متاحة حالياً." />
        ) : (
          <motion.div
            variants={stagger(0.1)}
            initial="hidden"
            whileInView="visible"
            viewport={viewportOnce}
            className="grid sm:grid-cols-2 lg:grid-cols-3 gap-8 items-stretch"
          >
            {approvedPrograms.map((p) => {
              const isRegistrationOpen = p.is_registration_open !== false;

              return (
                <motion.div
                  key={p._id || p.id}
                  variants={reveal}
                  className={cn(
                    "group relative max-w-[310px] sm:max-w-none mx-auto w-full flex flex-col rounded-2xl bg-card transition-all duration-300 overflow-hidden",
                    isRegistrationOpen
                      ? "shadow-md ring-2 ring-emerald-500/30 hover:ring-emerald-500/70 hover:shadow-xl hover:-translate-y-1.5"
                      : "shadow-sm opacity-90 hover:opacity-100 hover:shadow-md"
                  )}
                >
                  <div className="absolute top-4 right-4 left-4 z-10 flex items-center justify-between gap-2 pointer-events-none">
                    <RegistrationStatusBadge isOpen={isRegistrationOpen} />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPreviewProgram(p);
                      }}
                      aria-label={`عرض صورة ${p.title || "البرنامج"} كاملة`}
                      className="pointer-events-auto inline-flex items-center gap-1 rounded-full bg-black/70 hover:bg-black/85 text-white px-2.5 py-1 text-[11px] font-medium backdrop-blur-xs shadow-sm transition-colors cursor-pointer"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                      <span>تكبير</span>
                    </button>
                  </div>
                  <div
                    onClickCapture={(e) => handleCardImageClick(e, p)}
                    className="flex-1 flex flex-col"
                  >
                    <ProgramCard p={p} />
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        )}
      </div>

      {/* نافذة عرض الصورة الكاملة بوضوح */}
      <AnimatePresence>
        {previewProgram && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setPreviewProgram(null)}
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs p-4 sm:p-8 flex items-center justify-center"
            role="dialog"
            aria-modal="true"
            aria-label={previewProgram.title || "معاينة صورة البرنامج"}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-3xl w-full max-h-[90vh] flex flex-col items-center justify-center"
            >
              <button
                type="button"
                onClick={() => setPreviewProgram(null)}
                className="self-end mb-3 inline-flex items-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
                <span>إغلاق</span>
              </button>

              <div className="w-full max-h-[80vh] flex items-center justify-center overflow-hidden rounded-2xl bg-black/40 shadow-2xl">
                <img
                  src={previewImageSrc}
                  alt={previewProgram.title || "برنامج تدريبي"}
                  className="max-w-full max-h-[80vh] w-auto h-auto object-contain"
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
