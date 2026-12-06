import mongoose from 'mongoose';

const attendanceSchema = new mongoose.Schema({
  user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  user_name: { type: String, trim: true, default: '' },
  role: { type: String, enum: ['student', 'trainer', 'admin'], default: 'student' },
  joined_at: { type: Date, default: Date.now },
  left_at: { type: Date, default: null },
  stay_duration_minutes: { type: Number, default: 0 }
}, { _id: false });

const screenShareSchema = new mongoose.Schema({
  is_sharing: { type: Boolean, default: false },
  presenter_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  presenter_name: { type: String, trim: true, default: '' },
  share_type: {
    type: String,
    enum: ['none', 'screen', 'window', 'tab', 'presentation', 'document'],
    default: 'none'
  },
  stream_id: { type: String, trim: true, default: '' },
  started_at: { type: Date, default: null },
  stopped_at: { type: Date, default: null }
}, { _id: false });

const activeDocumentSchema = new mongoose.Schema({
  is_presenting: { type: Boolean, default: false },
  presenter_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  presenter_name: { type: String, trim: true, default: '' },
  file_url: { type: String, trim: true, default: '' },
  file_name: { type: String, trim: true, default: '' },
  file_type: {
    type: String,
    enum: ['none', 'pdf', 'word', 'excel', 'powerpoint', 'image', 'video', 'other'],
    default: 'none'
  },
  page: { type: Number, default: 1, min: 1 },
  total_pages: { type: Number, default: 1, min: 1 },
  zoom: { type: Number, default: 100, min: 50, max: 250 },
  follow_host: { type: Boolean, default: true },
  updated_at: { type: Date, default: null }
}, { _id: false });

const chatMessageSchema = new mongoose.Schema({
  sender_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  sender_name: { type: String, trim: true, required: true },
  sender_role: { type: String, enum: ['student', 'trainer', 'admin'], default: 'student' },
  text: { type: String, trim: true, default: '' },
  file_url: { type: String, trim: true, default: '' },
  file_name: { type: String, trim: true, default: '' },
  file_type: {
    type: String,
    enum: ['none', 'pdf', 'word', 'excel', 'powerpoint', 'image', 'video', 'other'],
    default: 'none'
  },
  file_size_bytes: { type: Number, default: 0 },
  sent_at: { type: Date, default: Date.now }
});

const taskTimerSchema = new mongoose.Schema({
  title: { type: String, trim: true, default: '' },
  duration_seconds: { type: Number, default: 0 },
  started_at: { type: Date, default: null },
  ends_at: { type: Date, default: null },
  remaining_seconds: { type: Number, default: 0 },
  is_running: { type: Boolean, default: false },
  started_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
}, { _id: false });

const pollOptionSchema = new mongoose.Schema({
  id: { type: String, required: true, trim: true },
  label: { type: String, required: true, trim: true },
  votes_count: { type: Number, default: 0 }
}, { _id: false });

const pollResponseSchema = new mongoose.Schema({
  student_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  student_name: { type: String, trim: true, default: '' },
  option_id: { type: String, required: true, trim: true },
  answered_at: { type: Date, default: Date.now }
}, { _id: false });

const pollSchema = new mongoose.Schema({
  question: { type: String, required: true, trim: true },
  poll_type: {
    type: String,
    enum: ['multiple_choice', 'yes_no'],
    default: 'multiple_choice'
  },
  options: [pollOptionSchema],
  responses: [pollResponseSchema],
  is_open: { type: Boolean, default: true },
  created_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  created_at: { type: Date, default: Date.now },
  closed_at: { type: Date, default: null }
});

const raisedHandSchema = new mongoose.Schema({
  student_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  student_name: { type: String, trim: true, default: '' },
  raised_at: { type: Date, default: Date.now },
  resolved: { type: Boolean, default: false },
  resolved_at: { type: Date, default: null }
}, { _id: false });

const liveSessionSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true
  },
  host_mode: {
    type: String,
    enum: ['trainer', 'self'],
    default: 'trainer'
  },
  trainer_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  trainer_name: {
    type: String,
    trim: true,
    default: ''
  },
  // ربط الجلسة بحجز المدرب ومنحه الصلاحيات الكاملة بمجرد اعتماد الحجز
  booking_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Booking',
    default: null
  },
  has_full_trainer_access: {
    type: Boolean,
    default: true
  },
  date: {
    type: String,
    required: true
  },
  start_time: {
    type: String,
    required: true,
    trim: true
  },
  duration_minutes: {
    type: Number,
    default: 120
  },
  // رمز الدخول الإلزامي للطلاب (يمنحه المدير للمدرب)
  room_code: {
    type: String,
    required: true,
    trim: true
  },
  meeting_url: {
    type: String,
    trim: true,
    default: ''
  },
  // أداة التحكم بالدردشة والصوت ومشاركة الشاشة للطلاب من قبل المدرب
  is_chat_enabled: {
    type: Boolean,
    default: true
  },
  is_audio_muted_for_all: {
    type: Boolean,
    default: false
  },
  allow_student_screen_share: {
    type: Boolean,
    default: false
  },
  // حالة مشاركة الشاشة (عرض بث واحد واضح وإيقافه)
  screen_share: {
    type: screenShareSchema,
    default: () => ({})
  },
  // عرض ملف / مستند / صورة / فيديو / عرض تقديمي في منصة الجلسة للطلاب
  active_document: {
    type: activeDocumentSchema,
    default: () => ({})
  },
  // الدردشة المباشرة ومشاركة الملفات (PDF, Word, Excel, PowerPoint, Image, Video)
  messages: [chatMessageSchema],
  // مؤقت المهام المتزامن (دقيقتان أو 5 دقائق أو مدة مخصصة)
  active_task_timer: {
    type: taskTimerSchema,
    default: () => ({})
  },
  // استطلاعات سريعة / اختبار الفهم أثناء الدرس
  polls: [pollSchema],
  // قائمة رفع اليد للطلاب بالترتيب
  raised_hands: [raisedHandSchema],
  // سجل حضور الطلاب والمدربين (وقت الدخول ووقت الخروج ومدة البقاء)
  attendance: [attendanceSchema],
  // ملاحظات الجلسة والملخص النهائي ومشاركته مع الطلاب
  notes: {
    type: String,
    trim: true,
    default: ''
  },
  recap_shared_with_students: {
    type: Boolean,
    default: false
  },
  ended_at: {
    type: Date,
    default: null
  },
  ended_by: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  status: {
    type: String,
    enum: ['scheduled', 'ongoing', 'completed', 'cancelled', 'مجدولة', 'جارية', 'منتهية', 'ملغية'],
    default: 'scheduled'
  }
}, {
  timestamps: { createdAt: 'created_date', updatedAt: 'updated_date' }
});

const LiveSession = mongoose.model('LiveSession', liveSessionSchema);
export default LiveSession;