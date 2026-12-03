import express from 'express';
import multer from 'multer';
import {
  register,
  login,
  resetPasswordRequest,
  resetPassword,
  changePassword,
  getMe,
  getAllUsers,
  getPublicTrainerById,
  updateTrainerProfile
} from '../controllers/authController.js';
import { protect, adminOnly } from '../middleware/authMiddleware.js';

const router = express.Router();

const uploadAvatar = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed for avatar'), false);
    }
  },
});

const handleAvatarUpload = (req, res, next) => {
  uploadAvatar.single('avatar')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ message: err.message || 'Invalid avatar file upload' });
    }
    next();
  });
};

router.post('/register', handleAvatarUpload, register);
router.post('/login', login);
router.post('/forgot-password', resetPasswordRequest);
router.post('/reset-password', resetPassword);
router.put('/change-password', protect, changePassword);
router.get('/me', getMe);

// ملف المدرب الشخصي: عام للعرض، ومحمي للمدرب نفسه فقط للتعديل
router.get('/trainers/:id', getPublicTrainerById);
router.put('/trainers/:id', protect, handleAvatarUpload, updateTrainerProfile);

router.get('/', protect, adminOnly, getAllUsers);

export default router;