import streamifier from 'streamifier';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import cloudinary from '../config/cloudinary.js';
import LiveSession from '../models/LiveSession.js';
import Booking from '../models/Booking.js';
import Notification from '../models/Notification.js';
import User from '../models/User.js';

const ensureCloudinaryConfigured = () => {
  const current = cloudinary.config();
  if (!current?.api_key && process.env.CLOUDINARY_API_KEY) {
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
    });
  }
};

const APPROVED_BOOKING_STATUSES = [
  'approved',
  'confirmed',
  'booked',
  'active',
  'مؤكد',
  'معتمد',
  'مقبول'
];

const ALLOWED_HOSTS = new Set([
  'res.cloudinary.com',
  'api.cloudinary.com',
]);

const isAdminUser = (user) => Boolean(user && user.role === 'admin');

const isAssignedTrainer = (session, user) => {
  if (!user || !session?.trainer_id) return false;
  return session.trainer_id.toString() === user._id.toString();
};

// صلاحيات التحكم الكاملة للغرفة: للمدير أو للمدرب المعيّن/الحاجز للجلسة فقط (الطالب لا يملك صلاحيات كاملة)
const hasFullRoomAccess = (session, user) => {
  if (!user) return false;
  if (user.role === 'student') return false;
  return isAdminUser(user) || isAssignedTrainer(session, user);
};

// إصلاح ترميز أسماء الملفات العربية القادمة من Multer (Latin-1 -> UTF-8)
const decodeUtf8Filename = (name = '') => {
  if (!name || typeof name !== 'string') return '';
  if (!/[ÃÂÙÚØ]/.test(name)) return name;
  try {
    const decoded = Buffer.from(name, 'latin1').toString('utf8');
    if (decoded && !decoded.includes('\ufffd')) {
      return decoded;
    }
  } catch {
    // Keep original name on decode error
  }
  return name;
};

const emitToSession = (req, sessionId, eventName, payload) => {
  const io = req.app?.get?.('io');
  if (io) {
    io.to(`session:${sessionId}`).emit(eventName, payload);
  }
};

// ===== صوت القاعة المباشر: الطالب والمدرب والمدير يتحدثون ويسمعون بعضهم =====
const attachVoiceToSocket = (socket, io) => {
  let room = null;

  const leaveVoice = () => {
    if (!room) return;
    const previous = room;
    room = null;
    socket.leave(previous);
    socket.to(previous).emit('voice:peer-left', { id: socket.id });
  };

  socket.on('voice:join', async (payload, reply) => {
    const respond = typeof reply === 'function' ? reply : () => {};
    try {
      const sessionId = String(payload?.sessionId || '');
      const decoded = jwt.verify(socket.handshake.auth?.token || '', process.env.JWT_SECRET);
      const userId = String(
        decoded.id || decoded._id || decoded.userId || decoded.user?._id || decoded.user?.id || ''
      );
      if (!mongoose.isValidObjectId(sessionId) || !mongoose.isValidObjectId(userId)) {
        return respond({ ok: false, message: 'بيانات الدخول إلى الصوت غير صالحة' });
      }

      // Only people who entered the room (PIN / trainer / admin) can talk and listen
      const isInside = await LiveSession.exists({
        _id: sessionId,
        attendance: { $elemMatch: { user_id: userId, left_at: null } },
      });
      if (!isInside) {
        return respond({ ok: false, message: 'يجب الدخول إلى القاعة أولاً' });
      }
      if (!socket.connected) return;

      leaveVoice();
      room = `voice:${sessionId}`;
      const peers = [...(io.sockets.adapter.rooms.get(room) || [])];
      socket.join(room);
      respond({ ok: true, peers });
    } catch (err) {
      console.warn('[voice:join]', err.message);
      respond({ ok: false, message: 'تعذر الاتصال بصوت القاعة' });
    }
  });

  socket.on('voice:signal', ({ to, data } = {}) => {
    if (!room || !data || !io.sockets.adapter.rooms.get(room)?.has(to)) return;
    io.to(to).emit('voice:signal', { from: socket.id, data });
  });

  socket.on('voice:leave', leaveVoice);
  socket.on('disconnecting', leaveVoice);
};

// Turns voice on once, the first time anyone joins a live session
const voiceReadyServers = new WeakSet();
const ensureVoiceReady = (req) => {
  const io = req.app?.get?.('io');
  if (!io) {
    console.warn("[voice] Socket.IO not found: add app.set('io', io) in your server file");
    return;
  }
  if (voiceReadyServers.has(io)) return;
  voiceReadyServers.add(io);
  io.sockets.sockets.forEach((socket) => attachVoiceToSocket(socket, io));
  io.on('connection', (socket) => attachVoiceToSocket(socket, io));
};

const buildAttendanceSummary = (attendance = []) => {
  const nowMs = Date.now();

  const records = (Array.isArray(attendance) ? attendance : []).map((entry) => {
    const joinedAt = entry.joined_at ? new Date(entry.joined_at) : null;
    const leftAt = entry.left_at ? new Date(entry.left_at) : null;
    const isOnline = Boolean(joinedAt && !leftAt);

    let stayMinutes = Number(entry.stay_duration_minutes || 0);
    if (joinedAt) {
      const endMs = leftAt ? leftAt.getTime() : nowMs;
      stayMinutes = Math.max(0, Math.round((endMs - joinedAt.getTime()) / 60000));
    }

    return {
      _id: entry._id,
      user_id: entry.user_id,
      user_name: entry.user_name || 'مشارك',
      role: entry.role || 'student',
      is_online: isOnline,
      joined_at: joinedAt,
      left_at: leftAt,
      stay_duration_minutes: stayMinutes
    };
  });

  const activeStudents = records.filter(
    (r) => r.role === 'student' && r.is_online
  );
  const allStudents = records.filter((r) => r.role === 'student');

  return {
    records,
    total_participants: records.length,
    online_count: records.filter((r) => r.is_online).length,
    total_students: allStudents.length,
    online_students_count: activeStudents.length,
    online_students: activeStudents
  };
};

