// routes/settingsRoutes.js
import express from 'express';
import { 
  getSettings, 
  createSettings, 
  updateSettings 
} from '../controllers/settingsController.js';
import { protect, admin } from '../middleware/authMiddleware.js';

const router = express.Router();

// جلب الإعدادات (عام أو محمي - حسب الحاجة، هنا جعلوها عامة ليتمكن زوار الموقع من رؤية معلومات التواصل والقاعة)
router.get('/', getSettings);

// إنشاء وتحديث الإعدادات (للمدير فقط)
router.post('/', protect, admin, createSettings);
router.put('/:id', protect, admin, updateSettings);

export default router;