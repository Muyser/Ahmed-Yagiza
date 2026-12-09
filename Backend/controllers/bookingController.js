// controllers/bookingController.js
import Booking from '../models/Booking.js';
import Notification from '../models/Notification.js';
import cloudinary from '../config/cloudinary.js';
import streamifier from 'streamifier';

// دالة مساعدة لرفع صورة إيصال الدفع إلى Cloudinary
const uploadToCloudinary = (buffer) => {
  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      { folder: 'shkour/bookings' },
      (error, result) => {
        if (error) return reject(error);
        resolve(result.secure_url);
      }
    );
    streamifier.createReadStream(buffer).pipe(uploadStream);
  });
};

// 1. إنشاء حجز جديد (المدرب يحدد التفاصيل، الساعات، ورفع صورة الإيصال)
export const createBooking = async (req, res) => {
  try {
    const { topic, date, time_slot, hours, notes } = req.body;

    if (!topic || !date || !time_slot) {
      return res.status(400).json({ message: 'موضوع الحجز، التاريخ، ووقت الحجز حقول مطلوبة' });
    }

    let paymentImageUrl = '';
    if (req.file) {
      paymentImageUrl = await uploadToCloudinary(req.file.buffer);
    }

    const bookingHours = hours ? Number(hours) : 1;
    const ratePerH = 5; // 5 دولار للساعة
    const totalAmount = bookingHours * ratePerH;

    const newBooking = new Booking({
      topic: topic.trim(),
      trainer: req.user._id,
      trainer_name: req.user.full_name || req.user.name || 'مدرب',
      date,
      time_slot,
      hours: bookingHours,
      hourly_rate: ratePerH,
      amount: totalAmount,
      payment_image: paymentImageUrl,
      notes: notes || '',
      status: 'قيد الانتظار'
    });

    await newBooking.save();

    res.status(201).json({ 
      message: 'تم إنشاء طلب الحجز بنجاح وبانتظار مراجعة الإدارة', 
      data: newBooking 
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'خطأ أثناء إنشاء الحجز' });
  }
};

// 2. جلب الحجوزات (المدير يرى الجميع، المدرب يرى حجوزاته فقط)
export const getAllBookings = async (req, res) => {
  try {
    let query = {};
    if (req.user.role !== 'admin') {
      query.trainer = req.user._id;
    }

    const bookings = await Booking.find(query).sort({ created_date: -1 }).limit(500);
    res.status(200).json(bookings);
  } catch (error) {
    res.status(500).json({ message: error.message || 'خطأ أثناء جلب الحجوزات' });
  }
};

// 3. جلب حجز محدد بالـ ID
export const getBookingById = async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id);
    if (!booking) {
      return res.status(404).json({ message: 'الحجز غير موجود' });
    }

    if (req.user.role !== 'admin' && booking.trainer.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'غير مصرح لك بعرض هذا الحجز' });
    }

    res.status(200).json(booking);
  } catch (error) {
    res.status(500).json({ message: error.message || 'خطأ أثناء جلب تفاصيل الحجز' });
  }
};

// 4. تحديث الحجز (مع إرسال إشعار تلقائي للمدرب عند تغيير الحالة)
export const updateBooking = async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id);
    if (!booking) {
      return res.status(404).json({ message: 'الحجز غير موجود' });
    }

    const isAdmin = req.user.role === 'admin';
    const isOwner = booking.trainer.toString() === req.user._id.toString();

    if (!isAdmin && !isOwner) {
      return res.status(403).json({ message: 'غير مصرح لك بتعديل هذا الحجز' });
    }

    if (req.file) {
      booking.payment_image = await uploadToCloudinary(req.file.buffer);
    }

    let statusChanged = false;
    let oldStatus = booking.status;

    if (isAdmin) {
      if (req.body.status && req.body.status !== booking.status) {
        booking.status = req.body.status;
        statusChanged = true;
      }
      if (req.body.rejection_reason) {
        booking.rejection_reason = req.body.rejection_reason;
      }
      if (req.body.hourly_rate !== undefined) {
        booking.hourly_rate = Number(req.body.hourly_rate);
        booking.amount = booking.hourly_rate * booking.hours;
      }
    }

    if (req.body.topic) booking.topic = req.body.topic;
    if (req.body.date) booking.date = req.body.date;
    if (req.body.time_slot) booking.time_slot = req.body.time_slot;
    if (req.body.hours) {
      booking.hours = Number(req.body.hours);
      booking.amount = booking.hourly_rate * booking.hours;
    }
    if (req.body.notes !== undefined) booking.notes = req.body.notes;

    const updatedBooking = await booking.save();

    // إرسال إشعار تلقائي واحد للمدرب إذا غيّر المدير حالة الحجز (تأكيد / رفض / إلغاء)
    if (isAdmin && statusChanged) {
      const s = String(updatedBooking.status || '').trim();
      const reason = updatedBooking.rejection_reason ? ` السبب: ${updatedBooking.rejection_reason}` : '';
      let notif = null;

      if (s === 'مؤكد' || s === 'confirmed') {
        notif = {
          title: 'تمت الموافقة على حجز القاعة',
          body: `تم تأكيد حجزك "${booking.topic}" بإجمالي ${booking.amount}$. ستجد جلستك ورمز الدخول في صفحة جلساتي.`,
          link: '/trainer/sessions',
        };
      } else if (s === 'مرفوض' || s === 'rejected') {
        notif = {
          title: 'تم رفض طلب حجز القاعة',
          body: `عذراً، تم رفض حجزك "${booking.topic}".${reason || ' السبب: غير محدد'}`,
          link: '/trainer/bookings',
        };
      } else if (s === 'ملغي' || s === 'cancelled') {
        notif = {
          title: 'تم إلغاء حجز القاعة',
          body: `تم إلغاء حجزك "${booking.topic}" من قبل الإدارة.${reason}`,
          link: '/trainer/bookings',
        };
      }

      if (notif) {
        await Notification.create({
          user_id: booking.trainer,
          user_name: booking.trainer_name,
          type: 'حجز',
          ...notif,
        });
      }
    }

    res.status(200).json({ 
      message: 'تم تحديث الحجز بنجاح', 
      data: updatedBooking 
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'خطأ أثناء تحديث الحجز' });
  }
};

// 5. حذف الحجز
export const deleteBooking = async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id);
    if (!booking) {
      return res.status(404).json({ message: 'الحجز غير موجود' });
    }

    if (req.user.role !== 'admin' && booking.trainer.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'غير مصرح لك بحذف هذا الحجز' });
    }

    await Booking.findByIdAndDelete(req.params.id);

    res.status(200).json({ message: 'تم حذف الحجز بنجاح' });
  } catch (error) {
    res.status(500).json({ message: error.message || 'خطأ أثناء حذف الحجز' });
  }
};