const uploadBufferToCloudinary = (file) => {
  return new Promise((resolve, reject) => {
    ensureCloudinaryConfigured();

    const hasCloudinaryConfig =
      process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET;

    if (!hasCloudinaryConfig) {
      return resolve(null);
    }

    const cleanName = decodeUtf8Filename(file.originalname || 'file');
    const isPdf =
      cleanName.toLowerCase().endsWith('.pdf') ||
      String(file.mimetype || '').toLowerCase().includes('pdf');

    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: 'live-sessions/materials',
        resource_type: isPdf ? 'raw' : 'auto',
        type: 'upload',
        access_mode: 'public',
        use_filename: true,
        unique_filename: true,
        filename_override: cleanName
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );

    streamifier.createReadStream(file.buffer).pipe(uploadStream);
  });
};

const detectFileType = (fileName = '', mimeType = '') => {
  const lowerName = decodeUtf8Filename(fileName).toLowerCase();
  const lowerMime = mimeType.toLowerCase();

  if (lowerName.endsWith('.pdf') || lowerMime.includes('pdf')) return 'pdf';
  if (
    lowerName.endsWith('.doc') ||
    lowerName.endsWith('.docx') ||
    lowerMime.includes('word') ||
    lowerMime.includes('document')
  ) {
    return 'word';
  }
  if (
    lowerName.endsWith('.xls') ||
    lowerName.endsWith('.xlsx') ||
    lowerName.endsWith('.csv') ||
    lowerMime.includes('sheet') ||
    lowerMime.includes('excel')
  ) {
    return 'excel';
  }
  if (
    lowerName.endsWith('.ppt') ||
    lowerName.endsWith('.pptx') ||
    lowerMime.includes('presentation') ||
    lowerMime.includes('powerpoint')
  ) {
    return 'powerpoint';
  }
  if (
    /\.(mp4|webm|ogg|mov|m4v)$/i.test(lowerName) ||
    lowerMime.startsWith('video/')
  ) {
    return 'video';
  }
  if (
    /\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(lowerName) ||
    lowerMime.startsWith('image/')
  ) {
    return 'image';
  }
  return fileName ? 'other' : 'none';
};

const finalizeAttendanceEntry = (entry, leftTime = new Date()) => {
  entry.left_at = leftTime;
  if (entry.joined_at) {
    const diffMs = Math.max(
      0,
      new Date(leftTime).getTime() - new Date(entry.joined_at).getTime()
    );
    entry.stay_duration_minutes = Math.round(diffMs / 60000);
  }
};

const upsertAttendanceEntry = (session, user, joinedAt = new Date()) => {
  const userIdStr = user._id.toString();
  const participantName = user.full_name || user.name || 'مستخدم';
  const idx = session.attendance.findIndex(
    (att) => att.user_id && att.user_id.toString() === userIdStr
  );

  if (idx > -1) {
    session.attendance[idx].user_name = participantName;
    session.attendance[idx].role = user.role;
    session.attendance[idx].joined_at = joinedAt;
    session.attendance[idx].left_at = null;
    session.attendance[idx].stay_duration_minutes = 0;
  } else {
    session.attendance.push({
      user_id: user._id,
      user_name: participantName,
      role: user.role,
      joined_at: joinedAt,
      left_at: null,
      stay_duration_minutes: 0
    });
  }
};

const parseCloudinaryUrl = (rawUrl) => {
  try {
    const parsed = new URL(rawUrl);
    if (!ALLOWED_HOSTS.has(parsed.hostname)) return null;

    const parts = parsed.pathname.split('/').filter(Boolean);
    if (parts.length < 4) return null;

    const cloudName = parts[0];
    const resourceType = parts[1]; // image | raw | video | auto
    const deliveryType = parts[2]; // upload | authenticated | private

    let rest = parts.slice(3);
    const versionIdx = rest.findIndex((seg) => /^v\d+$/.test(seg));
    if (versionIdx > -1) {
      rest = rest.slice(versionIdx + 1);
    }

    const fullPath = rest.join('/');
    if (!cloudName || !fullPath) return null;

    const extMatch = fullPath.match(/\.([a-z0-9]+)$/i);
    const format = extMatch ? extMatch[1].toLowerCase() : 'pdf';
    const lastDot = fullPath.lastIndexOf('.');
    const publicIdWithoutExt = lastDot === -1 ? fullPath : fullPath.slice(0, lastDot);

    return {
      cloudName,
      resourceType,
      deliveryType,
      fullPath,
      publicIdWithoutExt,
      format
    };
  } catch {
    return null;
  }
};

const buildSignedCloudinaryUrl = (meta, overrideResourceType = null) => {
  if (!meta || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
    return null;
  }
  ensureCloudinaryConfigured();

  const rt = overrideResourceType || meta.resourceType || 'auto';
  const deliveryType =
    meta.deliveryType === 'authenticated' || meta.deliveryType === 'private'
      ? meta.deliveryType
      : 'upload';
  const publicId = rt === 'raw' ? meta.fullPath : meta.publicIdWithoutExt;

  return cloudinary.url(publicId, {
    cloud_name: meta.cloudName || process.env.CLOUDINARY_CLOUD_NAME,
    resource_type: rt,
    type: deliveryType,
    format: rt === 'raw' ? undefined : meta.format,
    sign_url: true,
    secure: true,
  });
};

