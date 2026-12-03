import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronDown,
  Upload,
  X,
  Loader2,
  CreditCard,
  Smartphone,
  ArrowLeft,
  ArrowRight,
  Receipt,
  FileText,
} from 'lucide-react';
import { toast } from '@/components/ui/use-toast';

const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const DEFAULT_MOMO_NUMBER = import.meta.env.VITE_MOMO_NUMBER || '078XXXXXXX';
const DEFAULT_MOMO_NAME = import.meta.env.VITE_MOMO_NAME || 'أحمد ياجيزا / منصة التدريب';
const DEFAULT_BANK_ACCOUNT = import.meta.env.VITE_BANK_ACCOUNT || '2094574';
const DEFAULT_BANK_NAME = import.meta.env.VITE_BANK_NAME || 'بنكك / التحويل البنكي';
const DEFAULT_BANK_HOLDER = import.meta.env.VITE_BANK_HOLDER || 'إدارة المنصة التدريبية';

const getStoredUserAndToken = () => {
  try {
    const raw = localStorage.getItem('userInfo');
    const parsed = raw ? JSON.parse(raw) : {};
    const token =
      parsed?.token ||
      localStorage.getItem('token') ||
      localStorage.getItem('authToken') ||
      '';
    const user = parsed?.user || parsed || {};
    return { token, user };
  } catch {
    return { token: localStorage.getItem('token') || '', user: {} };
  }
};

