import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "react-router-dom";
import { ArrowLeft, Lock, Sparkles, X, ZoomIn } from "lucide-react";
import { stagger, viewportOnce, reveal } from "@/lib/motion";
import { cn } from "@/lib/utils";
import Skeleton from "@/components/shared/Skeleton";
import EmptyState from "@/components/shared/EmptyState";
import SectionTitle from "./SectionTitle";
import ProgramCard from "./ProgramCard";

const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
const fallbackProgramImage =
  "https://via.placeholder.com/1080x1080?text=Program";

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

// دورة تدريبية منشورة وفعالة
const isPublishedCourse = (program) =>
  Boolean(program) &&
  program.is_active !== false &&
  program.type === "دورة_تدريبية" &&
  program.status === "منشور";

// الإبقاء على برامج المدير فقط، مع التأكد من الخادم أن صاحب البرنامج ليس مدرباً
const keepAdminPrograms = async (items) => {
  const candidates = items.filter(isPublishedCourse);
  const ownerIds = [
    ...new Set(
      candidates
        .filter((program) => !isAdminProgram(program))
        .map(getOwnerId)
        .filter(Boolean)
    ),
  ];
  const adminIds = new Set();

  await Promise.all(
    ownerIds.map(async (ownerId) => {
      try {
        const res = await fetch(`${apiUrl}/auth/trainers/${encodeURIComponent(ownerId)}`);
        if (res.status === 404) {
          adminIds.add(ownerId);
          return;
        }
        if (!res.ok) return;
        const data = await res.json();
        const profile = data.trainer || data.user || data;
        const role = String(profile?.role || "").toLowerCase();
        if (role && role !== "trainer") adminIds.add(ownerId);
      } catch {
        // Not confirmed as an admin program, so it stays hidden here
      }
    })
  );

  return candidates.filter(
    (program) => isAdminProgram(program) || adminIds.has(getOwnerId(program))
  );
};

// شارة تفاعلية توضح ما إذا كان التسجيل مفتوحاً أو مغلقاً للبرنامج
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

export default function ProgramsSection({ limit }) {
  const [programs, setPrograms] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [previewProgram, setPreviewProgram] = useState(null);

  useEffect(() => {
    let isMounted = true;

    const fetchTrainingPrograms = async () => {
      setIsLoading(true);
      try {
        const res = await fetch(`${apiUrl}/programs/public`);
        if (!res.ok) throw new Error("فشل جلب البرامج التدريبية");

        const data = await res.json();
        const items = Array.isArray(data)
          ? data
          : Array.isArray(data?.items)
            ? data.items
            : Array.isArray(data?.data)
              ? data.data
              : [];

        const adminPrograms = await keepAdminPrograms(items);
        if (isMounted) {
          setPrograms(adminPrograms);
        }
      } catch (error) {
        console.error("Error fetching training programs:", error);
        if (isMounted) setPrograms([]);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    fetchTrainingPrograms();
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

  // برامج المدير المنشورة فقط
  const active = programs.slice(0, limit);

  const previewImageSrc =
    previewProgram?.image_url || fallbackProgramImage;

  return (
    <section id="programs" className="py-20 sm:py-28 px-4 sm:px-6">
      <div className="max-w-7xl mx-auto">
        <SectionTitle
          overline="البرامج التدريبية"
          title="برامج مصممة لصناعة التأثير"
          subtitle="مسارات تدريبية متكاملة تجمع بين المعرفة العميقة والتطبيق العملي."
        />

        {isLoading ? (
          <div className="max-w-6xl mx-auto grid sm:grid-cols-2 lg:grid-cols-3 gap-8">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="max-w-[310px] sm:max-w-none mx-auto w-full rounded-2xl bg-card overflow-hidden shadow-md"
              >
                <Skeleton className="h-44 sm:h-48 w-full rounded-none" />
                <div className="p-4 sm:p-6 space-y-3">
                  <Skeleton className="h-4 sm:h-5 w-2/3" />
                  <Skeleton className="h-3.5 sm:h-4 w-full" />
                  <Skeleton className="h-3.5 sm:h-4 w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : active.length === 0 ? (
          <EmptyState message="لا توجد برامج منشورة حالياً. تابعنا قريباً." />
        ) : (
          <>
            <motion.div
              variants={stagger(0.1)}
              initial="hidden"
              whileInView="visible"
              viewport={viewportOnce}
              className="max-w-6xl mx-auto grid sm:grid-cols-2 lg:grid-cols-3 gap-8 items-stretch"
            >
              {active.map((p) => {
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

            {limit && (
              <div className="text-center mt-12">
                <Link
                  to="/programs"
                  className="inline-flex items-center gap-2 text-sm font-semibold text-brand hover:text-primary transition-colors"
                >
                  <span>عرض جميع البرامج</span>
                  <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-1" />
                </Link>
              </div>
            )}
          </>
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
    </section>
  );
}