const buildCloudinaryCandidateUrls = (meta) => {
  if (!meta) return [];
  ensureCloudinaryConfigured();

  const candidates = [];
  const deliveryType =
    meta.deliveryType === 'authenticated' || meta.deliveryType === 'private'
      ? meta.deliveryType
      : 'upload';
  const resourceTypes = Array.from(
    new Set([meta.resourceType, 'raw', 'image'].filter(Boolean))
  );

  for (const rt of resourceTypes) {
    const publicId = rt === 'raw' ? meta.fullPath : meta.publicIdWithoutExt;

    if (process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET) {
      try {
        const apiUrl = cloudinary.utils.api_download_url(publicId, meta.format, {
          resource_type: rt,
          type: deliveryType,
        });
        if (apiUrl) candidates.push(apiUrl);
      } catch {
        // Skip if api_download_url fails for this resource_type
      }

      try {
        const signedUrl = buildSignedCloudinaryUrl(meta, rt);
        if (signedUrl) candidates.push(signedUrl);
      } catch {
        // Skip if signed URL generation fails
      }
    }

    const baseHost = `https://res.cloudinary.com/${meta.cloudName || process.env.CLOUDINARY_CLOUD_NAME}`;
    const pathTarget = rt === 'raw' ? meta.fullPath : `${meta.publicIdWithoutExt}.${meta.format}`;
    candidates.push(`${baseHost}/${rt}/${deliveryType}/${pathTarget}`);
  }

  return Array.from(new Set(candidates.filter(Boolean)));
};

const fetchSessionFile = async (fileUrl) => {
  ensureCloudinaryConfigured();

  const meta = parseCloudinaryUrl(fileUrl);
  if (!meta || meta.cloudName !== process.env.CLOUDINARY_CLOUD_NAME) return null;

  const fullPath = decodeURIComponent(meta.fullPath);
  // Only files uploaded through live sessions
  if (!fullPath.startsWith('live-sessions/materials/')) return null;

  const isRaw = meta.resourceType === 'raw';
  const downloadUrl = cloudinary.utils.private_download_url(
    isRaw ? fullPath : decodeURIComponent(meta.publicIdWithoutExt),
    isRaw ? '' : meta.format,
    { resource_type: meta.resourceType, type: meta.deliveryType }
  );

  // Signed download first, then the normal URL
  for (const url of [downloadUrl, fileUrl]) {
    try {
      const response = await fetch(url);
      if (response.ok) return Buffer.from(await response.arrayBuffer());
      console.warn(
        '[document-content] Cloudinary status:',
        response.status,
        response.headers.get('x-cld-error') || ''
      );
    } catch (err) {
      console.warn('[document-content] fetch error:', err.message);
    }
  }
  return null;
};

// 1. جلب كافة الجلسات (المدير يرى الكل، المدرب يرى جلساته فقط)
export const getAllLiveSessions = async (req, res) => {
  try {
    let query = {};
    if (!isAdminUser(req.user)) {
      query.trainer_id = req.user._id;
    }

    const sessions = await LiveSession.find(query)
      .sort({ date: 1, start_time: 1 })
      .limit(500);
    res.status(200).json(sessions);
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while fetching live sessions' });
  }
};

// جلب سجل الحضور والانصراف المباشر للجلسة (للمدير أو المدرب المعيّن فقط)
export const getSessionAttendance = async (req, res) => {
  try {
    const session = await LiveSession.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ message: 'الجلسة المباشرة غير موجودة' });
    }

    if (!hasFullRoomAccess(session, req.user)) {
      return res.status(403).json({
        message: 'سجل الحضور متاح للمدير أو المدرب المكلف بالجلسة فقط'
      });
    }

    const summary = buildAttendanceSummary(session.attendance);
    res.status(200).json({
      sessionId: session._id,
      ...summary
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while fetching attendance' });
  }
};

