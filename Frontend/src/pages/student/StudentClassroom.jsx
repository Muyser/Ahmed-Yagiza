import { useState, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  PlayCircle,
  FileText,
  CheckCircle2,
  Lock,
  Clock,
  ArrowRight,
  ChevronDown,
  BookOpen,
  ExternalLink,
  Video,
} from 'lucide-react';
import Skeleton from '@/components/shared/Skeleton';
import EmptyState from '@/components/shared/EmptyState';
import { toast } from '@/components/ui/use-toast';

const RAW_API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const API_URL = RAW_API_URL.replace(/\/+$/, '');
const BACKEND_ORIGIN = API_URL.endsWith('/api') ? API_URL.slice(0, -4) : API_URL;

const APPROVED_STATUSES = new Set([
  'approved',
  'active',
  'completed',
  'مقبول',
  'نشط',
  'مكتمل',
]);

const getAuthToken = () => {
  try {
    const rawInfo = localStorage.getItem('userInfo');
    const parsedInfo = rawInfo ? JSON.parse(rawInfo) : {};
    const rawUser = localStorage.getItem('user');
    const parsedUser = rawUser ? JSON.parse(rawUser) : {};
    return (
      parsedInfo?.token ||
      parsedInfo?.accessToken ||
      parsedUser?.token ||
      localStorage.getItem('token') ||
      localStorage.getItem('authToken') ||
      ''
    );
  } catch {
    return localStorage.getItem('token') || localStorage.getItem('authToken') || '';
  }
};

const resolveMediaUrl = (url = '') => {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (
    /^https?:\/\//i.test(trimmed) ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }
  const cleanPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${BACKEND_ORIGIN}${cleanPath}`;
};

const getLectureMediaUrl = (lecture) => {
  if (!lecture) return '';
  const raw =
    lecture.media_url ||
    lecture.mediaUrl ||
    lecture.video_url ||
    lecture.videoUrl ||
    lecture.video ||
    lecture.stream_url ||
    lecture.streamUrl ||
    lecture.url ||
    lecture.link ||
    lecture.file_url ||
    lecture.fileUrl ||
    lecture.attachment_url ||
    lecture.resource_url ||
    '';
  return resolveMediaUrl(raw);
};

const extractVideoEmbedUrl = (url = '') => {
  if (!url) return '';
  const trimmed = url.trim();

  const ytMatch = trimmed.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/
  );
  if (ytMatch?.[1]) {
    return `https://www.youtube.com/embed/${ytMatch[1]}`;
  }

  const vimeoMatch = trimmed.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vimeoMatch?.[1]) {
    return `https://player.vimeo.com/video/${vimeoMatch[1]}`;
  }

  return trimmed;
};

const isDirectVideoFile = (url = '') =>
  /\.(mp4|webm|ogg|mov|m3u8)(\?.*)?$/i.test(url.trim()) ||
  url.includes('/video/upload/');

