// controllers/trainerController.js
import Booking from '../models/Booking.js';
import LiveSession from '../models/LiveSession.js';
import Notification from '../models/Notification.js';

// جلب كافة بيانات ولوحة تحكم المدرب
export const getTrainerDashboardData = async (req, res) => {
  try {
    const trainerId = req.user._id;

    const [bookings, sessions, notifications] = await Promise.all([
      Booking.find({ trainer: trainerId }).sort({ created_date: -1 }).limit(100),
      // Sessions store the trainer in trainer_id
      LiveSession.find({ trainer_id: trainerId }).sort({ date: 1, start_time: 1 }).limit(100),
      Notification.find({ user_id: trainerId }).sort({ created_date: -1 }).limit(50),
    ]);

    res.status(200).json({
      bookings,
      sessions,
      notifications,
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while fetching trainer dashboard data' });
  }
};