// فتح الغرفة للمدير مباشرة مع إمكانية تعيين أو توليد مفتاح الدخول (room_code) للطلاب
export const openRoomForAdmin = async (req, res) => {
  try {
    if (!isAdminUser(req.user)) {
      return res.status(403).json({ message: 'هذا الإجراء مخصص للمدير فقط' });
    }

    const { id } = req.params;
    const { room_code } = req.body || {};

    const session = await LiveSession.findById(id);
    if (!session) {
      return res.status(404).json({ message: 'الجلسة المباشرة غير موجودة' });
    }

    const studentKey =
      room_code && String(room_code).trim()
        ? String(room_code).trim()
        : session.room_code || Math.floor(1000 + Math.random() * 9000).toString();

    session.room_code = studentKey;
    if (session.status === 'scheduled' || session.status === 'مجدولة') {
      session.status = 'ongoing';
    }

    const now = new Date();
    upsertAttendanceEntry(session, req.user, now);

    await session.save();
    const attendanceSummary = buildAttendanceSummary(session.attendance);

    emitToSession(req, session._id, 'session:room-opened', {
      sessionId: session._id,
      status: session.status,
      room_code: session.room_code,
      attendance: attendanceSummary
    });

    res.status(200).json({
      message: 'تم فتح الغرفة للمدير بنجاح، يرجى تزويد الطلاب بمفتاح الدخول',
      room_key: session.room_code,
      is_host: true,
      has_full_access: true,
      joined_at: now,
      attendance: attendanceSummary,
      session
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while opening room for admin' });
  }
};

// 2. الدخول إلى الجلسة مع التحقق من الحجز والتوقيت ومفتاح الدخول وتسجيل وقت الدخول
export const joinLiveSession = async (req, res) => {
  try {
    ensureVoiceReady(req);

    const { id } = req.params;
    const { room_code } = req.body || {};
    const userId = req.user._id;
    const userRole = req.user.role;

    const session = await LiveSession.findById(id);
    if (!session) {
      return res.status(404).json({ message: 'الجلسة المباشرة غير موجودة' });
    }

    const isAdmin = isAdminUser(req.user);
    const isTrainer = isAssignedTrainer(session, req.user);
    let hasFullAccess = isAdmin || isTrainer;

    if (isTrainer && session.booking_id) {
      const booking = await Booking.findById(session.booking_id);
      if (booking && booking.status) {
        const normalizedStatus = String(booking.status).trim().toLowerCase();
        hasFullAccess = APPROVED_BOOKING_STATUSES.includes(normalizedStatus);
        if (!hasFullAccess && !isAdmin) {
          return res.status(403).json({
            message: 'عذراً، يجب اعتماد حجز القاعة أولاً لمنحك الصلاحيات الكاملة للجلسة.'
          });
        }
      }
    }

    if (!isAdmin) {
      if (!isTrainer) {
        const providedKey = String(room_code || '').trim();
        const expectedKey = String(session.room_code || '').trim();
        if (!providedKey || !expectedKey || providedKey !== expectedKey) {
          return res.status(403).json({
            message: 'مفتاح الدخول غير صحيح. يرجى إدخال المفتاح الذي زوّدك به المدير للدخول إلى الغرفة.'
          });
        }
      } else {
        const sessionDateTime = new Date(`${session.date}T${session.start_time}:00`);
        const now = new Date();

        const durationMinutes = session.duration_minutes || 120;
        const sessionEndTime = new Date(
          sessionDateTime.getTime() + durationMinutes * 60000 + 15 * 60000
        );
        const earliestStartTime = new Date(sessionDateTime.getTime() - 15 * 60000);

        if (now < earliestStartTime) {
          return res.status(403).json({
            message: 'عذراً، لا يمكنك دخول القاعة إلا قبل موعد الجلسة بـ 15 دقيقة فقط.'
          });
        }

        if (now > sessionEndTime) {
          return res.status(403).json({
            message: 'عذراً، انتهت فترة السماح لهذه الجلسة وتم إغلاق القاعة.'
          });
        }
      }
    }

    const now = new Date();
    const participantName = req.user.full_name || req.user.name || 'مستخدم';
    upsertAttendanceEntry(session, req.user, now);

    if (isTrainer) {
      session.has_full_trainer_access = hasFullAccess;
    }

    if (session.status === 'scheduled' || session.status === 'مجدولة') {
      session.status = 'ongoing';
    }

    await session.save();
    const attendanceSummary = buildAttendanceSummary(session.attendance);

    emitToSession(req, session._id, 'session:participant-joined', {
      sessionId: session._id,
      user_id: userId,
      user_name: participantName,
      role: userRole,
      is_online: true,
      joined_at: now,
      left_at: null,
      attendance: attendanceSummary
    });

    res.status(200).json({
      message: 'تم التحقق بنجاح والدخول إلى القاعة',
      is_host: hasFullAccess,
      has_full_access: hasFullAccess,
      joined_at: now,
      attendance: attendanceSummary,
      session
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while joining session' });
  }
};

// تسجيل وقت خروج المستخدم وحساب مدة البقاء في الجلسة
export const leaveLiveSession = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;

    const session = await LiveSession.findById(id);
    if (!session) {
      return res.status(404).json({ message: 'الجلسة المباشرة غير موجودة' });
    }

    const leftAt = new Date();
    const entry = session.attendance.find(
      (att) => att.user_id && att.user_id.toString() === userId.toString() && !att.left_at
    );

    if (entry) {
      finalizeAttendanceEntry(entry, leftAt);
    }

    const wasPresenterSharing = Boolean(
      session.screen_share?.is_sharing &&
      session.screen_share.presenter_id?.toString() === userId.toString()
    );

    if (wasPresenterSharing) {
      session.screen_share = {
        ...(session.screen_share?.toObject?.() || {}),
        is_sharing: false,
        share_type: 'none',
        stream_id: '',
        stopped_at: leftAt
      };
    }

    await session.save();
    const attendanceSummary = buildAttendanceSummary(session.attendance);

    if (wasPresenterSharing) {
      emitToSession(req, session._id, 'session:screen-share', {
        sessionId: session._id,
        single_stream_only: true,
        screen_share: session.screen_share
      });
    }

    emitToSession(req, session._id, 'session:participant-left', {
      sessionId: session._id,
      user_id: userId,
      user_name: entry?.user_name || req.user.full_name || req.user.name || 'مشارك',
      role: entry?.role || req.user.role,
      is_online: false,
      left_at: leftAt,
      stay_duration_minutes: entry ? entry.stay_duration_minutes : 0,
      attendance: attendanceSummary
    });

    res.status(200).json({
      message: 'تم تسجيل وقت الخروج بنجاح',
      left_at: leftAt,
      stay_duration_minutes: entry ? entry.stay_duration_minutes : 0,
      attendance: attendanceSummary,
      session
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while leaving session' });
  }
};

// 3. إنشاء جلسة جديدة بواسطة المدير (Admin) لمدرب مسجل في قاعدة البيانات أو لنفسه
export const createLiveSession = async (req, res) => {
  try {
    if (!isAdminUser(req.user)) {
      return res.status(403).json({ message: 'إنشاء الجلسات مخصص للمدير فقط' });
    }

    const {
      title,
      trainer_id,
      trainer_name,
      host_mode,
      booking_id,
      date,
      start_time,
      duration_minutes,
      room_code,
      meeting_url,
      notes
    } = req.body;

    if (!title || !String(title).trim()) {
      return res.status(400).json({ message: 'يرجى إدخال عنوان الجلسة' });
    }

    let resolvedTrainerId = req.user._id;
    let resolvedTrainerName =
      req.user.full_name || req.user.name || trainer_name || 'المدير';
    let isSelfRoom = host_mode === 'self' || !trainer_id;

    if (!isSelfRoom) {
      if (!mongoose.Types.ObjectId.isValid(trainer_id)) {
        return res.status(400).json({ message: 'معرّف المدرب غير صالح' });
      }

      const registeredTrainer = await User.findById(trainer_id).select(
        'full_name name role status'
      );

      if (!registeredTrainer) {
        return res.status(404).json({
          message: 'المدرب المحدد غير مسجل في قاعدة البيانات'
        });
      }

      const isSameAsAdmin =
        registeredTrainer._id.toString() === req.user._id.toString();

      if (!isSameAsAdmin && registeredTrainer.role !== 'trainer') {
        return res.status(400).json({
          message: 'المستخدم المحدد ليس مسجلاً كمدرب في النظام'
        });
      }

      resolvedTrainerId = registeredTrainer._id;
      resolvedTrainerName =
        registeredTrainer.full_name ||
        registeredTrainer.name ||
        trainer_name ||
        'مدرب';
      isSelfRoom = isSameAsAdmin;
    }

    const generatedRoomCode =
      room_code && String(room_code).trim()
        ? String(room_code).trim()
        : Math.floor(1000 + Math.random() * 9000).toString();

    const newSession = new LiveSession({
      title: String(title).trim(),
      trainer_id: resolvedTrainerId,
      trainer_name: resolvedTrainerName,
      booking_id: booking_id || null,
      has_full_trainer_access: true,
      date,
      start_time,
      duration_minutes: duration_minutes || 120,
      room_code: generatedRoomCode,
      meeting_url: meeting_url || '',
      notes: notes || '',
      status: 'scheduled'
    });

    await newSession.save();

    if (!isSelfRoom) {
      await Notification.create({
        user_id: resolvedTrainerId,
        title: 'تم اعتماد جدولتك ورمز دخول القاعة',
        body: `تم جدولة جلستك "${title}" بتاريخ ${date}. رمز دخول القاعة الخاص بك هو: ${generatedRoomCode}`,
        type: 'session',
        link: '/trainer/sessions'
      });
    }

    res.status(201).json({
      message: isSelfRoom
        ? 'تم إنشاء الغرفة للمدير بنجاح وتوليد رمز الدخول'
        : 'تم إنشاء الجلسة للمدرب بنجاح وتوليد رمز الدخول',
      is_self_room: isSelfRoom,
      data: newSession
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while creating live session' });
  }
};

// 4. تحديث إعدادات الغرفة أو أدوات التحكم (للمدير أو المدرب المكلف فقط)
export const updateLiveSession = async (req, res) => {
  try {
    const session = await LiveSession.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ message: 'الجلسة غير موجودة' });
    }

    if (!hasFullRoomAccess(session, req.user)) {
      return res.status(403).json({ message: 'غير مصرح لك بتعديل إعدادات الغرفة' });
    }

    const updatedSession = await LiveSession.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );

    emitToSession(req, session._id, 'session:settings-updated', {
      sessionId: session._id,
      is_chat_enabled: updatedSession.is_chat_enabled,
      is_audio_muted_for_all: updatedSession.is_audio_muted_for_all,
      allow_student_screen_share: updatedSession.allow_student_screen_share,
      session: updatedSession
    });

    res.status(200).json({
      message: 'تم تحديث إعدادات الجلسة بنجاح',
      data: updatedSession
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while updating live session' });
  }
};

// بدء أو إيقاف مشاركة الشاشة (عرض بث مباشر واحد فقط بدون رفع صور)
export const updateScreenShare = async (req, res) => {
  try {
    const { is_sharing, share_type, stream_id } = req.body || {};
    const session = await LiveSession.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ message: 'الجلسة غير موجودة' });
    }

    if (!hasFullRoomAccess(session, req.user)) {
      return res.status(403).json({
        message: 'مشاركة الشاشة متاحة للمدير أو المدرب المكلف بالجلسة فقط'
      });
    }

    const now = new Date();
    const presenterIdStr = req.user._id.toString();

    if (is_sharing) {
      if (
        session.screen_share?.is_sharing &&
        session.screen_share.presenter_id &&
        session.screen_share.presenter_id.toString() !== presenterIdStr
      ) {
        return res.status(409).json({
          message: 'يوجد بث مشاركة شاشة نشط حالياً. يرجى إيقافه أولاً.'
        });
      }

      session.screen_share = {
        is_sharing: true,
        presenter_id: req.user._id,
        presenter_name: req.user.full_name || req.user.name || 'المدرب',
        share_type: share_type === 'window' || share_type === 'tab' ? share_type : 'screen',
        stream_id: stream_id ? String(stream_id).trim() : `stream_${session._id}_${presenterIdStr}`,
        started_at: now,
        stopped_at: null
      };
    } else {
      session.screen_share = {
        ...(session.screen_share?.toObject?.() || {}),
        is_sharing: false,
        share_type: 'none',
        stream_id: '',
        stopped_at: now
      };
    }

    await session.save();
    emitToSession(req, session._id, 'session:screen-share', {
      sessionId: session._id,
      single_stream_only: true,
      screen_share: session.screen_share
    });

    res.status(200).json({
      message: is_sharing ? 'تم بدء مشاركة الشاشة' : 'تم إيقاف مشاركة الشاشة',
      single_stream_only: true,
      screen_share: session.screen_share,
      data: session
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while updating screen share' });
  }
};

// فتح أو تحديث أو إغلاق عرض ملف / مستند / صورة / عرض تقديمي في منصة الجلسة للطلاب
export const updatePresentedDocument = async (req, res) => {
  try {
    const session = await LiveSession.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ message: 'الجلسة غير موجودة' });
    }

    if (!hasFullRoomAccess(session, req.user)) {
      return res.status(403).json({
        message: 'عرض المستندات والملفات متاح للمدير أو المدرب المكلف بالجلسة فقط'
      });
    }

    const {
      is_presenting,
      file_url,
      file_name,
      file_type,
      page,
      total_pages,
      zoom,
      follow_host
    } = req.body || {};

    const now = new Date();
    const active = Boolean(is_presenting);

    if (active && !file_url && !file_name) {
      return res.status(400).json({ message: 'يرجى تحديد الملف أو المستند المراد عرضه' });
    }

    const resolvedName = decodeUtf8Filename(
      String(file_name || session.active_document?.file_name || '').trim()
    );
    const resolvedUrl = String(file_url || session.active_document?.file_url || '').trim();
    const resolvedType =
      file_type && file_type !== 'none'
        ? String(file_type)
        : detectFileType(resolvedName, '');

    session.active_document = active
      ? {
          is_presenting: true,
          presenter_id: req.user._id,
          presenter_name: req.user.full_name || req.user.name || 'المدرب',
          file_url: resolvedUrl,
          file_name: resolvedName,
          file_type: resolvedType,
          page: Math.max(1, Number(page) || 1),
          total_pages: Math.max(1, Number(total_pages) || 1),
          zoom: Math.min(250, Math.max(50, Number(zoom) || 100)),
          follow_host: follow_host !== undefined ? Boolean(follow_host) : true,
          updated_at: now
        }
      : {
          ...(session.active_document?.toObject?.() || {}),
          is_presenting: false,
          page: 1,
          updated_at: now
        };

    await session.save();

    emitToSession(req, session._id, 'session:document-state', {
      sessionId: session._id,
      active_document: session.active_document
    });

    res.status(200).json({
      message: active ? 'تم تحديث عرض الملف في القاعة' : 'تم إغلاق عرض الملف',
      active_document: session.active_document,
      data: session
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while updating presented document' });
  }
};

// جلب محتوى الملف عبر الخادم لعرضه للطلاب
export const getSessionDocumentContent = async (req, res) => {
  try {
    const session = await LiveSession.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ message: 'الجلسة غير موجودة' });
    }

    const userId = req.user._id.toString();
    const hasJoined = session.attendance.some(
      (att) => att.user_id?.toString() === userId
    );
    if (!hasJoined && !hasFullRoomAccess(session, req.user)) {
      return res.status(403).json({ message: 'يجب الانضمام إلى الجلسة أولاً' });
    }

    const targetUrl = String(
      req.query.url || session.active_document?.file_url || ''
    ).trim();

    const belongsToSession =
      targetUrl &&
      (session.active_document?.file_url === targetUrl ||
        session.messages.some((m) => m.file_url === targetUrl));
    if (!belongsToSession) {
      return res.status(403).json({ message: 'الملف لا ينتمي إلى هذه الجلسة' });
    }

    const buffer = await fetchSessionFile(targetUrl);
    if (!buffer) {
      return res.status(502).json({ message: 'تعذر جلب محتوى الملف من مصدر التخزين' });
    }

    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');
    return res.status(200).send(buffer);
  } catch (error) {
    console.error('[getSessionDocumentContent] error:', error);
    return res.status(500).json({ message: 'تعذر تحميل الملف' });
  }
};

