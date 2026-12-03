import User from '../models/User.js';
import Booking from '../models/Booking.js';
import LiveSession from '../models/LiveSession.js';
import Program from '../models/Program.js';
import Enrollment from '../models/Enrollment.js';

const PENDING_ENROLLMENT_STATUSES = new Set([
  'pending_approval',
  'pending',
  'pending_verification',
  'قيد الانتظار',
]);

const ACTIVE_ENROLLMENT_STATUSES = new Set([
  'active',
  'completed',
  'approved',
  'مقبول',
  'مكتمل',
]);

const CONFIRMED_BOOKING_STATUSES = new Set([
  'مؤكد',
  'verified',
  'completed',
  'approved',
  'active',
]);

const getBookingAmount = (booking) =>
  Number(
    booking?.amount ??
      booking?.total_amount ??
      booking?.price ??
      booking?.hall_price ??
      0
  ) || 0;

const getEnrollmentAmount = (enrollment) =>
  Number(
    enrollment?.amount ??
      enrollment?.paid_amount ??
      enrollment?.price ??
      enrollment?.course?.price ??
      enrollment?.program?.price ??
      0
  ) || 0;

const hasReceiptProof = (item) =>
  Boolean(
    item?.payment_image ||
      item?.receipt_image ||
      item?.receipt_url ||
      item?.payment_proof?.screenshot_url ||
      item?.payment_proof?.receipt_url ||
      item?.payment_proof?.transaction_id
  );

// جلب إحصائيات وقوائم لوحة تحكم المدير الشاملة
export const getAdminDashboardStats = async (req, res) => {
  try {
    const [users, bookings, sessions, programs, enrollments] = await Promise.all([
      User.find({}).select('-password'),
      Booking.find({}).sort({ created_date: -1, createdAt: -1, _id: -1 }),
      LiveSession.find({}).sort({ date: 1 }),
      Program.find({}).sort({ created_date: -1, createdAt: -1, _id: -1 }),
      Enrollment.find({})
        .populate('student', 'full_name name email phone')
        .populate('course', 'title price currency')
        .sort({ enrolled_date: -1, createdAt: -1, _id: -1 }),
    ]);

    // المدربون: كل من سجّل بدور trainer مباشرة بدون اشتراط موافقة الإدارة
    const trainers = users.filter(
      (u) => String(u.role || '').toLowerCase().trim() === 'trainer'
    );
    const trainersCount = trainers.length;

    // حجوزات القاعة
    const pendingBookings = bookings.filter((b) =>
      ['قيد الانتظار', 'pending', 'pending_approval'].includes(String(b.status || '').trim())
    );
    const confirmedBookings = bookings.filter((b) =>
      CONFIRMED_BOOKING_STATUSES.has(String(b.status || '').trim())
    );

    const bookingsRevenue = confirmedBookings.reduce(
      (sum, b) => sum + getBookingAmount(b),
      0
    );

    // طلبات التسجيل وإيراداتها المعتمدة
    const pendingEnrollments = enrollments.filter((e) =>
      PENDING_ENROLLMENT_STATUSES.has(String(e.status || '').trim())
    );
    const approvedEnrollments = enrollments.filter((e) =>
      ACTIVE_ENROLLMENT_STATUSES.has(String(e.status || '').trim())
    );

    const enrollmentsRevenue = approvedEnrollments.reduce(
      (sum, e) => sum + getEnrollmentAmount(e),
      0
    );

    // إجمالي الإيرادات المحققة
    const realizedRevenue = bookingsRevenue + enrollmentsRevenue;

    // أحدث إيصالات الدفع (من الحجوزات والتسجيلات)
    const bookingReceipts = bookings
      .filter((b) => hasReceiptProof(b))
      .map((b) => ({
        _id: b._id,
        source_type: 'booking',
        title: b.hall_name || b.topic || b.room_name || 'حجز قاعة',
        applicant_name:
          b.customer_name || b.full_name || b.trainer_name || b.user_name || 'عميل',
        amount: getBookingAmount(b),
        payment_method: b.payment_method || 'تحويل بنكي',
        status: b.status,
        receipt_url:
          b.payment_proof?.screenshot_url ||
          b.payment_proof?.receipt_url ||
          b.payment_image ||
          b.receipt_url ||
          '',
        transaction_id: b.payment_proof?.transaction_id || b.transaction_id || '',
        created_at: b.created_date || b.createdAt,
      }));

    const enrollmentReceipts = enrollments
      .filter((e) => hasReceiptProof(e))
      .map((e) => ({
        _id: e._id,
        source_type: 'enrollment',
        title: e.course?.title || 'برنامج تدريبي',
        applicant_name:
          e.applicant_info?.full_name || e.student?.full_name || e.student?.name || 'طالب',
        amount: getEnrollmentAmount(e),
        payment_method: e.payment_method || 'مجاني',
        status: e.status,
        receipt_url:
          e.payment_proof?.screenshot_url ||
          e.payment_proof?.receipt_url ||
          e.receipt_url ||
          '',
        transaction_id: e.payment_proof?.transaction_id || '',
        created_at: e.enrolled_date || e.createdAt,
      }));

    const latestPaymentReceipts = [...bookingReceipts, ...enrollmentReceipts]
      .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
      .slice(0, 6);

    res.status(200).json({
      success: true,
      stats: {
        total_programs: programs.length,
        total_enrollments: enrollments.length,
        pending_enrollments_count: pendingEnrollments.length,
        approved_enrollments_count: approvedEnrollments.length,
        total_bookings_count: bookings.length,
        pending_bookings_count: pendingBookings.length,
        confirmed_bookings_count: confirmedBookings.length,
        trainers_count: trainersCount,
        total_trainers_count: trainersCount,
        approved_trainers_count: trainersCount,
        realized_revenue: realizedRevenue,
        total_revenue: realizedRevenue,
        bookings_revenue: bookingsRevenue,
        enrollments_revenue: enrollmentsRevenue,
        live_sessions_count: sessions.length,
      },
      latest_data: {
        latest_bookings: bookings.slice(0, 5),
        bookings: bookings.slice(0, 5),
        latest_payment_receipts: latestPaymentReceipts,
        payment_receipts: latestPaymentReceipts,
        enrollments: enrollments.slice(0, 5),
        sessions: sessions.slice(0, 5),
        programs: programs.slice(0, 5),
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message || 'خطأ أثناء جلب بيانات لوحة التحكم',
    });
  }
};