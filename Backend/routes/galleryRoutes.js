// routes/galleryRoutes.js
// routes/galleryRoutes.js
import express from 'express';
import { 
  getAllGalleryItems, 
  getGalleryItemById, 
  createGalleryItem, 
  updateGalleryItem, 
  deleteGalleryItem 
} from '../controllers/galleryController.js';
import { protect, admin } from '../middleware/authMiddleware.js';
import { upload } from '../config/cloudinary.js';

const router = express.Router();

// المسارات العامة (متاحة للجميع بدون مصادقة)
router.get('/', getAllGalleryItems);
router.get('/:id', getGalleryItemById);

// المسارات الخاصة بالمدير فقط (تتطلب مصادقة + صلاحية مدير)
router.post('/', protect, admin, upload.single('media_file'), createGalleryItem);
router.put('/:id', protect, admin, upload.single('media_file'), updateGalleryItem);
router.delete('/:id', protect, admin, deleteGalleryItem);

export default router;