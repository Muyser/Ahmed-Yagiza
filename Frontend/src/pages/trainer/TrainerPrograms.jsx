import React, { useState, useEffect } from 'react';
import {
  Plus, Search, Edit2, Trash2, BookOpen,
  Loader2, X, CheckCircle2, AlertCircle, Upload,
  AlertTriangle, Layers, Video, FileText, PlusCircle, XCircle,
  Image as ImageIcon, Eye, EyeOff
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

export default function TrainerPrograms() {
  const [programs, setPrograms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [search, setSearch] = useState('');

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
      Object.keys(formData).forEach((key) => {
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

  const filtered = programs.filter((program) =>
    !search || program.title?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6 dir-rtl text-right">

      {/* رأس الصفحة */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/50">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-foreground">
            برامجي التدريبية
          </h1>
          <p className="text-xs sm:text-sm font-medium text-muted-foreground mt-1">
            إضافة وإدارة دوراتك وورش العمل الخاصة بك، تصميم المناهج، ومتابعة حالات الاعتماد.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative max-w-xs w-full">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث في برامجي..."
              className="pr-9 pl-3 h-10 text-xs sm:text-sm font-semibold border-border/60 bg-secondary/40 focus-visible:ring-2 focus-visible:ring-primary rounded-xl text-right"
            />
          </div>

          <Button
            onClick={() => handleOpenModal()}
            className="bg-primary hover:bg-primary/90 text-primary-foreground font-extrabold rounded-xl h-10 text-xs gap-1.5 shrink-0 shadow-md cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            إضافة برنامج جديد
          </Button>
        </div>
      </div>

      {/* جدول عرض برامج المدرب فقط */}
      <div className="bg-card rounded-2xl border border-border/50 overflow-hidden shadow-md">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs sm:text-sm">
            <thead className="bg-secondary/60 text-muted-foreground text-[11px] font-bold uppercase tracking-wider border-b border-border/40">
              <tr>
                <th className="px-4 py-3.5 text-right">البرنامج</th>
                <th className="px-4 py-3.5 text-right">النوع والطريقة</th>
                <th className="px-4 py-3.5 text-right">السعر</th>
                <th className="px-4 py-3.5 text-right">المحتوى والدروس</th>
                <th className="px-4 py-3.5 text-right">الحالة</th>
                <th className="px-4 py-3.5 text-left">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40 font-medium text-foreground">
              {loading ? (
                <tr>
                  <td colSpan={6} className="text-center py-12">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto text-primary" />
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-12 text-muted-foreground font-semibold text-xs">
                    ليس لديك أي برامج تدريبية مضافة حتى الآن.
                  </td>
                </tr>
              ) : (
                filtered.map((program) => {
                  const programId = program.id || program._id;
                  const status = program.status;
                  const isPublished = status === 'منشور';
                  const isApproved = status === 'معتمد';
                  const isPending = status === 'قيد_الانتظار';
                  const isRejected = status === 'مرفوض';
                  const coverUrl = resolveAssetUrl(program.image_url || '');

                  return (
                    <tr key={programId} className="hover:bg-secondary/35 transition-colors">
                      <td className="px-4 py-3.5 font-bold">
                        <div className="flex items-center gap-3">
                          {coverUrl ? (
                            <img src={coverUrl} alt="" className="w-9 h-9 rounded-lg object-cover shrink-0 border border-border/50" />
                          ) : (
                            <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary font-black text-xs flex items-center justify-center shrink-0">
                              <BookOpen className="w-4 h-4" />
                            </div>
                          )}
                          <div>
                            <div className="truncate max-w-[240px] text-foreground">{program.title}</div>
                            <div className="text-[10px] text-muted-foreground font-medium truncate">{program.date || ''}</div>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-primary/10 text-primary capitalize">
                          {program.modality || 'عن_بعد'}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 text-primary font-extrabold">
                        {program.price > 0 ? `${program.price} ${program.currency || 'RWF'}` : 'مجاني'}
                      </td>

                      <td className="px-4 py-3.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleOpenCurriculum(program)}
                          className="h-7 px-2.5 text-[11px] font-bold rounded-lg border-primary/30 text-primary hover:bg-primary/10 gap-1.5 cursor-pointer"
                        >
                          <Layers className="w-3.5 h-3.5" />
                          الأقسام والدروس
                        </Button>
                      </td>

                      <td className="px-4 py-3.5">
                        <span className={cn(
                          'inline-flex items-center gap-1 text-[10px] font-extrabold px-2.5 py-0.5 rounded-md capitalize',
                          isPublished && 'bg-emerald-500/15 text-emerald-700',
                          isApproved && 'bg-blue-500/15 text-blue-700',
                          isPending && 'bg-amber-500/15 text-amber-700',
                          isRejected && 'bg-destructive/15 text-destructive',
                        )}>
                          {isPublished && <CheckCircle2 className="w-3 h-3" />}
                          {isPending && <AlertCircle className="w-3 h-3" />}
                          {isRejected && <XCircle className="w-3 h-3" />}
                          {status || 'قيد_الانتظار'}
                        </span>
                        {isRejected && program.rejection_reason && (
                          <div className="text-[10px] text-destructive mt-0.5">السبب: {program.rejection_reason}</div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-left">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleOpenModal(program)}
                            className="h-8 w-8 p-0 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-lg cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => promptDelete(program)}
                            className="h-8 w-8 p-0 text-destructive/80 hover:text-destructive hover:bg-destructive/10 rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* نافذة إضافة أو تعديل البرنامج */}
      {modalOpen && (
        <div className="fixed inset-0 bg-foreground/45 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-card text-card-foreground rounded-3xl border border-border/50 max-w-3xl w-full p-6 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto text-right">
            <div className="flex items-center justify-between pb-3 border-b border-border/50 sticky top-0 bg-card z-10">
              <h2 className="font-extrabold text-foreground text-base">
                {editingItem ? 'تعديل البرنامج التدريبي' : 'إضافة برنامج تدريبي جديد'}
              </h2>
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
                    <img src={imagePreview} alt="معاينة" className="w-16 h-16 rounded-xl object-cover border border-border/60 shrink-0" />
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

              <div className="grid sm:grid-cols-3 gap-3">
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
        <div className="fixed inset-0 bg-foreground/45 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-card text-card-foreground rounded-3xl border border-border/50 max-w-3xl w-full p-6 space-y-6 shadow-2xl max-h-[92vh] overflow-y-auto text-right">

            <div className="flex items-center justify-between pb-3 border-b border-border/50 sticky top-0 bg-card z-10">
              <div>
                <h2 className="font-extrabold text-foreground text-base">
                  إدارة أقسام ودروس البرنامج
                </h2>
                <p className="text-xs text-muted-foreground font-medium truncate max-w-md">
                  {activeProgram.title}
                </p>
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
        <div className="fixed inset-0 bg-foreground/50 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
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
        <div className="fixed inset-0 z-50 bg-foreground/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-card text-card-foreground rounded-3xl border border-border/50 max-w-sm w-full p-6 shadow-2xl relative space-y-4 text-center">
            <div className="w-12 h-12 rounded-full bg-destructive/15 text-destructive flex items-center justify-center mx-auto mb-2">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="font-extrabold text-foreground text-base">
              حذف البرنامج التدريبي
            </h3>
            <p className="text-xs text-muted-foreground">
              هل أنت متأكد من رغبتك في حذف هذا البرنامج؟ لا يمكن التراجع عن هذا الإجراء.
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