// إرسال رسالة نصية أو ملف (PDF / Word / Excel / PowerPoint / صورة / فيديو) في الدردشة المباشرة
export const sendSessionMessage = async (req, res) => {
  try {
    const session = await LiveSession.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ message: 'الجلسة غير موجودة' });
    }

    const hostAccess = hasFullRoomAccess(session, req.user);
    if (!session.is_chat_enabled && !hostAccess) {
      return res.status(403).json({ message: 'الدردشة معطلة حالياً من قبل المدرب' });
    }

    const text = String(req.body?.text || '').trim();
    const uploadedFile = req.file;
    let fileUrl = uploadedFile?.path || uploadedFile?.secure_url || req.body?.file_url || '';

    if (!fileUrl && uploadedFile?.buffer) {
      const cloudResult = await uploadBufferToCloudinary(uploadedFile);
      fileUrl = cloudResult?.secure_url || cloudResult?.url || '';
    }

    const fileName = decodeUtf8Filename(uploadedFile?.originalname || req.body?.file_name || '');
    const fileMime = uploadedFile?.mimetype || req.body?.file_mime || '';
    const fileSize = Number(uploadedFile?.size || req.body?.file_size_bytes || 0);

    if (!text && !fileUrl && !fileName) {
      return res.status(400).json({ message: 'يرجى إدخال رسالة نصية أو إرفاق ملف' });
    }

    const message = {
      sender_id: req.user._id,
      sender_name: req.user.full_name || req.user.name || 'مستخدم',
      sender_role: req.user.role,
      text,
      file_url: fileUrl,
      file_name: fileName,
      file_type: fileUrl || fileName ? detectFileType(fileName, fileMime) : 'none',
      file_size_bytes: fileSize,
      sent_at: new Date()
    };

    session.messages.push(message);
    await session.save();
    const savedMessage = session.messages[session.messages.length - 1];

    emitToSession(req, session._id, 'session:message', {
      sessionId: session._id,
      message: savedMessage
    });

    res.status(201).json({
      message: 'تم إرسال الرسالة بنجاح',
      data: savedMessage,
      session
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while sending session message' });
  }
};

