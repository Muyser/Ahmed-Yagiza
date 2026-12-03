import React, { useState, useEffect, useCallback } from 'react';
import {
  Search, CheckCircle2, XCircle, Clock, Eye, Loader2,
  UserCheck, CreditCard, Phone, Mail, GraduationCap,
  Briefcase, MapPin, Heart, Calendar, FileImage, X, ExternalLink
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { toast } from '@/components/ui/use-toast';

const RAW_API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const API_URL = RAW_API_URL.replace(/\/+$/, '');
const BACKEND_ORIGIN = API_URL.endsWith('/api') ? API_URL.slice(0, -4) : API_URL;

const resolveAssetUrl = (url = '') => {
  if (!url) return '';
  if (/^https?:\/\//i.test(url) || url.startsWith('data:') || url.startsWith('blob:')) {
    return url;
  }
  const cleanPath = url.startsWith('/') ? url : `/${url}`;
  return `${BACKEND_ORIGIN}${cleanPath}`;
};

const parseJsonSafely = async (res, endpoint) => {
  const rawText = await res.text();
  try {
    return rawText ? JSON.parse(rawText) : {};
  } catch {
    throw new Error(
      `المسار (${endpoint}) أعاد HTML بدلاً من JSON (الحالة: ${res.status}).`
    );
  }
};

const extractId = (val) => {
  if (!val) return '';
  if (typeof val === 'string' || typeof val === 'number') return String(val);
  return String(val._id || val.id || '');
};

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

export default function AdminEnrollments() {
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
    return (
      userInfo?.token ||
      localStorage.getItem('token') ||
      localStorage.getItem('authToken') ||
      ''
    );
  };

  const isOwnedProgramOrWorkshop = (enrollment, ownedProgramIds, currentUserId) => {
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

    if (programId && ownedProgramIds.size > 0 && ownedProgramIds.has(programId)) {
      return true;
    }

    const ownerId =
      extractId(course.trainer_id) ||
      extractId(course.trainer) ||
      extractId(course.instructor_id) ||
      extractId(enrollment.trainer_id);

    if (currentUserId && ownerId) {
      return ownerId === currentUserId;
    }

    return false;
  };

  const fetchEnrollments = useCallback(async () => {
    const endpoint = `${API_URL}/enrollments`;
    try {
      const token = getToken();
      const userInfo = getUserInfo();
      const currentUserId = extractId(userInfo._id || userInfo.id || userInfo.userId);
      const headers = token ? { Authorization: `Bearer ${token}` } : {};

      const [myProgramsRes, enrollmentsRes] = await Promise.all([
        fetch(`${API_URL}/programs/my-programs`, { headers }),
        fetch(endpoint, { headers }),
      ]);

      const ownedProgramIds = new Set();
      if (myProgramsRes.ok) {
        const myProgramsData = await parseJsonSafely(myProgramsRes, `${API_URL}/programs/my-programs`);
        const myProgramsList = Array.isArray(myProgramsData)
          ? myProgramsData
          : myProgramsData.items || myProgramsData.programs || [];

        myProgramsList.forEach((prog) => {
          const ownerId = extractId(prog.trainer_id || prog.trainer);
          if (!currentUserId || !ownerId || ownerId === currentUserId) {
            const id = extractId(prog);
            if (id) ownedProgramIds.add(id);
          }
        });
      }

      const data = await parseJsonSafely(enrollmentsRes, endpoint);
      if (!enrollmentsRes.ok) throw new Error(data.message || 'فشل في جلب طلبات التسجيل');

      const rawList = Array.isArray(data) ? data : data.items || data.enrollments || [];
      const ownedEnrollments = rawList.filter((item) =>
        isOwnedProgramOrWorkshop(item, ownedProgramIds, currentUserId)
      );

      setEnrollments(ownedEnrollments);
    } catch (err) {
      console.error('خطأ في جلب طلبات التسجيل:', err);
      toast({
        title: 'خطأ في الاتصال',
        description: err.message || 'تعذر تحميل بيانات التسجيل',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchEnrollments();
  }, [fetchEnrollments]);

  // PUT /api/enrollments/:id/approve
  const handleApprove = async (enrollment) => {
    const enrollmentId = enrollment._id || enrollment.id;
    const endpoint = `${API_URL}/enrollments/${enrollmentId}/approve`;
    setProcessingId(enrollmentId);
    try {
      const token = getToken();
      const res = await fetch(endpoint, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      const data = await parseJsonSafely(res, endpoint);
      if (!res.ok) throw new Error(data.message || 'فشل في اعتماد التسجيل');

      toast({
        title: 'تم الاعتماد بنجاح',
        description: 'تم تفعيل تسجيل الطالب في البرنامج التدريبي.',
      });

      setDetailsModalOpen(false);
      fetchEnrollments();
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

  // PUT /api/enrollments/:id/reject
  const handleConfirmReject = async (e) => {
    e.preventDefault();
    if (!itemToReject || !rejectReason.trim()) return;

    const enrollmentId = itemToReject._id || itemToReject.id;
    const endpoint = `${API_URL}/enrollments/${enrollmentId}/reject`;
    setProcessingId(enrollmentId);
    try {
      const token = getToken();
      const res = await fetch(endpoint, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ reason: rejectReason.trim() }),
      });
      const data = await parseJsonSafely(res, endpoint);
      if (!res.ok) throw new Error(data.message || 'فشل في رفض التسجيل');

      toast({
        title: 'تم الرفض',
        description: 'تم رفض طلب التسجيل وحفظ سبب الرفض.',
      });

      setRejectModalOpen(false);
      setDetailsModalOpen(false);
      setItemToReject(null);
      setRejectReason('');
      fetchEnrollments();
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

  const pendingCount = enrollments.filter((e) =>
    ['pending_approval', 'pending', 'pending_verification'].includes(e.status)
  ).length;

  const receiptSrc = resolveAssetUrl(selectedEnrollment?.payment_proof?.screenshot_url || '');

  return (
    <div className="space-y-6 dir-rtl text-right">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-extrabold text-foreground">
              إدارة طلبات التسجيل
            </h1>
            {pendingCount > 0 && (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-amber-500/15 text-amber-700">
                {pendingCount} بانتظار المراجعة
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm font-medium text-muted-foreground mt-1">
            مراجعة بيانات المتقدمين في برامجك وورش العمل الخاصة بك، التحقق من إيصالات الدفع، واعتماد انضمام الطلاب.
          </p>
        </div>

        <div className="relative max-w-xs w-full">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث بالاسم، الواتساب، أو البرنامج..."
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
                <th className="px-4 py-3.5 text-right">المتقدم</th>
                <th className="px-4 py-3.5 text-right">البرنامج التدريبي</th>
                <th className="px-4 py-3.5 text-right">الواتساب والإقامة</th>
                <th className="px-4 py-3.5 text-right">طريقة الدفع</th>
                <th className="px-4 py-3.5 text-right">تاريخ التقديم</th>
                <th className="px-4 py-3.5 text-right">الحالة</th>
                <th className="px-4 py-3.5 text-left">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40 font-medium text-foreground">
              {loading ? (
                <tr>
                  <td colSpan={7} className="text-center py-12">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto text-primary" />
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-muted-foreground font-semibold text-xs">
                    لا توجد طلبات تسجيل مطابقة لمعايير البحث.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const id = item._id || item.id;
                  const info = item.applicant_info || {};
                  const courseObj = item.course || item.program || {};
                  const displayName =
                    info.full_name || item.student?.full_name || item.student?.name || 'طالب';
                  const displayEmail = info.email || item.student?.email || '';
                  const displayWhatsapp = info.whatsapp || item.student?.phone || '—';
                  const isPending = ['pending_approval', 'pending', 'pending_verification'].includes(
                    item.status
                  );
                  const isApproved = item.status === 'active' || item.status === 'completed';
                  const isRejected = item.status === 'rejected';
                  const hasReceipt = Boolean(item.payment_proof?.screenshot_url);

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
                        <div className="font-bold text-foreground truncate max-w-[200px]">
                          {courseObj.title || 'برنامج محذوف'}
                        </div>
                        <div className="text-[11px] text-primary font-extrabold">
                          {courseObj.price > 0
                            ? `${courseObj.price} ${courseObj.currency || 'RWF'}`
                            : 'مجاني'}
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
                        <div className="flex items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-primary/10 text-primary">
                            {PAYMENT_LABELS[item.payment_method] || item.payment_method || 'مجاني'}
                          </span>
                          {hasReceipt && (
                            <button
                              type="button"
                              onClick={() => openDetails(item)}
                              title="عرض إيصال الدفع"
                              className="p-1 rounded-lg bg-secondary text-primary hover:bg-primary/15 transition-colors cursor-pointer"
                            >
                              <FileImage className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-xs text-muted-foreground font-semibold">
                        {item.enrolled_date
                          ? new Date(item.enrolled_date).toLocaleDateString('ar-EG')
                          : '—'}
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
        <div className="fixed inset-0 bg-foreground/45 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-card text-foreground rounded-3xl max-w-2xl w-full p-6 space-y-5 shadow-2xl max-h-[92vh] overflow-y-auto text-right">
            <div className="flex items-center justify-between pb-2 sticky top-0 bg-card z-10">
              <div>
                <h2 className="font-extrabold text-foreground text-base flex items-center gap-2">
                  <UserCheck className="w-5 h-5 text-primary" />
                  بيانات طلب التسجيل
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
                  <UserCheck className="w-3.5 h-3.5 text-primary" />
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

            <div className="p-4 rounded-2xl bg-secondary/35 space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs font-extrabold text-foreground flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4 text-primary" />
                  بيانات الدفع والإيصال
                </div>
                <span className="px-3 py-1 rounded-full text-[11px] font-extrabold bg-primary/10 text-primary">
                  {PAYMENT_LABELS[selectedEnrollment.payment_method] ||
                    selectedEnrollment.payment_method}
                </span>
              </div>

              {selectedEnrollment.payment_proof?.transaction_id && (
                <div className="text-xs text-muted-foreground">
                  رقم العملية / المرجع:{' '}
                  <span className="font-extrabold text-foreground">
                    {selectedEnrollment.payment_proof.transaction_id}
                  </span>
                </div>
              )}

              {selectedEnrollment.payment_proof?.notes && (
                <div className="text-xs text-muted-foreground">
                  ملاحظات الطالب:{' '}
                  <span className="font-semibold text-foreground">
                    {selectedEnrollment.payment_proof.notes}
                  </span>
                </div>
              )}

              {receiptSrc ? (
                <div className="space-y-2 pt-1">
                  <a
                    href={receiptSrc}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    فتح صورة الإيصال بحجم كامل
                  </a>
                  <div className="rounded-2xl overflow-hidden bg-card shadow-sm max-h-72 flex items-center justify-center">
                    <img
                      src={receiptSrc}
                      alt="إيصال الدفع"
                      className="max-h-72 w-auto object-contain"
                    />
                  </div>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground font-medium">
                  {selectedEnrollment.payment_method === 'free'
                    ? 'برنامج مجاني — لا يتطلب إيصال دفع.'
                    : 'لم يتم إرفاق صورة إيصال لهذا الطلب.'}
                </p>
              )}

              {selectedEnrollment.status === 'rejected' &&
                selectedEnrollment.rejection_reason && (
                  <div className="p-3 rounded-xl bg-destructive/10 text-destructive text-xs font-bold">
                    سبب الرفض: {selectedEnrollment.rejection_reason}
                  </div>
                )}
            </div>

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
        <div className="fixed inset-0 z-50 bg-foreground/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-card text-foreground rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 text-right">
            <h3 className="font-extrabold text-foreground text-base">
              رفض طلب التسجيل
            </h3>
            <p className="text-xs text-muted-foreground">
              اكتب سبب الرفض ليظهر للطالب في لوحته (مثلاً: صورة الإيصال غير واضحة أو المبلغ غير مطابق).
            </p>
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