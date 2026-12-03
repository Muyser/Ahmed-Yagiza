import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { ArrowLeft, CheckCircle, Lock, Sparkles } from "lucide-react";
import { stagger, viewportOnce, reveal } from "@/lib/motion";
import { cn } from "@/lib/utils";
import Skeleton from "@/components/shared/Skeleton";
import EmptyState from "@/components/shared/EmptyState";
import SectionTitle from "./SectionTitle";
import ProgramCard from "./ProgramCard";

const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

// مكون فرعي لعرض شارة الحالة (منشور / معتمد / إلخ)
export function ProgramStatusBadge({ status }) {
  if (status === "منشور") {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 shadow-sm">
        <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
        منشور
      </span>
    );
  }

  return (
    <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-gray-50 text-gray-700 shadow-sm">
      {status}
    </span>
  );
}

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
          : data.items || data.data || [];

        if (isMounted) {
          setPrograms(items);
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

  // الفلترة الصارمة: نوع 'دورة_تدريبية' + حالة 'منشور' فقط
  const active = programs
    .filter(
      (p) =>
        p.is_active !== false &&
        p.type === "دورة_تدريبية" &&
        p.status === "منشور",
    )
    .slice(0, limit);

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
                      <ProgramStatusBadge status={p.status} />
                      <RegistrationStatusBadge isOpen={isRegistrationOpen} />
                    </div>
                    <div className="flex-1 flex flex-col">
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
    </section>
  );
}