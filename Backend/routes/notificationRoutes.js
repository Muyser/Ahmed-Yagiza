// routes/notificationRoutes.js
import express from 'express';
import { 
  createNotification, 
  getNotifications, 
  deleteNotification 
} from '../controllers/notificationController.js';
import { protect, admin } from '../middleware/authMiddleware.js';

const router = express.Router();

router.use(protect); // جميع مسارات الإشعارات تتطلب مصادقة

router.route('/')
  .get(getNotifications)
  .post(admin, createNotification); // المدير فقط يمكنه إرسال إشعار

router.route('/:id')
  .delete(deleteNotification);

export default router;