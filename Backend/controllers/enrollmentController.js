import Enrollment from '../models/Enrollment.js';
import Program from '../models/Program.js';
import { v2 as cloudinary } from 'cloudinary';
import mongoose from 'mongoose';

const getProgramIdFromEnrollment = (enrollment) => {
  return (
    enrollment.course ||
    enrollment.program ||
    enrollment.course_id ||
    enrollment.program_id
  );
};

const isProgramOwner = (program, userId) => {
  if (!program || !program.trainer_id || !userId) return false;
  return program.trainer_id.toString() === userId.toString();
};

const ALLOWED_PAYMENT_METHODS = ['bank_transfer', 'mtn_momo', 'free'];

const normalizePaymentMethod = (method, isFree) => {
  if (isFree) return 'free';
  if (method === 'bank_transfer_sudan') return 'bank_transfer';
  if (ALLOWED_PAYMENT_METHODS.includes(method)) return method;
  return 'bank_transfer';
};

const parseInterests = (value) => {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.map((item) => String(item).trim()).filter(Boolean);
        }
      } catch {
        // Fall through to delimiter split
      }
    }
    return trimmed
      .split(/[\n,،]+/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
};

const buildApplicantInfo = (body = {}, user = {}) => {
  let raw = body.applicant_info;
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch {
      raw = {};
    }
  }
  raw = raw && typeof raw === 'object' ? raw : {};

  const ageSource = raw.age ?? body.age;
  const parsedAge =
    ageSource !== undefined && ageSource !== null && String(ageSource).trim() !== ''
      ? Number(ageSource)
      : undefined;

  return {
    full_name: (raw.full_name ?? body.full_name ?? user.full_name ?? user.name ?? '')
      .toString()
      .trim(),
    age: Number.isFinite(parsedAge) ? parsedAge : undefined,
    whatsapp: (raw.whatsapp ?? body.whatsapp ?? body.phone ?? user.phone ?? '')
      .toString()
      .trim(),
    email: (raw.email ?? body.email ?? user.email ?? '').toString().trim().toLowerCase(),
    academic_level: (raw.academic_level ?? body.academic_level ?? '').toString().trim(),
    field_of_study_or_work: (
      raw.field_of_study_or_work ??
      body.field_of_study_or_work ??
      ''
    )
      .toString()
      .trim(),
    interests: parseInterests(raw.interests ?? body.interests),
    current_residence: (raw.current_residence ?? body.current_residence ?? '')
      .toString()
      .trim(),
  };
};

