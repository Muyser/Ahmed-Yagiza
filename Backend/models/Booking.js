import mongoose from 'mongoose';

const bookingSchema = new mongoose.Schema({
  trainer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  trainer_name: {
    type: String,
    trim: true,
    default: ''
  },
  topic: {
    type: String,
    required: true,
    trim: true
  },
  date: {
    type: String,
    required: true
  },
  time_slot: {
    type: String,
    required: true,
    trim: true
  },
  hours: {
    type: Number,
    required: true,
    default: 1
  },
  hourly_rate: {
    type: Number,
    default: 5
  },
  amount: {
    type: Number,
    required: true
  },
  currency: {
    type: String,
    default: 'USD'
  },
  payment_image: {
    type: String,
    default: ''
  },
  status: {
    type: String,
    enum: [
      'pending', 'confirmed', 'rejected', 'cancelled',
      'قيد الانتظار', 'قيد_الانتظار', 'مؤكد', 'مرفوض', 'ملغي'
    ],
    default: 'قيد الانتظار'
  },
  rejection_reason: {
    type: String,
    trim: true,
    default: ''
  },
  // رمز الدخول الخاص بالقاعة المباشرة والذي يمنحه المدير للمدرب عند الموافقة
  room_code: {
    type: String,
    trim: true,
    default: ''
  },
  notes: {
    type: String,
    trim: true,
    default: ''
  }
}, {
  timestamps: { createdAt: 'created_date', updatedAt: 'updated_date' }
});

const Booking = mongoose.model('Booking', bookingSchema);
export default Booking;