import React, { useState, useEffect } from 'react';
import {
  Plus, Search, Edit2, Trash2, BookOpen,
  Loader2, X, CheckCircle2, AlertCircle, Upload,
  AlertTriangle, Layers, Video, FileText, PlusCircle, Globe, XCircle,
  Image as ImageIcon, Eye, EyeOff, Lock, Unlock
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

const getUserInfo = () => {
  try {
    return JSON.parse(localStorage.getItem('userInfo') || '{}');
  } catch {
    return {};
  }
};

// السماح للمدير بالتحكم في التسجيل (فتح / إغلاق / إبقاء مفتوحاً) عند الإضافة والتعديل
const canManageProgramRegistration = (program = {}) => {
  const userInfo = getUserInfo();
  const role = String(userInfo.role || userInfo.user?.role || 'admin').toLowerCase();
  return role === 'admin';
};

const canAdminUpdateProgram = (program = {}) => {
  const userInfo = getUserInfo();

  if (program?.status === 'معتمد') {
    return false;
  }

  if (
    program?.can_edit === false ||
    program?.canEdit === false ||
    program?.is_editable === false ||
    program?.allow_admin_update === false ||
    program?.read_only === true ||
    program?.readOnly === true
  ) {
    return false;
  }

  if (Array.isArray(userInfo?.permissions) && userInfo.permissions.includes('programs.view_only')) {
    return false;
  }

  if (userInfo?.canEditPrograms === false || userInfo?.can_edit_programs === false) {
    return false;
  }

  return true;
};

// هل البرنامج خاص بالمدير (وليس برنامج مدرب)؟
const isAdminOwnProgram = (program = {}) => {
  const userInfo = getUserInfo();
  const user = userInfo.user || userInfo;
  const toId = (value) => String(value?._id || value?.id || value || '');
  const myId = toId(user._id || user.id);

  const ownerRole = String(
    program.created_by_role || program.creator_role || program.created_by?.role || program.trainer_id?.role || ''
  ).toLowerCase();
  if (ownerRole) return ownerRole === 'admin';

  const owners = [program.trainer_id, program.created_by, program.owner_id, program.user_id].filter(Boolean);
  if (myId && owners.some((owner) => toId(owner) === myId)) return true;

  const trainerName = String(program.trainer_name || '').trim();
  if (!trainerName) return !program.trainer_id;
  const adminNames = ['الإدارة', 'المدير', user.full_name, user.fullName, user.name].filter(Boolean);
  return !program.trainer_id && adminNames.includes(trainerName);
};

const CHIPS = [
  { key: 'all', label: 'الكل' },
  { key: 'قيد_الانتظار', label: 'بانتظار الموافقة' },
  { key: 'معتمد', label: 'معتمدة' },
  { key: 'منشور', label: 'منشورة' },
  { key: 'غير_منشور', label: 'غير منشورة' },
  { key: 'مرفوض', label: 'غير معتمدة' },
];

export default function AdminPrograms() {
  const [programs, setPrograms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [togglingRegId, setTogglingRegId] = useState(null);
  const [statusBusyId, setStatusBusyId] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // تتبع الدرس المفتوح للمعاينة داخل الصفحة نفسها
  const [previewingLectureId, setPreviewingLectureId] = useState(null);

  // نافذة البرنامج
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);

  // نافذة بناء المنهج والأقسام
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

  // نافذة سبب الرفض
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [itemToReject, setItemToReject] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejecting, setRejecting] = useState(false);

  // نافذة تأكيد الحذف
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [formData, setFormData] = useState({
    title: '',
    type: 'دورة_تدريبية',
    modality: 'عن_بعد',
    description: '',
    price: 0,
    currency: 'RWF',
    audience: '',
    sort_order: 0,
    is_active: true,
    is_registration_open: true,
    location: '',
    date: '',
    time: '',
    capacity: 30,
    meeting_url: '',
    duration: '',
    outcomes: '',
    requirements: '',
    honors: '',
  });

  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');

  const getToken = () => {
    const userInfo = getUserInfo();
    return userInfo.token || localStorage.getItem('token') || '';
  };

  // جلب البرامج من المسار GET /api/programs/admin/all
  const fetchPrograms = async () => {
    try {
      const token = getToken();
      // برامج المدير غير المنشورة محفوظة في الخادم بالحالة (معتمد)
      // وبرامج المدربين المعتمدة تشمل (معتمد) و(منشور)
      const serverStatus =
        statusFilter === 'غير_منشور' ? 'معتمد' : statusFilter === 'معتمد' ? 'all' : statusFilter;
      const url = `${API_URL}/programs/admin/all${serverStatus !== 'all' ? `?status=${encodeURIComponent(serverStatus)}` : ''}`;

      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) {
        setPrograms(data.items || []);
      }
    } catch (err) {
      console.error('فشل في جلب البرامج', err);
      toast({
        title: 'خطأ',
        description: 'فشل تحميل البرامج التدريبية',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPrograms();
  }, [statusFilter]);

  const handleOpenModal = (program = null) => {
    if (program && !canAdminUpdateProgram(program)) {
      toast({
        title: 'عرض فقط',
        description: 'هذا البرنامج معتمد ولا يمكن تعديل بياناته.',
      });
      return;
    }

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
        sort_order: program.sort_order || 0,
        is_active: program.is_active !== undefined ? program.is_active : true,
        is_registration_open: program.is_registration_open !== undefined ? program.is_registration_open : true,
        location: program.location || '',
        date: program.date || '',
        time: program.time || '',
        capacity: program.capacity || 30,
        meeting_url: program.meeting_url || '',
        duration: program.duration || '',
        outcomes: Array.isArray(program.outcomes) ? program.outcomes.join('\n') : program.outcomes || '',
        requirements: Array.isArray(program.requirements) ? program.requirements.join('\n') : program.requirements || '',
        honors: Array.isArray(program.honors) ? program.honors.join('\n') : program.honors || '',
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
        sort_order: 0,
        is_active: true,
        is_registration_open: true,
        location: '',
        date: '',
        time: '',
        capacity: 30,
        meeting_url: '',
        duration: '',
        outcomes: '',
        requirements: '',
        honors: '',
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

  // حفظ البرنامج (إضافة أو تعديل) عبر POST أو PUT /api/programs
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
        description: editingItem ? 'تم تحديث البرنامج بنجاح' : 'تم إضافة البرنامج بنجاح',
      });

      setModalOpen(false);
      fetchPrograms();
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

  // فتح أو إغلاق التسجيل لبرنامج أنشأه المدير عبر PATCH /api/programs/:id/toggle-registration
  const handleToggleRegistration = async (program) => {
    const programId = program.id || program._id;
    const nextState = !(program.is_registration_open !== false);

    setTogglingRegId(programId);
    try {
      const token = getToken();
      const res = await fetch(`${API_URL}/programs/${programId}/toggle-registration`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ is_registration_open: nextState }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'فشل في تحديث حالة التسجيل');

      const updatedOpen = data.is_registration_open !== undefined ? data.is_registration_open : nextState;
      setPrograms((prev) =>
        prev.map((p) =>
          (p.id || p._id) === programId ? { ...p, is_registration_open: updatedOpen } : p
        )
      );

      toast({
        title: 'تم بنجاح',
        description: updatedOpen ? 'تم فتح التسجيل في البرنامج' : 'تم إغلاق التسجيل في البرنامج',
      });
    } catch (err) {
      toast({
        title: 'خطأ',
        description: err.message,
        variant: 'destructive',
      });
    } finally {
      setTogglingRegId(null);
    }
  };

  // إدارة حالة البرنامج عبر POST /api/programs/admin/manage-status
  const sendStatusAction = async (program, action) => {
    const res = await fetch(`${API_URL}/programs/admin/manage-status`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${getToken()}`,
      },
      body: JSON.stringify({
        program_id: program.id || program._id,
        action,
        ...(action === 'reject' ? { reason: 'تم إلغاء اعتماد البرنامج من قبل الإدارة' } : {}),
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || data.message || 'فشل في تحديث حالة البرنامج');
  };

  const handleManageStatus = async (program, action) => {
    const programId = program.id || program._id;
    if (statusBusyId) return;
    setStatusBusyId(programId);
    try {
      await sendStatusAction(program, action);
      // برنامج المدرب: الاعتماد يجعله ظاهراً للطلاب مباشرة
      if (action === 'approve' && !isAdminOwnProgram(program)) {
        await sendStatusAction(program, 'publish');
      }
      toast({
        title: 'تم بنجاح',
        description: 'تم تحديث حالة البرنامج بنجاح',
      });
    } catch (err) {
      toast({
        title: 'خطأ',
        description: err.message,
        variant: 'destructive',
      });
    } finally {
      setStatusBusyId(null);
      fetchPrograms();
    }
  };

  // تأكيد الرفض مع إرسال السبب
  const handleConfirmReject = async (e) => {
    e.preventDefault();
    if (!rejectReason.trim() || !itemToReject) return;

    setRejecting(true);
    try {
      const token = getToken();
      const programId = itemToReject.id || itemToReject._id;

      const res = await fetch(`${API_URL}/programs/admin/manage-status`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ program_id: programId, action: 'reject', reason: rejectReason.trim() }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || data.message || 'فشل في رفض البرنامج');

      toast({
        title: 'تم الرفض',
        description: 'أصبح البرنامج غير معتمد',
      });
      setRejectModalOpen(false);
      setItemToReject(null);
      setRejectReason('');
      fetchPrograms();
    } catch (err) {
      toast({
        title: 'خطأ',
        description: err.message,
        variant: 'destructive',
      });
    } finally {
      setRejecting(false);
    }
  };

  // فتح نافذة الأقسام وجلب تفاصيل البرنامج GET /api/programs/:id
  const handleOpenCurriculum = async (program) => {
    setActiveProgram(program);
    setPreviewingLectureId(null);
    setCurriculumModalOpen(true);
    setSectionsLoading(true);
    try {
      const programId = program.id || program._id;
      const res = await fetch(`${API_URL}/programs/${programId}`);
      const data = await res.json();
      if (res.ok) {
        const loaded = data.program || data.item || data;
        setActiveProgram((prev) => ({
          ...prev,
          ...loaded,
          status: loaded?.status ?? prev?.status,
          can_edit: loaded?.can_edit ?? prev?.can_edit,
          canEdit: loaded?.canEdit ?? prev?.canEdit,
          is_editable: loaded?.is_editable ?? prev?.is_editable,
          read_only: loaded?.read_only ?? prev?.read_only,
        }));
      }
    } catch (err) {
      console.error('فشل في تحميل أقسام البرنامج', err);
    } finally {
      setSectionsLoading(false);
    }
  };

  // إضافة قسم جديد عبر POST /api/programs/:id/sections
  const handleAddSection = async (e) => {
    e.preventDefault();
    if (!newSectionTitle || !activeProgram || !canAdminUpdateProgram(activeProgram)) return;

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

      setActiveProgram({
        ...activeProgram,
        sections: Array.isArray(data) ? data : data.sections || activeProgram.sections,
      });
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
    if (!canAdminUpdateProgram(activeProgram)) return;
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

  // إضافة درس عبر POST /api/programs/:id/sections/:sectionId/lectures
  const handleSaveLecture = async (e) => {
    e.preventDefault();
    if (!lectureData.title || !selectedSectionId || !activeProgram || !canAdminUpdateProgram(activeProgram)) return;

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

      const updatedSection = await res.json();
      if (!res.ok) throw new Error(updatedSection.message || 'فشل في إضافة الدرس');

      const updatedSections = (activeProgram.sections || []).map((sec) =>
        (sec._id === selectedSectionId ? updatedSection : sec)
      );
      setActiveProgram({ ...activeProgram, sections: updatedSections });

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

  // حذف البرنامج عبر DELETE /api/programs/:id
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

  const filtered = programs.filter((program) => {
    if (statusFilter === 'غير_منشور' && !(program.status === 'معتمد' && isAdminOwnProgram(program))) return false;
    if (
      statusFilter === 'معتمد' &&
      (isAdminOwnProgram(program) || !['معتمد', 'منشور'].includes(program.status))
    ) return false;
    if (statusFilter === 'منشور' && !isAdminOwnProgram(program)) return false;

    return (
      !search ||
      program.title?.toLowerCase().includes(search.toLowerCase()) ||
      program.trainer_name?.toLowerCase().includes(search.toLowerCase())
    );
  });

  const activeProgramEditable = activeProgram ? canAdminUpdateProgram(activeProgram) : false;

  return (
    <div className="space-y-6 dir-rtl text-right">

      {/* رأس الصفحة */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/50">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-foreground">
            إدارة البرامج التدريبية
          </h1>
          <p className="text-xs sm:text-sm font-medium text-muted-foreground mt-1">
            إدارة ومراجعة برامج المدربين، الاعتماد، النشر، والتحكم في فتح أو إغلاق التسجيل.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative max-w-xs w-full">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث باسم البرنامج..."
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

      {/* أزرار الفلترة حسب الحالة */}
      <div className="flex items-center gap-2 flex-wrap pb-1">
        {CHIPS.map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => setStatusFilter(c.key)}
            className={cn(
              'rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer',
              statusFilter === c.key
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'bg-secondary/60 text-muted-foreground hover:bg-secondary hover:text-foreground'
            )}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* جدول عرض البرامج */}
      <div className="bg-card rounded-2xl border border-border/50 overflow-hidden shadow-md">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs sm:text-sm">
            <thead className="bg-secondary/60 text-muted-foreground text-[11px] font-bold uppercase tracking-wider border-b border-border/40">
              <tr>
                <th className="px-4 py-3.5 text-right">البرنامج</th>
                <th className="px-4 py-3.5 text-right">المدرب</th>
                <th className="px-4 py-3.5 text-right">النوع والطريقة</th>
                <th className="px-4 py-3.5 text-right">السعر</th>
                <th className="px-4 py-3.5 text-right">التسجيل</th>
                <th className="px-4 py-3.5 text-right">المحتوى والدروس</th>
                <th className="px-4 py-3.5 text-right">الحالة</th>
                <th className="px-4 py-3.5 text-left">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40 font-medium text-foreground">
              {loading ? (
                <tr>
                  <td colSpan={8} className="text-center py-12">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto text-primary" />
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-12 text-muted-foreground font-semibold text-xs">
                    لا توجد برامج مطابقة لمعايير البحث.
                  </td>
                </tr>
              ) : (
                filtered.map((program) => {
                  const programId = program.id || program._id;
                  const title = program.title;
                  const status = program.status;
                  const isPublished = status === 'منشور';
                  const isTrainerProgram = !isAdminOwnProgram(program);
                  const isApproved = status === 'معتمد';
                  // برنامج المدير المعتمد وغير المنشور يظهر (غير منشورة)
                  const isUnpublished = isApproved && !isTrainerProgram;
                  // برنامج المدرب: معتمد أو غير معتمد فقط
                  const isTrainerApproved = isTrainerProgram && (isApproved || isPublished);
                  const isPending = status === 'قيد_الانتظار';
                  const isRejected = status === 'مرفوض';
                  const isRegOpen = program.is_registration_open !== false;
                  const canToggleReg = canManageProgramRegistration(program);
                  const coverUrl = resolveAssetUrl(program.image_url || '');
                  const canEditRow = canAdminUpdateProgram(program);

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
                            <div className="truncate max-w-[220px] text-foreground">{title}</div>
                            <div className="text-[10px] text-muted-foreground font-medium truncate">{program.date || ''}</div>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-foreground/85 font-semibold">
                        {program.trainer_name || 'الإدارة'}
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
                        {canToggleReg ? (
                          <button
                            type="button"
                            disabled={togglingRegId === programId}
                            onClick={() => handleToggleRegistration(program)}
                            className={cn(
                              'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-extrabold border transition-all cursor-pointer',
                              isRegOpen
                                ? 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30 hover:bg-emerald-500/25'
                                : 'bg-rose-500/15 text-rose-700 border-rose-500/30 hover:bg-rose-500/25'
                            )}
                          >
                            {togglingRegId === programId ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : isRegOpen ? (
                              <Unlock className="w-3 h-3" />
                            ) : (
                              <Lock className="w-3 h-3" />
                            )}
                            <span>{isRegOpen ? 'التسجيل مفتوح (إغلاق)' : 'التسجيل مغلق (فتح)'}</span>
                          </button>
                        ) : (
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[10px] font-bold',
                              isRegOpen
                                ? 'bg-emerald-500/10 text-emerald-700'
                                : 'bg-rose-500/10 text-rose-700'
                            )}
                          >
                            {isRegOpen ? 'مفتوح' : 'مغلق'}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleOpenCurriculum(program)}
                          className="h-7 px-2.5 text-[11px] font-bold rounded-lg border-primary/30 text-primary hover:bg-primary/10 gap-1.5 cursor-pointer"
                        >
                          <Layers className="w-3.5 h-3.5" />
                          الأقسام والأدروس
                        </Button>
                      </td>

                      <td className="px-4 py-3.5">
                        <span className={cn(
                          'inline-flex items-center gap-1 text-[10px] font-extrabold px-2.5 py-0.5 rounded-md capitalize',
                          isPublished && 'bg-emerald-500/15 text-emerald-700',
                          isTrainerApproved && 'bg-emerald-500/15 text-emerald-700',
                          isUnpublished && 'bg-slate-500/15 text-slate-700',
                          isPending && 'bg-amber-500/15 text-amber-700',
                          isRejected && 'bg-destructive/15 text-destructive',
                        )}>
                          {(isPublished || isTrainerApproved) && <CheckCircle2 className="w-3 h-3" />}
                          {isPending && <AlertCircle className="w-3 h-3" />}
                          {isUnpublished && <EyeOff className="w-3 h-3" />}
                          {isRejected && <XCircle className="w-3 h-3" />}
                          {isUnpublished
                            ? 'غير منشورة'
                            : isTrainerApproved
                            ? 'معتمد'
                            : isRejected && isTrainerProgram
                            ? 'غير معتمد'
                            : (status || 'قيد_الانتظار').replace(/_/g, ' ')}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 text-left">
                        <div className="flex items-center justify-end gap-1.5">
                          {isPending && (
                            <>
                              <Button
                                size="sm"
                                disabled={statusBusyId === programId}
                              onClick={() => handleManageStatus(program, 'approve')}
                                className="h-7 px-2 text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg gap-1 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                اعتماد
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => { setItemToReject(program); setRejectModalOpen(true); }}
                                className="h-7 px-2 text-[11px] font-bold text-destructive hover:bg-destructive/10 border-destructive/30 rounded-lg gap-1 cursor-pointer"
                              >
                                <XCircle className="w-3 h-3" />
                                رفض
                              </Button>
                            </>
                          )}
                          {isTrainerApproved && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={statusBusyId === programId}
                              onClick={() => handleManageStatus(program, 'reject')}
                              className="h-7 px-2 text-[11px] font-bold text-destructive hover:bg-destructive/10 border-destructive/30 rounded-lg gap-1 cursor-pointer"
                            >
                              <XCircle className="w-3 h-3" />
                              إلغاء الاعتماد
                            </Button>
                          )}
                          {isTrainerProgram && isRejected && (
                            <Button
                              size="sm"
                              disabled={statusBusyId === programId}
                              onClick={() => handleManageStatus(program, 'approve')}
                              className="h-7 px-2 text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg gap-1 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              اعتماد
                            </Button>
                          )}
                          {isUnpublished && (
                            <Button
                              size="sm"
                              onClick={() => handleManageStatus(program, 'publish')}
                              className="h-7 px-2 text-[11px] font-bold bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg gap-1 cursor-pointer"
                            >
                              <Globe className="w-3 h-3" />
                              نشر
                            </Button>
                          )}
                          {isPublished && !isTrainerProgram && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleManageStatus(program, 'unpublish')}
                              className="h-7 px-2 text-[11px] font-bold text-amber-700 border-amber-500/30 hover:bg-amber-500/10 rounded-lg cursor-pointer"
                            >
                              إلغاء النشر
                            </Button>
                          )}

                          {canEditRow && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleOpenModal(program)}
                              className="h-8 w-8 p-0 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-lg cursor-pointer"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </Button>
                          )}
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

      {/* نافذة إنشاء أو تعديل البرنامج */}
      {modalOpen && (
        <div className="fixed inset-0 bg-foreground/45 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-card text-card-foreground rounded-3xl border border-border/50 max-w-3xl w-full p-6 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto text-right">
            <div className="flex items-center justify-between pb-3 border-b border-border/50 sticky top-0 bg-card z-10">
              <h2 className="font-extrabold text-foreground text-base">
                {editingItem ? 'تعديل البرنامج التدريبي' : 'إضافة برنامج جديد'}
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

              {/* اختيار حالة التسجيل (مفتوح / مغلق) عند إضافة أو تعديل البرنامج */}
              <div className="p-3.5 rounded-2xl bg-secondary/35 border border-border/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <Label htmlFor="admin_program_reg_status" className="text-xs font-extrabold text-foreground">
                    حالة التسجيل في البرنامج
                  </Label>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    اختر (مفتوح) لقبول التسجيل أو (مغلق) لإيقاف التسجيل في أي وقت، أو اتركه مفتوحاً باستمرار.
                  </p>
                </div>
                <select
                  id="admin_program_reg_status"
                  value={formData.is_registration_open ? 'open' : 'closed'}
                  onChange={(e) =>
                    setFormData({ ...formData, is_registration_open: e.target.value === 'open' })
                  }
                  className="h-10 px-3 rounded-xl border border-border/60 bg-card text-xs font-extrabold text-foreground text-right min-w-[150px]"
                >
                  <option value="open">مفتوح</option>
                  <option value="closed">مغلق</option>
                </select>
              </div>

              {/* رفع ومعاينة صورة الغلاف */}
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
                  حفظ البيانات
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* نافذة استعراض / إدارة المنهج والأقسام والدروس */}
      {curriculumModalOpen && activeProgram && (
        <div className="fixed inset-0 bg-foreground/45 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-card text-card-foreground rounded-3xl border border-border/50 max-w-3xl w-full p-6 space-y-6 shadow-2xl max-h-[92vh] overflow-y-auto text-right">

            <div className="flex items-center justify-between pb-3 border-b border-border/50 sticky top-0 bg-card z-10">
              <div>
                <h2 className="font-extrabold text-foreground text-base">
                  {activeProgramEditable ? 'إدارة أقسام ودروس البرنامج' : 'معاينة أقسام ودروس البرنامج'}
                </h2>
                <p className="text-xs text-muted-foreground font-medium truncate max-w-md">
                  {activeProgram.title}
                </p>
              </div>
              <button type="button" onClick={() => setCurriculumModalOpen(false)} className="text-muted-foreground hover:text-foreground cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* نموذج إضافة قسم جديد يظهر فقط عندما يكون البرنامج غير معتمد وقابلاً للتعديل */}
            {activeProgramEditable && (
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
            )}

            {/* قائمة الأقسام والدروس مع معاينة الفيديو/الملف مباشرة داخل النافذة */}
            <div className="space-y-4">
              {sectionsLoading ? (
                <div className="py-12 text-center">
                  <Loader2 className="w-6 h-6 animate-spin mx-auto text-primary" />
                </div>
              ) : !activeProgram.sections || activeProgram.sections.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground text-xs font-semibold">
                  لا توجد أقسام مضافة بعد.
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

                      {activeProgramEditable && (
                        <Button
                          size="sm"
                          onClick={() => handleOpenLectureModal(section._id)}
                          className="h-8 px-3 text-[11px] font-bold rounded-xl bg-primary/10 text-primary hover:bg-primary/20 gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          إضافة درس / محاضرة
                        </Button>
                      )}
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
      {lectureModalOpen && activeProgramEditable && (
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
                  id="admin_lecture_is_preview"
                  checked={lectureData.is_preview}
                  onChange={(e) => setLectureData({ ...lectureData, is_preview: e.target.checked })}
                  className="w-4 h-4 rounded border-border text-primary focus:ring-primary cursor-pointer"
                />
                <Label htmlFor="admin_lecture_is_preview" className="text-xs font-bold text-foreground cursor-pointer">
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

      {/* نافذة سبب الرفض */}
      {rejectModalOpen && (
        <div className="fixed inset-0 z-50 bg-foreground/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-card text-card-foreground rounded-3xl border border-border/50 max-w-md w-full p-6 shadow-2xl relative space-y-4 text-right">
            <h3 className="font-extrabold text-foreground text-base">
              رفض البرنامج التدريبي
            </h3>
            <p className="text-xs text-muted-foreground">
              يرجى كتابة سبب الرفض ليطّلع عليه المدرب كإشعار توضيحي.
            </p>
            <form onSubmit={handleConfirmReject} className="space-y-3">
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="اكتب السبب هنا..."
                className="w-full p-2.5 text-xs font-semibold rounded-xl border border-border/60 bg-secondary/40 focus:outline-none focus:ring-2 focus:ring-primary text-right text-foreground"
                required
              />
              <div className="flex items-center gap-3 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setRejectModalOpen(false)}
                  className="flex-1 rounded-xl text-xs font-bold cursor-pointer"
                >
                  إلغاء
                </Button>
                <Button
                  type="submit"
                  disabled={rejecting}
                  className="flex-1 bg-destructive hover:bg-destructive/90 text-white rounded-xl text-xs font-bold gap-2 cursor-pointer"
                >
                  {rejecting && <Loader2 className="w-4 h-4 animate-spin" />}
                  تأكيد الرفض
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
              حذف البرنامج
            </h3>
            <p className="text-xs text-muted-foreground">
              هل أنت متأكد من رغبتك في حذف هذا البرنامج؟ لا يمكن التراجع عن هذا الإجراء نهائياً.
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
