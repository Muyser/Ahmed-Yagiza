// routes/adminRoutes.js
import express from 'express';
import { getAdminDashboardStats } from '../controllers/adminDashboardController.js';
import { protect, admin } from '../middleware/authMiddleware.js';

const router = express.Router();

// مسار جلب إحصائيات ونظرة عامة على لوحة تحكم المدير
router.get('/dashboard/overview', protect, admin, getAdminDashboardStats);

export default router;