import User from '../models/User.js';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { v2 as cloudinary } from 'cloudinary';

const generateToken = (user) => {
  return jwt.sign(
    { id: user._id, role: user.role },
    process.env.JWT_SECRET || 'secret_key',
    { expiresIn: '7d' }
  );
};

const sanitizeUser = (userDoc) => {
  const obj = userDoc.toObject ? userDoc.toObject() : { ...userDoc };
  delete obj.password;
  delete obj.otpCode;
  delete obj.otpExpires;
  delete obj.resetPasswordToken;
  delete obj.resetPasswordExpires;
  return obj;
};

const sanitizePublicTrainer = (userDoc) => {
  const obj = userDoc.toObject ? userDoc.toObject() : { ...userDoc };
  return {
    _id: obj._id,
    id: obj._id,
    email: obj.email || '',
    full_name: obj.full_name || '',
    role: obj.role,
    avatar: obj.avatar || '',
    specialty: obj.specialty || '',
    bio: obj.bio || '',
    years_of_experience: obj.years_of_experience || 0,
    experience_details: obj.experience_details || '',
    phone: obj.phone || '',
    linkedin_url: obj.linkedin_url || '',
    createdAt: obj.createdAt,
  };
};

const uploadBufferToCloudinary = (buffer, folder = 'trainers/avatars') => {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder, resource_type: 'image' },
      (error, result) => {
        if (error) return reject(error);
        resolve(result.secure_url);
      }
    );
    stream.end(buffer);
  });
};

// جلب المستخدمين (مع إمكانية التصفية الاختيارية حسب الدور)
export const getAllUsers = async (req, res) => {
  try {
    const { role } = req.query;
    const query = {};

    if (role) {
      query.role = role;
    }

    const users = await User.find(query)
      .select('-password -otpCode -otpExpires -resetPasswordToken -resetPasswordExpires')
      .sort({ createdAt: -1 })
      .limit(500);

    res.status(200).json(users);
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while fetching users' });
  }
};

