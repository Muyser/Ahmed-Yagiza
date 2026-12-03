import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema({
  booking_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Booking',
    required: true
  },
  trainer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  amount: {
    type: Number,
    required: true,
    default: 0
  },
  receipt_image: {
    type: String,
    required: true,
    trim: true
  },
  status: {
    type: String,
    enum: ['قيد الانتظار', 'متحقق منه', 'مرفوض'],
    default: 'قيد الانتظار'
  },
  notes: {
    type: String,
    trim: true,
    default: ''
  }
}, {
  timestamps: { createdAt: 'created_date', updatedAt: 'updated_date' }
});

const Payment = mongoose.model('Payment', paymentSchema);
export default Payment;