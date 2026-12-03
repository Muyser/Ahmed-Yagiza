import express from 'express';
import { 
  createPayment, 
  getAllPayments, 
  getPaymentById, 
  updatePayment, 
  deletePayment 
} from '../controllers/paymentController.js';
import { protect } from '../middleware/authMiddleware.js';
import { upload } from '../config/cloudinary.js';

const router = express.Router();

router.use(protect); // جميع مسارات المدفوعات تتطلب مصادقة

router.route('/')
  .get(getAllPayments)
  .post(upload.single('receipt_image'), createPayment);

router.route('/:id')
  .get(getPaymentById)
  .put(updatePayment)
  .delete(deletePayment);

export default router;