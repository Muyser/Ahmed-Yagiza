// controllers/contactMessageController.js
import ContactMessage from '../models/ContactMessage.js';

// 1. Create Contact Message (Public - from website contact form)
export const createContactMessage = async (req, res) => {
  try {
    const { name, email, subject, message } = req.body;

    if (!name || !email || !message) {
      return res.status(400).json({ message: 'Name, email, and message are required' });
    }

    const newMessage = new ContactMessage({
      name,
      email,
      subject: subject || '',
      message,
      is_read: false
    });

    await newMessage.save();

    res.status(201).json({ 
      message: 'Message sent successfully', 
      data: newMessage 
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while sending message' });
  }
};

// 2. Get All Contact Messages (Admin only)
export const getAllContactMessages = async (req, res) => {
  try {
    const messages = await ContactMessage.find({}).sort({ created_date: -1 }).limit(500);
    res.status(200).json(messages);
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while fetching messages' });
  }
};

// 3. Update Contact Message Status (e.g. toggle is_read - Admin only)
export const updateContactMessage = async (req, res) => {
  try {
    const message = await ContactMessage.findById(req.params.id);
    if (!message) {
      return res.status(404).json({ message: 'Message not found' });
    }

    message.is_read = req.body.is_read !== undefined ? req.body.is_read : message.is_read;
    const updatedMessage = await message.save();

    res.status(200).json({ 
      message: 'Message updated successfully', 
      data: updatedMessage 
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while updating message' });
  }
};

// 4. Delete Contact Message (Admin only)
export const deleteContactMessage = async (req, res) => {
  try {
    const message = await ContactMessage.findById(req.params.id);
    if (!message) {
      return res.status(404).json({ message: 'Message not found' });
    }

    await ContactMessage.findByIdAndDelete(req.params.id);

    res.status(200).json({ message: 'Message deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while deleting message' });
  }
};