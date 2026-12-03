import express from 'express';
import multer from 'multer';
import {
  enrollCourse,
  submitManualEnrollment,
  getEnrollments,
  getMyEnrollments,
  updateLectureProgress,
  getTrainerEnrollments,
  approveEnrollment,
  rejectEnrollment,
  getStudentDashboardStats,
} from '../controllers/enrollmentController.js';
import { protect } from '../middleware/authMiddleware.js';

const storage = multer.memoryStorage();
const upload = multer({ storage });

const router = express.Router();

router.use(protect);

router.post('/', enrollCourse);
router.post('/manual', upload.single('receipt'), submitManualEnrollment);
router.get('/my-courses', getMyEnrollments);
router.get('/stats', getStudentDashboardStats);
router.get('/trainer', getTrainerEnrollments);
router.get('/', getEnrollments);

router.put('/:id/progress', updateLectureProgress);
router.put('/:id/approve', approveEnrollment);
router.put('/:id/reject', rejectEnrollment);

export default router;