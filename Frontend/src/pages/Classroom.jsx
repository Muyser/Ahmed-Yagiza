import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { io } from 'socket.io-client';
import {
  Video, VideoOff, Mic, MicOff, MessageSquare,
  Clock, Play, Square, ShieldCheck, FileText, Send,
  Upload, Eye, EyeOff, Loader2, MonitorUp, MonitorOff, Users, RefreshCw, Camera
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/use-toast';

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/+$/, '');
const SOCKET_URL = API_URL.endsWith('/api') ? API_URL.slice(0, -4) : API_URL;

const RTC_CONFIG = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

const readStoredUser = () => {
  try {
    const rawInfo = localStorage.getItem('userInfo');
    const parsedInfo = rawInfo ? JSON.parse(rawInfo) : {};
    const rawUser = localStorage.getItem('user');
    const parsedUser = rawUser ? JSON.parse(rawUser) : {};
    const merged = {
      ...(parsedUser?.user || parsedUser || {}),
      ...(parsedInfo?.user || parsedInfo || {}),
    };
    return {
      ...merged,
      _id: merged._id || merged.id || '',
      name: merged.full_name || merged.fullName || merged.name || merged.userName || 'مشارك',
      role: String(merged.role || localStorage.getItem('role') || 'student').toLowerCase(),
    };
  } catch {
    return {
      _id: '',
      name: 'مشارك',
      role: String(localStorage.getItem('role') || 'student').toLowerCase(),
    };
  }
};

const formatClockTime = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('ar', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
};

