// routes/contactMessageRoutes.js
import express from 'express';
import { 
  createContactMessage, 
  getAllContactMessages, 
  updateContactMessage, 
  deleteContactMessage 
} from '../controllers/contactMessageController.js';
import { protect, admin } from '../middleware/authMiddleware.js';

const router = express.Router();

// إرسال رسالة جديدة (متاح للجميع من الموقع العام)
router.post('/', createContactMessage);

// إدارة الرسائل (للمدير فقط)
router.get('/', protect, admin, getAllContactMessages);
router.put('/:id', protect, admin, updateContactMessage);
router.delete('/:id', protect, admin, deleteContactMessage);

export default router;