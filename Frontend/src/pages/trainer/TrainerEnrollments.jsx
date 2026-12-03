import React, { useState, useEffect, useCallback } from 'react';
import {
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  Eye,
  Loader2,
  Users,
  Phone,
  Mail,
  GraduationCap,
  Briefcase,
  MapPin,
  Heart,
  Calendar,
  FileImage,
  X,
  ExternalLink,
  BookOpen,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { toast } from '@/components/ui/use-toast';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const STATUS_CHIPS = [
  { key: 'all', label: 'الكل' },
  { key: 'pending_approval', label: 'بانتظار الموافقة' },
  { key: 'active', label: 'مقبول / نشط' },
  { key: 'completed', label: 'مكتمل' },
  { key: 'rejected', label: 'مرفوض' },
];

const PAYMENT_LABELS = {
  bank_transfer: 'تحويل بنكي',
  bank_transfer_sudan: 'تحويل بنكي',
  mtn_momo: 'MTN MoMo',
  free: 'مجاني',
};

const extractId = (val) => {
  if (!val) return '';
  if (typeof val === 'string' || typeof val === 'number') return String(val);
  return String(val._id || val.id || '');
};

export default function TrainerEnrollments() {
  const [enrollments, setEnrollments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [selectedEnrollment, setSelectedEnrollment] = useState(null);
  const [detailsModalOpen, setDetailsModalOpen] = useState(false);

  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [itemToReject, setItemToReject] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

  const [processingId, setProcessingId] = useState(null);

  const getUserInfo = () => {
    try {
      return JSON.parse(localStorage.getItem('userInfo') || '{}');
    } catch {
      return {};
    }
  };

  const getToken = () => {
    const userInfo = getUserInfo();
    return userInfo.token || localStorage.getItem('token') || '';
  };

  const isTrainerProgramOrWorkshop = (enrollment, trainerProgramIds, trainerUserId) => {
    const course = enrollment.course || enrollment.program || {};
    const courseType = course.type || enrollment.program_type || '';

    if (courseType && !['دورة_تدريبية', 'ورشة_عمل', 'course', 'workshop'].includes(courseType)) {
      return false;
    }

    const programId =
      extractId(enrollment.course) ||
      extractId(enrollment.program) ||
      extractId(enrollment.course_id) ||
      extractId(enrollment.program_id);

    if (programId && trainerProgramIds.size > 0 && trainerProgramIds.has(programId)) {
      return true;
    }

    const assignedTrainerId =
      extractId(course.trainer_id) ||
      extractId(course.trainer) ||
      extractId(course.instructor_id) ||
      extractId(enrollment.trainer_id);

    if (trainerUserId && assignedTrainerId && assignedTrainerId === trainerUserId) {
      return true;
    }

    return trainerProgramIds.size === 0 && !assignedTrainerId;
  };

  const fetchTrainerEnrollments = useCallback(async () => {
    try {
      const token = getToken();
      const userInfo = getUserInfo();
      const trainerUserId = extractId(userInfo._id || userInfo.id || userInfo.userId);
      const headers = { Authorization: `Bearer ${token}` };

      const [myProgramsRes, enrollmentsRes] = await Promise.all([
        fetch(`${API_URL}/programs/my-programs`, { headers }),
        fetch(`${API_URL}/enrollments/trainer`, { headers }),
      ]);

      const trainerProgramIds = new Set();
      if (myProgramsRes.ok) {
        const myProgramsData = await myProgramsRes.json();
        const myProgramsList = Array.isArray(myProgramsData)
          ? myProgramsData
          : myProgramsData.items || myProgramsData.programs || [];

        myProgramsList.forEach((prog) => {
          const ownerId = extractId(prog.trainer_id || prog.trainer);
          if (!trainerUserId || !ownerId || ownerId === trainerUserId) {
            const id = extractId(prog);
            if (id) trainerProgramIds.add(id);
          }
        });
      }

      const res = enrollmentsRes;
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'فشل في جلب تسجيلات البرامج');

      const rawList = Array.isArray(data)
        ? data
        : data.items || data.enrollments || [];

      const scopedList = rawList.filter((item) =>
        isTrainerProgramOrWorkshop(item, trainerProgramIds, trainerUserId)
      );

      setEnrollments(scopedList);
    } catch (err) {
      console.error('خطأ في جلب تسجيلات المدرب:', err);
      toast({
        title: 'خطأ في التحميل',
        description: err.message || 'تعذر تحميل قائمة المسجلين في برامجك',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTrainerEnrollments();
  }, [fetchTrainerEnrollments]);

  const handleApprove = async (enrollment) => {
    const enrollmentId = enrollment._id || enrollment.id;
    setProcessingId(enrollmentId);
    try {
      const token = getToken();
      const res = await fetch(`${API_URL}/enrollments/${enrollmentId}/approve`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'فشل في اعتماد التسجيل');

      toast({
        title: 'تم الاعتماد',
        description: 'تم تفعيل تسجيل الطالب في البرنامج.',
      });

      setDetailsModalOpen(false);
      fetchTrainerEnrollments();
    } catch (err) {
      toast({
        title: 'خطأ',
        description: err.message,
        variant: 'destructive',
      });
    } finally {
      setProcessingId(null);
    }
  };

  const handleConfirmReject = async (e) => {
    e.preventDefault();
    if (!itemToReject || !rejectReason.trim()) return;

    const enrollmentId = itemToReject._id || itemToReject.id;
    setProcessingId(enrollmentId);
    try {
      const token = getToken();
      const res = await fetch(`${API_URL}/enrollments/${enrollmentId}/reject`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ reason: rejectReason.trim() }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'فشل في رفض التسجيل');

      toast({
        title: 'تم الرفض',
        description: 'تم رفض طلب التسجيل.',
      });

      setRejectModalOpen(false);
      setDetailsModalOpen(false);
      setItemToReject(null);
      setRejectReason('');
      fetchTrainerEnrollments();
    } catch (err) {
      toast({
        title: 'خطأ',
        description: err.message,
        variant: 'destructive',
      });
    } finally {
      setProcessingId(null);
    }
  };

  const openDetails = (enrollment) => {
    setSelectedEnrollment(enrollment);
    setDetailsModalOpen(true);
  };

  const openRejectDialog = (enrollment) => {
    setItemToReject(enrollment);
    setRejectReason('');
    setRejectModalOpen(true);
  };

  const filtered = enrollments.filter((item) => {
    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'pending_approval' &&
        ['pending_approval', 'pending', 'pending_verification'].includes(item.status)) ||
      item.status === statusFilter;

    if (!matchesStatus) return false;
    if (!search.trim()) return true;

    const q = search.toLowerCase();
    const applicantName =
      item.applicant_info?.full_name || item.student?.full_name || item.student?.name || '';
    const applicantEmail = item.applicant_info?.email || item.student?.email || '';
    const whatsapp = item.applicant_info?.whatsapp || item.student?.phone || '';
    const courseTitle = item.course?.title || item.program?.title || '';

    return (
      applicantName.toLowerCase().includes(q) ||
      applicantEmail.toLowerCase().includes(q) ||
      whatsapp.toLowerCase().includes(q) ||
      courseTitle.toLowerCase().includes(q)
    );
  });

  const activeStudentsCount = enrollments.filter((e) =>
    ['active', 'completed'].includes(e.status)
  ).length;

  return (
    <div className="space-y-6 dir-rtl text-right">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-extrabold text-foreground">
              المسجلون في برامجي
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-primary/15 text-primary">
              {activeStudentsCount} طالب نشط
            </span>
          </div>
          <p className="text-xs sm:text-sm font-medium text-muted-foreground mt-1">
            متابعة الطلاب المسجلين في دوراتك وورش العمل الخاصة بك، الاطلاع على بياناتهم، ومتابعة نسبة التقدم.
          </p>
        </div>

        <div className="relative max-w-xs w-full">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث باسم الطالب أو البرنامج..."
            className="pr-9 pl-3 h-10 text-xs sm:text-sm font-semibold border-0 bg-secondary/50 focus-visible:ring-2 focus-visible:ring-primary rounded-xl text-right shadow-xs"
          />
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap pb-1">
        {STATUS_CHIPS.map((chip) => (
          <button
            key={chip.key}
            type="button"
            onClick={() => setStatusFilter(chip.key)}
            className={cn(
              'rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer',
              statusFilter === chip.key
                ? 'bg-primary text-primary-foreground shadow-md'
                : 'bg-secondary/60 text-muted-foreground hover:bg-secondary hover:text-foreground'
            )}
          >
            {chip.label}
          </button>
        ))}
      </div>

      <div className="bg-card rounded-2xl overflow-hidden shadow-md">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs sm:text-sm">
            <thead className="bg-secondary/60 text-muted-foreground text-[11px] font-bold uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3.5 text-right">الطالب</th>
                <th className="px-4 py-3.5 text-right">البرنامج / الورشة</th>
                <th className="px-4 py-3.5 text-right">الواتساب والإقامة</th>
                <th className="px-4 py-3.5 text-right">نسبة التقدم</th>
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
                    لا يوجد طلاب مسجلون مطابقون لمعايير البحث.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const id = item._id || item.id;
                  const info = item.applicant_info || {};
                  const programObj = item.course || item.program || {};
                  const displayName =
                    info.full_name || item.student?.full_name || item.student?.name || 'طالب';
                  const displayEmail = info.email || item.student?.email || '';
                  const displayWhatsapp = info.whatsapp || item.student?.phone || '—';
                  const isPending = ['pending_approval', 'pending', 'pending_verification'].includes(
                    item.status
                  );
                  const isApproved = item.status === 'active' || item.status === 'completed';
                  const isRejected = item.status === 'rejected';
                  const progressValue = typeof item.progress === 'number' ? item.progress : 0;

                  return (
                    <tr key={id} className="hover:bg-secondary/40 transition-colors">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary font-extrabold text-xs flex items-center justify-center shrink-0">
                            {displayName.charAt(0)}
                          </div>
                          <div>
                            <div className="font-bold text-foreground truncate max-w-[180px]">
                              {displayName}
                            </div>
                            <div className="text-[11px] text-muted-foreground truncate max-w-[180px]">
                              {displayEmail}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="font-bold text-foreground truncate max-w-[200px] flex items-center gap-1.5">
                          <BookOpen className="w-3.5 h-3.5 text-primary shrink-0" />
                          <span className="truncate">{programObj.title || 'برنامج تدريبي'}</span>
                        </div>
                        <div className="text-[11px] text-muted-foreground mt-0.5">
                          {PAYMENT_LABELS[item.payment_method] || item.payment_method || 'مجاني'}
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="text-xs font-bold text-foreground" dir="ltr">
                          {displayWhatsapp}
                        </div>
                        <div className="text-[11px] text-muted-foreground truncate max-w-[140px]">
                          {info.current_residence || 'غير محدد'}
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="w-28 space-y-1">
                          <div className="flex items-center justify-between text-[11px] font-bold">
                            <span className="text-primary">{progressValue}%</span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-secondary overflow-hidden">
                            <div
                              className="h-full rounded-full bg-primary transition-all"
                              style={{ width: `${Math.min(100, Math.max(0, progressValue))}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 text-[10px] font-extrabold px-2.5 py-1 rounded-lg',
                            isPending && 'bg-amber-500/15 text-amber-700',
                            isApproved && 'bg-emerald-500/15 text-emerald-700',
                            isRejected && 'bg-destructive/15 text-destructive'
                          )}
                        >
                          {isPending && <Clock className="w-3 h-3" />}
                          {isApproved && <CheckCircle2 className="w-3 h-3" />}
                          {isRejected && <XCircle className="w-3 h-3" />}
                          {isPending
                            ? 'بانتظار الموافقة'
                            : item.status === 'completed'
                            ? 'مكتمل'
                            : isApproved
                            ? 'مقبول / نشط'
                            : 'مرفوض'}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 text-left">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => openDetails(item)}
                            className="h-8 px-2.5 text-[11px] font-bold rounded-xl bg-secondary/70 hover:bg-secondary text-foreground gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5 text-primary" />
                            التفاصيل
                          </Button>

                          {isPending && (
                            <>
                              <Button
                                size="sm"
                                disabled={processingId === id}
                                onClick={() => handleApprove(item)}
                                className="h-8 px-2.5 text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl gap-1 shadow-xs cursor-pointer"
                              >
                                {processingId === id ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <CheckCircle2 className="w-3 h-3" />
                                )}
                                قبول
                              </Button>

                              <Button
                                size="sm"
                                disabled={processingId === id}
                                onClick={() => openRejectDialog(item)}
                                className="h-8 px-2.5 text-[11px] font-bold bg-destructive/10 hover:bg-destructive/20 text-destructive border-0 rounded-xl gap-1 cursor-pointer"
                              >
                                <XCircle className="w-3 h-3" />
                                رفض
                              </Button>
                            </>
                          )}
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

      {detailsModalOpen && selectedEnrollment && (
        <div className="fixed inset-0 bg-foreground/45 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-card text-foreground rounded-3xl max-w-2xl w-full p-6 space-y-5 shadow-2xl max-h-[92vh] overflow-y-auto text-right">
            <div className="flex items-center justify-between pb-2 sticky top-0 bg-card z-10">
              <div>
                <h2 className="font-extrabold text-foreground text-base flex items-center gap-2">
                  <Users className="w-5 h-5 text-primary" />
                  بيانات الطالب المسجل
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  البرنامج:{' '}
                  <span className="font-bold text-foreground">
                    {selectedEnrollment.course?.title || selectedEnrollment.program?.title}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailsModalOpen(false)}
                className="p-1.5 rounded-xl bg-secondary/60 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-2xl bg-secondary/45 space-y-1">
                <div className="text-[11px] font-bold text-muted-foreground flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-primary" />
                  الاسم الكامل
                </div>
                <div className="text-xs font-extrabold text-foreground">
                  {selectedEnrollment.applicant_info?.full_name ||
                    selectedEnrollment.student?.full_name ||
                    selectedEnrollment.student?.name ||
                    'غير متوفر'}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-secondary/45 space-y-1">
                <div className="text-[11px] font-bold text-muted-foreground flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-primary" />
                  العمر
                </div>
                <div className="text-xs font-extrabold text-foreground">
                  {selectedEnrollment.applicant_info?.age
                    ? `${selectedEnrollment.applicant_info.age} سنة`
                    : 'غير محدد'}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-secondary/45 space-y-1">
                <div className="text-[11px] font-bold text-muted-foreground flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-primary" />
                  رقم الواتساب
                </div>
                <div className="text-xs font-extrabold text-foreground" dir="ltr">
                  {selectedEnrollment.applicant_info?.whatsapp ||
                    selectedEnrollment.student?.phone ||
                    'غير متوفر'}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-secondary/45 space-y-1">
                <div className="text-[11px] font-bold text-muted-foreground flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-primary" />
                  البريد الإلكتروني
                </div>
                <div className="text-xs font-extrabold text-foreground truncate">
                  {selectedEnrollment.applicant_info?.email ||
                    selectedEnrollment.student?.email ||
                    'غير متوفر'}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-secondary/45 space-y-1">
                <div className="text-[11px] font-bold text-muted-foreground flex items-center gap-1.5">
                  <GraduationCap className="w-3.5 h-3.5 text-primary" />
                  المستوى الأكاديمي
                </div>
                <div className="text-xs font-extrabold text-foreground">
                  {selectedEnrollment.applicant_info?.academic_level || 'غير محدد'}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-secondary/45 space-y-1">
                <div className="text-[11px] font-bold text-muted-foreground flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5 text-primary" />
                  مجال الدراسة / العمل
                </div>
                <div className="text-xs font-extrabold text-foreground">
                  {selectedEnrollment.applicant_info?.field_of_study_or_work || 'غير محدد'}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-secondary/45 space-y-1">
                <div className="text-[11px] font-bold text-muted-foreground flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-primary" />
                  الإقامة الحالية
                </div>
                <div className="text-xs font-extrabold text-foreground">
                  {selectedEnrollment.applicant_info?.current_residence || 'غير محدد'}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-secondary/45 space-y-1.5">
                <div className="text-[11px] font-bold text-muted-foreground flex items-center gap-1.5">
                  <Heart className="w-3.5 h-3.5 text-primary" />
                  الاهتمامات
                </div>
                {Array.isArray(selectedEnrollment.applicant_info?.interests) &&
                selectedEnrollment.applicant_info.interests.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedEnrollment.applicant_info.interests.map((interest, idx) => (
                      <span
                        key={idx}
                        className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-primary/10 text-primary"
                      >
                        {interest}
                      </span>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs font-semibold text-muted-foreground">
                    لا توجد اهتمامات مضافة
                  </div>
                )}
              </div>
            </div>

            {selectedEnrollment.payment_proof?.screenshot_url && (
              <div className="p-4 rounded-2xl bg-secondary/35 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-foreground flex items-center gap-1.5">
                    <FileImage className="w-4 h-4 text-primary" />
                    إيصال الدفع
                  </span>
                  <a
                    href={selectedEnrollment.payment_proof.screenshot_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    فتح الصورة
                  </a>
                </div>
                <div className="rounded-2xl overflow-hidden bg-card shadow-sm max-h-60 flex items-center justify-center">
                  <img
                    src={selectedEnrollment.payment_proof.screenshot_url}
                    alt="إيصال الدفع"
                    className="max-h-60 w-auto object-contain"
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <Button
                type="button"
                onClick={() => setDetailsModalOpen(false)}
                className="h-10 rounded-xl text-xs font-bold border-0 bg-secondary/70 hover:bg-secondary text-foreground px-4 cursor-pointer"
              >
                إغلاق
              </Button>

              {['pending_approval', 'pending', 'pending_verification'].includes(
                selectedEnrollment.status
              ) && (
                <>
                  <Button
                    type="button"
                    disabled={processingId === (selectedEnrollment._id || selectedEnrollment.id)}
                    onClick={() => openRejectDialog(selectedEnrollment)}
                    className="h-10 rounded-xl text-xs font-bold bg-destructive/10 hover:bg-destructive/20 text-destructive border-0 px-4 gap-1.5 cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" />
                    رفض الطلب
                  </Button>

                  <Button
                    type="button"
                    disabled={processingId === (selectedEnrollment._id || selectedEnrollment.id)}
                    onClick={() => handleApprove(selectedEnrollment)}
                    className="h-10 rounded-xl text-xs font-bold bg-primary hover:bg-brand text-primary-foreground px-5 gap-1.5 shadow-md hover:shadow-xl cursor-pointer"
                  >
                    {processingId === (selectedEnrollment._id || selectedEnrollment.id) ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    اعتماد وتفعيل الطالب
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {rejectModalOpen && (
        <div className="fixed inset-0 z-50 bg-foreground/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card text-foreground rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 text-right">
            <h3 className="font-extrabold text-foreground text-base">رفض طلب التسجيل</h3>
            <p className="text-xs text-muted-foreground">اكتب سبب الرفض لتوضيح حالة الطلب.</p>
            <form onSubmit={handleConfirmReject} className="space-y-3">
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="اكتب سبب الرفض هنا..."
                className="w-full p-3 text-xs font-semibold rounded-xl border-0 bg-secondary/50 focus:outline-none focus:ring-2 focus:ring-primary text-right"
                required
              />
              <div className="flex items-center gap-3 pt-2">
                <Button
                  type="button"
                  onClick={() => setRejectModalOpen(false)}
                  className="flex-1 h-10 rounded-xl text-xs font-bold border-0 bg-secondary/60 hover:bg-secondary text-foreground cursor-pointer"
                >
                  إلغاء
                </Button>
                <Button
                  type="submit"
                  disabled={Boolean(processingId)}
                  className="flex-1 h-10 bg-destructive hover:bg-destructive/90 text-white rounded-xl text-xs font-bold gap-2 shadow-md hover:shadow-xl cursor-pointer"
                >
                  {processingId && <Loader2 className="w-4 h-4 animate-spin" />}
                  تأكيد الرفض
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}