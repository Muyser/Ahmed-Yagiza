// models/Settings.js
import mongoose from 'mongoose';

const settingsSchema = new mongoose.Schema({
  key: {
    type: String,
    required: true,
    unique: true,
    default: 'main'
  },
  hall_name: {
    type: String,
    trim: true,
    default: ''
  },
  hall_rate: {
    type: Number,
    default: 0
  },
  hall_capacity: {
    type: Number,
    default: 30
  },
  hall_notes: {
    type: String,
    trim: true,
    default: ''
  },
  contact_phone: {
    type: String,
    trim: true,
    default: ''
  },
  contact_email: {
    type: String,
    trim: true,
    default: ''
  },
  contact_address: {
    type: String,
    trim: true,
    default: ''
  }
}, {
  timestamps: { createdAt: 'created_date', updatedAt: 'updated_date' }
});

const Settings = mongoose.model('Settings', settingsSchema);
export default Settings;