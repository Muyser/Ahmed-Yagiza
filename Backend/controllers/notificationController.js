// controllers/notificationController.js
import Notification from '../models/Notification.js';

// 1. Create Notification (Admin only)
export const createNotification = async (req, res) => {
  try {
    const { user_id, user_name, title, body, type, link } = req.body;

    const newNotification = new Notification({
      user_id,
      user_name: user_name || '',
      title,
      body,
      type: type || 'عام',
      link: link || ''
    });

    await newNotification.save();
    
    res.status(201).json({ 
      message: 'Notification created successfully', 
      data: newNotification 
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while creating notification' });
  }
};

// 2. Get Notifications (Admin sees all, regular user sees their own)
export const getNotifications = async (req, res) => {
  try {
    let query = {};
    if (req.user.role !== 'admin') {
      query.user_id = req.user._id;
    }

    const notifications = await Notification.find(query).sort({ created_date: -1 }).limit(100);
    res.status(200).json(notifications);
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while fetching notifications' });
  }
};

// 3. Delete Notification
export const deleteNotification = async (req, res) => {
  try {
    const notification = await Notification.findById(req.params.id);
    if (!notification) {
      return res.status(404).json({ message: 'Notification not found' });
    }

    if (req.user.role !== 'admin' && notification.user_id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized to delete this notification' });
    }

    await Notification.findByIdAndDelete(req.params.id);

    res.status(200).json({ message: 'Notification deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while deleting notification' });
  }
};