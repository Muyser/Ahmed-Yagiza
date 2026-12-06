// routes/liveSessionRoutes.js
import express from 'express';
import multer from 'multer';
import {
  findSessionByRoomCode,
  getAllLiveSessions,
  getSessionAttendance,
  openRoomForAdmin,
  joinLiveSession,
  leaveLiveSession,
  createLiveSession,
  updateLiveSession,
  updateScreenShare,
  updatePresentedDocument,
  getSessionDocumentContent,
  sendSessionMessage,
  sendSessionReaction,
  setTaskTimer,
  createSessionPoll,
  submitPollResponse,
  toggleRaiseHand,
  resolveRaisedHand,
  updateSessionNotes,
  endLiveSession,
  deleteLiveSession
} from '../controllers/liveSessionController.js';
import { protect, admin } from '../middleware/authMiddleware.js';

const router = express.Router();

const uploadMaterial = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 100 * 1024 * 1024 }
});

router.use(protect);

router.get('/by-code/:code', findSessionByRoomCode);
router.get('/', getAllLiveSessions);
router.post('/', admin, createLiveSession);
router.post('/:id/admin-open', admin, openRoomForAdmin);
router.post('/join/:id', joinLiveSession);
router.post('/:id/leave', leaveLiveSession);
router.get('/:id/attendance', getSessionAttendance);
router.put('/:id', updateLiveSession);
router.put('/:id/screen-share', updateScreenShare);
router.put('/:id/document', updatePresentedDocument);
router.get('/:id/document-content', getSessionDocumentContent);
router.post('/:id/messages', uploadMaterial.single('file'), sendSessionMessage);
router.post('/:id/reactions', sendSessionReaction);
router.put('/:id/timer', setTaskTimer);
router.post('/:id/polls', createSessionPoll);
router.post('/:id/polls/:pollId/vote', submitPollResponse);
router.post('/:id/raise-hand', toggleRaiseHand);
router.put('/:id/raise-hand/:studentId/resolve', resolveRaisedHand);
router.put('/:id/notes', updateSessionNotes);
router.post('/:id/end', endLiveSession);
router.delete('/:id', admin, deleteLiveSession);

export default router;