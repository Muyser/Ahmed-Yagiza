// models/Notification.js
import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema({
  user_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  user_name: {
    type: String,
    trim: true,
    default: ''
  },
  title: {
    type: String,
    required: true,
    trim: true
  },
  body: {
    type: String,
    required: true,
    trim: true
  },
  type: {
    type: String,
    // 'حجز' is used by the booking controller when the admin confirms or rejects
    enum: ['session', 'alert', 'info', 'booking', 'system', 'عام', 'حجز'],
    default: 'عام'
  },
  link: {
    type: String,
    trim: true,
    default: ''
  }
}, {
  timestamps: { createdAt: 'created_date', updatedAt: 'updated_date' }
});

const Notification = mongoose.model('Notification', notificationSchema);
export default Notification;