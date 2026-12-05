import http from 'http';
import { Server } from 'socket.io';
import express from 'express';
import dotenv from 'dotenv';
import cors from 'cors';
import connectDB from './config/db.js';
import { connectCloudinary } from './config/cloudinary.js';

// routes
import authRoutes from './routes/authRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import programRoutes from './routes/programRoutes.js';
import liveSessionRoutes from './routes/liveSessionRoutes.js';
import bookingRoutes from './routes/bookingRoutes.js';
import paymentRoutes from './routes/paymentRoutes.js';
import galleryRoutes from './routes/galleryRoutes.js';
import contactMessageRoutes from './routes/contactMessageRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import settingsRoutes from './routes/settingsRoutes.js';
import trainerRoutes from './routes/trainerRoutes.js';
import enrollmentRoutes from './routes/enrollmentRoutes.js';

// Load environment variables
dotenv.config();

// Connect Database & Cloudinary
connectDB();
connectCloudinary();

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  },
});

app.set('io', io);

io.on('connection', (socket) => {
  socket.on('session:join-room', ({ sessionId, user_id, user_name, role } = {}) => {
    if (!sessionId) return;
    const roomName = `session:${sessionId}`;
    socket.join(roomName);
    socket.data.sessionId = String(sessionId);
    socket.data.userId = user_id ? String(user_id) : '';
    socket.data.userName = user_name || 'مشارك';
    socket.data.role = role || 'student';

    if (String(role || '').toLowerCase() === 'student') {
      io.to(roomName).emit('session:request-screen-stream', {
        sessionId: String(sessionId),
        viewerSocketId: socket.id,
        viewer_id: user_id ? String(user_id) : '',
        viewer_name: user_name || 'طالب',
      });
    }
  });

  socket.on('session:message', (payload = {}) => {
    const targetSessionId = payload.sessionId || socket.data.sessionId;
    if (!targetSessionId || !payload.message) return;
    io.to(`session:${targetSessionId}`).emit('session:message', {
      sessionId: targetSessionId,
      message: payload.message,
    });
  });

  socket.on('session:screen-share', (payload = {}) => {
    const targetSessionId = payload.sessionId || socket.data.sessionId;
    if (!targetSessionId) return;
    io.to(`session:${targetSessionId}`).emit('session:screen-share', {
      sessionId: targetSessionId,
      screen_share: payload.screen_share || { is_sharing: false },
    });
  });

  socket.on('session:timer', (payload = {}) => {
    const targetSessionId = payload.sessionId || socket.data.sessionId;
    if (!targetSessionId) return;
    io.to(`session:${targetSessionId}`).emit('session:timer', {
      sessionId: targetSessionId,
      active_task_timer: payload.active_task_timer || { is_running: false },
    });
  });

  socket.on('session:settings-updated', (payload = {}) => {
    const targetSessionId = payload.sessionId || socket.data.sessionId;
    if (!targetSessionId) return;
    io.to(`session:${targetSessionId}`).emit('session:settings-updated', {
      sessionId: targetSessionId,
      is_chat_enabled: payload.is_chat_enabled,
    });
  });

  socket.on('session:participant-media', (payload = {}) => {
    const targetSessionId = payload.sessionId || socket.data.sessionId;
    if (!targetSessionId) return;
    io.to(`session:${targetSessionId}`).emit('session:participant-media', {
      sessionId: targetSessionId,
      user_id: payload.user_id || socket.data.userId,
      user_name: payload.user_name || socket.data.userName || 'مشارك',
      role: payload.role || socket.data.role || 'student',
      is_camera_on: Boolean(payload.is_camera_on),
      is_mic_on: payload.is_mic_on !== undefined ? Boolean(payload.is_mic_on) : true,
    });
  });

  socket.on('session:request-screen-stream', (payload = {}) => {
    const targetSessionId = payload.sessionId || socket.data.sessionId;
    if (!targetSessionId) return;
    io.to(`session:${targetSessionId}`).emit('session:request-screen-stream', {
      sessionId: targetSessionId,
      viewerSocketId: socket.id,
      viewer_id: payload.viewer_id || socket.data.userId,
      viewer_name: payload.viewer_name || socket.data.userName || 'طالب',
    });
  });

  socket.on('session:webrtc-offer', (payload = {}) => {
    if (!payload.targetSocketId || !payload.sdp) return;
    io.to(payload.targetSocketId).emit('session:webrtc-offer', {
      fromSocketId: socket.id,
      sessionId: payload.sessionId || socket.data.sessionId,
      sdp: payload.sdp,
    });
  });

  socket.on('session:webrtc-answer', (payload = {}) => {
    if (!payload.targetSocketId || !payload.sdp) return;
    io.to(payload.targetSocketId).emit('session:webrtc-answer', {
      fromSocketId: socket.id,
      sessionId: payload.sessionId || socket.data.sessionId,
      sdp: payload.sdp,
    });
  });

  socket.on('session:webrtc-ice', (payload = {}) => {
    if (!payload.targetSocketId || !payload.candidate) return;
    io.to(payload.targetSocketId).emit('session:webrtc-ice', {
      fromSocketId: socket.id,
      sessionId: payload.sessionId || socket.data.sessionId,
      candidate: payload.candidate,
    });
  });

  socket.on('disconnect', () => {
    if (socket.data?.sessionId && socket.data?.userId) {
      io.to(`session:${socket.data.sessionId}`).emit('session:participant-media', {
        sessionId: socket.data.sessionId,
        user_id: socket.data.userId,
        user_name: socket.data.userName || 'مشارك',
        role: socket.data.role || 'student',
        is_camera_on: false,
        is_mic_on: false,
      });
    }
  });
});

// Middleware
app.use(
  cors({
    origin: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);
app.use(express.json());

// Mount Routes
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/programs', programRoutes);
app.use('/api/live-sessions', liveSessionRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/gallery', galleryRoutes);
app.use('/api/contact-messages', contactMessageRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/trainer', trainerRoutes);
app.use('/api/enrollments', enrollmentRoutes);

// Health Check Route
app.get('/', (req, res) => {
  res.send('Ahmed Website API Server is Running...');
});

// Global Error Handler
app.use((err, req, res, next) => {
  const statusCode = res.statusCode === 200 ? 500 : res.statusCode;
  res.status(statusCode).json({
    message: err.message,
    stack: process.env.NODE_ENV === 'production' ? null : err.stack,
  });
});

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});