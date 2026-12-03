import mongoose from 'mongoose';

const enrollmentSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    // تم ربطه بنموذج Program الخاص بك (بدلاً من Course)
    course: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Program',
      required: true,
    },
    // بيانات المتقدم / الطالب أثناء التسجيل في البرنامج
    applicant_info: {
      full_name: { type: String, trim: true, default: '' },              // الاسم
      age: { type: Number },                                              // العمر
      whatsapp: { type: String, trim: true, default: '' },                // رقم الواتساب
      email: { type: String, trim: true, lowercase: true, default: '' },  // الإيميل
      academic_level: { type: String, trim: true, default: '' },          // المستوى الأكاديمي
      field_of_study_or_work: { type: String, trim: true, default: '' },  // مجال الدراسة / العمل
      interests: { type: [String], default: [] },                         // الاهتمامات
      current_residence: { type: String, trim: true, default: '' },       // الإقامة الحالية
    },
    status: {
      type: String,
      enum: ['pending_approval', 'active', 'completed', 'cancelled', 'rejected'],
      default: 'active',
    },
    payment_method: {
      type: String,
      enum: ['bank_transfer', 'mtn_momo', 'free'],
      default: 'free',
    },
    payment_status: {
      type: String,
      enum: ['pending', 'completed', 'failed', 'rejected'],
      default: 'completed',
    },
    payment_proof: {
      screenshot_url: { type: String, default: '' },
      transaction_id: { type: String, default: '' },
      notes: { type: String, default: '' },
      uploaded_at: { type: Date },
    },
    progress: {
      type: Number,
      default: 0, // النسبة المئوية (0 - 100)
    },
    completed_lectures: [
      {
        type: mongoose.Schema.Types.ObjectId,
      },
    ],
    approved_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    approved_at: {
      type: Date,
    },
    rejection_reason: {
      type: String,
      default: '',
    },
    enrolled_date: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

// منع التسجيل المكرر لنفس الطالب في نفس البرنامج
enrollmentSchema.index({ student: 1, course: 1 }, { unique: true });

const Enrollment = mongoose.model('Enrollment', enrollmentSchema);

export default Enrollment;