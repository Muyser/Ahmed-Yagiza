import Payment from '../models/Payment.js';
import cloudinary from '../config/cloudinary.js';
import streamifier from 'streamifier';

// Helper function to upload buffer to Cloudinary
const uploadToCloudinary = (buffer) => {
  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      { folder: 'receipts' },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );
    streamifier.createReadStream(buffer).pipe(uploadStream);
  });
};

// 1. Create Payment (Trainer uploads payment receipt image for a booking)
export const createPayment = async (req, res) => {
  try {
    const { booking_id, amount, notes } = req.body;

    if (!req.file) {
      return res.status(400).json({ message: 'Receipt image file is required' });
    }

    // Upload image buffer to Cloudinary
    const cloudinaryResult = await uploadToCloudinary(req.file.buffer);

    const newPayment = new Payment({
      booking_id,
      trainer: req.user._id,
      amount: amount || 0,
      receipt_image: cloudinaryResult.secure_url,
      status: 'قيد الانتظار',
      notes: notes || ''
    });

    await newPayment.save();

    res.status(201).json({ 
      message: 'Payment receipt uploaded successfully', 
      data: newPayment 
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while uploading payment receipt' });
  }
};

// 2. Get All Payments (Admin sees all, Trainer sees their own)
export const getAllPayments = async (req, res) => {
  try {
    let query = {};
    if (req.user.role !== 'admin') {
      query.trainer = req.user._id;
    }

    const payments = await Payment.find(query).sort({ created_date: -1 }).limit(500);
    res.status(200).json(payments);
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while fetching payments' });
  }
};

// 3. Get Single Payment by ID
export const getPaymentById = async (req, res) => {
  try {
    const payment = await Payment.findById(req.params.id);
    if (!payment) {
      return res.status(404).json({ message: 'Payment not found' });
    }

    if (req.user.role !== 'admin' && payment.trainer.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized to view this payment' });
    }

    res.status(200).json(payment);
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while fetching payment' });
  }
};

// 4. Update Payment (e.g. Admin verifies or rejects)
export const updatePayment = async (req, res) => {
  try {
    const payment = await Payment.findById(req.params.id);
    if (!payment) {
      return res.status(404).json({ message: 'Payment not found' });
    }

    if (req.user.role !== 'admin' && payment.trainer.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized to update this payment' });
    }

    const updatedPayment = await Payment.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );

    res.status(200).json({ 
      message: 'Payment updated successfully', 
      data: updatedPayment 
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while updating payment' });
  }
};

// 5. Delete Payment
export const deletePayment = async (req, res) => {
  try {
    const payment = await Payment.findById(req.params.id);
    if (!payment) {
      return res.status(404).json({ message: 'Payment not found' });
    }

    if (req.user.role !== 'admin' && payment.trainer.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized to delete this payment' });
    }

    await Payment.findByIdAndDelete(req.params.id);

    res.status(200).json({ message: 'Payment deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while deleting payment' });
  }
};