export default function ProgramEnrollmentModal({
  isOpen,
  onClose,
  program,
  programId,
}) {
  const navigate = useNavigate();

  const isPaid = Number(program?.price) > 0;
  const currencyLabel = program?.currency || 'RWF';

  const [step, setStep] = useState(1);
  const [mobilePaymentTab, setMobilePaymentTab] = useState('transfer');
  const [paymentMethod, setPaymentMethod] = useState(isPaid ? 'mtn_momo' : 'free');
  const [submitting, setSubmitting] = useState(false);
  const [receiptFile, setReceiptFile] = useState(null);
  const [receiptPreview, setReceiptPreview] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [notes, setNotes] = useState('');

  const [applicantInfo, setApplicantInfo] = useState({
    full_name: '',
    age: '',
    whatsapp: '',
    email: '',
    academic_level: '',
    field_of_study_or_work: '',
    interests: '',
    current_residence: '',
  });

  useEffect(() => {
    if (!isOpen) return;
    const { user } = getStoredUserAndToken();

    setStep(1);
    setMobilePaymentTab('transfer');
    setPaymentMethod(isPaid ? 'mtn_momo' : 'free');
    setApplicantInfo((prev) => ({
      full_name: prev.full_name || user.full_name || user.name || '',
      age: prev.age || (user.age ? String(user.age) : ''),
      whatsapp: prev.whatsapp || user.whatsapp || user.phone || '',
      email: prev.email || user.email || '',
      academic_level: prev.academic_level || user.academic_level || '',
      field_of_study_or_work: prev.field_of_study_or_work || user.field_of_study_or_work || '',
      interests:
        prev.interests ||
        (Array.isArray(user.interests) ? user.interests.join(', ') : user.interests || ''),
      current_residence: prev.current_residence || user.current_residence || '',
    }));
  }, [isOpen, isPaid]);

  const handleReceiptChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setReceiptFile(file);
      setReceiptPreview(URL.createObjectURL(file));
    }
  };

  const handleNextStep = () => {
    if (
      !applicantInfo.full_name.trim() ||
      !applicantInfo.age ||
      !applicantInfo.whatsapp.trim() ||
      !applicantInfo.email.trim() ||
      !applicantInfo.academic_level.trim() ||
      !applicantInfo.field_of_study_or_work.trim() ||
      !applicantInfo.current_residence.trim()
    ) {
      toast({
        title: 'أكمل البيانات المطلوبة',
        description: 'يرجى تعبئة الحقول الأساسية للمتقدم قبل الانتقال للخطوة التالية.',
        variant: 'destructive',
      });
      return;
    }
    setStep(2);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const { token } = getStoredUserAndToken();
    if (!token) {
      onClose();
      navigate('/login', { state: { from: `/programs/${programId}` } });
      return;
    }

    const chosenMethod = isPaid ? paymentMethod : 'free';

    if (isPaid && !receiptFile) {
      toast({
        title: 'إشعار الدفع مطلوب',
        description: 'يرجى إرفاق صورة إشعار الدفع / التحويل قبل إرسال الطلب.',
        variant: 'destructive',
      });
      setMobilePaymentTab('transfer');
      return;
    }

    setSubmitting(true);
    try {
      const targetProgramId = program?._id || program?.id || programId;
      const normalizedApplicant = {
        full_name: applicantInfo.full_name.trim(),
        age: applicantInfo.age !== '' ? Number(applicantInfo.age) : undefined,
        whatsapp: applicantInfo.whatsapp.trim(),
        email: applicantInfo.email.trim(),
        academic_level: applicantInfo.academic_level.trim(),
        field_of_study_or_work: applicantInfo.field_of_study_or_work.trim(),
        interests: applicantInfo.interests
          .split(/[\n,،]+/)
          .map((s) => s.trim())
          .filter(Boolean),
        current_residence: applicantInfo.current_residence.trim(),
      };

      let res;
      if (isPaid) {
        const formData = new FormData();
        formData.append('courseId', targetProgramId);
        formData.append('payment_method', chosenMethod);
        formData.append('transactionId', transactionId.trim());
        formData.append('notes', notes.trim());
        formData.append('applicant_info', JSON.stringify(normalizedApplicant));
        formData.append('receipt', receiptFile);

        res = await fetch(`${apiUrl}/enrollments/manual`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: formData,
        });
      } else {
        res = await fetch(`${apiUrl}/enrollments`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            courseId: targetProgramId,
            payment_method: 'free',
            applicant_info: normalizedApplicant,
          }),
        });
      }

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'تعذر إرسال طلب التسجيل');
      }

      toast({
        title: 'تم استلام طلب التسجيل',
        description: 'طلبك الآن قيد المراجعة والاعتماد من الإدارة وسيتم تفعيله فور الموافقة.',
      });

      setReceiptFile(null);
      setReceiptPreview('');
      setTransactionId('');
      setNotes('');
      setStep(1);
      onClose();
      navigate('/student/dashboard');
    } catch (err) {
      toast({
        title: 'فشل التسجيل',
        description: err.message || 'حدث خطأ أثناء إرسال الطلب',
        variant: 'destructive',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const momoAccountValue =
    program?.momo_number || program?.momo_code || program?.payment_info?.momo_number || DEFAULT_MOMO_NUMBER;
  const momoHolderValue =
    program?.momo_recipient || program?.payment_info?.momo_recipient || DEFAULT_MOMO_NAME;

  const bankAccountValue =
    program?.bank_account || program?.account_number || program?.payment_info?.bank_account || DEFAULT_BANK_ACCOUNT;
  const bankHolderValue =
    program?.bank_recipient || program?.account_holder || program?.payment_info?.bank_recipient || DEFAULT_BANK_HOLDER;
  const bankNameValue =
    program?.bank_name || program?.payment_info?.bank_name || DEFAULT_BANK_NAME;

  const activeTransferAccount =
    paymentMethod === 'mtn_momo' ? momoAccountValue : bankAccountValue;
  const activeTransferHolder =
    paymentMethod === 'mtn_momo' ? momoHolderValue : `${bankNameValue} — ${bankHolderValue}`;

  return (
    <AnimatePresence>
      {isOpen && program && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            className="bg-card text-foreground rounded-2xl sm:rounded-3xl w-full max-w-[95vw] sm:max-w-2xl max-h-[90dvh] overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] p-4 sm:p-6 shadow-2xl space-y-4 text-right"
          >
            {/* رأس النافذة */}
            <div className="flex items-start justify-between gap-2.5 pb-1">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-display text-base sm:text-lg font-bold text-foreground">
                    {step === 1 ? 'بيانات المتقدم' : 'إتمام الدفع وإرفاق الإشعار'}
                  </h2>
                  <span className="px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-brand/10 text-brand">
                    {step} / 2
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-muted-foreground mt-0.5 truncate">
                  {program.title}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="إغلاق"
                className="p-1.5 sm:p-2 rounded-xl bg-secondary/70 text-muted-foreground hover:text-foreground shrink-0 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {step === 1 ? (
                <>
                  <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                    <div className="col-span-2 sm:col-span-1 space-y-1">
                      <label className="text-[11px] sm:text-xs font-semibold text-muted-foreground">
                        الاسم الكامل *
                      </label>
                      <input
                        type="text"
                        required
                        value={applicantInfo.full_name}
                        onChange={(e) =>
                          setApplicantInfo({ ...applicantInfo, full_name: e.target.value })
                        }
                        placeholder="الاسم الثلاثي"
                        className="w-full h-9 px-3 rounded-xl bg-secondary/50 text-xs sm:text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-brand"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] sm:text-xs font-semibold text-muted-foreground">
                        العمر *
                      </label>
                      <input
                        type="number"
                        min="5"
                        max="110"
                        required
                        value={applicantInfo.age}
                        onChange={(e) =>
                          setApplicantInfo({ ...applicantInfo, age: e.target.value })
                        }
                        placeholder="مثال: 22"
                        className="w-full h-9 px-3 rounded-xl bg-secondary/50 text-xs sm:text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-brand"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] sm:text-xs font-semibold text-muted-foreground">
                        رقم الواتساب *
                      </label>
                      <input
                        type="tel"
                        required
                        dir="ltr"
                        value={applicantInfo.whatsapp}
                        onChange={(e) =>
                          setApplicantInfo({ ...applicantInfo, whatsapp: e.target.value })
                        }
                        placeholder="+250 78X XXX XXX"
                        className="w-full h-9 px-3 rounded-xl bg-secondary/50 text-xs sm:text-sm font-medium text-foreground text-right focus:outline-none focus:ring-2 focus:ring-brand"
                      />
                    </div>

                    <div className="col-span-2 sm:col-span-1 space-y-1">
                      <label className="text-[11px] sm:text-xs font-semibold text-muted-foreground">
                        البريد الإلكتروني *
                      </label>
                      <input
                        type="email"
                        required
                        value={applicantInfo.email}
                        onChange={(e) =>
                          setApplicantInfo({ ...applicantInfo, email: e.target.value })
                        }
                        placeholder="example@email.com"
                        className="w-full h-9 px-3 rounded-xl bg-secondary/50 text-xs sm:text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-brand"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] sm:text-xs font-semibold text-muted-foreground">
                        المستوى الأكاديمي *
                      </label>
                      <input
                        type="text"
                        required
                        value={applicantInfo.academic_level}
                        onChange={(e) =>
                          setApplicantInfo({ ...applicantInfo, academic_level: e.target.value })
                        }
                        placeholder="جامعي / ثانوي"
                        className="w-full h-9 px-3 rounded-xl bg-secondary/50 text-xs sm:text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-brand"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] sm:text-xs font-semibold text-muted-foreground">
                        مجال الدراسة / العمل *
                      </label>
                      <input
                        type="text"
                        required
                        value={applicantInfo.field_of_study_or_work}
                        onChange={(e) =>
                          setApplicantInfo({
                            ...applicantInfo,
                            field_of_study_or_work: e.target.value,
                          })
                        }
                        placeholder="برمجة / أعمال"
                        className="w-full h-9 px-3 rounded-xl bg-secondary/50 text-xs sm:text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-brand"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] sm:text-xs font-semibold text-muted-foreground">
                        الإقامة الحالية *
                      </label>
                      <input
                        type="text"
                        required
                        value={applicantInfo.current_residence}
                        onChange={(e) =>
                          setApplicantInfo({
                            ...applicantInfo,
                            current_residence: e.target.value,
                          })
                        }
                        placeholder="المدينة / الدولة"
                        className="w-full h-9 px-3 rounded-xl bg-secondary/50 text-xs sm:text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-brand"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] sm:text-xs font-semibold text-muted-foreground">
                        الاهتمامات
                      </label>
                      <input
                        type="text"
                        value={applicantInfo.interests}
                        onChange={(e) =>
                          setApplicantInfo({ ...applicantInfo, interests: e.target.value })
                        }
                        placeholder="AI، تطوير الويب"
                        className="w-full h-9 px-3 rounded-xl bg-secondary/50 text-xs sm:text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-brand"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={onClose}
                      className="h-10 px-4 rounded-xl bg-secondary/70 hover:bg-secondary text-foreground text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                    >
                      إلغاء
                    </button>
                    <button
                      type="button"
                      onClick={handleNextStep}
                      className="h-10 px-5 rounded-xl bg-brand hover:bg-brand/90 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 shadow-md transition-all cursor-pointer"
                    >
                      <span>{isPaid ? 'التالي: الدفع' : 'التالي: تأكيد الطلب'}</span>
                      <ArrowLeft className="h-4 w-4" />
                    </button>
                  </div>
                </>
              ) : (
                <>
                  {isPaid ? (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-[11px] sm:text-xs font-bold text-foreground">
                          طريقة الدفع
                        </span>
                        <div className="flex items-center gap-1.5 sm:gap-2">
                          <button
                            type="button"
                            onClick={() => setPaymentMethod('mtn_momo')}
                            className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold inline-flex items-center gap-1 transition-all cursor-pointer ${
                              paymentMethod === 'mtn_momo'
                                ? 'bg-amber-400 text-slate-950 shadow-md'
                                : 'bg-secondary/60 text-muted-foreground hover:text-foreground'
                            }`}
                          >
                            <Smartphone className="h-3.5 w-3.5" />
                            MTN MoMo
                          </button>

                          <button
                            type="button"
                            onClick={() => setPaymentMethod('bank_transfer')}
                            className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold inline-flex items-center gap-1 transition-all cursor-pointer ${
                              paymentMethod === 'bank_transfer'
                                ? 'bg-red-600 text-white shadow-md'
                                : 'bg-secondary/60 text-muted-foreground hover:text-foreground'
                            }`}
                          >
                            <CreditCard className="h-3.5 w-3.5" />
                            تحويل بنكي
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5 sm:hidden bg-secondary/45 p-1 rounded-xl">
                        <button
                          type="button"
                          onClick={() => setMobilePaymentTab('transfer')}
                          className={`h-8 rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1 transition-all cursor-pointer ${
                            mobilePaymentTab === 'transfer'
                              ? 'bg-card text-foreground shadow-xs'
                              : 'text-muted-foreground'
                          }`}
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          التحويل والإشعار
                        </button>
                        <button
                          type="button"
                          onClick={() => setMobilePaymentTab('meta')}
                          className={`h-8 rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1 transition-all cursor-pointer ${
                            mobilePaymentTab === 'meta'
                              ? 'bg-card text-foreground shadow-xs'
                              : 'text-muted-foreground'
                          }`}
                        >
                          <FileText className="h-3.5 w-3.5" />
                          المرجع والملاحظات
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 items-center">
                        <div
                          className={`${
                            mobilePaymentTab === 'transfer' ? 'block' : 'hidden'
                          } sm:block rounded-2xl bg-secondary/35 p-3 sm:p-4 space-y-2 text-center`}
                        >
                          <div
                            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full mx-auto flex items-center justify-center font-extrabold text-[11px] sm:text-xs shadow-sm ${
                              paymentMethod === 'mtn_momo'
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-red-600 text-white'
                            }`}
                          >
                            {paymentMethod === 'mtn_momo' ? 'MoMo' : 'بنكك'}
                          </div>

                          <div
                            className="text-base sm:text-lg font-extrabold text-red-600"
                            dir="ltr"
                          >
                            {program.price} {currencyLabel}
                          </div>

                          <div className="rounded-xl bg-card p-2 sm:p-2.5 shadow-2xs space-y-0.5">
                            <div className="text-[10px] font-bold text-muted-foreground">
                              {paymentMethod === 'mtn_momo'
                                ? 'إلى رقم / كود MoMo'
                                : 'إلى رقم الحساب'}
                            </div>
                            <div
                              className="text-sm sm:text-base font-black tracking-wider text-foreground break-all"
                              dir="ltr"
                            >
                              {activeTransferAccount}
                            </div>
                            <div className="text-[10px] sm:text-[11px] font-bold text-muted-foreground truncate">
                              {activeTransferHolder}
                            </div>
                          </div>

                          <div className="flex justify-center">
                            <ChevronDown className="h-4 w-4 text-muted-foreground/60" />
                          </div>

                          <label className="block rounded-xl p-2.5 sm:p-3 bg-card hover:bg-secondary/50 transition-colors cursor-pointer shadow-2xs">
                            {receiptPreview ? (
                              <div className="space-y-1">
                                <img
                                  src={receiptPreview}
                                  alt="معاينة إشعار الدفع"
                                  className="max-h-20 sm:max-h-24 mx-auto rounded-lg object-contain"
                                />
                                <div className="text-[11px] font-bold text-brand truncate">
                                  {receiptFile?.name} (تغيير)
                                </div>
                              </div>
                            ) : (
                              <div className="py-1 space-y-1">
                                <Upload className="h-4 w-4 mx-auto text-muted-foreground" />
                                <div className="text-[11px] sm:text-xs font-extrabold text-foreground/85">
                                  إرفاق إشعار الدفع هنا
                                </div>
                                <div className="text-[10px] text-muted-foreground">
                                  PNG, JPG, WEBP
                                </div>
                              </div>
                            )}
                            <input
                              type="file"
                              accept="image/*"
                              onChange={handleReceiptChange}
                              className="hidden"
                            />
                          </label>
                        </div>

                        <div
                          className={`${
                            mobilePaymentTab === 'meta' ? 'block' : 'hidden'
                          } sm:block space-y-2.5 sm:space-y-3`}
                        >
                          <div className="space-y-1">
                            <label className="text-[11px] sm:text-xs font-semibold text-muted-foreground">
                              رقم العملية / المرجع (اختياري)
                            </label>
                            <input
                              type="text"
                              value={transactionId}
                              onChange={(e) => setTransactionId(e.target.value)}
                              placeholder="أدخل رقم العملية إن وجد"
                              className="w-full h-9 px-3 rounded-xl bg-secondary/50 text-xs sm:text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-brand"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-[11px] sm:text-xs font-semibold text-muted-foreground">
                              ملاحظات إضافية (اختياري)
                            </label>
                            <textarea
                              rows={3}
                              value={notes}
                              onChange={(e) => setNotes(e.target.value)}
                              placeholder="أي ملاحظات حول التحويل"
                              className="w-full p-2.5 sm:p-3 rounded-xl bg-secondary/50 text-xs sm:text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-brand resize-none"
                            />
                          </div>

                          {receiptFile && (
                            <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-700 text-[11px] font-bold truncate">
                              تم إرفاق الإشعار: {receiptFile.name}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="p-3.5 sm:p-4 rounded-2xl bg-emerald-500/10 text-emerald-800 text-xs sm:text-sm font-semibold">
                      هذا البرنامج مجاني — بعد إرسال طلبك سيبقى بانتظار اعتماد الإدارة لتفعيل وصولك للمحتوى.
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="h-10 px-4 rounded-xl bg-secondary/70 hover:bg-secondary text-foreground text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <ArrowRight className="h-4 w-4" />
                      <span>السابق</span>
                    </button>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="h-10 px-5 sm:px-6 rounded-xl bg-brand hover:bg-brand/90 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer disabled:opacity-60"
                    >
                      {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                      إرسال طلب التسجيل
                    </button>
                  </div>
                </>
              )}
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}