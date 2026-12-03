import express from 'express';
import { 
  createBooking, 
  getAllBookings, 
  getBookingById, 
  updateBooking, 
  deleteBooking 
} from '../controllers/bookingController.js';
import { protect } from '../middleware/authMiddleware.js';
import { upload } from '../config/cloudinary.js';

const router = express.Router();

router.use(protect); // مصادقة مطلوبة لجميع مسارات الحجوزات

router.route('/')
  .get(getAllBookings)
  .post(upload.single('payment_image'), createBooking);

router.route('/:id')
  .get(getBookingById)
  .put(upload.single('payment_image'), updateBooking)
  .delete(deleteBooking);

export default router;