// @desc    Enroll a student into a course/workshop (Free or direct)
// @route   POST /api/enrollments
// @access  Private (Student)
export const enrollCourse = async (req, res) => {
  try {
    const { courseId, payment_method } = req.body;
    const studentId = req.user._id;

    const course = await Program.findById(courseId);
    if (!course) {
      return res.status(404).json({ message: 'Course or program not found' });
    }

    if (course.is_registration_open === false) {
      return res
        .status(400)
        .json({ message: 'Registration is currently closed for this program' });
    }

    const existingEnrollment = await Enrollment.findOne({
      student: studentId,
      course: courseId,
    });

    if (existingEnrollment) {
      return res.status(400).json({ message: 'Already enrolled in this course' });
    }

    const isFree = !(course.price > 0);
    const method = normalizePaymentMethod(payment_method, isFree);
    const status = isFree ? 'active' : 'pending_approval';
    const paymentStatus = isFree ? 'completed' : 'pending';
    const applicantInfo = buildApplicantInfo(req.body, req.user);

    const enrollment = await Enrollment.create({
      student: studentId,
      course: courseId,
      applicant_info: applicantInfo,
      status,
      payment_method: method,
      payment_status: paymentStatus,
      progress: 0,
      completed_lectures: [],
    });

    res.status(201).json(enrollment);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Submit manual receipt for payment (Bank Transfer or MTN MoMo)
// @route   POST /api/enrollments/manual
// @access  Private (Student)
export const submitManualEnrollment = async (req, res) => {
  try {
    const { courseId, transactionId, payment_method, notes } = req.body;
    const studentId = req.user._id;

    if (!req.file) {
      return res.status(400).json({ message: 'Receipt screenshot image is required' });
    }

    const course = await Program.findById(courseId);
    if (!course) {
      return res.status(404).json({ message: 'Course or program not found' });
    }

    if (course.is_registration_open === false) {
      return res
        .status(400)
        .json({ message: 'Registration is currently closed for this program' });
    }

    const fileBase64 = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;
    const uploadResponse = await cloudinary.uploader.upload(fileBase64, {
      folder: 'academy_receipts',
      resource_type: 'image',
    });

    const chosenMethod = normalizePaymentMethod(payment_method, false);
    const applicantInfo = buildApplicantInfo(req.body, req.user);

    let enrollment = await Enrollment.findOne({ student: studentId, course: courseId });

    if (enrollment) {
      enrollment.applicant_info = applicantInfo;
      enrollment.status = 'pending_approval';
      enrollment.payment_status = 'pending';
      enrollment.payment_method = chosenMethod;
      enrollment.payment_proof = {
        screenshot_url: uploadResponse.secure_url,
        transaction_id: transactionId || '',
        notes: notes || '',
        uploaded_at: new Date(),
      };
      await enrollment.save();
      return res.status(200).json(enrollment);
    }

    enrollment = await Enrollment.create({
      student: studentId,
      course: courseId,
      applicant_info: applicantInfo,
      status: 'pending_approval',
      payment_method: chosenMethod,
      payment_status: 'pending',
      payment_proof: {
        screenshot_url: uploadResponse.secure_url,
        transaction_id: transactionId || '',
        notes: notes || '',
        uploaded_at: new Date(),
      },
      progress: 0,
      completed_lectures: [],
    });

    res.status(201).json(enrollment);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get all enrollments (Admin View)
// @route   GET /api/enrollments
// @access  Private/Admin
export const getEnrollments = async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 0;

    const enrollments = await Enrollment.find({})
      .populate('student', 'full_name name email phone')
      .populate('course', 'title type price')
      .sort({ enrolled_date: -1 })
      .limit(limit);

    res.status(200).json(enrollments);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get enrolled courses for current logged-in student
// @route   GET /api/enrollments/my-courses
// @access  Private (Student)
export const getMyEnrollments = async (req, res) => {
  try {
    const enrollments = await Enrollment.find({ student: req.user._id })
      .populate({
        path: 'course',
        populate: { path: 'sections' },
      })
      .sort({ enrolled_date: -1 });

    res.status(200).json(enrollments);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Update student course progress (Mark lecture completed)
// @route   PUT /api/enrollments/:id/progress
// @access  Private (Student)
export const updateLectureProgress = async (req, res) => {
  try {
    const { lectureId } = req.body;
    if (!lectureId || !mongoose.Types.ObjectId.isValid(lectureId)) {
      return res.status(400).json({ message: 'Valid lectureId is required' });
    }

    const enrollment = await Enrollment.findById(req.params.id);
    if (!enrollment) {
      return res.status(404).json({ message: 'Enrollment record not found' });
    }

    if (enrollment.status !== 'active') {
      return res
        .status(403)
        .json({ message: 'Your enrollment is not active or is pending approval.' });
    }

    const course = await Program.findById(enrollment.course);
    if (!course) {
      return res.status(404).json({ message: 'Associated course not found' });
    }

    let totalLectures = 0;
    if (course.sections && Array.isArray(course.sections)) {
      course.sections.forEach((section) => {
        if (section.lectures) {
          totalLectures += section.lectures.length;
        }
      });
    }

    const lectureObjectId = new mongoose.Types.ObjectId(lectureId);

    const alreadyCompleted = enrollment.completed_lectures.some(
      (id) => id.toString() === lectureObjectId.toString()
    );

    if (!alreadyCompleted) {
      enrollment.completed_lectures.push(lectureObjectId);
    }

    if (totalLectures > 0) {
      enrollment.progress = Math.round(
        (enrollment.completed_lectures.length / totalLectures) * 100
      );
    }

    if (enrollment.progress >= 100) {
      enrollment.status = 'completed';
    }

    await enrollment.save();

    res.status(200).json(enrollment);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get enrollments for programs/workshops owned by the logged-in user (trainer or admin)
// @route   GET /api/enrollments/trainer
// @access  Private
export const getTrainerEnrollments = async (req, res) => {
  try {
    const ownedPrograms = await Program.find({
      $or: [{ trainer_id: req.user._id }, { trainer_id: req.user._id.toString() }],
    }).select('_id title type');

    const ownedProgramIds = ownedPrograms.map((p) => p._id);

    const enrollments = await Enrollment.find({
      course: { $in: ownedProgramIds },
    })
      .populate('student', 'full_name name email phone')
      .populate('course', 'title type price currency trainer_id')
      .sort({ enrolled_date: -1, _id: -1 });

    res.status(200).json(enrollments);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Approve student enrollment (only if logged-in user owns the program/workshop)
// @route   PUT /api/enrollments/:id/approve
// @access  Private
export const approveEnrollment = async (req, res) => {
  try {
    const enrollment = await Enrollment.findById(req.params.id);
    if (!enrollment) {
      return res.status(404).json({ message: 'Enrollment record not found' });
    }

    const programId = getProgramIdFromEnrollment(enrollment);
    const program = programId ? await Program.findById(programId) : null;

    if (!isProgramOwner(program, req.user._id)) {
      return res.status(403).json({
        message:
          'Not authorized: you can only approve enrollments for your own programs or workshops.',
      });
    }

    enrollment.status = 'active';
    enrollment.payment_status = 'completed';
    enrollment.approved_by = req.user._id;
    enrollment.approved_at = new Date();

    await enrollment.save();
    res.status(200).json({ message: 'Enrollment approved successfully', enrollment });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Reject student enrollment (only if logged-in user owns the program/workshop)
// @route   PUT /api/enrollments/:id/reject
// @access  Private
export const rejectEnrollment = async (req, res) => {
  try {
    const { reason } = req.body;
    const enrollment = await Enrollment.findById(req.params.id);
    if (!enrollment) {
      return res.status(404).json({ message: 'Enrollment record not found' });
    }

    const programId = getProgramIdFromEnrollment(enrollment);
    const program = programId ? await Program.findById(programId) : null;

    if (!isProgramOwner(program, req.user._id)) {
      return res.status(403).json({
        message:
          'Not authorized: you can only reject enrollments for your own programs or workshops.',
      });
    }

    enrollment.status = 'rejected';
    enrollment.payment_status = 'rejected';
    enrollment.rejection_reason = reason || 'Payment receipt verification failed.';

    await enrollment.save();
    res.status(200).json({ message: 'Enrollment rejected', enrollment });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get overall stats for Student Dashboard
// @route   GET /api/enrollments/stats
// @access  Private (Student)
export const getStudentDashboardStats = async (req, res) => {
  try {
    const studentId = req.user._id;

    const [totalEnrollments, activeEnrollments, completedEnrollments] = await Promise.all([
      Enrollment.countDocuments({ student: studentId }),
      Enrollment.countDocuments({ student: studentId, status: 'active' }),
      Enrollment.countDocuments({ student: studentId, status: 'completed' }),
    ]);

    const myEnrollments = await Enrollment.find({ student: studentId })
      .populate('course', 'title type price')
      .sort({ enrolled_date: -1 })
      .limit(10);

    res.status(200).json({
      success: true,
      stats: {
        total_enrollments: totalEnrollments,
        active_courses: activeEnrollments,
        completed_courses: completedEnrollments,
      },
      my_enrollments: myEnrollments,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};