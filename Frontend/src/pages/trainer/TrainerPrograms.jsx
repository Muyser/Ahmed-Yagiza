import React, { useState, useEffect } from 'react';
import {
  Plus, Search, Edit2, Trash2, BookOpen,
  Loader2, X, CheckCircle2, AlertCircle, Upload,
  AlertTriangle, Layers, Video, FileText, PlusCircle, XCircle,
  Image as ImageIcon, Eye, EyeOff, Clock, Users, Calendar, Tag, MonitorPlay
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { toast } from '@/components/ui/use-toast';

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

const getLectureMediaUrl = (lec = {}) => {
  const raw =
    lec.video_url ||
    lec.videoUrl ||
    lec.media_url ||
    lec.mediaUrl ||
    lec.file_url ||
    lec.fileUrl ||
    lec.url ||
    '';
  return resolveAssetUrl(raw);
};

const isVideoMedia = (lec = {}, url = '') => {
  const typeStr = String(lec.type || '').toLowerCase();
  return (
    typeStr === 'فيديو' ||
    typeStr === 'video' ||
    /\.(mp4|webm|ogg|mov|m3u8)(\?.*)?$/i.test(url) ||
    url.includes('/video/upload/')
  );
};

const isImageMedia = (lec = {}, url = '') => {
  const typeStr = String(lec.type || '').toLowerCase();
  return (
    typeStr === 'صورة' ||
    typeStr === 'image' ||
    /\.(png|jpe?g|gif|webp|avif)(\?.*)?$/i.test(url) ||
    url.includes('/image/upload/')
  );
};

const STATUS_META = {
  'منشور': { label: 'منشور', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', icon: CheckCircle2 },
  'معتمد': { label: 'معتمد', cls: 'bg-sky-50 text-sky-700 border-sky-200', icon: CheckCircle2 },
  'قيد_الانتظار': { label: 'بانتظار الاعتماد', cls: 'bg-amber-50 text-amber-700 border-amber-200', icon: Clock },
  'مرفوض': { label: 'غير معتمد', cls: 'bg-rose-50 text-rose-700 border-rose-200', icon: XCircle },
  'مسودة': { label: 'مسودة', cls: 'bg-slate-100 text-slate-600 border-slate-200', icon: FileText },
};
const getStatusMeta = (status) => STATUS_META[status] || STATUS_META['قيد_الانتظار'];
const pretty = (v = '') => String(v).replace(/_/g, ' ');

const STATUS_TABS = [
  { key: 'all', label: 'الكل' },
  { key: 'live', label: 'معتمدة' },
  { key: 'قيد_الانتظار', label: 'بانتظار الاعتماد' },
  { key: 'مرفوض', label: 'غير معتمدة' },
];

const countLectures = (program) =>
  (program.sections || []).reduce((sum, s) => sum + (Array.isArray(s.lectures) ? s.lectures.length : 0), 0);

export default function TrainerPrograms() {
  const [programs, setPrograms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [search, setSearch] = useState('');
  const [statusTab, setStatusTab] = useState('all');

  // تتبع الدرس المفتوح للمعاينة داخل الصفحة نفسها
  const [previewingLectureId, setPreviewingLectureId] = useState(null);

  // نافذة البرنامج
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);

  // نافذة إدارة المنهج والأقسام
  const [curriculumModalOpen, setCurriculumModalOpen] = useState(false);
  const [activeProgram, setActiveProgram] = useState(null);
  const [sectionsLoading, setSectionsLoading] = useState(false);
  const [newSectionTitle, setNewSectionTitle] = useState('');

  // نافذة إضافة درس
  const [lectureModalOpen, setLectureModalOpen] = useState(false);
  const [selectedSectionId, setSelectedSectionId] = useState(null);
  const [lectureData, setLectureData] = useState({
    title: '',
    type: 'فيديو',
    duration: '10:00',
    is_preview: false,
    content: '',
  });
  const [lectureFile, setLectureFile] = useState(null);
  const [submittingLecture, setSubmittingLecture] = useState(false);

  // نافذة تأكيد الحذف
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // حقول نموذج البرنامج
  const [formData, setFormData] = useState({
    title: '',
    type: 'دورة_تدريبية',
    modality: 'عن_بعد',
    description: '',
    price: 0,
    currency: 'RWF',
    audience: '',
    location: '',
    date: '',
    time: '',
    capacity: 30,
    meeting_url: '',
    duration: '',
    outcomes: '',
    requirements: '',
    honors: '',
    is_registration_open: true,
  });

  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');

  const getToken = () => {
    try {
      const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
      return userInfo.token || localStorage.getItem('token') || '';
    } catch {
      return localStorage.getItem('token') || '';
    }
  };

  // جلب برامج المدرب عبر مسار GET /api/programs/my-programs
  const fetchTrainerPrograms = async () => {
    try {
      const token = getToken();
      const res = await fetch(`${API_URL}/programs/my-programs`, {
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'فشل جلب البيانات من الخادم');

      setPrograms(Array.isArray(data) ? data : (data.items || []));
    } catch (err) {
      console.error('خطأ في جلب برامج المدرب:', err.message);
      toast({
        title: 'خطأ في الاتصال',
        description: err.message || 'فشل تحميل برامجك التدريبية',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTrainerPrograms();
  }, []);

  const handleOpenModal = (program = null) => {
    if (program) {
      setEditingItem(program);
      setFormData({
        title: program.title || '',
        type: program.type || 'دورة_تدريبية',
        modality: program.modality || 'عن_بعد',
        description: program.description || '',
        price: program.price !== undefined ? program.price : 0,
        currency: program.currency || 'RWF',
        audience: program.audience || '',
        location: program.location || '',
        date: program.date || '',
        time: program.time || '',
        capacity: program.capacity || 30,
        meeting_url: program.meeting_url || '',
        duration: program.duration || '',
        outcomes: Array.isArray(program.outcomes) ? program.outcomes.join('\n') : program.outcomes || '',
        requirements: Array.isArray(program.requirements) ? program.requirements.join('\n') : program.requirements || '',
        honors: Array.isArray(program.honors) ? program.honors.join('\n') : program.honors || '',
        is_registration_open: program.is_registration_open !== undefined ? program.is_registration_open : true,
      });
      setImagePreview(resolveAssetUrl(program.image_url || ''));
      setImageFile(null);
    } else {
      setEditingItem(null);
      setFormData({
        title: '',
        type: 'دورة_تدريبية',
        modality: 'عن_بعد',
        description: '',
        price: 0,
        currency: 'RWF',
        audience: '',
        location: '',
        date: '',
        time: '',
        capacity: 30,
        meeting_url: '',
        duration: '',
        outcomes: '',
        requirements: '',
        honors: '',
        is_registration_open: true,
      });
      setImagePreview('');
      setImageFile(null);
    }
    setModalOpen(true);
  };

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
    }
  };

  // حفظ البرنامج (إنشاء أو تحديث) مع إرسال image_file للباك إند
  const handleSave = async (e) => {
    e.preventDefault();
    if (!formData.title || !formData.description) {
      toast({
        title: 'خطأ',
        description: 'عنوان البرنامج ووصفه مطلوبان',
        variant: 'destructive',
      });
      return;
    }

    setSubmitting(true);
    try {
      const token = getToken();
      const programId = editingItem ? (editingItem.id || editingItem._id) : '';
      const endpoint = editingItem ? `${API_URL}/programs/${programId}` : `${API_URL}/programs`;
      const method = editingItem ? 'PUT' : 'POST';

      const dataPayload = new FormData();
      // is_registration_open is not sent: only the admin can open or close registration
      Object.keys(formData).forEach((key) => {
        if (key === 'is_registration_open') return;
        dataPayload.append(key, formData[key]);
      });
      if (imageFile) {
        dataPayload.append('image_file', imageFile);
      }

      const res = await fetch(endpoint, {
        method,
        headers: { Authorization: `Bearer ${token}` },
        body: dataPayload,
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'فشل في حفظ البرنامج');

      toast({
        title: 'تم بنجاح',
        description: editingItem ? 'تم تحديث البرنامج بنجاح' : 'تم تقديم البرنامج وبانتظار موافقة الإدارة',
      });

      setModalOpen(false);
      fetchTrainerPrograms();
    } catch (err) {
      toast({
        title: 'خطأ',
        description: err.message || 'حدث خطأ ما',
        variant: 'destructive',
      });
    } finally {
      setSubmitting(false);
    }
  };

  // فتح نافذة المنهج والأقسام
  const handleOpenCurriculum = async (program) => {
    setActiveProgram(program);
    setPreviewingLectureId(null);
    setCurriculumModalOpen(true);
    setSectionsLoading(true);
    try {
      const programId = program.id || program._id;
      const token = getToken();

      const res = await fetch(`${API_URL}/programs/${programId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) {
        const loaded = data.program || data.item || data;
        setActiveProgram((prev) => ({
          ...prev,
          ...loaded,
          status: loaded?.status ?? prev?.status,
        }));
      }
    } catch (err) {
      console.error('فشل في تحميل أقسام البرنامج', err);
    } finally {
      setSectionsLoading(false);
    }
  };

  // إضافة قسم جديد وتحديث الحالة فوراً
  const handleAddSection = async (e) => {
    e.preventDefault();
    if (!newSectionTitle || !activeProgram) return;

    try {
      const token = getToken();
      const programId = activeProgram._id || activeProgram.id;

      const res = await fetch(`${API_URL}/programs/${programId}/sections`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: newSectionTitle,
          order: activeProgram.sections ? activeProgram.sections.length + 1 : 1,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'فشل في إضافة القسم');

      const updatedSections = Array.isArray(data)
        ? data
        : (data.sections || [...(activeProgram.sections || []), data]);
      setActiveProgram({ ...activeProgram, sections: updatedSections });
      setNewSectionTitle('');

      toast({
        title: 'تم بنجاح',
        description: 'تم إضافة القسم بنجاح',
      });
    } catch (err) {
      toast({
        title: 'خطأ',
        description: err.message,
        variant: 'destructive',
      });
    }
  };

  const handleOpenLectureModal = (sectionId) => {
    setSelectedSectionId(sectionId);
    setLectureData({
      title: '',
      type: 'فيديو',
      duration: '10:00',
      is_preview: false,
      content: '',
    });
    setLectureFile(null);
    setLectureModalOpen(true);
  };

  // إضافة درس جديد مع إرسال media_file للباك إند وإعادة مزامنة البيانات
  const handleSaveLecture = async (e) => {
    e.preventDefault();
    if (!lectureData.title || !selectedSectionId || !activeProgram) return;

    setSubmittingLecture(true);
    try {
      const token = getToken();
      const programId = activeProgram._id || activeProgram.id;

      const dataPayload = new FormData();
      Object.keys(lectureData).forEach((key) => {
        dataPayload.append(key, lectureData[key]);
      });
      if (lectureFile) {
        dataPayload.append('media_file', lectureFile);
      }

      const res = await fetch(`${API_URL}/programs/${programId}/sections/${selectedSectionId}/lectures`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: dataPayload,
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'فشل في إضافة الدرس');

      const refreshRes = await fetch(`${API_URL}/programs/${programId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const refreshedProgram = await refreshRes.json();
      if (refreshRes.ok) {
        const loaded = refreshedProgram.program || refreshedProgram.item || refreshedProgram;
        setActiveProgram((prev) => ({
          ...prev,
          ...loaded,
          status: loaded?.status ?? prev?.status,
        }));
      }

      toast({
        title: 'تم بنجاح',
        description: 'تم إضافة الدرس بنجاح',
      });
      setLectureModalOpen(false);
    } catch (err) {
      toast({
        title: 'خطأ',
        description: err.message,
        variant: 'destructive',
      });
    } finally {
      setSubmittingLecture(false);
    }
  };

  const promptDelete = (item) => {
    setItemToDelete(item);
    setDeleteModalOpen(true);
  };

  // حذف البرنامج
  const confirmDelete = async () => {
    if (!itemToDelete) return;

    setDeleting(true);
    try {
      const token = getToken();
      const programId = itemToDelete.id || itemToDelete._id;

      const res = await fetch(`${API_URL}/programs/${programId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) throw new Error('فشل في حذف البرنامج');

      toast({
        title: 'تم الحذف',
        description: 'تم حذف البرنامج بنجاح',
      });

      setPrograms(programs.filter((p) => (p.id || p._id) !== programId));
      setDeleteModalOpen(false);
      setItemToDelete(null);
    } catch (err) {
      toast({
        title: 'خطأ',
        description: err.message,
        variant: 'destructive',
      });
    } finally {
      setDeleting(false);
    }
  };

  const statusOf = (p) => p.status || 'قيد_الانتظار';
  const stats = {
    total: programs.length,
    live: programs.filter((p) => ['منشور', 'معتمد'].includes(statusOf(p))).length,
    pending: programs.filter((p) => statusOf(p) === 'قيد_الانتظار').length,
    rejected: programs.filter((p) => statusOf(p) === 'مرفوض').length,
  };

  const filtered = programs.filter((program) => {
    const s = statusOf(program);
    if (statusTab === 'live' && !['منشور', 'معتمد'].includes(s)) return false;
    if (statusTab !== 'all' && statusTab !== 'live' && s !== statusTab) return false;
    return !search || program.title?.toLowerCase().includes(search.toLowerCase());
  });

  const tabCount = { all: stats.total, live: stats.live, 'قيد_الانتظار': stats.pending, 'مرفوض': stats.rejected };

  return (
    <div className="space-y-6 dir-rtl text-right">

      {/* رأس الصفحة */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-foreground">برامجي التدريبية</h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            أضف دوراتك وورش العمل، صمّم المنهج، وتابع حالة الاعتماد.
          </p>
        </div>
        <Button
          onClick={() => handleOpenModal()}
          className="bg-primary hover:bg-primary/90 text-primary-foreground font-extrabold rounded-xl h-10 text-xs gap-1.5 shrink-0 shadow-md cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          إضافة برنامج جديد
        </Button>
      </div>

      {/* شريط الأدوات: التبويبات + البحث */}
      <div className="bg-card rounded-2xl border border-border/60 shadow-sm p-2 flex flex-col md:flex-row md:items-center justify-between gap-2">
        <div role="tablist" className="flex items-center gap-1 overflow-x-auto">
          {STATUS_TABS.map((tab) => {
            const active = statusTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusTab(tab.key)}
                className={cn(
                  'px-3.5 h-9 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer flex items-center gap-2',
                  active ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                )}
              >
                {tab.label}
                <span className={cn(
                  'min-w-5 h-5 px-1.5 rounded-full text-[10px] flex items-center justify-center',
                  active ? 'bg-white/20 text-white' : 'bg-secondary text-foreground/70'
                )}>
                  {loading ? '–' : tabCount[tab.key]}
                </span>
              </button>
            );
          })}
        </div>
        <div className="relative w-full md:w-64">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث باسم البرنامج..."
            className="pr-9 pl-3 h-9 text-xs border-border/60 bg-secondary/40 rounded-xl text-right"
          />
        </div>
      </div>

      {/* قائمة البرامج */}
      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="bg-card rounded-2xl border border-border/60 p-4 flex gap-4 animate-pulse">
              <div className="w-28 h-20 rounded-xl bg-secondary shrink-0" />
              <div className="flex-1 space-y-2.5 py-1">
                <div className="h-4 w-1/3 bg-secondary rounded" />
                <div className="h-3 w-1/2 bg-secondary rounded" />
                <div className="h-3 w-1/4 bg-secondary rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-card rounded-2xl border border-dashed border-border p-10 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
            <BookOpen className="w-7 h-7" />
          </div>
          <h3 className="font-extrabold text-foreground">
            {programs.length === 0 ? 'لا توجد برامج بعد' : 'لا توجد نتائج مطابقة'}
          </h3>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">
            {programs.length === 0
              ? 'أضف برنامجك الأول، ثم أضف له الأقسام والدروس. سيُرسل للإدارة للاعتماد قبل ظهوره للطلاب.'
              : 'جرّب تبويباً آخر أو كلمة بحث مختلفة.'}
          </p>
          {programs.length === 0 ? (
            <Button
              onClick={() => handleOpenModal()}
              className="bg-primary hover:bg-primary/90 text-primary-foreground font-bold rounded-xl h-9 text-xs gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              إضافة برنامج
            </Button>
          ) : (
            <Button
              variant="outline"
              onClick={() => { setSearch(''); setStatusTab('all'); }}
              className="rounded-xl h-9 text-xs font-bold cursor-pointer"
            >
              عرض كل البرامج
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((program) => {
            const programId = program.id || program._id;
            const status = statusOf(program);
            const meta = getStatusMeta(status);
            const StatusIcon = meta.icon;
            const coverUrl = resolveAssetUrl(program.image_url || '');
            const sectionsCount = (program.sections || []).length;
            const lecturesCount = countLectures(program);
            const isRejected = status === 'مرفوض';
            const noContent = lecturesCount === 0;

            const statusHint =
              status === 'منشور' || status === 'معتمد' ? 'معتمد وظاهر للطلاب'
              : status === 'قيد_الانتظار' ? 'قيد مراجعة الإدارة'
              : status === 'مسودة' ? 'مسودة غير مرسلة'
              : 'غير معتمد — عدّله وأعد إرساله للاعتماد';

            return (
              <article
                key={programId}
                className={cn(
                  'bg-card rounded-2xl border shadow-sm hover:shadow-md transition p-3 sm:p-4',
                  isRejected ? 'border-rose-200' : 'border-border/60 hover:border-primary/30'
                )}
              >
                <div className="flex flex-col md:flex-row md:items-center gap-4">
                  <div className="flex gap-3 sm:gap-4 flex-1 min-w-0">
                  {/* الصورة */}
                  <div className="w-20 h-16 sm:w-32 sm:h-20 rounded-xl overflow-hidden bg-primary/10 shrink-0 border border-border/40">
                    {coverUrl ? (
                      <img src={coverUrl} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-primary">
                        <BookOpen className="w-7 h-7" />
                      </div>
                    )}
                  </div>

                  {/* المعلومات */}
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-extrabold text-foreground text-sm sm:text-base truncate">{program.title}</h3>
                      {!['منشور', 'معتمد'].includes(status) && (
                        <span className={cn(
                          'inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full border shrink-0',
                          meta.cls
                        )}>
                          <StatusIcon className="w-3 h-3" />
                          {meta.label}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                      <span className="font-extrabold text-primary">
                        {program.price > 0 ? <bdi>{program.price} {program.currency || 'RWF'}</bdi> : 'مجاني'}
                      </span>
                      <span className="inline-flex items-center gap-1"><Tag className="w-3 h-3" />{pretty(program.type || 'دورة_تدريبية')}</span>
                      <span className="inline-flex items-center gap-1"><MonitorPlay className="w-3 h-3" />{pretty(program.modality || 'عن_بعد')}</span>
                      {program.date && (
                        <span className="inline-flex items-center gap-1"><Calendar className="w-3 h-3" /><bdi>{program.date}</bdi></span>
                      )}
                      {program.capacity ? (
                        <span className="inline-flex items-center gap-1"><Users className="w-3 h-3" />{program.capacity} مقعد</span>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                      <span className="text-muted-foreground">{statusHint}</span>
                      <span className="text-border">|</span>
                      {noContent ? (
                        <span className="inline-flex items-center gap-1 font-bold text-amber-700">
                          <AlertCircle className="w-3 h-3" />
                          لم تُضف دروس بعد
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-semibold text-foreground/70">
                          <Layers className="w-3 h-3" />
                          {sectionsCount} قسم · {lecturesCount} درس
                        </span>
                      )}
                    </div>

                    {isRejected && program.rejection_reason && (
                      <p className="text-[11px] text-rose-700">
                        <span className="font-bold">سبب الرفض:</span> {program.rejection_reason}
                      </p>
                    )}
                  </div>
                  </div>

                  {/* الإجراءات */}
                  <div className="flex items-center gap-2 shrink-0 md:border-r md:border-border/50 md:pr-4">
                    <Button
                      size="sm"
                      onClick={() => handleOpenCurriculum(program)}
                      className={cn(
                        'h-9 px-3.5 text-xs font-bold rounded-xl gap-1.5 cursor-pointer flex-1 md:flex-none whitespace-nowrap',
                        noContent
                          ? 'bg-primary hover:bg-primary/90 text-primary-foreground'
                          : 'bg-primary/10 text-primary hover:bg-primary/15'
                      )}
                    >
                      <Layers className="w-4 h-4" />
                      {noContent ? 'أضف الدروس' : 'إدارة المنهج'}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleOpenModal(program)}
                      className={cn(
                        'h-9 px-3.5 text-xs font-bold rounded-xl gap-1.5 cursor-pointer flex-1 md:flex-none whitespace-nowrap',
                        isRejected && 'border-rose-300 text-rose-700 hover:bg-rose-50'
                      )}
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      {isRejected ? 'تعديل وإعادة إرسال' : 'تعديل'}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      title="حذف البرنامج"
                      aria-label="حذف البرنامج"
                      onClick={() => promptDelete(program)}
                      className="h-9 w-9 p-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-xl cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* نافذة إضافة أو تعديل البرنامج */}
      {modalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-card text-card-foreground rounded-3xl border border-border/50 max-w-3xl w-full p-6 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto text-right">
            <div className="flex items-center justify-between pb-3 border-b border-border/50 sticky top-0 bg-card z-10">
              <div className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                  {editingItem ? <Edit2 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                </span>
                <div>
                  <h2 className="font-extrabold text-foreground text-base">
                    {editingItem ? 'تعديل البرنامج التدريبي' : 'إضافة برنامج تدريبي جديد'}
                  </h2>
                  <p className="text-[11px] text-muted-foreground">يُرسل البرنامج للإدارة للمراجعة بعد الحفظ</p>
                </div>
              </div>
              <button type="button" onClick={() => setModalOpen(false)} className="text-muted-foreground hover:text-foreground cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-bold text-foreground">عنوان البرنامج *</Label>
                  <Input
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    className="h-10 text-xs font-semibold rounded-xl text-right bg-secondary/40 border-border/60"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-bold text-foreground">نوع البرنامج</Label>
                  <select
                    value={formData.type}
                    onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl border border-border/60 bg-secondary/40 text-xs font-semibold text-foreground text-right"
                  >
                    <option value="دورة_تدريبية">دورة تدريبية</option>
                    <option value="ورشة_عمل">ورشة عمل</option>
                  </select>
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-bold text-foreground">طريقة الحضور</Label>
                  <select
                    value={formData.modality}
                    onChange={(e) => setFormData({ ...formData, modality: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl border border-border/60 bg-secondary/40 text-xs font-semibold text-foreground text-right"
                  >
                    <option value="عن_بعد">عن بعد</option>
                    <option value="حضوري">حضوري</option>
                    <option value="مختلط">مختلط</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs font-bold text-foreground">السعر</Label>
                  <Input
                    type="number"
                    value={formData.price}
                    onChange={(e) => setFormData({ ...formData, price: Number(e.target.value) })}
                    className="h-10 text-xs font-semibold rounded-xl text-right bg-secondary/40 border-border/60"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs font-bold text-foreground">العملة</Label>
                  <Input
                    value={formData.currency}
                    onChange={(e) => setFormData({ ...formData, currency: e.target.value })}
                    className="h-10 text-xs font-semibold rounded-xl text-right bg-secondary/40 border-border/60"
                  />
                </div>
              </div>

              {/* رفع صورة الغلاف */}
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-foreground">صورة الغلاف</Label>
                <div className="flex items-center gap-4">
                  {imagePreview && (
                    <img src={imagePreview} alt="معاينة" className="w-28 h-20 rounded-xl object-cover border border-border/60 shrink-0" />
                  )}
                  <label className="flex-1 flex flex-col items-center justify-center border-2 border-dashed border-border/70 hover:border-primary rounded-2xl p-4 cursor-pointer bg-secondary/30 transition-all">
                    <Upload className="w-5 h-5 text-muted-foreground mb-1" />
                    <span className="text-[11px] font-bold text-foreground/80">
                      {imageFile ? imageFile.name : 'اختر صورة الغلاف'}
                    </span>
                    <input type="file" accept="image/*" onChange={handleImageChange} className="hidden" />
                  </label>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-bold text-foreground">الوصف *</Label>
                  <textarea
                    rows={3}
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="w-full p-2.5 text-xs font-semibold rounded-xl border border-border/60 bg-secondary/40 focus:outline-none focus:ring-2 focus:ring-primary text-right text-foreground"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-bold text-foreground">الفئة المستهدفة</Label>
                  <textarea
                    rows={3}
                    value={formData.audience}
                    onChange={(e) => setFormData({ ...formData, audience: e.target.value })}
                    className="w-full p-2.5 text-xs font-semibold rounded-xl border border-border/60 bg-secondary/40 focus:outline-none focus:ring-2 focus:ring-primary text-right text-foreground"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-bold text-foreground">التاريخ</Label>
                  <Input
                    value={formData.date}
                    onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                    placeholder="مثال: 2026-11-15"
                    className="h-10 text-xs font-semibold rounded-xl text-right bg-secondary/40 border-border/60"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-bold text-foreground">الوقت</Label>
                  <Input
                    value={formData.time}
                    onChange={(e) => setFormData({ ...formData, time: e.target.value })}
                    placeholder="مثال: 17:00"
                    className="h-10 text-xs font-semibold rounded-xl text-right bg-secondary/40 border-border/60"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-bold text-foreground">عدد المقاعد</Label>
                  <Input
                    type="number"
                    min={1}
                    value={formData.capacity}
                    onChange={(e) => setFormData({ ...formData, capacity: Number(e.target.value) })}
                    placeholder="مثال: 30"
                    className="h-10 text-xs font-semibold rounded-xl text-right bg-secondary/40 border-border/60"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-bold text-foreground">المدة</Label>
                  <Input
                    value={formData.duration}
                    onChange={(e) => setFormData({ ...formData, duration: e.target.value })}
                    placeholder="مثال: 4 أسابيع"
                    className="h-10 text-xs font-semibold rounded-xl text-right bg-secondary/40 border-border/60"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border/50">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setModalOpen(false)}
                  className="h-10 rounded-xl text-xs font-bold cursor-pointer"
                >
                  إلغاء
                </Button>
                <Button
                  type="submit"
                  disabled={submitting}
                  className="bg-primary hover:bg-primary/90 text-primary-foreground h-10 rounded-xl text-xs font-bold px-5 gap-2 cursor-pointer"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  حفظ وإرسال للاعتماد
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* نافذة إدارة المنهج والأقسام والدروس للمدرب */}
      {curriculumModalOpen && activeProgram && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-card text-card-foreground rounded-3xl border border-border/50 max-w-3xl w-full p-6 space-y-6 shadow-2xl max-h-[92vh] overflow-y-auto text-right">

            <div className="flex items-center justify-between pb-3 border-b border-border/50 sticky top-0 bg-card z-10">
              <div className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Layers className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                <h2 className="font-extrabold text-foreground text-base">
                  إدارة أقسام ودروس البرنامج
                </h2>
                <p className="text-xs text-muted-foreground font-medium truncate max-w-md">
                  {activeProgram.title}
                </p>
                </div>
              </div>
              <button type="button" onClick={() => setCurriculumModalOpen(false)} className="text-muted-foreground hover:text-foreground cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* نموذج إضافة قسم جديد للمدرب */}
            <form onSubmit={handleAddSection} className="p-4 rounded-2xl bg-secondary/35 border border-border/50 space-y-3">
              <h3 className="text-xs font-extrabold text-foreground">
                + إضافة قسم جديد للبرنامج
              </h3>
              <div className="grid sm:grid-cols-2 gap-3">
                <Input
                  value={newSectionTitle}
                  onChange={(e) => setNewSectionTitle(e.target.value)}
                  placeholder="عنوان القسم الجديد"
                  className="h-9 text-xs font-semibold rounded-xl bg-card border-border/60 text-right"
                  required
                />
              </div>
              <div className="flex justify-end">
                <Button type="submit" className="bg-primary hover:bg-primary/90 text-primary-foreground h-9 rounded-xl text-xs font-bold px-4 gap-1 cursor-pointer">
                  <PlusCircle className="w-3.5 h-3.5" />
                  إضافة القسم
                </Button>
              </div>
            </form>

            {/* قائمة الأقسام والدروس مع معاينة الفيديو والملفات داخل النافذة */}
            <div className="space-y-4">
              {sectionsLoading ? (
                <div className="py-12 text-center">
                  <Loader2 className="w-6 h-6 animate-spin mx-auto text-primary" />
                </div>
              ) : !activeProgram.sections || activeProgram.sections.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground text-xs font-semibold">
                  لا توجد أقسام مضافة بعد. أضف قسماً أعلاه.
                </div>
              ) : (
                activeProgram.sections.map((section, idx) => (
                  <div key={section._id || idx} className="border border-border/60 rounded-2xl p-4 space-y-3 bg-card shadow-xs">
                    <div className="flex items-center justify-between border-b border-border/40 pb-2">
                      <div className="font-extrabold text-xs text-foreground flex items-center gap-2">
                        <span className="w-6 h-6 rounded-lg bg-primary/10 text-primary flex items-center justify-center text-xs font-black">
                          {idx + 1}
                        </span>
                        <span>{section.title}</span>
                      </div>
                      <Button
                        size="sm"
                        onClick={() => handleOpenLectureModal(section._id)}
                        className="h-8 px-3 text-[11px] font-bold rounded-xl bg-primary/10 text-primary hover:bg-primary/20 gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        إضافة درس / محاضرة
                      </Button>
                    </div>

                    {/* قائمة الدروس داخل القسم */}
                    <div className="space-y-2 pr-2 sm:pr-6">
                      {!section.lectures || section.lectures.length === 0 ? (
                        <p className="text-[11px] text-muted-foreground italic">
                          لا توجد دروس مضافة في هذا القسم.
                        </p>
                      ) : (
                        section.lectures.map((lec, lIdx) => {
                          const lecKey = lec._id || `${idx}-${lIdx}`;
                          const lecUrl = getLectureMediaUrl(lec);
                          const isPreviewOpen = previewingLectureId === lecKey;
                          const canPlayVideo = isVideoMedia(lec, lecUrl);
                          const canShowImage = isImageMedia(lec, lecUrl);

                          return (
                            <div
                              key={lecKey}
                              className="p-2.5 rounded-xl bg-secondary/35 border border-border/40 text-xs space-y-2.5"
                            >
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div className="flex items-center gap-2 font-semibold text-foreground flex-wrap">
                                  {canPlayVideo ? (
                                    <Video className="w-3.5 h-3.5 text-primary shrink-0" />
                                  ) : (
                                    <FileText className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                  )}
                                  <span>{lec.title}</span>
                                  {lec.is_preview && (
                                    <span className="bg-emerald-500/15 text-emerald-700 text-[9px] font-extrabold px-2 py-0.5 rounded">
                                      معاينة مجانية
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-2">
                                  {lecUrl && (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      onClick={() =>
                                        setPreviewingLectureId(isPreviewOpen ? null : lecKey)
                                      }
                                      className="h-7 px-2.5 text-[11px] font-bold rounded-lg border-primary/30 text-primary hover:bg-primary/10 gap-1 cursor-pointer"
                                    >
                                      {isPreviewOpen ? (
                                        <>
                                          <EyeOff className="w-3 h-3" />
                                          <span>إخفاء المعاينة</span>
                                        </>
                                      ) : (
                                        <>
                                          <Eye className="w-3 h-3" />
                                          <span>مشاهدة المرفق</span>
                                        </>
                                      )}
                                    </Button>
                                  )}
                                  <span className="text-[10px] bg-secondary text-foreground px-2 py-0.5 rounded font-bold uppercase shrink-0">
                                    {lec.type} ({lec.duration || '0:00'})
                                  </span>
                                </div>
                              </div>

                              {isPreviewOpen && lecUrl && (
                                <div className="rounded-xl overflow-hidden border border-border/60 bg-black/90 p-2">
                                  {canPlayVideo ? (
                                    <video
                                      src={lecUrl}
                                      controls
                                      className="w-full max-h-72 rounded-lg mx-auto"
                                    />
                                  ) : canShowImage ? (
                                    <img
                                      src={lecUrl}
                                      alt={lec.title}
                                      className="w-full max-h-72 object-contain rounded-lg mx-auto"
                                    />
                                  ) : (
                                    <div className="p-3 text-white text-xs space-y-1">
                                      <div className="font-bold">رابط الملف المرفوع:</div>
                                      <div className="break-all text-white/80">{lecUrl}</div>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="flex justify-end pt-3 border-t border-border/50">
              <Button
                type="button"
                onClick={() => setCurriculumModalOpen(false)}
                className="bg-primary hover:bg-primary/90 text-primary-foreground h-10 rounded-xl text-xs font-bold px-6 cursor-pointer"
              >
                تم / إغلاق
              </Button>
            </div>

          </div>
        </div>
      )}

      {/* نافذة إضافة درس أو محاضرة */}
      {lectureModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-card text-card-foreground rounded-3xl border border-border/50 max-w-md w-full p-6 space-y-4 shadow-2xl text-right">
            <div className="flex items-center justify-between pb-3 border-b border-border/50">
              <h3 className="font-extrabold text-foreground text-sm">
                إضافة درس أو محاضرة جديدة
              </h3>
              <button type="button" onClick={() => setLectureModalOpen(false)} className="text-muted-foreground hover:text-foreground cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveLecture} className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs font-bold text-foreground">عنوان الدرس *</Label>
                <Input
                  value={lectureData.title}
                  onChange={(e) => setLectureData({ ...lectureData, title: e.target.value })}
                  className="h-9 text-xs font-semibold rounded-xl text-right bg-secondary/40 border-border/60"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-bold text-foreground">نوع المحتوى</Label>
                  <select
                    value={lectureData.type}
                    onChange={(e) => setLectureData({ ...lectureData, type: e.target.value })}
                    className="w-full h-9 px-3 rounded-xl border border-border/60 bg-secondary/40 text-xs font-semibold text-foreground text-right"
                  >
                    <option value="فيديو">فيديو</option>
                    <option value="ملف_pdf">ملف PDF</option>
                    <option value="نص">نص مقالي</option>
                    <option value="صورة">صورة</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs font-bold text-foreground">المدة (مثال: 12:30)</Label>
                  <Input
                    value={lectureData.duration}
                    onChange={(e) => setLectureData({ ...lectureData, duration: e.target.value })}
                    className="h-9 text-xs font-semibold rounded-xl text-right bg-secondary/40 border-border/60"
                  />
                </div>
              </div>

              {lectureData.type !== 'نص' && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-foreground">ملف الوسائط (فيديو، صورة، أو مستند)</Label>
                  <label className="flex flex-col items-center justify-center border-2 border-dashed border-border/70 hover:border-primary rounded-xl p-3 cursor-pointer bg-secondary/30 transition-all">
                    {lectureFile && lectureFile.type?.startsWith('image/') ? (
                      <ImageIcon className="w-4 h-4 text-primary mb-1" />
                    ) : (
                      <Upload className="w-4 h-4 text-muted-foreground mb-1" />
                    )}
                    <span className="text-[11px] font-bold text-foreground/80 truncate max-w-[260px]">
                      {lectureFile ? lectureFile.name : 'اختر ملف للإرسال'}
                    </span>
                    <input
                      type="file"
                      onChange={(e) => setLectureFile(e.target.files?.[0] || null)}
                      className="hidden"
                    />
                  </label>
                </div>
              )}

              {lectureData.type === 'نص' && (
                <div className="space-y-1">
                  <Label className="text-xs font-bold text-foreground">محتوى النص</Label>
                  <textarea
                    rows={3}
                    value={lectureData.content}
                    onChange={(e) => setLectureData({ ...lectureData, content: e.target.value })}
                    className="w-full p-2.5 text-xs font-semibold rounded-xl border border-border/60 bg-secondary/40 focus:outline-none focus:ring-2 focus:ring-primary text-right text-foreground"
                  />
                </div>
              )}

              <div className="flex items-center gap-2.5 py-1">
                <input
                  type="checkbox"
                  id="trainer_lecture_is_preview"
                  checked={lectureData.is_preview}
                  onChange={(e) => setLectureData({ ...lectureData, is_preview: e.target.checked })}
                  className="w-4 h-4 rounded border-border text-primary focus:ring-primary cursor-pointer"
                />
                <Label htmlFor="trainer_lecture_is_preview" className="text-xs font-bold text-foreground cursor-pointer">
                  جعل هذا الدرس معاينة مجانية (متاح للجميع)
                </Label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border/50">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setLectureModalOpen(false)}
                  className="h-9 rounded-xl text-xs font-bold cursor-pointer"
                >
                  إلغاء
                </Button>
                <Button
                  type="submit"
                  disabled={submittingLecture}
                  className="bg-primary hover:bg-primary/90 text-primary-foreground h-9 rounded-xl text-xs font-bold px-4 gap-2 cursor-pointer"
                >
                  {submittingLecture && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  حفظ الدرس
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* نافذة تأكيد الحذف */}
      {deleteModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card text-card-foreground rounded-3xl border border-border/50 max-w-sm w-full p-6 shadow-2xl relative space-y-4 text-center">
            <div className="w-12 h-12 rounded-full bg-destructive/15 text-destructive flex items-center justify-center mx-auto mb-2">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="font-extrabold text-foreground text-base">
              حذف البرنامج التدريبي
            </h3>
            <p className="text-xs text-muted-foreground">
              سيتم حذف «{itemToDelete?.title}» مع كل أقسامه ودروسه. لا يمكن التراجع عن هذا الإجراء.
            </p>
            <div className="flex items-center gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDeleteModalOpen(false)}
                className="flex-1 rounded-xl text-xs font-bold cursor-pointer"
              >
                إلغاء
              </Button>
              <Button
                type="button"
                disabled={deleting}
                onClick={confirmDelete}
                className="flex-1 bg-destructive hover:bg-destructive/90 text-white rounded-xl text-xs font-bold gap-2 cursor-pointer"
              >
                {deleting && <Loader2 className="w-4 h-4 animate-spin" />}
                حذف نهائي
              </Button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}