// إرسال تفاعل فوري (Emoji Reaction) داخل القاعة
export const sendSessionReaction = async (req, res) => {
  try {
    const { emoji } = req.body || {};
    const session = await LiveSession.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ message: 'الجلسة غير موجودة' });
    }

    const allowedEmojis = ['👍', '👏', '❤️', '🎉', '🤔', '✋'];
    const selectedEmoji = allowedEmojis.includes(emoji) ? emoji : '👍';

    const reactionPayload = {
      sessionId: session._id,
      user_id: req.user._id,
      user_name: req.user.full_name || req.user.name || 'مشارك',
      role: req.user.role,
      emoji: selectedEmoji,
      sent_at: new Date()
    };

    emitToSession(req, session._id, 'session:reaction', reactionPayload);

    res.status(200).json({
      message: 'تم إرسال التفاعل',
      data: reactionPayload
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while sending reaction' });
  }
};

// ضبط أو إيقاف مؤقت المهام (للمدير أو المدرب المكلف فقط)
export const setTaskTimer = async (req, res) => {
  try {
    const session = await LiveSession.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ message: 'الجلسة غير موجودة' });
    }

    if (!hasFullRoomAccess(session, req.user)) {
      return res.status(403).json({
        message: 'التحكم بمؤقت المهام متاح للمدير أو المدرب المكلف فقط'
      });
    }

    const { title, duration_minutes, duration_seconds, action } = req.body;

    if (action === 'stop' || action === 'clear') {
      session.active_task_timer = {
        title: '',
        duration_seconds: 0,
        started_at: null,
        ends_at: null,
        remaining_seconds: 0,
        is_running: false,
        started_by: null
      };
    } else {
      const totalSeconds =
        Number(duration_seconds) > 0
          ? Number(duration_seconds)
          : Math.max(10, (Number(duration_minutes) || 2) * 60);

      const startedAt = new Date();
      const endsAt = new Date(startedAt.getTime() + totalSeconds * 1000);

      session.active_task_timer = {
        title: String(title || 'مهمة تدريبية').trim(),
        duration_seconds: totalSeconds,
        started_at: startedAt,
        ends_at: endsAt,
        remaining_seconds: totalSeconds,
        is_running: true,
        started_by: req.user._id
      };
    }

    await session.save();
    emitToSession(req, session._id, 'session:timer', {
      sessionId: session._id,
      active_task_timer: session.active_task_timer
    });

    res.status(200).json({
      message: 'تم تحديث مؤقت المهمة بنجاح',
      active_task_timer: session.active_task_timer,
      data: session
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while updating task timer' });
  }
};

