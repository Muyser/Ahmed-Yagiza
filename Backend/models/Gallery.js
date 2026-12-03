// models/Gallery.js
import mongoose from 'mongoose';

const gallerySchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    trim: true,
    default: ''
  },
  media_url: {
    type: String,
    required: true,
    trim: true
  },
  media_type: {
    type: String,
    enum: ['image', 'video'],
    default: 'image'
  }
}, {
  timestamps: { createdAt: 'created_date', updatedAt: 'updated_date' }
});

const Gallery = mongoose.model('Gallery', gallerySchema);
export default Gallery;