export default function StudentClassroom() {
  const { enrollmentId } = useParams();
  const queryClient = useQueryClient();

  const [selectedLecture, setSelectedLecture] = useState(null);
  const [openSections, setOpenSections] = useState({ 0: true });

  const { data: enrollment, isLoading, error } = useQuery({
    queryKey: ['studentClassroom', enrollmentId],
    queryFn: async () => {
      const token = getAuthToken();
      const headers = token ? { Authorization: `Bearer ${token}` } : {};

      const res = await fetch(`${API_URL}/enrollments/my-courses`, { headers });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || 'فشل في جلب بيانات الفصل الدراسي');
      }

      const rawData = await res.json();
      const list = Array.isArray(rawData)
        ? rawData
        : rawData.enrollments || rawData.courses || rawData.items || [];

      const found = list.find(
        (item) => String(item.id || item._id) === String(enrollmentId)
      );

      if (!found) {
        throw new Error('لم يتم العثور على هذا التسجيل في حسابك.');
      }

      const baseProgram = found.course || found.program || {};
      const programId = baseProgram._id || baseProgram.id || found.courseId;

      if (programId && (!baseProgram.sections || baseProgram.sections.length === 0)) {
        const progRes = await fetch(`${API_URL}/programs/${programId}`, { headers });
        if (progRes.ok) {
          const progData = await progRes.json();
          const fullProgram = progData.program || progData.item || progData;
          return {
            ...found,
            course: { ...baseProgram, ...fullProgram },
          };
        }
      }

      return found;
    },
    enabled: Boolean(enrollmentId),
  });

  const completeLectureMutation = useMutation({
    mutationFn: async ({ lectureId }) => {
      const token = getAuthToken();
      const res = await fetch(`${API_URL}/enrollments/${enrollmentId}/progress`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ lectureId }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || 'تعذر تحديث التقدم');
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['studentClassroom', enrollmentId] });
      queryClient.invalidateQueries({ queryKey: ['studentMyCourses'] });
      queryClient.invalidateQueries({ queryKey: ['studentDashboardStats'] });
      toast({
        title: 'تم تحديث التقدم',
        description: 'تم تسجيل إتمام الدرس بنجاح.',
      });
    },
    onError: (err) => {
      toast({
        title: 'تعذر تحديث التقدم',
        description: err.message || 'حدث خطأ أثناء حفظ إتمام الدرس.',
        variant: 'destructive',
      });
    },
  });

  const course = enrollment?.course || enrollment?.program || {};
  const sections = course.sections || [];
  const normalizedStatus = String(
    enrollment?.status || enrollment?.enrollment_status || 'pending_approval'
  )
    .toLowerCase()
    .trim();
  const isApproved = APPROVED_STATUSES.has(normalizedStatus);

  const completedSet = useMemo(() => {
    const list =
      enrollment?.completed_lectures || enrollment?.completedLectures || [];
    return new Set(list.map((id) => String(id)));
  }, [enrollment]);

  const allLectures = useMemo(() => {
    const items = [];
    sections.forEach((sec, sIdx) => {
      (sec.lectures || []).forEach((lec, lIdx) => {
        items.push({
          ...lec,
          _id: lec._id || `${sIdx}-${lIdx}`,
          sectionTitle: sec.title,
          sectionIndex: sIdx,
          lectureIndex: lIdx,
        });
      });
    });
    return items;
  }, [sections]);

  const activeLecture = selectedLecture || allLectures[0] || null;
  const mediaUrl = getLectureMediaUrl(activeLecture);
  const lessonBodyText =
    activeLecture?.content ||
    activeLecture?.body ||
    activeLecture?.notes ||
    activeLecture?.description ||
    '';

  const isActiveCompleted = activeLecture
    ? completedSet.has(String(activeLecture._id))
    : false;

  const progress = Math.min(100, enrollment?.progress || 0);

  const handleMarkCompleted = () => {
    if (!activeLecture) return;
    completeLectureMutation.mutate({ lectureId: activeLecture._id });
  };

  if (isLoading) {
    return (
      <div dir="rtl" className="bg-background min-h-screen py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
          <Skeleton className="h-24 rounded-2xl" />
          <div className="grid lg:grid-cols-3 gap-6">
            <Skeleton className="lg:col-span-2 h-80 rounded-2xl" />
            <Skeleton className="h-80 rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !enrollment) {
    return (
      <div dir="rtl" className="bg-background min-h-screen py-12">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-6 text-right">
          <div className="bg-card rounded-2xl border border-border/60 p-8 text-center space-y-4">
            <EmptyState message={error?.message || 'تعذر فتح الفصل الدراسي.'} />
            <Link
              to="/student/courses"
              className="inline-flex items-center gap-2 px-4 h-10 rounded-xl bg-primary text-primary-foreground text-xs sm:text-sm font-bold hover:bg-brand transition-colors"
            >
              <ArrowRight className="h-4 w-4" />
              <span>العودة إلى دوراتي</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!isApproved) {
    return (
      <div dir="rtl" className="bg-background min-h-screen py-12">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-6 text-right">
          <section className="bg-card rounded-2xl border border-border/60 p-6">
            <h1 className="text-xl font-extrabold text-foreground">
              {course.title || 'الفصل الدراسي'}
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              محتوى البرنامج متاح بعد اعتماد طلب التسجيل.
            </p>
          </section>

          <section className="bg-card rounded-2xl border border-border/60 p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-800 mx-auto flex items-center justify-center">
              <Lock className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h2 className="font-bold text-base text-foreground">
                طلبك بانتظار موافقة الإدارة
              </h2>
              <p className="text-xs sm:text-sm text-muted-foreground max-w-md mx-auto">
                بمجرد اعتماد طلب التسجيل من لوحة الإدارة أو المدرب، ستتمكن من مشاهدة جميع الفيديوهات والملفات المضمنة في البرنامج.
              </p>
            </div>
            <Link
              to="/student/courses"
              className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-primary text-primary-foreground text-xs sm:text-sm font-bold hover:bg-brand transition-colors"
            >
              <ArrowRight className="h-4 w-4" />
              <span>العودة إلى دوراتي</span>
            </Link>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div dir="rtl" className="text-right bg-background min-h-screen pb-14">
      {/* Course Top Bar (matches your theme tokens) */}
      <section className="bg-card border-b border-border/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2 text-xs text-muted-foreground flex-wrap">
              <Link
                to="/student/courses"
                className="hover:text-foreground inline-flex items-center gap-1"
              >
                <ArrowRight className="h-3.5 w-3.5" />
                <span>دوراتي</span>
              </Link>
              <span>•</span>
              <span>إجمالي الدروس: {allLectures.length}</span>
            </div>
            <h1 className="text-lg sm:text-2xl font-extrabold text-foreground truncate">
              {course.title || 'الفصل الدراسي'}
            </h1>
            <div className="flex items-center gap-3 pt-1">
              <div className="w-44 h-1.5 bg-secondary rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <span className="text-xs font-bold text-primary">
                نسبة التقدم: {progress}%
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap shrink-0">
            <Link
              to="/student/classroom"
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-secondary hover:bg-secondary/80 text-foreground text-xs sm:text-sm font-bold transition-colors"
            >
              <Video className="h-4 w-4 text-primary" />
              <span>القاعة المباشرة</span>
            </Link>
            <Link
              to="/programs"
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-primary hover:bg-brand text-primary-foreground text-xs sm:text-sm font-bold transition-colors"
            >
              <span>المزيد من البرامج</span>
            </Link>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-7">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Player + Course Notes */}
          <div className="lg:col-span-2 space-y-5">
            <div className="rounded-2xl bg-card overflow-hidden shadow-xs border border-border/60">
              {activeLecture ? (
                <div>
                  <div className="aspect-video w-full bg-black relative flex items-center justify-center">
                    {!mediaUrl ? (
                      <div className="text-center p-6 text-white/85 space-y-2 max-w-md">
                        <Video className="h-8 w-8 mx-auto opacity-75" />
                        <p className="text-xs sm:text-sm font-semibold">
                          لم يتم إرفاق رابط فيديو مباشر لهذا الدرس بعد.
                        </p>
                        {lessonBodyText && (
                          <p className="text-xs text-white/75 leading-relaxed pt-1">
                            {lessonBodyText}
                          </p>
                        )}
                      </div>
                    ) : isDirectVideoFile(mediaUrl) ? (
                      <video
                        key={mediaUrl}
                        src={mediaUrl}
                        controls
                        playsInline
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <iframe
                        key={mediaUrl}
                        src={extractVideoEmbedUrl(mediaUrl)}
                        title={activeLecture.title}
                        className="w-full h-full border-0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    )}
                  </div>

                  <div className="p-5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="text-[11px] font-bold text-primary">
                          {activeLecture.sectionTitle}
                        </div>
                        <h2 className="font-bold text-base sm:text-lg text-foreground">
                          {activeLecture.title}
                        </h2>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        {mediaUrl && (
                          <a
                            href={mediaUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="h-9 px-3.5 rounded-xl border border-border/60 bg-background hover:bg-secondary text-foreground text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                          >
                            <span>فتح الملف / الرابط</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={handleMarkCompleted}
                          disabled={completeLectureMutation.isPending}
                          className={`h-9 px-4 rounded-xl text-primary-foreground text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors ${
                            isActiveCompleted
                              ? 'bg-emerald-700 hover:bg-emerald-800'
                              : 'bg-primary hover:bg-brand'
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>{isActiveCompleted ? 'مكتمل' : 'إتمام الدرس'}</span>
                        </button>
                      </div>
                    </div>

                    {activeLecture.description && (
                      <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                        {activeLecture.description}
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-10 text-center space-y-2">
                  <BookOpen className="h-8 w-8 mx-auto text-muted-foreground" />
                  <p className="text-xs sm:text-sm font-semibold text-muted-foreground">
                    لا توجد دروس مضافة داخل هذا البرنامج حالياً.
                  </p>
                </div>
              )}
            </div>

            <section className="rounded-2xl bg-card border border-border/60 p-5 sm:p-6 space-y-4">
              <h2 className="font-bold text-base text-foreground">عن البرنامج ومحتوياته</h2>
              <div className="space-y-4 text-xs sm:text-sm">
                {course.description && (
                  <p className="text-muted-foreground leading-relaxed">
                    {course.description}
                  </p>
                )}

                {Array.isArray(course.outcomes) && course.outcomes.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="font-bold text-foreground">
                      ماذا ستتعلم في هذا البرنامج:
                    </h3>
                    <ul className="space-y-1.5 text-muted-foreground">
                      {course.outcomes.map((item, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {Array.isArray(course.requirements) && course.requirements.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="font-bold text-foreground">المتطلبات:</h3>
                    <ul className="space-y-1.5 text-muted-foreground">
                      {course.requirements.map((req, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="h-1.5 w-1.5 rounded-full bg-primary mt-2 shrink-0" />
                          <span>{req}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Curriculum Sidebar */}
          <aside className="rounded-2xl bg-card border border-border/60 p-4 sm:p-5 space-y-4">
            <h2 className="font-bold text-base text-foreground">محتوى البرنامج والدروس</h2>

            {sections.length === 0 ? (
              <EmptyState message="لا توجد أقسام أو دروس منشورة في هذا البرنامج." />
            ) : (
              <div className="space-y-3">
                {sections.map((sec, sIdx) => {
                  const isOpen = !!openSections[sIdx];
                  const lectures = sec.lectures || [];

                  return (
                    <div
                      key={sec._id || sIdx}
                      className="rounded-xl bg-secondary/40 overflow-hidden border border-border/60"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setOpenSections((prev) => ({ ...prev, [sIdx]: !prev[sIdx] }))
                        }
                        className="w-full p-3.5 flex items-center justify-between gap-2 text-right font-bold text-xs sm:text-sm text-foreground cursor-pointer"
                      >
                        <span className="truncate">
                          القسم {sIdx + 1}: {sec.title}
                        </span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 transition-transform ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {isOpen && (
                        <div className="px-2.5 pb-2.5 space-y-1.5">
                          {lectures.map((lec, lIdx) => {
                            const lecId = lec._id || `${sIdx}-${lIdx}`;
                            const isSelected = activeLecture?._id === lecId;
                            const isCompleted = completedSet.has(String(lecId));
                            const isVideo =
                              lec.type === 'فيديو' ||
                              lec.type === 'video' ||
                              Boolean(getLectureMediaUrl(lec));

                            return (
                              <button
                                key={lecId}
                                type="button"
                                onClick={() =>
                                  setSelectedLecture({
                                    ...lec,
                                    _id: lecId,
                                    sectionTitle: sec.title,
                                  })
                                }
                                className={`w-full p-2.5 rounded-xl text-right flex items-center justify-between gap-2 text-xs transition-all cursor-pointer ${
                                  isSelected
                                    ? 'bg-primary text-primary-foreground font-bold shadow-xs'
                                    : 'bg-card hover:bg-secondary text-foreground border border-border/60'
                                }`}
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  {isCompleted ? (
                                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                                  ) : isVideo ? (
                                    <PlayCircle className="h-4 w-4 shrink-0" />
                                  ) : (
                                    <FileText className="h-4 w-4 shrink-0" />
                                  )}
                                  <span className="truncate">{lec.title}</span>
                                </span>

                                {lec.duration && (
                                  <span className="inline-flex items-center gap-1 text-[10px] opacity-80 shrink-0">
                                    <Clock className="h-3 w-3" />
                                    <bdi>{lec.duration}</bdi>
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}