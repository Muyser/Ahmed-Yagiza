// models/Program.js
import mongoose from 'mongoose';

const lectureSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    type: { type: String, enum: ['فيديو', 'ملف_pdf', 'نص', 'صورة'], default: 'فيديو' },
    media_url: { type: String, default: '' },
    file_name: { type: String, default: '' },
    content: { type: String, default: '' },
    duration: { type: String, default: '0:00' },
    is_preview: { type: Boolean, default: false },
    order: { type: Number, default: 1 },
  },
  { timestamps: true }
);

const sectionSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    order: { type: Number, default: 1 },
    lectures: [lectureSchema],
  },
  { timestamps: true }
);

const programSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    type: { type: String, enum: ['دورة_تدريبية', 'ورشة_عمل'], default: 'دورة_تدريبية' },
    modality: { type: String, enum: ['عن_بعد', 'حضوري', 'مختلط'], default: 'حضوري' },
    description: { type: String, required: true, trim: true },
    price: { type: Number, default: 0 },
    currency: { type: String, default: 'RWF' },
    audience: { type: String, trim: true, default: '' },
    image_url: { type: String, trim: true, default: '' },
    sort_order: { type: Number, default: 0 },
    is_active: { type: Boolean, default: true },

    // التحكم في فتح أو إغلاق التسجيل
    is_registration_open: { type: Boolean, default: true },

    // برامج المدير: منشور / غير_منشور
    // برامج المدرب: قيد_الانتظار ← منشور (معتمد وظاهر للطلاب) / مرفوض (غير معتمد)
    // (معتمد) قيمة قديمة يتم التعامل معها للتوافق مع البيانات السابقة
    status: {
      type: String,
      enum: ['مسودة', 'قيد_الانتظار', 'معتمد', 'منشور', 'غير_منشور', 'مرفوض'],
      default: 'قيد_الانتظار',
    },
    trainer_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    trainer_name: { type: String, trim: true, default: '' },
    created_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    created_by_role: { type: String, enum: ['admin', 'trainer'], default: 'trainer' },
    rejection_reason: { type: String, trim: true, default: '' },
    outcomes: [String],
    requirements: [String],
    honors: [String],

    // تفاصيل الحضور والوقت
    location: { type: String, trim: true, default: '' },
    date: { type: String, trim: true, default: '' },
    time: { type: String, trim: true, default: '' },
    capacity: { type: Number, default: 30 },

    meeting_url: { type: String, trim: true, default: '' },
    duration: { type: String, trim: true, default: '' },
    sections: [sectionSchema],
  },
  {
    timestamps: { createdAt: 'created_date', updatedAt: 'updated_date' },
  }
);

const Program = mongoose.model('Program', programSchema);
export default Program;