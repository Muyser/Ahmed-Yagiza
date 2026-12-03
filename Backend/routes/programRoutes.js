import express from 'express';
import multer from 'multer';
import {
  getPublicPrograms,
  getPublicProgramById,
  getAllProgramsAdmin,
  getTrainerPrograms,
  getProgramById,
  createProgram,
  updateProgram,
  toggleProgramRegistration,
  deleteProgram,
  manageProgramStatus,
  addSection,
  addLecture,
} from '../controllers/programController.js';
import { protect, admin } from '../middleware/authMiddleware.js';

const storage = multer.memoryStorage();
const upload = multer({ storage });

const router = express.Router();

// 1. المسارات العامة (متاحة للجميع ولا تتطلب تسجيل دخول)
router.get('/public', getPublicPrograms);
router.get('/public/:id', getPublicProgramById);

// 2. المسارات المحمية الثابتة (تُعرَّف قبل /:id حتى لا تُلتقط كـ id)
router.get('/my-programs', protect, getTrainerPrograms);
router.get('/admin/all', protect, admin, getAllProgramsAdmin);
router.post('/admin/manage-status', protect, admin, manageProgramStatus);

// 3. المسارات المحمية لباقي العمليات وإدارة المنهج
router.use(protect);

router.get('/:id', getProgramById);
router.post('/', upload.single('image_file'), createProgram);
router.put('/:id', upload.single('image_file'), updateProgram);
router.patch('/:id/toggle-registration', toggleProgramRegistration);
router.delete('/:id', deleteProgram);

// مسارات الأقسام والدروس
router.post('/:id/sections', addSection);
router.post('/:id/sections/:sectionId/lectures', upload.single('media_file'), addLecture);

export default router;