// إنشاء استطلاع سريع / اختبار فهم أثناء الجلسة (للمدير أو المدرب المكلف فقط)
export const createSessionPoll = async (req, res) => {
  try {
    const session = await LiveSession.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ message: 'الجلسة غير موجودة' });
    }

    if (!hasFullRoomAccess(session, req.user)) {
      return res.status(403).json({
        message: 'إنشاء الاستطلاعات متاح للمدير أو المدرب المكلف فقط'
      });
    }

    const { question, poll_type, options } = req.body;
    if (!question || !String(question).trim()) {
      return res.status(400).json({ message: 'يرجى إدخال نص السؤال أو الاستطلاع' });
    }

    const normalizedOptions =
      poll_type === 'yes_no'
        ? [
            { id: 'yes', label: 'نعم', votes_count: 0 },
            { id: 'no', label: 'لا', votes_count: 0 }
          ]
        : (Array.isArray(options) ? options : [])
            .map((opt, idx) =>
              typeof opt === 'string'
                ? { id: `opt_${idx + 1}`, label: opt.trim(), votes_count: 0 }
                : {
                    id: String(opt.id || `opt_${idx + 1}`),
                    label: String(opt.label || '').trim(),
                    votes_count: 0
                  }
            )
            .filter((opt) => opt.label);

    if (normalizedOptions.length < 2) {
      return res.status(400).json({ message: 'يرجى إدخال خيارين على الأقل للاستطلاع' });
    }

    session.polls.push({
      question: String(question).trim(),
      poll_type: poll_type === 'yes_no' ? 'yes_no' : 'multiple_choice',
      options: normalizedOptions,
      responses: [],
      is_open: true,
      created_by: req.user._id,
      created_at: new Date()
    });

    await session.save();
    const createdPoll = session.polls[session.polls.length - 1];

    emitToSession(req, session._id, 'session:poll-created', {
      sessionId: session._id,
      poll: createdPoll
    });

    res.status(201).json({
      message: 'تم نشر الاستطلاع السريع للطلاب',
      data: createdPoll,
      session
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while creating poll' });
  }
};