// 1. Register User (Direct login; enforces trainer profile fields when role === 'trainer')
export const register = async (req, res) => {
  try {
    const {
      email,
      password,
      full_name,
      role,
      specialty,
      bio,
      years_of_experience,
      experience_details,
      phone,
      linkedin_url,
      avatar,
    } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const normalizedEmail = String(email).toLowerCase().trim();
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(400).json({ message: 'User already exists with this email' });
    }

    const requestedRole = String(role || 'student').trim().toLowerCase();
    const assignedRole = requestedRole === 'trainer' ? 'trainer' : 'student';

    const parsedExperience = Number(years_of_experience);

    if (assignedRole === 'trainer') {
      if (!full_name || !String(full_name).trim()) {
        return res.status(400).json({ message: 'Full name is required for trainer registration' });
      }
      if (!specialty || !String(specialty).trim()) {
        return res.status(400).json({ message: 'Specialty is required for trainer registration' });
      }
      if (!bio || !String(bio).trim()) {
        return res.status(400).json({ message: 'Bio is required for trainer registration' });
      }
      if (
        years_of_experience === undefined ||
        years_of_experience === '' ||
        Number.isNaN(parsedExperience) ||
        parsedExperience < 0
      ) {
        return res.status(400).json({ message: 'Valid years of experience is required for trainer registration' });
      }
    }

    let avatarUrl = typeof avatar === 'string' ? avatar.trim() : '';
    if (req.file?.buffer) {
      avatarUrl = await uploadBufferToCloudinary(req.file.buffer);
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const newUser = new User({
      email: normalizedEmail,
      password: hashedPassword,
      full_name: full_name ? String(full_name).trim() : '',
      role: assignedRole,
      avatar: avatarUrl,
      specialty: specialty ? String(specialty).trim() : '',
      bio: bio ? String(bio).trim() : '',
      years_of_experience: Number.isNaN(parsedExperience) ? 0 : parsedExperience,
      experience_details: experience_details ? String(experience_details).trim() : '',
      phone: phone ? String(phone).trim() : '',
      linkedin_url: linkedin_url ? String(linkedin_url).trim() : '',
    });

    await newUser.save();

    const access_token = generateToken(newUser);

    res.status(201).json({
      message: 'Registration successful',
      access_token,
      user: sanitizeUser(newUser),
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error during registration' });
  }
};

// 2. Login User
export const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    const normalizedEmail = String(email || '').toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      return res.status(400).json({ message: 'Invalid email or password' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Invalid email or password' });
    }

    const access_token = generateToken(user);

    res.status(200).json({
      message: 'Login successful',
      access_token,
      user: sanitizeUser(user),
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error during login' });
  }
};

// 3. Forgot Password Request
export const resetPasswordRequest = async (req, res) => {
  try {
    const { email } = req.body;
    const normalizedEmail = String(email || '').toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      return res.status(200).json({ message: 'If an account exists, a reset link has been sent.' });
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    user.resetPasswordToken = resetToken;
    user.resetPasswordExpires = new Date(Date.now() + 30 * 60 * 1000);
    await user.save();

    console.log(`[DEV RESET TOKEN] Link: /reset-password?token=${resetToken}`);

    res.status(200).json({ message: 'Password reset link sent' });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error' });
  }
};

// 4. Reset Password via Token
export const resetPassword = async (req, res) => {
  try {
    const { resetToken, newPassword } = req.body;

    const user = await User.findOne({
      resetPasswordToken: resetToken,
      resetPasswordExpires: { $gt: Date.now() },
    });

    if (!user) {
      return res.status(400).json({ message: 'Invalid or expired password reset token' });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    user.resetPasswordToken = null;
    user.resetPasswordExpires = null;
    await user.save();

    res.status(200).json({ message: 'Password successfully reset' });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error' });
  }
};

// 5. Change Password (For logged-in users)
export const changePassword = async (req, res) => {
  try {
    const userId = req.user?.id;
    const { currentPassword, newPassword } = req.body;

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Incorrect current password' });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    await user.save();

    res.status(200).json({ message: 'Password changed successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while changing password' });
  }
};

export const getMe = async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Not authorized, token missing' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'secret_key');

    const user = await User.findById(decoded.id).select(
      '-password -otpCode -otpExpires -resetPasswordToken -resetPasswordExpires'
    );
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.status(200).json({ user });
  } catch (error) {
    res.status(401).json({ message: 'Not authorized, token failed' });
  }
};

// 6. Public: Get Trainer Public Profile by ID
export const getPublicTrainerById = async (req, res) => {
  try {
    const { id } = req.params;
    const trainer = await User.findOne({ _id: id, role: 'trainer' }).select(
      '-password -otpCode -otpExpires -resetPasswordToken -resetPasswordExpires'
    );

    if (!trainer) {
      return res.status(404).json({ message: 'Trainer not found' });
    }

    res.status(200).json({ trainer: sanitizePublicTrainer(trainer) });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while fetching trainer profile' });
  }
};

// 7. Protected (Trainer Owner Only): Update Own Trainer Profile
export const updateTrainerProfile = async (req, res) => {
  try {
    const { id } = req.params;
    const requesterId = String(req.user?.id || req.user?._id || '');

    if (!requesterId || requesterId !== String(id)) {
      return res.status(403).json({ message: 'Access denied: You can only update your own trainer profile' });
    }

    const trainer = await User.findById(id);
    if (!trainer || trainer.role !== 'trainer') {
      return res.status(404).json({ message: 'Trainer profile not found' });
    }

    const {
      full_name,
      specialty,
      bio,
      years_of_experience,
      experience_details,
      phone,
      linkedin_url,
    } = req.body;

    if (full_name !== undefined) {
      if (!String(full_name).trim()) {
        return res.status(400).json({ message: 'Full name cannot be empty' });
      }
      trainer.full_name = String(full_name).trim();
    }

    if (specialty !== undefined) {
      if (!String(specialty).trim()) {
        return res.status(400).json({ message: 'Specialty cannot be empty' });
      }
      trainer.specialty = String(specialty).trim();
    }

    if (bio !== undefined) {
      if (!String(bio).trim()) {
        return res.status(400).json({ message: 'Bio cannot be empty' });
      }
      trainer.bio = String(bio).trim();
    }

    if (years_of_experience !== undefined && years_of_experience !== '') {
      const parsedExp = Number(years_of_experience);
      if (Number.isNaN(parsedExp) || parsedExp < 0) {
        return res.status(400).json({ message: 'Valid years of experience is required' });
      }
      trainer.years_of_experience = parsedExp;
    }

    if (experience_details !== undefined) {
      trainer.experience_details = String(experience_details).trim();
    }

    if (phone !== undefined) {
      trainer.phone = String(phone).trim();
    }

    if (linkedin_url !== undefined) {
      trainer.linkedin_url = String(linkedin_url).trim();
    }

    if (req.file?.buffer) {
      trainer.avatar = await uploadBufferToCloudinary(req.file.buffer);
    }

    await trainer.save();

    res.status(200).json({
      message: 'Trainer profile updated successfully',
      user: sanitizeUser(trainer),
      trainer: sanitizePublicTrainer(trainer),
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while updating trainer profile' });
  }
};