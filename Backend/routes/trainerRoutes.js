import express from 'express';
import { getTrainerDashboardData } from '../controllers/trainerController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.use(protect); // يتطلب مصادقة المستخدم

router.get('/dashboard', getTrainerDashboardData);

export default router;