// إرسال إجابة الطالب على استطلاع سريع
export const submitPollResponse = async (req, res) => {
  try {
    const { id, pollId } = req.params;
    const { option_id } = req.body;

    const session = await LiveSession.findById(id);
    if (!session) {
      return res.status(404).json({ message: 'الجلسة غير موجودة' });
    }

    const poll = session.polls.id(pollId);
    if (!poll || !poll.is_open) {
      return res.status(400).json({ message: 'الاستطلاع غير متاح أو مغلق' });
    }

    const selectedOption = poll.options.find((opt) => opt.id === option_id);
    if (!selectedOption) {
      return res.status(400).json({ message: 'الخيار المحدد غير صالح' });
    }

    const existingIndex = poll.responses.findIndex(
      (r) => r.student_id.toString() === req.user._id.toString()
    );

    if (existingIndex > -1) {
      poll.responses[existingIndex].option_id = option_id;
      poll.responses[existingIndex].answered_at = new Date();
    } else {
      poll.responses.push({
        student_id: req.user._id,
        student_name: req.user.full_name || req.user.name || 'طالب',
        option_id,
        answered_at: new Date()
      });
    }

    poll.options.forEach((opt) => {
      opt.votes_count = poll.responses.filter((r) => r.option_id === opt.id).length;
    });

    await session.save();
    emitToSession(req, session._id, 'session:poll-updated', {
      sessionId: session._id,
      poll
    });

    res.status(200).json({
      message: 'تم تسجيل إجابتك بنجاح',
      poll,
      session
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while submitting poll vote' });
  }
};

// رفع أو إنزال اليد للمشاركة أو طرح سؤال
export const toggleRaiseHand = async (req, res) => {
  try {
    const session = await LiveSession.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ message: 'الجلسة غير موجودة' });
    }

    const userIdStr = req.user._id.toString();
    const activeIndex = session.raised_hands.findIndex(
      (h) => h.student_id.toString() === userIdStr && !h.resolved
    );

    if (activeIndex > -1) {
      session.raised_hands[activeIndex].resolved = true;
      session.raised_hands[activeIndex].resolved_at = new Date();
    } else {
      session.raised_hands.push({
        student_id: req.user._id,
        student_name: req.user.full_name || req.user.name || 'طالب',
        raised_at: new Date(),
        resolved: false
      });
    }

    await session.save();
    emitToSession(req, session._id, 'session:raised-hands', {
      sessionId: session._id,
      raised_hands: session.raised_hands
    });

    res.status(200).json({
      message: activeIndex > -1 ? 'تم إنزال اليد' : 'تم رفع اليد وإضافتك إلى قائمة الانتظار',
      raised_hands: session.raised_hands,
      session
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while toggling raise hand' });
  }
};

// إنزال يد طالب محدد بواسطة المدرب أو المدير
export const resolveRaisedHand = async (req, res) => {
  try {
    const { id, studentId } = req.params;
    const session = await LiveSession.findById(id);
    if (!session) {
      return res.status(404).json({ message: 'الجلسة غير موجودة' });
    }

    if (!hasFullRoomAccess(session, req.user)) {
      return res.status(403).json({ message: 'غير مصرح لك بإدارة قائمة رفع اليد' });
    }

    session.raised_hands.forEach((h) => {
      if (h.student_id.toString() === studentId && !h.resolved) {
        h.resolved = true;
        h.resolved_at = new Date();
      }
    });

    await session.save();
    emitToSession(req, session._id, 'session:raised-hands', {
      sessionId: session._id,
      raised_hands: session.raised_hands
    });

    res.status(200).json({
      message: 'تم إنزال اليد بنجاح',
      raised_hands: session.raised_hands,
      session
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while resolving raised hand' });
  }
};

// حفظ ملاحظات الجلسة والملخص ومشاركته مع الطلاب
export const updateSessionNotes = async (req, res) => {
  try {
    const { notes, recap_shared_with_students } = req.body;
    const session = await LiveSession.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ message: 'الجلسة غير موجودة' });
    }

    if (!hasFullRoomAccess(session, req.user)) {
      return res.status(403).json({
        message: 'تعديل ملاحظات الجلسة متاح للمدير أو المدرب المكلف فقط'
      });
    }

    if (typeof notes === 'string') {
      session.notes = notes.trim();
    }
    if (typeof recap_shared_with_students === 'boolean') {
      session.recap_shared_with_students = recap_shared_with_students;
    }

    await session.save();
    emitToSession(req, session._id, 'session:notes-updated', {
      sessionId: session._id,
      notes: session.notes,
      recap_shared_with_students: session.recap_shared_with_students
    });

    res.status(200).json({
      message: 'تم حفظ ملاحظات الجلسة بنجاح',
      notes: session.notes,
      recap_shared_with_students: session.recap_shared_with_students,
      data: session
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while updating notes' });
  }
};

// إنهاء الجلسة رسمياً وتسجيل وقت الخروج للمشاركين المتبقين
export const endLiveSession = async (req, res) => {
  try {
    const session = await LiveSession.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ message: 'الجلسة غير موجودة' });
    }

    if (!hasFullRoomAccess(session, req.user)) {
      return res.status(403).json({
        message: 'إنهاء الجلسة متاح للمدير أو المدرب المكلف فقط'
      });
    }

    const endedAt = new Date();
    session.attendance.forEach((entry) => {
      if (!entry.left_at) {
        finalizeAttendanceEntry(entry, endedAt);
      }
    });

    session.screen_share = {
      ...(session.screen_share?.toObject?.() || {}),
      is_sharing: false,
      share_type: 'none',
      stream_id: '',
      stopped_at: endedAt
    };
    session.active_document = {
      ...(session.active_document?.toObject?.() || {}),
      is_presenting: false,
      page: 1,
      updated_at: endedAt
    };
    session.active_task_timer.is_running = false;
    session.ended_at = endedAt;
    session.ended_by = req.user._id;
    session.status = 'completed';

    await session.save();
    const attendanceSummary = buildAttendanceSummary(session.attendance);

    emitToSession(req, session._id, 'session:ended', {
      sessionId: session._id,
      ended_at: endedAt,
      status: session.status,
      attendance: attendanceSummary
    });

    res.status(200).json({
      message: 'تم إنهاء الجلسة وتسجيل أوقات الخروج بنجاح',
      ended_at: endedAt,
      attendance: attendanceSummary,
      data: session
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while ending session' });
  }
};

// 5. حذف الجلسة بواسطة المدير
export const deleteLiveSession = async (req, res) => {
  try {
    if (!isAdminUser(req.user)) {
      return res.status(403).json({ message: 'حذف الجلسات مخصص للمدير فقط' });
    }

    const session = await LiveSession.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ message: 'الجلسة غير موجودة' });
    }

    await LiveSession.findByIdAndDelete(req.params.id);
    res.status(200).json({ message: 'تم حذف الجلسة بنجاح' });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while deleting live session' });
  }
};

// البحث عن الجلسة المباشرة عبر رمز الدخول (PIN / room_code) للطلاب
export const findSessionByRoomCode = async (req, res) => {
  try {
    const code = String(req.params.code || req.body?.room_code || '').trim();
    if (!code) {
      return res.status(400).json({ message: 'يرجى إدخال رمز الدخول (PIN)' });
    }

    const session = await LiveSession.findOne({
      room_code: code,
      status: { $nin: ['completed', 'ended', 'منتهية'] }
    }).sort({ createdAt: -1 });

    if (!session) {
      return res.status(404).json({
        message: 'لم يتم العثور على جلسة مطابقة لرمز الدخول هذا.'
      });
    }

    return res.status(200).json({
      sessionId: session._id,
      session
    });
  } catch (error) {
    return res.status(500).json({
      message: error.message || 'Server error while finding session by room code'
    });
  }
};