export default function Classroom() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const currentUser = readStoredUser();

  const [loading, setLoading] = useState(false);
  const [session, setSession] = useState(location.state?.session || null);
  const [roomCodeInput, setRoomCodeInput] = useState(location.state?.studentRoomKey || '');
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [userRole, setUserRole] = useState(currentUser.role);
  const [hasFullAccess, setHasFullAccess] = useState(false);

  // الطلاب لا يحصلون أبداً على صلاحيات كاملة
  const isHost = userRole !== 'student' && hasFullAccess;

  // Camera & Mic state
  const [isVideoOn, setIsVideoOn] = useState(false);
  const [isAudioOn, setIsAudioOn] = useState(true);

  // Screen share & WebRTC remote stream state
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [remoteScreenShare, setRemoteScreenShare] = useState(null);
  const screenVideoRef = useRef(null);
  const remoteScreenVideoRef = useRef(null);
  const screenStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const peerConnectionsRef = useRef({});
  const socketRef = useRef(null);

  // Live attendance & Google Meet–style participant tiles
  const [attendanceSummary, setAttendanceSummary] = useState(null);
  const [loadingAttendance, setLoadingAttendance] = useState(false);
  const [participantsMedia, setParticipantsMedia] = useState({});

  // Chat & Messages
  const [chatMessages, setChatMessages] = useState([
    { id: 'welcome', sender: 'النظام', text: 'مرحباً بك في القاعة المباشرة. يمكنك طرح أسئلتك هنا.', time: 'الآن' }
  ]);
  const [newMessage, setNewMessage] = useState('');

  // Task Timer (Host controls, visible dynamically to everyone in the room)
  const [taskTitle, setTaskTitle] = useState('');
  const [timerMinutes, setTimerMinutes] = useState(2);
  const [timeLeft, setTimeLeft] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);

  // Session controls
  const [isChatEnabled, setIsChatEnabled] = useState(true);

  // Shared files (Visible dynamically to students & host)
  const [sharedFiles, setSharedFiles] = useState([]);
  const [uploadingFile, setUploadingFile] = useState(false);

  // Recording (Host only)
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef(null);
  const recordedChunksRef = useRef([]);
  const localVideoRef = useRef(null);
  const mediaStreamRef = useRef(null);

  const getToken = () => {
    try {
      const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
      return userInfo.token || userInfo.accessToken || localStorage.getItem('token') || '';
    } catch {
      return localStorage.getItem('token') || '';
    }
  };

  const cleanupPeerConnections = useCallback(() => {
    Object.values(peerConnectionsRef.current).forEach((pc) => {
      try {
        pc.close();
      } catch {
        // Ignore closed peer connection error
      }
    });
    peerConnectionsRef.current = {};
    if (remoteStreamRef.current) {
      remoteStreamRef.current.getTracks().forEach((t) => t.stop());
      remoteStreamRef.current = null;
    }
    if (remoteScreenVideoRef.current) {
      remoteScreenVideoRef.current.srcObject = null;
    }
  }, []);

  const createHostOfferForViewer = useCallback(
    async (viewerSocketId) => {
      if (!isHost || !screenStreamRef.current || !socketRef.current || !viewerSocketId) return;

      if (peerConnectionsRef.current[viewerSocketId]) {
        peerConnectionsRef.current[viewerSocketId].close();
      }

      const pc = new RTCPeerConnection(RTC_CONFIG);
      peerConnectionsRef.current[viewerSocketId] = pc;

      screenStreamRef.current.getTracks().forEach((track) => {
        pc.addTrack(track, screenStreamRef.current);
      });

      pc.onicecandidate = (event) => {
        if (event.candidate && socketRef.current) {
          socketRef.current.emit('session:webrtc-ice', {
            sessionId: id,
            targetSocketId: viewerSocketId,
            candidate: event.candidate,
          });
        }
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      socketRef.current.emit('session:webrtc-offer', {
        sessionId: id,
        targetSocketId: viewerSocketId,
        sdp: pc.localDescription,
      });
    },
    [id, isHost]
  );

  const applyTimerState = useCallback((timer) => {
    if (!timer) return;
    if (timer.title) setTaskTitle(timer.title);
    if (timer.is_running && timer.ends_at) {
      const remaining = Math.max(0, Math.round((new Date(timer.ends_at).getTime() - Date.now()) / 1000));
      setTimeLeft(remaining);
      setIsTimerRunning(remaining > 0);
    } else if (timer.is_running && typeof timer.remaining_seconds === 'number') {
      const remaining = Math.max(0, Number(timer.remaining_seconds));
      setTimeLeft(remaining);
      setIsTimerRunning(remaining > 0);
    } else {
      setIsTimerRunning(false);
      setTimeLeft(0);
    }
  }, []);

  const hydrateFromSession = useCallback(
    (joinedSession) => {
      if (!joinedSession) return;
      setIsChatEnabled(joinedSession.is_chat_enabled ?? true);

      if (joinedSession.active_task_timer) {
        applyTimerState(joinedSession.active_task_timer);
      }

      if (joinedSession.screen_share?.is_sharing) {
        setRemoteScreenShare(joinedSession.screen_share);
      } else {
        setRemoteScreenShare(null);
      }

      if (Array.isArray(joinedSession.messages) && joinedSession.messages.length > 0) {
        const filesFromMessages = joinedSession.messages
          .filter((m) => m.file_url || m.file_name)
          .map((m, idx) => ({
            name: m.file_name || `ملف-${idx + 1}`,
            size: m.file_size_bytes ? `${(Number(m.file_size_bytes) / 1024).toFixed(1)} KB` : '',
            url: m.file_url,
          }));
        setSharedFiles(filesFromMessages);

        setChatMessages(
          joinedSession.messages.map((m, idx) => ({
            id: String(m._id || `${m.sender_id}-${idx}`),
            sender: m.sender_name || 'مشارك',
            senderRole: m.sender_role || 'student',
            text: m.text || (m.file_name ? `ملف مرفق: ${m.file_name}` : ''),
            fileUrl: m.file_url || '',
            fileName: m.file_name || '',
            time: formatClockTime(m.sent_at),
          }))
        );
      }
    },
    [applyTimerState]
  );

  const emitMediaState = useCallback(
    (cameraOpen, micOpen) => {
      const userKey = String(currentUser._id || currentUser.name || 'self');
      setParticipantsMedia((prev) => ({
        ...prev,
        [userKey]: {
          user_id: currentUser._id,
          user_name: currentUser.name,
          role: userRole,
          is_camera_on: Boolean(cameraOpen),
          is_mic_on: Boolean(micOpen),
          updated_at: new Date().toISOString(),
        },
      }));

      if (socketRef.current && id) {
        socketRef.current.emit('session:participant-media', {
          sessionId: id,
          user_id: currentUser._id,
          user_name: currentUser.name,
          role: userRole,
          is_camera_on: Boolean(cameraOpen),
          is_mic_on: Boolean(micOpen),
        });
      }
    },
    [currentUser._id, currentUser.name, id, userRole]
  );

  const fetchAttendance = useCallback(async () => {
    if (!id) return;
    setLoadingAttendance(true);
    try {
      const res = await fetch(`${API_URL}/live-sessions/${id}/attendance`, {
        headers: {
          ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {})
        }
      });
      if (!res.ok) return;
      const data = await res.json();
      setAttendanceSummary(data);
    } catch {
      // Ignore if not host or endpoint temporarily unavailable
    } finally {
      setLoadingAttendance(false);
    }
  }, [id]);

  useEffect(() => {
    setUserRole(readStoredUser().role);
    setHasFullAccess(false);
    setIsAuthorized(false);
    setAttendanceSummary(null);
    setParticipantsMedia({});
    setRemoteScreenShare(null);
    cleanupPeerConnections();
  }, [id, cleanupPeerConnections]);

  // Real-time Socket.IO connection for messages, tasks/timers, screen share, WebRTC, attendance & camera status
  useEffect(() => {
    if (!isAuthorized || !id) return;

    const socket = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      auth: { token: getToken() },
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit('session:join-room', {
        sessionId: id,
        user_id: currentUser._id,
        user_name: currentUser.name,
        role: userRole,
      });
      socket.emit('session:participant-media', {
        sessionId: id,
        user_id: currentUser._id,
        user_name: currentUser.name,
        role: userRole,
        is_camera_on: isVideoOn,
        is_mic_on: isAudioOn,
      });
    });

    socket.on('session:message', (payload) => {
      const msg = payload?.message || payload;
      if (!msg) return;
      const msgId = String(msg._id || `${msg.sender_id}-${msg.sent_at}-${msg.text}`);
      if (msg.file_url || msg.file_name) {
        setSharedFiles((prev) => {
          if (prev.some((f) => f.url === msg.file_url && f.name === msg.file_name)) return prev;
          return [
            ...prev,
            {
              name: msg.file_name || 'ملف مشترك',
              size: msg.file_size_bytes ? `${(Number(msg.file_size_bytes) / 1024).toFixed(1)} KB` : '',
              url: msg.file_url,
            },
          ];
        });
      }
      setChatMessages((prev) => {
        if (prev.some((item) => String(item.id) === msgId)) return prev;
        return [
          ...prev,
          {
            id: msgId,
            sender: msg.sender_name || 'مشارك',
            senderRole: msg.sender_role || 'student',
            text: msg.text || (msg.file_name ? `ملف مرفق: ${msg.file_name}` : ''),
            fileUrl: msg.file_url || '',
            fileName: msg.file_name || '',
            time: formatClockTime(msg.sent_at),
          },
        ];
      });
    });

    socket.on('session:screen-share', (payload) => {
      const shareState = payload?.screen_share || payload;
      if (!shareState) return;
      if (shareState.is_sharing) {
        setRemoteScreenShare(shareState);
        if (!isHost) {
          socket.emit('session:request-screen-stream', {
            sessionId: id,
            viewer_id: currentUser._id,
            viewer_name: currentUser.name,
          });
        }
      } else {
        setRemoteScreenShare(null);
        cleanupPeerConnections();
        if (screenStreamRef.current) {
          screenStreamRef.current.getTracks().forEach(track => track.stop());
          screenStreamRef.current = null;
        }
        if (screenVideoRef.current) {
          screenVideoRef.current.srcObject = null;
        }
        setIsScreenSharing(false);
      }
    });

    socket.on('session:request-screen-stream', ({ viewerSocketId } = {}) => {
      if (isHost && isScreenSharing && viewerSocketId) {
        createHostOfferForViewer(viewerSocketId);
      }
    });

    socket.on('session:webrtc-offer', async ({ fromSocketId, sdp } = {}) => {
      if (isHost || !fromSocketId || !sdp) return;

      if (peerConnectionsRef.current[fromSocketId]) {
        peerConnectionsRef.current[fromSocketId].close();
      }

      const pc = new RTCPeerConnection(RTC_CONFIG);
      peerConnectionsRef.current[fromSocketId] = pc;

      const inboundStream = new MediaStream();
      remoteStreamRef.current = inboundStream;
      if (remoteScreenVideoRef.current) {
        remoteScreenVideoRef.current.srcObject = inboundStream;
      }

      pc.ontrack = (event) => {
        event.streams[0]?.getTracks().forEach((track) => inboundStream.addTrack(track));
        if (event.track && !inboundStream.getTracks().includes(event.track)) {
          inboundStream.addTrack(event.track);
        }
        if (remoteScreenVideoRef.current) {
          remoteScreenVideoRef.current.srcObject = inboundStream;
          remoteScreenVideoRef.current.play?.().catch(() => {});
        }
      };

      pc.onicecandidate = (event) => {
        if (event.candidate && socketRef.current) {
          socketRef.current.emit('session:webrtc-ice', {
            sessionId: id,
            targetSocketId: fromSocketId,
            candidate: event.candidate,
          });
        }
      };

      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      socket.emit('session:webrtc-answer', {
        sessionId: id,
        targetSocketId: fromSocketId,
        sdp: pc.localDescription,
      });
    });

    socket.on('session:webrtc-answer', async ({ fromSocketId, sdp } = {}) => {
      if (!isHost || !fromSocketId || !sdp) return;
      const pc = peerConnectionsRef.current[fromSocketId];
      if (pc) {
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      }
    });

    socket.on('session:webrtc-ice', async ({ fromSocketId, candidate } = {}) => {
      if (!fromSocketId || !candidate) return;
      const pc = peerConnectionsRef.current[fromSocketId];
      if (pc) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch {
          // Ignore early candidate error
        }
      }
    });

    socket.on('session:participant-joined', (payload) => {
      if (payload?.attendance) {
        setAttendanceSummary(payload.attendance);
      }
      if (payload?.user_id) {
        const key = String(payload.user_id);
        setParticipantsMedia((prev) => ({
          ...prev,
          [key]: {
            user_id: payload.user_id,
            user_name: payload.user_name || 'مشارك',
            role: payload.role || 'student',
            is_camera_on: prev[key]?.is_camera_on ?? false,
            is_mic_on: prev[key]?.is_mic_on ?? true,
          },
        }));
      }
    });

    socket.on('session:participant-left', (payload) => {
      if (payload?.attendance) {
        setAttendanceSummary(payload.attendance);
      }
      if (payload?.user_id) {
        const key = String(payload.user_id);
        setParticipantsMedia((prev) => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
      }
    });

    socket.on('session:participant-media', (payload) => {
      if (!payload?.user_id) return;
      const key = String(payload.user_id);
      setParticipantsMedia((prev) => ({
        ...prev,
        [key]: {
          user_id: payload.user_id,
          user_name: payload.user_name || prev[key]?.user_name || 'مشارك',
          role: payload.role || prev[key]?.role || 'student',
          is_camera_on: Boolean(payload.is_camera_on),
          is_mic_on: payload.is_mic_on !== undefined ? Boolean(payload.is_mic_on) : true,
        },
      }));
    });

    socket.on('session:settings-updated', (payload) => {
      if (typeof payload?.is_chat_enabled === 'boolean') {
        setIsChatEnabled(payload.is_chat_enabled);
      }
    });

    socket.on('session:timer', (payload) => {
      const timer = payload?.active_task_timer || payload;
      applyTimerState(timer);
    });

    return () => {
      cleanupPeerConnections();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [
    isAuthorized,
    id,
    currentUser._id,
    currentUser.name,
    userRole,
    isHost,
    isScreenSharing,
    applyTimerState,
    cleanupPeerConnections,
    createHostOfferForViewer,
  ]);

  useEffect(() => {
    if (!isHost && remoteScreenShare?.is_sharing && remoteScreenVideoRef.current && remoteStreamRef.current) {
      remoteScreenVideoRef.current.srcObject = remoteStreamRef.current;
    }
  }, [isHost, remoteScreenShare]);

  const startLocalCamera = async (videoState, audioState) => {
    try {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach(track => track.stop());
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: videoState,
        audio: audioState
      });
      mediaStreamRef.current = stream;
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }
    } catch (err) {
      console.warn('تعذر الوصول إلى الكاميرا أو الميكروفون:', err);
    }
  };

  const handleJoinRoom = useCallback(async (e, overrideCode) => {
    if (e) e.preventDefault();
    setLoading(true);
    try {
      const token = getToken();
      const resolvedRole = readStoredUser().role;
      setUserRole(resolvedRole);

      const codeToSend =
        typeof overrideCode === 'string' ? overrideCode : roomCodeInput;

      const res = await fetch(`${API_URL}/live-sessions/join/${id}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ room_code: codeToSend })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'فشل الانضمام إلى القاعة');

      const joinedSession = data.session || data.data || session;
      setSession(joinedSession);

      const serverHostAccess =
        resolvedRole !== 'student' &&
        Boolean(data.is_host ?? data.has_full_access ?? location.state?.hasFullAccess ?? location.state?.isAdminHost);
      setHasFullAccess(serverHostAccess);

      hydrateFromSession(joinedSession);

      if (data.attendance) {
        setAttendanceSummary(data.attendance);
      } else if (serverHostAccess) {
        fetchAttendance();
      }

      setIsAuthorized(true);
      emitMediaState(false, true);
      toast({ title: 'تم الدخول بنجاح', description: 'أهلاً بك في قاعة التدريب المباشر' });
      startLocalCamera(false, true);
    } catch (err) {
      toast({ title: 'خطأ في المصادقة', description: err.message, variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [id, roomCodeInput, session, location.state, fetchAttendance, emitMediaState, hydrateFromSession]);

  useEffect(() => {
    const initialPin = location.state?.studentRoomKey;
    if (initialPin && !isAuthorized && id) {
      handleJoinRoom(null, initialPin);
    }
  }, [id, isAuthorized, location.state, handleJoinRoom]);

  useEffect(() => {
    if (isVideoOn && localVideoRef.current && mediaStreamRef.current) {
      localVideoRef.current.srcObject = mediaStreamRef.current;
    }
  }, [isVideoOn]);

  const toggleVideo = async () => {
    const nextState = !isVideoOn;
    if (nextState) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getVideoTracks().forEach(track => track.stop());
        }
        mediaStreamRef.current = stream;
        setIsVideoOn(true);
        emitMediaState(true, isAudioOn);
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
      } catch {
        toast({ title: 'تعذر تشغيل الكاميرا', description: 'يرجى السماح بالوصول للكاميرا.', variant: 'destructive' });
      }
    } else {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getVideoTracks().forEach(track => track.stop());
      }
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = null;
      }
      setIsVideoOn(false);
      emitMediaState(false, isAudioOn);
    }
  };

  const toggleAudio = () => {
    const nextState = !isAudioOn;
    setIsAudioOn(nextState);
    emitMediaState(isVideoOn, nextState);
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getAudioTracks().forEach(track => {
        track.enabled = nextState;
      });
    }
  };

  const syncScreenShareBackend = async (sharing, shareType = 'screen') => {
    const screenSharePayload = {
      is_sharing: sharing,
      share_type: sharing ? shareType : 'none',
      stream_id: sharing ? `live_${id}_${Date.now()}` : '',
      presenter_id: sharing ? currentUser._id : null,
      presenter_name: sharing ? currentUser.name : '',
    };

    const res = await fetch(`${API_URL}/live-sessions/${id}/screen-share`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${getToken()}`
      },
      body: JSON.stringify(screenSharePayload)
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'تعذر تحديث مشاركة الشاشة');
    }
    if (data.data) setSession(data.data);

    if (socketRef.current) {
      socketRef.current.emit('session:screen-share', {
        sessionId: id,
        screen_share: data.data?.screen_share || screenSharePayload,
      });
    }
  };

  const stopScreenShare = async (notifyServer = true) => {
    cleanupPeerConnections();
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach(track => track.stop());
      screenStreamRef.current = null;
    }
    if (screenVideoRef.current) {
      screenVideoRef.current.srcObject = null;
    }
    setIsScreenSharing(false);
    setRemoteScreenShare(null);
    if (notifyServer) {
      try {
        await syncScreenShareBackend(false, 'none');
      } catch (err) {
        console.warn('تعذر إيقاف مشاركة الشاشة في الخادم:', err);
      }
    }
  };

  const toggleScreenShare = async () => {
    if (!isHost) {
      toast({
        title: 'غير مسموح',
        description: 'مشاركة الشاشة متاحة للمدير أو المدرب المكلف بالجلسة فقط.',
        variant: 'destructive'
      });
      return;
    }

    if (isScreenSharing) {
      await stopScreenShare(true);
      toast({ title: 'تم إيقاف مشاركة الشاشة' });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30, max: 30 } },
        audio: false
      });

      const [videoTrack] = stream.getVideoTracks();
      const settings = videoTrack?.getSettings?.() || {};
      const trackLabel = String(videoTrack?.label || '').toLowerCase();

      if (
        settings.displaySurface === 'monitor' ||
        (settings.displaySurface === 'browser' && document.hasFocus()) ||
        trackLabel.includes(`/classroom/${id}`)
      ) {
        stream.getTracks().forEach(track => track.stop());
        toast({
          title: 'اختر نافذة أو تبويباً آخر فقط',
          description: 'لا تشارك كامل الشاشة أو تبويب القاعة نفسه؛ اختر نافذة مستقلة (مثل العرض التقديمي أو المتصفح الآخر).',
          variant: 'destructive'
        });
        return;
      }

      const normalizedType =
        settings.displaySurface === 'window' || settings.displaySurface === 'browser'
          ? settings.displaySurface
          : 'window';

      await syncScreenShareBackend(true, normalizedType);

      screenStreamRef.current = stream;
      setIsScreenSharing(true);

      if (screenVideoRef.current) {
        screenVideoRef.current.srcObject = stream;
      }

      if (socketRef.current) {
        socketRef.current.emit('session:request-screen-stream', {
          sessionId: id,
          broadcastToAll: true,
        });
      }

      if (videoTrack) {
        videoTrack.onended = () => {
          stopScreenShare(true);
        };
      }

      toast({ title: 'بدأت مشاركة الشاشة', description: 'يتم عرض بث واحد واضح في القاعة.' });
    } catch (err) {
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach(track => track.stop());
        screenStreamRef.current = null;
      }
      setIsScreenSharing(false);
      toast({
        title: 'تعذر مشاركة الشاشة',
        description: err.message || 'تم إلغاء المشاركة أو لم يتم منح الإذن.',
        variant: 'destructive'
      });
    }
  };

  useEffect(() => {
    if (isScreenSharing && screenVideoRef.current && screenStreamRef.current) {
      screenVideoRef.current.srcObject = screenStreamRef.current;
    }
  }, [isScreenSharing]);

  useEffect(() => {
    let interval = null;
    if (isTimerRunning && timeLeft > 0) {
      interval = setInterval(() => {
        setTimeLeft((prev) => prev - 1);
      }, 1000);
    } else if (timeLeft === 0 && isTimerRunning) {
      setIsTimerRunning(false);
      toast({ title: 'انتهى الوقت!', description: 'انتهى وقت التمرين المخصص للمهارة.' });
    }
    return () => clearInterval(interval);
  }, [isTimerRunning, timeLeft]);

  const startTaskTimer = async () => {
    if (!isHost) return;
    const secs = timerMinutes * 60;
    const endsAt = new Date(Date.now() + secs * 1000).toISOString();
    const timerPayload = {
      title: taskTitle.trim() || 'مهمة تدريبية',
      duration_seconds: secs,
      remaining_seconds: secs,
      ends_at: endsAt,
      is_running: true,
    };
    setTimeLeft(secs);
    setIsTimerRunning(true);

    if (socketRef.current) {
      socketRef.current.emit('session:timer', {
        sessionId: id,
        active_task_timer: timerPayload,
      });
    }

    try {
      await fetch(`${API_URL}/live-sessions/${id}/timer`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`
        },
        body: JSON.stringify({
          title: taskTitle.trim() || 'مهمة تدريبية',
          duration_minutes: timerMinutes,
          action: 'start'
        })
      });
    } catch (err) {
      console.warn('تعذر مزامنة المؤقت مع الخادم:', err);
    }
  };

  const stopTaskTimer = async () => {
    if (!isHost) return;
    setIsTimerRunning(false);
    setTimeLeft(0);

    if (socketRef.current) {
      socketRef.current.emit('session:timer', {
        sessionId: id,
        active_task_timer: { is_running: false, remaining_seconds: 0 },
      });
    }

    try {
      await fetch(`${API_URL}/live-sessions/${id}/timer`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`
        },
        body: JSON.stringify({ action: 'stop' })
      });
    } catch (err) {
      console.warn('تعذر إيقاف المؤقت في الخادم:', err);
    }
  };

  const startRecording = async () => {
    if (!isHost) return;
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      recordedChunksRef.current = [];
      mediaRecorderRef.current = new MediaRecorder(stream, { mimeType: 'video/webm' });

      mediaRecorderRef.current.ondataavailable = (event) => {
        if (event.data.size > 0) {
          recordedChunksRef.current.push(event.data);
        }
      };

      mediaRecorderRef.current.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = url;
        a.download = `live-session-${id}-${Date.now()}.webm`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        toast({ title: 'تم حفظ التسجيل', description: 'تم تحميل ملف الفيديو بنجاح على جهازك.' });
      };

      mediaRecorderRef.current.start();
      setIsRecording(true);
      toast({ title: 'بدء التسجيل', description: 'جاري تسجيل شاشة الحصة الآن على جهازك.' });
    } catch {
      toast({ title: 'خطأ في التسجيل', description: 'لم يتم منح إذن تسجيل الشاشة.', variant: 'destructive' });
    }
  };

  const stopRecording = () => {
    if (!isHost) return;
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const sendChatMessage = async (e) => {
    e.preventDefault();
    if (!newMessage.trim()) return;
    if (!isChatEnabled && !isHost) {
      toast({ title: 'الدردشة مغلقة', description: 'تم تعطيل الدردشة المؤقتة من قبل المدرب.', variant: 'destructive' });
      return;
    }

    const textToSend = newMessage.trim();
    setNewMessage('');

    try {
      const res = await fetch(`${API_URL}/live-sessions/${id}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`
        },
        body: JSON.stringify({ text: textToSend })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'تعذر إرسال الرسالة');
      }
      const saved = data.data || {};
      const msgId = String(saved._id || `local-${Date.now()}`);
      const formattedMsg = {
        id: msgId,
        sender: saved.sender_name || currentUser.name || 'أنت',
        senderRole: saved.sender_role || userRole,
        text: saved.text || textToSend,
        time: formatClockTime(saved.sent_at || new Date()),
      };

      setChatMessages((prev) =>
        prev.some((item) => String(item.id) === msgId) ? prev : [...prev, formattedMsg]
      );

      if (socketRef.current) {
        socketRef.current.emit('session:message', {
          sessionId: id,
          message: {
            ...saved,
            _id: msgId,
            text: formattedMsg.text,
            sender_name: formattedMsg.sender,
            sender_role: formattedMsg.senderRole,
            sent_at: saved.sent_at || new Date().toISOString(),
          },
        });
      }
    } catch (err) {
      toast({ title: 'تعذر الإرسال', description: err.message, variant: 'destructive' });
    }
  };

  const updateSessionControls = async (updatedFields) => {
    if (!isHost) return;
    try {
      const res = await fetch(`${API_URL}/live-sessions/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`
        },
        body: JSON.stringify(updatedFields)
      });
      if (!res.ok) throw new Error('فشل تحديث إعدادات القاعة');
      if (socketRef.current && typeof updatedFields.is_chat_enabled === 'boolean') {
        socketRef.current.emit('session:settings-updated', {
          sessionId: id,
          is_chat_enabled: updatedFields.is_chat_enabled,
        });
      }
      toast({ title: 'تم التحديث بنجاح' });
    } catch (err) {
      toast({ title: 'خطأ', description: err.message, variant: 'destructive' });
    }
  };

  const handleFileUpload = async (e) => {
    if (!isHost) return;
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingFile(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch(`${API_URL}/live-sessions/${id}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${getToken()}`
        },
        body: formData
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'فشل رفع الملف');

      const saved = data.data || {};
      const fileUrl = saved.file_url || URL.createObjectURL(file);
      const fileName = saved.file_name || file.name;
      const fileEntry = { name: fileName, size: `${(file.size / 1024).toFixed(1)} KB`, url: fileUrl };

      setSharedFiles((prev) => [...prev, fileEntry]);

      const msgPayload = {
        id: String(saved._id || `file-${Date.now()}`),
        sender: saved.sender_name || currentUser.name || 'المدرب',
        senderRole: saved.sender_role || userRole,
        text: `شارك ملفاً: ${fileName}`,
        fileUrl,
        fileName,
        time: formatClockTime(saved.sent_at || new Date()),
      };
      setChatMessages((prev) => [...prev, msgPayload]);

      if (socketRef.current) {
        socketRef.current.emit('session:message', {
          sessionId: id,
          message: {
            _id: msgPayload.id,
            sender_name: msgPayload.sender,
            sender_role: msgPayload.senderRole,
            text: msgPayload.text,
            file_url: fileUrl,
            file_name: fileName,
            sent_at: saved.sent_at || new Date().toISOString(),
          },
        });
      }

      toast({ title: 'تم رفع الملف بنجاح', description: `الملف "${fileName}" متاح الآن.` });
    } catch (err) {
      toast({ title: 'خطأ في الرفع', description: err.message, variant: 'destructive' });
    } finally {
      setUploadingFile(false);
    }
  };

  const handleLeaveRoom = async () => {
    await stopScreenShare(false);
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => track.stop());
      mediaStreamRef.current = null;
    }
    try {
      await fetch(`${API_URL}/live-sessions/${id}/leave`, {
        method: 'POST',
        headers: {
          ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {})
        }
      });
    } catch {
      // Proceed with navigation even if network request fails
    }

    if (userRole === 'admin') {
      navigate('/admin/sessions');
    } else if (isHost) {
      navigate('/trainer');
    } else {
      navigate('/student/classroom');
    }
  };

  if (!isAuthorized) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4 text-right" dir="rtl">
        <div className="bg-white rounded-3xl border border-gray-100 max-w-md w-full p-8 shadow-xl space-y-6">
          <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-700 flex items-center justify-center mx-auto">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <div className="text-center space-y-2">
            <h2 className="text-lg font-extrabold text-gray-900">بوابة الدخول للقاعة المباشرة</h2>
            <p className="text-xs text-gray-500">أدخل رمز الدخول (PIN Code) الذي زودتك به الإدارة للوصول إلى الجلسة.</p>
          </div>

          <form onSubmit={handleJoinRoom} className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-bold text-gray-700">رمز الدخول للغرفة</label>
              <Input
                type="text"
                value={roomCodeInput}
                onChange={(e) => setRoomCodeInput(e.target.value)}
                placeholder="مثال: 7066"
                className="h-11 text-center font-bold tracking-widest text-lg rounded-xl"
                required
              />
            </div>
            <Button type="submit" disabled={loading} className="w-full bg-blue-700 hover:bg-blue-800 text-white h-11 rounded-xl text-xs font-bold gap-2">
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              دخول القاعة الآن
            </Button>
          </form>

          <Button variant="ghost" onClick={() => navigate(-1)} className="w-full text-xs text-gray-500">
            العودة للخلف
          </Button>
        </div>
      </div>
    );
  }

  const attendanceRecords = Array.isArray(attendanceSummary?.records)
    ? attendanceSummary.records
    : [];

  const participantTiles = (() => {
    const map = new Map();

    attendanceRecords.forEach((rec) => {
      if (rec.is_online === false) return;
      const key = String(rec.user_id || rec.user_name);
      const mediaInfo = participantsMedia[key] || {};
      map.set(key, {
        key,
        name: rec.user_name || mediaInfo.user_name || 'مشارك',
        role: rec.role || mediaInfo.role || 'student',
        isCameraOn: Boolean(mediaInfo.is_camera_on),
        isMicOn: mediaInfo.is_mic_on !== undefined ? Boolean(mediaInfo.is_mic_on) : true,
        isSelf: String(rec.user_id) === String(currentUser._id),
      });
    });

    Object.entries(participantsMedia).forEach(([key, info]) => {
      if (!map.has(key)) {
        map.set(key, {
          key,
          name: info.user_name || 'مشارك',
          role: info.role || 'student',
          isCameraOn: Boolean(info.is_camera_on),
          isMicOn: info.is_mic_on !== undefined ? Boolean(info.is_mic_on) : true,
          isSelf: String(info.user_id) === String(currentUser._id),
        });
      }
    });

    const selfKey = String(currentUser._id || currentUser.name || 'self');
    if (!map.has(selfKey)) {
      map.set(selfKey, {
        key: selfKey,
        name: currentUser.name || 'أنت',
        role: userRole,
        isCameraOn: isVideoOn,
        isMicOn: isAudioOn,
        isSelf: true,
      });
    }

    return Array.from(map.values());
  })();

  const hasActiveScreenShare = Boolean(isScreenSharing || remoteScreenShare?.is_sharing);

  return (
    <div className="min-h-screen bg-gray-900 text-white flex flex-col justify-between text-right" dir="rtl">
      {/* شريط العنوان العلوي */}
      <header className="bg-gray-800/80 backdrop-blur border-b border-gray-700/60 px-6 py-3 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <span className="w-3 h-3 rounded-full bg-red-500 animate-pulse" />
          <h1 className="font-extrabold text-sm sm:text-base">{session?.title || 'القاعة التدريبية المباشرة'}</h1>
        </div>
        <div className="flex items-center gap-3 text-xs flex-wrap">
          {isHost && session?.room_code && (
            <span className="bg-blue-600/20 text-blue-400 border border-blue-500/30 px-3 py-1 rounded-full font-bold">
              رمز الغرفة: {session?.room_code}
            </span>
          )}
          <Button
            variant="destructive"
            size="sm"
            onClick={handleLeaveRoom}
            className="h-8 text-xs font-bold rounded-xl"
          >
            مغادرة القاعة
          </Button>
        </div>
      </header>

      {/* محتوى الشاشة الوسطى */}
      <div className="flex-1 grid lg:grid-cols-4 gap-4 p-4 overflow-hidden">
        {/* مساحة العرض الرئيسية */}
        <div className="lg:col-span-3 flex flex-col gap-4">
          <div className="flex-1 bg-gray-950 rounded-3xl border border-gray-800 relative overflow-hidden flex items-center justify-center min-h-[340px]">
            {isScreenSharing ? (
              <video
                ref={screenVideoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-contain bg-black"
              />
            ) : remoteScreenShare?.is_sharing ? (
              <video
                ref={remoteScreenVideoRef}
                autoPlay
                playsInline
                controls
                className="w-full h-full object-contain bg-black"
              />
            ) : (
              !isTimerRunning && (
                <div className="text-center space-y-2 px-4 text-gray-400">
                  <MonitorUp className="w-8 h-8 mx-auto text-blue-400" />
                  <div className="text-xs sm:text-sm font-bold text-gray-300">
                    {session?.title || 'القاعة التدريبية المباشرة'}
                  </div>
                  <p className="text-xs text-gray-500">
                    {isHost
                      ? 'استخدم زر «مشاركة الشاشة» واختر نافذة مستقلة أو تبويباً آخر لعرض بث واحد واضح.'
                      : 'بانتظار مشاركة الشاشة أو بدء مهمة تدريبية من المدرب أو المدير.'}
                  </p>
                </div>
              )
            )}

            {/* بطاقة المهمة والمؤقت الديناميكية (تظهر لجميع الطلاب والمدرب/المدير عند بدء المؤقت) */}
            {isTimerRunning && (
              <div className="inset-0 absolute flex items-center justify-center pointer-events-none p-4 z-20">
                <div className="bg-gray-900/95 backdrop-blur-md border-2 border-blue-500/70 text-white px-7 py-5 rounded-3xl flex flex-col items-center gap-2 shadow-2xl text-center max-w-sm">
                  <span className="text-xs font-bold text-blue-300">
                    {taskTitle.trim() || 'مهمة تدريبية'}
                  </span>
                  <div className="flex items-center gap-2.5 text-2xl sm:text-3xl font-extrabold font-mono text-blue-100">
                    <Clock className="w-6 h-6 text-blue-400 animate-spin" />
                    <span>
                      {Math.floor(timeLeft / 60)}:{timeLeft % 60 < 10 ? '0' : ''}{timeLeft % 60}
                    </span>
                  </div>
                  <span className="text-[11px] text-blue-200/80 font-semibold">
                    الوقت المتبقي لإتمام المهمة
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* شبكة المشاركين وحالة الكاميرا */}
          <div className="bg-gray-800/70 rounded-2xl p-3 border border-gray-700/60 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-gray-200 flex items-center gap-1.5">
                <Camera className="w-4 h-4 text-blue-400" />
                <span>المشاركون وحالة الكاميرا ({participantTiles.length})</span>
              </span>
              {hasActiveScreenShare && (
                <span className="text-[11px] font-bold text-emerald-400">
                  مشاركة الشاشة نشطة الآن
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {participantTiles.map((tile) => (
                <div
                  key={tile.key}
                  className="rounded-2xl bg-gray-900 border border-gray-700/70 overflow-hidden flex flex-col justify-between min-h-[104px]"
                >
                  <div className="relative h-20 bg-gray-950 flex items-center justify-center">
                    {tile.isSelf && isVideoOn ? (
                      <video
                        ref={localVideoRef}
                        autoPlay
                        playsInline
                        muted
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-blue-600/20 text-blue-300 border border-blue-500/30 flex items-center justify-center font-bold text-sm">
                        {tile.name.slice(0, 1)}
                      </div>
                    )}
                    <span
                      className={`absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        tile.isCameraOn
                          ? 'bg-emerald-600/90 text-white'
                          : 'bg-gray-800/90 text-gray-300'
                      }`}
                    >
                      {tile.isCameraOn ? 'الكاميرا مفتوحة' : 'الكاميرا مغلقة'}
                    </span>
                  </div>

                  <div className="px-2.5 py-1.5 flex items-center justify-between gap-1 text-[11px] bg-gray-900">
                    <span className="font-semibold text-white truncate">{tile.name}</span>
                    <span className="text-gray-400 shrink-0">
                      {tile.role === 'admin' ? 'مدير' : tile.role === 'trainer' ? 'مدرب' : 'طالب'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* لوحة تحكم المدرب / المشرف فقط */}
          {isHost && (
            <div className="bg-gray-800/80 backdrop-blur rounded-2xl p-3 border border-gray-700/60 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-gray-300">المهمة والمؤقت:</span>
                  <Input
                    type="text"
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    placeholder="عنوان المهمة (اختياري)"
                    className="h-8 w-40 bg-gray-900 border-gray-700 text-xs text-white rounded-xl"
                  />
                  <select
                    value={timerMinutes}
                    onChange={(e) => setTimerMinutes(Number(e.target.value))}
                    className="bg-gray-900 border border-gray-700 rounded-xl px-2 py-1 text-white font-bold h-8"
                  >
                    <option value={1}>دقيقة واحدة</option>
                    <option value={2}>دقيقتان</option>
                    <option value={5}>5 دقائق</option>
                    <option value={10}>10 دقائق</option>
                  </select>
                  {isTimerRunning ? (
                    <Button size="sm" onClick={stopTaskTimer} className="bg-amber-600 hover:bg-amber-700 text-white h-8 rounded-xl font-bold">
                      إيقاف المؤقت
                    </Button>
                  ) : (
                    <Button size="sm" onClick={startTaskTimer} className="bg-blue-600 hover:bg-blue-700 text-white h-8 rounded-xl font-bold gap-1">
                      <Play className="w-3.5 h-3.5" /> بدء التمرين
                    </Button>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={fetchAttendance}
                    disabled={loadingAttendance}
                    className="bg-gray-900 border-gray-700 text-gray-200 hover:bg-gray-700 h-8 rounded-xl font-bold gap-1"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingAttendance ? 'animate-spin' : ''}`} />
                    تحديث الحضور
                  </Button>

                  <label className="cursor-pointer bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5 text-xs">
                    <Upload className="w-3.5 h-3.5" /> {uploadingFile ? 'جاري الرفع...' : 'رفع ملف/PDF'}
                    <input type="file" onChange={handleFileUpload} className="hidden" accept=".pdf,.doc,.docx,.ppt,.pptx,.png,.jpg,.jpeg" />
                  </label>

                  {!isRecording ? (
                    <Button size="sm" onClick={startRecording} className="bg-emerald-600 hover:bg-emerald-700 text-white h-8 rounded-xl font-bold gap-1">
                      <Video className="w-3.5 h-3.5" /> تسجيل الحصة
                    </Button>
                  ) : (
                    <Button size="sm" onClick={stopRecording} className="bg-red-600 hover:bg-red-700 text-white h-8 rounded-xl font-bold gap-1 animate-pulse">
                      <Square className="w-3.5 h-3.5" /> إيقاف وتحميل
                    </Button>
                  )}
                </div>
              </div>

              {/* متابعة حضور الطلاب وأوقات الدخول والخروج */}
              <div className="rounded-2xl bg-gray-900/70 border border-gray-700/70 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-bold text-blue-300 flex items-center gap-1.5">
                    <Users className="w-4 h-4" />
                    حضور الطلاب ({attendanceSummary?.online_students_count ?? 0} متواجد الآن / {attendanceSummary?.total_students ?? 0} إجمالي)
                  </span>
                </div>

                {attendanceRecords.length === 0 ? (
                  <p className="text-[11px] text-gray-400">
                    لا يوجد طلاب مسجلون في سجل الحضور حتى الآن.
                  </p>
                ) : (
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-36 overflow-y-auto">
                    {attendanceRecords.map((item, idx) => (
                      <div
                        key={item._id || `${item.user_id}-${idx}`}
                        className="rounded-xl bg-gray-950/80 border border-gray-800 px-3 py-2 flex flex-col gap-0.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-white truncate">{item.user_name}</span>
                          <span
                            className={
                              item.is_online
                                ? 'text-emerald-400 text-[11px] font-bold'
                                : 'text-gray-400 text-[11px]'
                            }
                          >
                            {item.is_online ? 'داخل الآن' : 'غادر'}
                          </span>
                        </div>
                        <div className="text-[11px] text-gray-400">
                          دخول: <bdi>{formatClockTime(item.joined_at)}</bdi>
                          {' · '}
                          خروج:{' '}
                          <bdi>
                            {item.left_at ? formatClockTime(item.left_at) : 'ما زال متواجداً'}
                          </bdi>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* لوحة الدردشة والملفات المشتركة الفورية */}
        <div className="bg-gray-800/80 backdrop-blur rounded-3xl border border-gray-700/65 flex flex-col h-[500px] lg:h-auto overflow-hidden">
          <div className="p-3.5 border-b border-gray-700 font-extrabold text-xs flex items-center justify-between text-blue-400">
            <span className="flex items-center gap-2"><MessageSquare className="w-4 h-4" /> دردشة الغرفة</span>

            {isHost && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const next = !isChatEnabled;
                    setIsChatEnabled(next);
                    updateSessionControls({ is_chat_enabled: next });
                  }}
                  title="فتح/قفل الدردشة للطلاب"
                  className="text-gray-300 hover:text-white cursor-pointer"
                >
                  {isChatEnabled ? <Eye className="w-4 h-4 text-emerald-400" /> : <EyeOff className="w-4 h-4 text-red-400" />}
                </button>
              </div>
            )}
          </div>

          {sharedFiles.length > 0 && (
            <div className="p-2.5 bg-gray-900/40 border-b border-gray-700 space-y-1.5 text-xs">
              <div className="font-bold text-gray-400 text-[10px]">الملفات المشتركة:</div>
              {sharedFiles.map((file, idx) => (
                <a key={idx} href={file.url} target="_blank" rel="noreferrer" className="flex items-center justify-between p-1.5 rounded-lg bg-gray-900 hover:bg-gray-700 text-blue-400">
                  <span className="truncate flex items-center gap-1"><FileText className="w-3.5 h-3.5" /> {file.name}</span>
                  {file.size && <span className="text-[10px] text-gray-400">{file.size}</span>}
                </a>
              ))}
            </div>
          )}

          <div className="flex-1 p-3 overflow-y-auto space-y-3 text-xs">
            {chatMessages.map((msg, i) => (
              <div key={msg.id || i} className="bg-gray-900/60 p-2.5 rounded-xl border border-gray-700/50 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="font-extrabold text-blue-400">{msg.sender}</span>
                    {msg.senderRole === 'student' && (
                      <span className="mr-1.5 text-[10px] text-emerald-400">(طالب)</span>
                    )}
                    {(msg.senderRole === 'admin' || msg.senderRole === 'trainer') && (
                      <span className="mr-1.5 text-[10px] text-amber-300">(إدارة/مدرب)</span>
                    )}
                  </div>
                  <span className="text-[10px] text-gray-500">{msg.time}</span>
                </div>
                <div className="text-gray-200">{msg.text}</div>
                {msg.fileUrl && (
                  <a
                    href={msg.fileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-blue-400 hover:underline"
                  >
                    <FileText className="w-3 h-3" />
                    <span>{msg.fileName || 'فتح الملف المرفق'}</span>
                  </a>
                )}
              </div>
            ))}
          </div>

          <form onSubmit={sendChatMessage} className="p-3 border-t border-gray-700 flex gap-2">
            <Input
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              placeholder={isChatEnabled || isHost ? "اكتب سؤالك أو رسالتك..." : "الدردشة مقفلة من المدرب"}
              disabled={!isChatEnabled && !isHost}
              className="h-9 bg-gray-900 border-gray-700 text-xs text-white rounded-xl"
            />
            <Button type="submit" disabled={!isChatEnabled && !isHost} size="sm" className="bg-blue-600 hover:bg-blue-700 text-white h-9 px-3 rounded-xl">
              <Send className="w-3.5 h-3.5" />
            </Button>
          </form>
        </div>
      </div>

      {/* شريط التحكم السفلي */}
      <footer className="bg-gray-800/90 backdrop-blur border-t border-gray-700/60 py-3 px-6 flex flex-wrap items-center justify-center gap-3 sm:gap-4">
        <Button
          variant={isAudioOn ? 'default' : 'destructive'}
          onClick={toggleAudio}
          className="rounded-2xl h-11 px-5 text-xs font-bold gap-2"
        >
          {isAudioOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
          {isAudioOn ? 'الميكروفون مفعل' : 'الميكروفون مكتوم'}
        </Button>

        <Button
          variant={isVideoOn ? 'default' : 'destructive'}
          onClick={toggleVideo}
          className="rounded-2xl h-11 px-5 text-xs font-bold gap-2"
        >
          {isVideoOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
          {isVideoOn ? 'الكاميرا مفعلة' : 'الكاميرا مغلقة'}
        </Button>

        {isHost && (
          <Button
            type="button"
            onClick={toggleScreenShare}
            className={`rounded-2xl h-11 px-5 text-xs font-bold gap-2 ${
              isScreenSharing
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-blue-600 hover:bg-blue-700 text-white'
            }`}
          >
            {isScreenSharing ? <MonitorOff className="w-4 h-4" /> : <MonitorUp className="w-4 h-4" />}
            {isScreenSharing ? 'إيقاف مشاركة الشاشة' : 'مشاركة الشاشة'}
          </Button>
        )}
      </footer>
    </div>
  );
}