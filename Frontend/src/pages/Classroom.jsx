import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { io } from 'socket.io-client';
import mammoth from 'mammoth';
import * as XLSX from 'xlsx';
import {
  Video, VideoOff, Mic, MicOff, MessageSquare,
  Clock, Play, Square, ShieldCheck, FileText, Send,
  Upload, Eye, EyeOff, Loader2, Paperclip, Target, AlertTriangle,
  Users, RefreshCw, Search, UserPlus, Hand, Shield,
  LayoutGrid, Info, Maximize2, Minimize2, MoreVertical,
  PhoneOff, X, ChevronUp, ChevronDown, ChevronLeft, ChevronRight,
  Presentation, ZoomIn, ZoomOut, ExternalLink, Film, Pause, Volume2, VolumeX,
  ScreenShare, ScreenShareOff, RotateCw
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/use-toast';

// Focus Mode: while it is on, only important (error) messages are shown during the lesson
let focusModeActive = false;
const notify = (options) => {
  if (focusModeActive && options?.variant !== 'destructive') return;
  toast(options);
};

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/+$/, '');
const SOCKET_URL = API_URL.endsWith('/api') ? API_URL.slice(0, -4) : API_URL;

const resolveMediaUrl = (rawUrl = '') => {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('data:') ||
    /^https?:\/\//i.test(trimmed)
  ) {
    return trimmed;
  }
  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${SOCKET_URL}${normalizedPath}`;
};

const isSameOriginOrApi = (targetUrl = '') => {
  try {
    const u = new URL(targetUrl, window.location.origin);
    const apiOrigin = new URL(API_URL, window.location.origin).origin;
    const socketOrigin = new URL(SOCKET_URL, window.location.origin).origin;
    return (
      u.origin === window.location.origin ||
      u.origin === apiOrigin ||
      u.origin === socketOrigin
    );
  } catch {
    return false;
  }
};

const RTC_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    // Optional relay server for networks that block direct connections
    ...(import.meta.env.VITE_TURN_URL
      ? [
          {
            urls: import.meta.env.VITE_TURN_URL,
            username: import.meta.env.VITE_TURN_USERNAME || '',
            credential: import.meta.env.VITE_TURN_CREDENTIAL || '',
          },
        ]
      : []),
  ],
};

// Upload shared between everyone watching this camera in large size
const LARGE_VIDEO_BUDGET = 6000000;

const getVideoEncoding = (quality, largeViewers, cameraHeight) => {
  if (quality === 'off') return { active: false };
  let height = 180;
  let maxBitrate = 150000;
  let maxFramerate = 15;
  if (quality === 'high') {
    maxBitrate = Math.round(
      Math.min(2500000, Math.max(250000, LARGE_VIDEO_BUDGET / Math.max(1, largeViewers)))
    );
    height = maxBitrate >= 1200000 ? 720 : maxBitrate >= 500000 ? 480 : 360;
    maxFramerate = maxBitrate >= 500000 ? 30 : 20;
  }
  return {
    active: true,
    maxBitrate,
    maxFramerate,
    scaleResolutionDownBy: Math.max(1, (cameraHeight || 720) / height),
  };
};

const CLEAR_VIDEO_CONSTRAINTS = {
  width: { ideal: 1280, max: 1920 },
  height: { ideal: 720, max: 1080 },
  frameRate: { ideal: 30, max: 60 },
};

const AVATAR_COLORS = [
  'bg-blue-600 text-white',
  'bg-purple-600 text-white',
  'bg-emerald-600 text-white',
  'bg-orange-500 text-white',
  'bg-teal-600 text-white',
  'bg-indigo-600 text-white',
];

const resolveContentDirection = (sampleText = '', fallbackName = '') => {
  const plainText = String(sampleText || '')
    .replace(/<[^>]+>/g, ' ')
    .trim();
  const source = plainText || String(fallbackName || '').trim();
  if (!source) return 'rtl';
  const arabicCount = (source.match(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/g) || []).length;
  const latinCount = (source.match(/[A-Za-z]/g) || []).length;
  if (arabicCount === 0 && latinCount === 0) return 'rtl';
  return arabicCount >= latinCount ? 'rtl' : 'ltr';
};

const tuneSenderBitrate = async (pc, maxBitrateBps) => {
  try {
    if (!pc || typeof pc.getSenders !== 'function') return;
    for (const sender of pc.getSenders()) {
      if (sender.track?.kind === 'video' && typeof sender.getParameters === 'function') {
        const params = sender.getParameters();
        if (!params.encodings || params.encodings.length === 0) {
          params.encodings = [{}];
        }
        params.encodings[0].maxBitrate = maxBitrateBps;
        params.encodings[0].maxFramerate = 30;
        await sender.setParameters(params);
      }
    }
  } catch {
    // Ignore bitrate hint errors on unsupported browsers
  }
};

const getAuthToken = () => {
  try {
    const directToken = localStorage.getItem('token') || localStorage.getItem('authToken') || '';
    if (directToken) return directToken;
    for (const key of ['userInfo', 'user']) {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      const nested = parsed?.user || parsed;
      const candidate =
        parsed?.token ||
        parsed?.accessToken ||
        nested?.token ||
        nested?.accessToken ||
        '';
      if (candidate) return candidate;
    }
  } catch {
    // Ignore storage parse error
  }
  return '';
};

let pdfjsModulePromise = null;
const loadPdfjs = async () => {
  if (!pdfjsModulePromise) {
    pdfjsModulePromise = import('pdfjs-dist').then((mod) => {
      if (typeof window !== 'undefined' && mod?.GlobalWorkerOptions) {
        try {
          mod.GlobalWorkerOptions.workerSrc = new URL(
            'pdfjs-dist/build/pdf.worker.min.mjs',
            import.meta.url
          ).toString();
        } catch {
          try {
            mod.GlobalWorkerOptions.workerSrc = new URL(
              'pdfjs-dist/build/pdf.worker.min.js',
              import.meta.url
            ).toString();
          } catch {
            // Let pdfjs handle worker fallback if needed
          }
        }
      }
      return mod;
    });
  }
  return pdfjsModulePromise;
};

const hasPdfHeader = (buffer) => {
  if (!buffer || buffer.byteLength < 5) return false;
  const bytes = new Uint8Array(buffer.slice(0, 1024));
  const header = new TextDecoder('latin1').decode(bytes);
  return header.includes('%PDF-');
};

const buildCompressedStageFrame = (sourceCanvas) => {
  if (!sourceCanvas || !sourceCanvas.width || !sourceCanvas.height) return '';
  const maxWidth = 960;
  const scale = sourceCanvas.width > maxWidth ? maxWidth / sourceCanvas.width : 1;
  const targetCanvas = document.createElement('canvas');
  targetCanvas.width = Math.max(1, Math.round(sourceCanvas.width * scale));
  targetCanvas.height = Math.max(1, Math.round(sourceCanvas.height * scale));
  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return '';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetCanvas.width, targetCanvas.height);
  ctx.drawImage(sourceCanvas, 0, 0, targetCanvas.width, targetCanvas.height);
  return targetCanvas.toDataURL('image/jpeg', 0.65);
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

const formatElapsedDuration = (totalSeconds) => {
  const safe = Math.max(0, Number(totalSeconds) || 0);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `00:${pad(mins)}:${pad(secs)}`;
};

const roleLabelAr = (role, isHostRole = false) => {
  if (isHostRole || role === 'admin' || role === 'trainer') return 'مضيف الاجتماع';
  return 'طالب';
};

const getAvatarColorClass = (seed = '') => {
  let hash = 0;
  const str = String(seed);
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) % AVATAR_COLORS.length;
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
};

const inferDocType = (fileName = '', fileUrl = '', explicitType = '') => {
  const cleanName = String(fileName || '').split('?')[0].toLowerCase();
  const cleanUrl = String(fileUrl || '').split('?')[0].toLowerCase();
  const combined = `${cleanName} ${cleanUrl}`;
  if (combined.includes('.pdf')) return 'pdf';
  if (/\.(docx?|odt|rtf)(\s|$)/i.test(combined)) return 'word';
  if (/\.(xlsx?|csv|ods)(\s|$)/i.test(combined)) return 'excel';
  if (/\.(pptx?|odp)(\s|$)/i.test(combined)) return 'powerpoint';
  if (/\.(mp4|webm|ogg|mov|m4v)(\s|$)/i.test(combined)) return 'video';
  if (/\.(png|jpe?g|gif|webp|svg|bmp)(\s|$)/i.test(combined)) return 'image';
  if (explicitType && explicitType !== 'none' && explicitType !== 'other') {
    if (explicitType === 'image' && combined.includes('.pdf')) return 'pdf';
    return explicitType;
  }
  return explicitType || 'other';
};

const docTypeLabelAr = (fileType = '') => {
  switch (fileType) {
    case 'pdf':
      return 'ملف PDF';
    case 'image':
      return 'صورة';
    case 'video':
      return 'فيديو';
    case 'powerpoint':
      return 'عرض تقديمي (PowerPoint)';
    case 'word':
      return 'مستند نصي (Word)';
    case 'excel':
      return 'جدول بيانات (Excel)';
    default:
      return 'ملف مرفق';
  }
};

// ===== Live room voice and cameras: one connection per person carries both =====
function useRoomVoice(socket, sessionId, { self, onMicLost, onPeerState, onStageClock, onFocusAlert }) {
  const peersRef = useRef(new Map());
  const micTrackRef = useRef(null);
  const aliveRef = useRef(true);
  const cameraTrackRef = useRef(null);
  const socketRef = useRef(socket);
  const selfRef = useRef(self);
  const onMicLostRef = useRef(onMicLost);
  const onPeerStateRef = useRef(onPeerState);
  const onStageClockRef = useRef(onStageClock);
  const onFocusAlertRef = useRef(onFocusAlert);
  const [cameraStreams, setCameraStreams] = useState({});
  // The video file the trainer is playing, sent live until the uploaded copy is ready
  const stageTracksRef = useRef({ id: '', audio: null, video: null });
  const [liveStage, setLiveStage] = useState(null);
  const [soundBlocked, setSoundBlocked] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const serverStateRef = useRef('connecting');
  const meterRef = useRef(null);

  useEffect(() => {
    socketRef.current = socket;
    selfRef.current = self;
    onMicLostRef.current = onMicLost;
    onPeerStateRef.current = onPeerState;
    onStageClockRef.current = onStageClock;
    onFocusAlertRef.current = onFocusAlert;
  });

  // Tells one person, or everyone, whether my camera and microphone are on
  const sendMyState = useCallback((peerId) => {
    const state = {
      ...selfRef.current,
      is_camera_on: Boolean(cameraTrackRef.current),
      is_mic_on: Boolean(micTrackRef.current),
      stage_id: stageTracksRef.current.id,
    };
    const targets = peerId ? [peerId] : [...peersRef.current.keys()];
    targets.forEach((to) => socketRef.current?.emit('voice:signal', { to, data: { state } }));
  }, []);

  // Sends each viewer only the video size they are actually looking at
  const tuneCameraQuality = useCallback(() => {
    const camera = cameraTrackRef.current;
    if (!camera) return;
    const peers = [...peersRef.current.values()];
    const cameraHeight = camera.getSettings?.().height;
    const largeViewers = peers.filter((peer) => peer.quality === 'high').length;
    peers.forEach((peer) => {
      peer.tuning = peer.tuning
        .then(async () => {
          if (!peer.videoSender || peer.pc.signalingState !== 'stable') return;
          const params = peer.videoSender.getParameters();
          if (!params.encodings?.length) return;
          Object.assign(params.encodings[0], getVideoEncoding(peer.quality, largeViewers, cameraHeight));
          await peer.videoSender.setParameters(params);
        })
        .catch(() => {});
    });
  }, []);

  const sendStageVideo = useCallback((onlyPeer) => {
    const { id, audio, video } = stageTracksRef.current;
    const peers = [...peersRef.current.values()];
    const waiting = peers.filter((peer) => id && peer.stageDoneId !== id);
    (onlyPeer ? [onlyPeer] : peers).forEach((peer) => {
      const isWaiting = waiting.includes(peer);
      peer.tuning = peer.tuning
        .then(async () => {
          if (!peer.stageVideoSender) return;
          await peer.stageAudioSender.replaceTrack(isWaiting ? audio : null);
          await peer.stageVideoSender.replaceTrack(isWaiting ? video : null);
          if (!isWaiting || peer.pc.signalingState !== 'stable') return;
          const params = peer.stageVideoSender.getParameters();
          if (!params.encodings?.length) return;
          params.encodings[0].maxBitrate = Math.round(
            Math.min(4000000, Math.max(400000, 10000000 / waiting.length))
          );
          await peer.stageVideoSender.setParameters(params);
        })
        .catch((err) => console.warn('[stage]', err?.message));
    });
  }, []);

  const setStageTracks = useCallback(
    (next, onlyIfId) => {
      const previousId = stageTracksRef.current.id;
      // A closing video must not stop a screen share that has already replaced it
      if (!next && onlyIfId && previousId !== onlyIfId) return;
      stageTracksRef.current = next || { id: '', audio: null, video: null };
      sendStageVideo();
      if (previousId !== stageTracksRef.current.id) sendMyState();
    },
    [sendMyState, sendStageVideo]
  );

  // A student tells the trainer that the uploaded copy is now playing
  const finishLiveStage = useCallback((stageId) => {
    peersRef.current.forEach((peer, peerId) => {
      if (peer.state?.stage_id === stageId) {
        socketRef.current?.emit('voice:signal', { to: peerId, data: { stageDone: stageId } });
      }
    });
  }, []);

  const sendStageClock = useCallback((clock) => {
    [...peersRef.current.keys()].forEach((to) =>
      socketRef.current?.emit('voice:signal', { to, data: { clock } })
    );
  }, []);

  const getMicTrack = useCallback(() => micTrackRef.current, []);

  // A student tells only the trainer/admin about a possible screenshot or leaving the lesson
  const alertHosts = useCallback((alert) => {
    peersRef.current.forEach((peer, peerId) => {
      if (['admin', 'trainer'].includes(peer.state?.role)) {
        socketRef.current?.emit('voice:signal', { to: peerId, data: { focusAlert: alert } });
      }
    });
  }, []);

  const setCameraTrack = useCallback(
    (track) => {
      cameraTrackRef.current = track;
      peersRef.current.forEach(({ videoSender }) => {
        videoSender?.replaceTrack(track).catch((err) => console.warn('[camera]', err?.message));
      });
      tuneCameraQuality();
      sendMyState();
    },
    [sendMyState, tuneCameraQuality]
  );

  // quality: 'high' (large), 'low' (small), 'off' (scrolled out of view)
  const setWatchQuality = useCallback((userKey, quality) => {
    peersRef.current.forEach((peer, peerId) => {
      if (peer.userKey !== userKey || peer.requestedQuality === quality) return;
      peer.requestedQuality = quality;
      socketRef.current?.emit('voice:signal', { to: peerId, data: { quality } });
    });
  }, []);

  const enableSound = useCallback(() => {
    setSoundBlocked(false);
    peersRef.current.forEach(({ audio }) => {
      audio.play().catch((err) => {
        if (err?.name === 'NotAllowedError') setSoundBlocked(true);
      });
    });
  }, []);

  useEffect(() => {
    if (!socket || !sessionId) return undefined;
    const peers = peersRef.current;
    let active = true;

    const closePeer = (peerId) => {
      const peer = peers.get(peerId);
      if (!peer) return;
      peers.delete(peerId);
      peer.pc.close();
      peer.audio.pause();
      peer.audio.srcObject = null;
      setLiveStage((prev) => (prev && prev.stream === peer.stageStream ? null : prev));
      const stillHere = [...peers.values()].some((other) => other.userKey === peer.userKey);
      if (peer.userKey && !stillHere) {
        setCameraStreams(({ [peer.userKey]: _gone, ...rest }) => rest);
        onPeerStateRef.current?.({ ...peer.state, is_camera_on: false, is_mic_on: false }, true);
      }
      tuneCameraQuality();
    };
    const closeAll = () => [...peers.keys()].forEach(closePeer);
    const send = (to, data) => socket.emit('voice:signal', { to, data });

    const sendOffer = async (peerId, options) => {
      const peer = peers.get(peerId);
      if (!peer) return;
      await peer.pc.setLocalDescription(await peer.pc.createOffer(options));
      send(peerId, { description: peer.pc.localDescription });
    };

    const showCamera = (peer) => {
      if (!peer.userKey) return;
      const stream = peer.state?.is_camera_on ? peer.videoStream : null;
      setCameraStreams((prev) => {
        if ((prev[peer.userKey] || null) === stream) return prev;
        const { [peer.userKey]: _old, ...rest } = prev;
        return stream ? { ...rest, [peer.userKey]: stream } : rest;
      });
    };

    const isHostPeer = (peer) => ['admin', 'trainer'].includes(peer.state?.role);

    const showStage = (peer) => {
      const stageId = (isHostPeer(peer) && peer.state.stage_id) || '';
      setLiveStage((prev) => {
        if (stageId && peer.stageStream) {
          return prev?.id === stageId && prev.stream === peer.stageStream
            ? prev
            : { id: stageId, stream: peer.stageStream };
        }
        return prev && prev.stream === peer.stageStream ? null : prev;
      });
    };

    const createPeer = (peerId, isCaller) => {
      closePeer(peerId);
      const pc = new RTCPeerConnection(RTC_CONFIG);
      const audio = new Audio();
      audio.autoplay = true;
      const peer = {
        pc,
        audio,
        sender: null,
        videoSender: null,
        videoStream: null,
        stageAudioSender: null,
        stageVideoSender: null,
        stageStream: null,
        stageDoneId: '',
        userKey: '',
        state: null,
        quality: ['admin', 'trainer'].includes(selfRef.current.role) ? 'high' : 'low',
        requestedQuality: '',
        candidates: [],
        queue: Promise.resolve(),
        tuning: Promise.resolve(),
      };
      peers.set(peerId, peer);

      pc.onicecandidate = ({ candidate }) => {
        if (candidate) send(peerId, { candidate });
      };
      pc.ontrack = ({ track, transceiver }) => {
        // Order in every connection: microphone, camera, stage sound, stage video
        if (pc.getTransceivers().indexOf(transceiver) >= 2) {
          peer.stageStream = peer.stageStream || new MediaStream();
          peer.stageStream.addTrack(track);
          showStage(peer);
          return;
        }
        if (track.kind === 'video') {
          peer.videoStream = new MediaStream([track]);
          showCamera(peer);
          return;
        }
        audio.srcObject = new MediaStream([track]);
        audio.play().catch((err) => {
          if (active && err?.name === 'NotAllowedError') setSoundBlocked(true);
        });
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' && isCaller && active) {
          sendOffer(peerId, { iceRestart: true }).catch(() => {});
        }
      };
      if (isCaller) {
        peer.sender = pc.addTransceiver('audio', { direction: 'sendrecv' }).sender;
        if (micTrackRef.current) peer.sender.replaceTrack(micTrackRef.current).catch(() => {});
        peer.videoSender = pc.addTransceiver('video', { direction: 'sendrecv' }).sender;
        if (cameraTrackRef.current) peer.videoSender.replaceTrack(cameraTrackRef.current).catch(() => {});
        peer.stageAudioSender = pc.addTransceiver('audio', { direction: 'sendrecv' }).sender;
        peer.stageVideoSender = pc.addTransceiver('video', { direction: 'sendrecv' }).sender;
      }
      return peer;
    };

    const handleSignal = async (peerId, peer, data) => {
      const { pc } = peer;
      if (data.candidate) {
        if (pc.remoteDescription) await pc.addIceCandidate(data.candidate);
        else peer.candidates.push(data.candidate);
        return;
      }
      if (data.state) {
        peer.state = data.state;
        peer.userKey = String(data.state.user_key || '');
        onPeerStateRef.current?.(data.state);
        showCamera(peer);
        showStage(peer);
        return;
      }
      if (data.clock) {
        if (isHostPeer(peer)) onStageClockRef.current?.(data.clock);
        return;
      }
      if (data.stageDone) {
        peer.stageDoneId = data.stageDone;
        sendStageVideo();
        return;
      }
      if (data.quality) {
        peer.quality = data.quality;
        tuneCameraQuality();
        return;
      }
      if (data.focusAlert) {
        // Only the trainer or admin receives these alerts
        if (['admin', 'trainer'].includes(selfRef.current.role)) {
          onFocusAlertRef.current?.({ ...data.focusAlert, user_key: peer.userKey || data.focusAlert.user_key });
        }
        return;
      }
      if (!data.description) return;
      await pc.setRemoteDescription(data.description);
      for (const candidate of peer.candidates.splice(0)) {
        await pc.addIceCandidate(candidate).catch(() => {});
      }
      if (data.description.type === 'offer') {
        if (!peer.sender) {
          for (const [index, transceiver] of pc.getTransceivers().entries()) {
            transceiver.direction = 'sendrecv';
            if (index >= 2) {
              if (transceiver.receiver.track.kind === 'video') peer.stageVideoSender = transceiver.sender;
              else peer.stageAudioSender = transceiver.sender;
            } else if (transceiver.receiver.track.kind === 'video') {
              peer.videoSender = transceiver.sender;
              if (cameraTrackRef.current) await peer.videoSender.replaceTrack(cameraTrackRef.current);
            } else {
              peer.sender = transceiver.sender;
              if (micTrackRef.current) await peer.sender.replaceTrack(micTrackRef.current);
            }
          }
        }
        await pc.setLocalDescription(await pc.createAnswer());
        send(peerId, { description: pc.localDescription });
        sendMyState(peerId);
      }
      tuneCameraQuality();
      if (stageTracksRef.current.id) sendStageVideo(peer);
    };

    const onSignal = ({ from, data } = {}) => {
      if (!from || !data) return;
      const peer = peers.get(from) || (data.description?.type === 'offer' ? createPeer(from, false) : null);
      if (!peer) return;
      // Handle signals from each person strictly in order
      peer.queue = peer.queue
        .then(() => (peers.get(from) === peer ? handleSignal(from, peer, data) : undefined))
        .catch((err) => console.warn('[voice]', err?.message || err));
    };

    let retryTimer = null;
    let attempt = 0;
    const joinVoice = () => {
      clearTimeout(retryTimer);
      closeAll();
      attempt += 1;
      const thisAttempt = attempt;
      socket.timeout(5000).emit('voice:join', { sessionId }, (timeoutErr, result) => {
        if (!active || thisAttempt !== attempt) return;
        if (timeoutErr || !result?.ok) {
          serverStateRef.current = timeoutErr ? 'no-server' : 'denied';
          if (!timeoutErr) setVoiceError(result?.message || 'تعذر الاتصال بصوت القاعة');
          retryTimer = setTimeout(() => {
            if (active && socket.connected) joinVoice();
          }, 4000);
          return;
        }
        serverStateRef.current = 'ready';
        setVoiceError('');
        result.peers.forEach((peerId) => {
          createPeer(peerId, true);
          sendOffer(peerId)
            .then(() => sendMyState(peerId))
            .catch((err) => console.warn('[voice]', err?.message || err));
        });
      });
    };
    const onDisconnect = () => {
      attempt += 1;
      clearTimeout(retryTimer);
      serverStateRef.current = 'connecting';
      closeAll();
    };
    const onConnectError = (err) => {
      serverStateRef.current = 'no-socket';
      console.warn('[voice] socket:', err?.message);
    };
    const onPeerLeft = ({ id: peerId } = {}) => closePeer(peerId);

    socket.on('connect', joinVoice);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);
    socket.on('voice:signal', onSignal);
    socket.on('voice:peer-left', onPeerLeft);
    if (socket.connected) joinVoice();

    return () => {
      active = false;
      clearTimeout(retryTimer);
      socket.off('connect', joinVoice);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onConnectError);
      socket.off('voice:signal', onSignal);
      socket.off('voice:peer-left', onPeerLeft);
      if (socket.connected) socket.emit('voice:leave');
      closeAll();
    };
  }, [socket, sessionId, sendMyState, tuneCameraQuality, sendStageVideo]);

  const stopMic = useCallback(() => {
    const track = micTrackRef.current;
    micTrackRef.current = null;
    meterRef.current?.context.close().catch(() => {});
    meterRef.current = null;
    if (track) {
      track.onended = null;
      track.stop();
    }
    peersRef.current.forEach(({ sender }) => sender?.replaceTrack(null).catch(() => {}));
    if (track) sendMyState();
  }, [sendMyState]);

  const startMic = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('الميكروفون يعمل فقط عبر رابط آمن (https) أو localhost');
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    const [track] = stream.getAudioTracks();
    if (!aliveRef.current) {
      track.stop();
      return;
    }
    stopMic();
    micTrackRef.current = track;
    try {
      // Measures your voice level for the indicator only (you do not hear yourself)
      const context = new AudioContext();
      const analyser = context.createAnalyser();
      context.createMediaStreamSource(stream).connect(analyser);
      context.resume().catch(() => {});
      meterRef.current = { context, analyser, data: new Float32Array(analyser.fftSize) };
    } catch {
      meterRef.current = null;
    }
    track.onended = () => {
      stopMic();
      onMicLostRef.current?.();
    };
    peersRef.current.forEach(({ sender }) => sender?.replaceTrack(track).catch(() => {}));
    sendMyState();
  }, [stopMic, sendMyState]);

  // Release the microphone when leaving the room
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      stopMic();
    };
  }, [sessionId, stopMic]);

  const getVoiceStats = useCallback(() => {
    let connected = 0;
    let failed = 0;
    let heardLevel = 0;
    peersRef.current.forEach(({ pc }) => {
      if (pc.connectionState === 'connected') connected += 1;
      if (pc.connectionState === 'failed') failed += 1;
      pc.getReceivers().forEach((receiver) => {
        const source = receiver.getSynchronizationSources?.()[0];
        heardLevel = Math.max(heardLevel, source?.audioLevel || 0);
      });
    });
    let micLevel = 0;
    const meter = meterRef.current;
    if (meter) {
      meter.analyser.getFloatTimeDomainData(meter.data);
      const power = meter.data.reduce((sum, v) => sum + v * v, 0) / meter.data.length;
      const decibels = 10 * Math.log10(power + 1e-10);
      // -55 dB (silence) = 0, -10 dB (very loud) = 100
      micLevel = Math.min(100, Math.max(0, ((decibels + 55) / 45) * 100));
    }
    return {
      server: serverStateRef.current,
      total: peersRef.current.size,
      connected,
      failed,
      micOn: Boolean(micTrackRef.current),
      micLevel,
      hearing: heardLevel > 0.005,
    };
  }, []);

  return {
    startMic,
    stopMic,
    soundBlocked,
    enableSound,
    voiceError,
    getVoiceStats,
    cameraStreams,
    setCameraTrack,
    setWatchQuality,
    liveStage,
    setStageTracks,
    finishLiveStage,
    sendStageClock,
    getMicTrack,
    alertHosts,
  };
}

// The trainer's video on the student's screen: live at once, then the uploaded copy
function StudentStageVideo({ fileUrl, liveStage, sync, muted, onNeedMute, onFileReady, style, className }) {
  const liveRef = useRef(null);
  const fileRef = useRef(null);
  const [fileReady, setFileReady] = useState(false);
  const [livePlaying, setLivePlaying] = useState(false);
  const liveId = liveStage?.id || '';
  const liveStream = liveStage?.stream || null;
  const showLive = Boolean(liveStream) && !fileReady;
  const callbacksRef = useRef({ onNeedMute, onFileReady });
  useEffect(() => {
    callbacksRef.current = { onNeedMute, onFileReady };
  });

  const playElement = useCallback((el) => {
    el?.play().catch((err) => {
      if (err?.name === 'NotAllowedError' && !el.muted) callbacksRef.current.onNeedMute?.();
    });
  }, []);

  useEffect(() => {
    setFileReady(false);
  }, [fileUrl, liveId]);

  useEffect(() => {
    const el = liveRef.current;
    setLivePlaying(false);
    if (!el || !liveStream || !showLive) return;
    el.srcObject = liveStream;
    playElement(el);
  }, [liveStream, showLive, muted, playElement]);

  // Keep the uploaded copy at the same moment as the trainer's video
  useEffect(() => {
    const el = fileRef.current;
    if (!el || !fileUrl) return undefined;
    const follow = () => {
      const elapsed = sync.isPlaying && sync.at ? (Date.now() - sync.at) / 1000 : 0;
      const target = (sync.currentTime || 0) + elapsed;
      const drift = Math.abs(el.currentTime - target);
      const canSeek = el.readyState >= 1 && !el.seeking;
      // While it is still buffering, jump only for a large difference
      if (canSeek && drift > (el.readyState >= 3 ? 1.5 : 10) && !(target >= el.duration)) {
        el.currentTime = target;
      }
      if (sync.isPlaying) {
        if (el.paused && !(target >= el.duration)) playElement(el);
      } else if (!el.paused) {
        el.pause();
      }
    };
    follow();
    el.addEventListener('loadedmetadata', follow);
    return () => el.removeEventListener('loadedmetadata', follow);
  }, [fileUrl, sync, muted, playElement]);

  const checkFileReady = () => {
    const el = fileRef.current;
    if (!el || fileReady || el.readyState < 3 || el.seeking) return;
    if (liveStream) {
      const elapsed = sync.isPlaying && sync.at ? (Date.now() - sync.at) / 1000 : 0;
      const target = (sync.currentTime || 0) + elapsed;
      if (Math.abs(el.currentTime - target) > 2) {
        if (!(target >= el.duration)) el.currentTime = target;
        return;
      }
      callbacksRef.current.onFileReady?.(liveId);
    }
    setFileReady(true);
  };

  const isLoading = showLive ? !livePlaying : !fileReady;

  return (
    <>
      {liveStream && (
        <video
          ref={liveRef}
          autoPlay
          playsInline
          muted={muted || !showLive}
          disablePictureInPicture
          onPlaying={() => setLivePlaying(true)}
          style={style}
          className={`${className} ${showLive ? '' : '!hidden'}`}
        />
      )}
      {fileUrl && (
        <video
          ref={fileRef}
          key={fileUrl}
          src={fileUrl}
          preload="auto"
          playsInline
          muted={muted || showLive}
          onCanPlay={checkFileReady}
          onTimeUpdate={checkFileReady}
          onSeeked={checkFileReady}
          style={style}
          className={`${className} ${showLive ? '!hidden' : ''}`}
        />
      )}
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <Loader2 className="w-8 h-8 animate-spin text-blue-400" />
        </div>
      )}
    </>
  );
}

function RemoteCamera({ stream, userKey, isLarge, setWatchQuality, className }) {
  const videoRef = useRef(null);
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    const video = videoRef.current;
    video.srcObject = stream;
    video.play().catch(() => {});
  }, [stream]);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setIsVisible(entry.isIntersecting));
    observer.observe(videoRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setWatchQuality(userKey, !isVisible ? 'off' : isLarge ? 'high' : 'low');
  }, [stream, userKey, isVisible, isLarge, setWatchQuality]);

  return <video ref={videoRef} autoPlay playsInline muted disablePictureInPicture className={className} />;
}

const RECORDING_TYPES = [
  // MP4 first: its picture and sound open in every normal player
  'video/mp4;codecs=avc1.640028,mp4a.40.2',
  'video/mp4;codecs=avc1.42E01F,mp4a.40.2',
  'video/webm;codecs=vp8,opus',
  'video/webm',
];

// Continuous picture of the teaching area (cameras, video, images, documents), cut out of the tab
async function createStageRecordingPicture(videoTrack, getStage) {
  const source = document.createElement('video');
  source.muted = true;
  source.playsInline = true;
  source.srcObject = new MediaStream([videoTrack]);
  await source.play();
  for (let i = 0; i < 50 && !source.videoWidth; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (!source.videoWidth) {
    throw new Error('لم تصل صورة من المتصفح. حاول بدء التسجيل مرة أخرى.');
  }

  const getArea = () => {
    const rect = getStage()?.getBoundingClientRect();
    if (!rect) return null;
    const scaleX = source.videoWidth / window.innerWidth;
    const scaleY = source.videoHeight / window.innerHeight;
    const left = Math.max(0, rect.left);
    const top = Math.max(0, rect.top);
    const width = Math.min(window.innerWidth, rect.right) - left;
    const height = Math.min(window.innerHeight, rect.bottom) - top;
    if (width < 2 || height < 2) return null;
    return { x: left * scaleX, y: top * scaleY, width: width * scaleX, height: height * scaleY };
  };

  const first = getArea() || { width: 1280, height: 720 };
  const shrink = Math.min(1, 1920 / first.width, 1080 / first.height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(2, Math.round((first.width * shrink) / 2) * 2);
  canvas.height = Math.max(2, Math.round((first.height * shrink) / 2) * 2);
  const context = canvas.getContext('2d', { alpha: false });

  const draw = () => {
    const area = getArea();
    if (!area || source.readyState < 2) return;
    const fit = Math.min(canvas.width / area.width, canvas.height / area.height);
    const width = area.width * fit;
    const height = area.height * fit;
    context.fillStyle = '#16181c';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(
      source,
      area.x, area.y, area.width, area.height,
      (canvas.width - width) / 2, (canvas.height - height) / 2, width, height
    );
  };
  draw();
  // Redrawn all the time, so still slides and images are recorded too
  const timer = setInterval(draw, 40);
  const [track] = canvas.captureStream(25).getVideoTracks();
  return {
    track,
    stop: () => {
      clearInterval(timer);
      track.stop();
      source.srcObject = null;
    },
  };
}

function VoiceStatus({ getVoiceStats }) {
  const [stats, setStats] = useState(getVoiceStats);
  const [level, setLevel] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      const next = getVoiceStats();
      setStats(next);
      // Rises immediately, falls slowly so it is easy to read
      setLevel((prev) => (next.micOn ? Math.max(next.micLevel, prev * 0.88) : 0));
    }, 100);
    return () => clearInterval(timer);
  }, [getVoiceStats]);

  let label = `الصوت متصل (${stats.connected})`;
  let dot = 'bg-emerald-500';
  if (stats.server === 'no-socket') {
    label = 'لا يوجد اتصال بالخادم';
    dot = 'bg-rose-500';
  } else if (stats.server === 'no-server') {
    label = 'خادم الصوت لا يستجيب';
    dot = 'bg-rose-500';
  } else if (stats.server === 'denied') {
    label = 'تم رفض الاتصال بالصوت';
    dot = 'bg-rose-500';
  } else if (stats.server === 'connecting') {
    label = 'جاري الاتصال بالصوت...';
    dot = 'bg-amber-500';
  } else if (stats.total === 0) {
    label = 'لا يوجد شخص آخر في الصوت';
    dot = 'bg-amber-500';
  } else if (stats.failed > 0) {
    label = `تعذر الاتصال بين الأجهزة (${stats.connected}/${stats.total})`;
    dot = 'bg-rose-500';
  } else if (stats.connected < stats.total) {
    label = `جاري ربط الصوت (${stats.connected}/${stats.total})`;
    dot = 'bg-amber-500';
  }

  const totalBars = 30;
  const barColor = (position) =>
    position < 45 ? 'bg-sky-500' : position < 80 ? 'bg-emerald-500' : 'bg-rose-500';
  const voiceLevel =
    level < 12
      ? { text: 'لا يوجد صوت', color: 'text-slate-400' }
      : level < 45
      ? { text: 'منخفض', color: 'text-sky-600' }
      : level < 80
      ? { text: 'متوسط', color: 'text-emerald-600' }
      : { text: 'مرتفع', color: 'text-rose-600' };

  return (
    <div className="px-3 py-1.5 rounded-full bg-slate-100 border border-slate-200/70 text-slate-700 text-[11px] font-bold flex items-center gap-1.5 sm:gap-2 min-w-0">
      <span className={`shrink-0 w-2 h-2 rounded-full ${dot}`} />
      <span className={`truncate ${stats.micOn ? 'hidden md:inline' : ''}`} title={label}>{label}</span>
      {stats.micOn && (
        <>
          <span className="flex items-center gap-1.5" title="مستوى صوتك" dir="ltr">
            <Mic className="w-3.5 h-3.5 shrink-0" />
            <span className="flex items-center gap-px w-14 min-[400px]:w-20 sm:w-40 xl:w-64 h-3.5">
              {Array.from({ length: totalBars }, (_, bar) => {
                const position = (bar / totalBars) * 100;
                return (
                  <span
                    key={bar}
                    className={`flex-1 h-full rounded-sm ${
                      level >= 12 && position < level ? barColor(position) : 'bg-slate-300'
                    }`}
                  />
                );
              })}
            </span>
          </span>
          <span className={`w-16 shrink-0 text-center whitespace-nowrap ${voiceLevel.color}`}>{voiceLevel.text}</span>
        </>
      )}
      <Volume2 className={`shrink-0 w-3.5 h-3.5 ${stats.hearing ? 'text-emerald-600' : 'text-slate-300'}`} title="صوت الآخرين" />
    </div>
  );
}

// ===== PowerPoint slides: drawn in the browser, one slide at a time =====
function PowerPointStage({ loadBuffer, sourceKey, fileUrl, page, zoomScale, onTotalPages }) {
  const boxRef = useRef(null);
  const slideHostRef = useRef(null);
  const viewerRef = useRef(null);
  const loadBufferRef = useRef(loadBuffer);
  const onTotalPagesRef = useRef(onTotalPages);
  const [boxSize, setBoxSize] = useState({ width: 0, height: 0 });
  const [deck, setDeck] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    loadBufferRef.current = loadBuffer;
    onTotalPagesRef.current = onTotalPages;
  });

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return undefined;
    const observer = new ResizeObserver(() => {
      setBoxSize({ width: box.offsetWidth, height: box.offsetHeight });
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    let viewer = null;
    setDeck(null);
    setErrorMessage('');

    const loadDeck = async () => {
      try {
        const buffer = await loadBufferRef.current();
        const head = new Uint8Array(buffer.slice(0, 2));
        if (head[0] !== 0x50 || head[1] !== 0x4b) {
          throw new Error('هذا الملف بصيغة PowerPoint قديمة (ppt). احفظه بصيغة PPTX أو PDF ثم ارفعه من جديد.');
        }
        const { PptxViewer, parseZip, buildPresentation, RECOMMENDED_ZIP_LIMITS } = await import(
          '@aiden0z/pptx-renderer'
        );
        const presentation = buildPresentation(await parseZip(buffer, RECOMMENDED_ZIP_LIMITS));
        if (cancelled || !slideHostRef.current) return;

        // Shadow root keeps the site's CSS from changing the slide design
        const host = slideHostRef.current;
        const root = host.shadowRoot || host.attachShadow({ mode: 'open' });
        const mount = document.createElement('div');
        mount.style.width = '100%';
        root.replaceChildren(mount);
        viewer = new PptxViewer(mount, { fitMode: 'contain', pdfjs: false, externalMedia: 'block' });
        viewer.load(presentation);
        viewerRef.current = viewer;
        onTotalPagesRef.current?.(viewer.slideCount);
        setDeck({
          count: viewer.slideCount,
          ratio: viewer.slideWidth / viewer.slideHeight || 16 / 9,
        });
      } catch (err) {
        console.warn('[powerpoint]', err);
        if (!cancelled) {
          setErrorMessage(
            /[\u0600-\u06FF]/.test(err?.message || '') ? err.message : 'تعذر عرض ملف PowerPoint.'
          );
        }
      }
    };

    loadDeck();
    return () => {
      cancelled = true;
      viewerRef.current = null;
      viewer?.destroy();
    };
  }, [sourceKey]);

  // The whole slide fits inside the stage; scrolling exists only when zoomed past 100%
  const slideWidth = deck
    ? Math.floor(Math.min(boxSize.width, boxSize.height * deck.ratio) * zoomScale)
    : 0;

  useEffect(() => {
    if (!deck || slideWidth <= 0) return undefined;
    const index = Math.min(deck.count, Math.max(1, Number(page) || 1)) - 1;
    // Redrawn when the page or the available size changes
    const timer = setTimeout(() => {
      viewerRef.current
        ?.renderSlide(index)
        .catch((err) => console.warn('[powerpoint]', err));
    }, 60);
    return () => clearTimeout(timer);
  }, [deck, slideWidth, page]);

  return (
    <div
      ref={boxRef}
      dir="ltr"
      className={`relative w-full h-full bg-[#060a14] flex ${zoomScale > 1 ? 'overflow-auto' : 'overflow-hidden'}`}
    >
      <div
        ref={slideHostRef}
        className="m-auto shrink-0 bg-white"
        style={{ width: slideWidth, height: deck ? Math.floor(slideWidth / deck.ratio) : 0, overflow: 'hidden' }}
      />
      {!deck && (
        <div dir="rtl" className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center text-xs font-bold text-slate-200">
          {errorMessage ? (
            <>
              <FileText className="w-8 h-8 text-blue-400" />
              <p>{errorMessage}</p>
              {fileUrl && !fileUrl.startsWith('blob:') && (
                <a
                  href={fileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>فتح الملف</span>
                </a>
              )}
            </>
          ) : (
            <>
              <Loader2 className="w-6 h-6 animate-spin text-blue-400" />
              <span>جاري عرض شرائح PowerPoint...</span>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function DocumentStageViewer({
  activeDocument,
  displayedPage,
  canControlStage,
  hostPlaying,
  onHostPlayingChange,
  videoSyncState,
  onEmitVideoState,
  onTotalPagesDetected,
  onPageChange,
  onPublishStageFrame,
  remoteStageFrame,
  liveStage,
  isVideoPresenter,
  onStageTracks,
  onStageFileReady,
}) {
  // Session id from the page URL, used to load files through the backend
  const { id: sessionId } = useParams();

  const docType = inferDocType(
    activeDocument?.file_name,
    activeDocument?.file_url,
    activeDocument?.file_type
  );
  const fileUrl = resolveMediaUrl(activeDocument?.file_url || '');
  const localArrayBuffer = activeDocument?.localArrayBuffer || null;
  // The trainer keeps playing the file from their own device, so it never reloads
  const hostVideoUrl = activeDocument?.local_url || fileUrl;
  const zoomScale = (Number(activeDocument?.zoom) || 100) / 100;
  // Files fill the stage width at 100% zoom; anything taller scrolls
  const mediaStyle = { width: `${zoomScale * 100}%`, maxWidth: 'none' };
  // Images and videos fit fully inside the stage; scrolling exists only when zoomed past 100%
  const fitStyle = { width: `${zoomScale * 100}%`, height: `${zoomScale * 100}%`, maxWidth: 'none' };
  const fitBoxClass = `w-full h-full bg-[#060a14] flex ${
    zoomScale > 1 ? 'overflow-auto' : 'overflow-hidden'
  }`;
  const fitMediaClass = 'block m-auto shrink-0 object-contain';
  const textStyle = { zoom: zoomScale };
  const hasDirectFileUrl = Boolean(fileUrl && !fileUrl.startsWith('blob:'));
  const hasLocalBuffer = Boolean(localArrayBuffer && localArrayBuffer.byteLength > 0);
  const canRenderDirectly = canControlStage
    ? Boolean(fileUrl || hasLocalBuffer)
    : hasDirectFileUrl;

  const pdfCanvasRef = useRef(null);
  const wordContainerRef = useRef(null);
  const excelContainerRef = useRef(null);
  const stageVideoRef = useRef(null);
  const autoMutedRef = useRef(null);
  const studentAutoMutedRef = useRef(false);

  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfCanvasReady, setPdfCanvasReady] = useState(false);
  const [pdfErrorMessage, setPdfErrorMessage] = useState('');
  const [browserPdfUrl, setBrowserPdfUrl] = useState('');
  const [pdfTextSample, setPdfTextSample] = useState('');

  const [wordHtml, setWordHtml] = useState('');
  const [wordLoading, setWordLoading] = useState(false);

  const [sheetsData, setSheetsData] = useState([]);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [excelLoading, setExcelLoading] = useState(false);

  const [studentMuted, setStudentMuted] = useState(false);

  const fetchDirectBuffer = useCallback(async () => {
    if (localArrayBuffer && localArrayBuffer.byteLength > 0) {
      return localArrayBuffer.slice(0);
    }
    if (!fileUrl || fileUrl.startsWith('blob:')) {
      throw new Error('لا يوجد رابط مباشر للملف');
    }

    // Cloudinary files go through our backend to avoid 401 and CORS errors
    const isCloudinary = fileUrl.includes('://res.cloudinary.com/');
    const requestUrl = isCloudinary
      ? `${API_URL}/live-sessions/${sessionId}/document-content?url=${encodeURIComponent(fileUrl)}`
      : fileUrl;

    const token = getAuthToken();
    const headers =
      token && isSameOriginOrApi(requestUrl)
        ? { Authorization: `Bearer ${token}` }
        : {};

    const res = await fetch(requestUrl, { headers });
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!res.ok || contentType.includes('text/html')) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.message || `تعذر جلب الملف (${res.status})`);
    }
    const buf = await res.arrayBuffer();
    if (!buf || buf.byteLength === 0) {
      throw new Error('الملف فارغ');
    }
    return buf;
  }, [localArrayBuffer, fileUrl, sessionId]);

  useEffect(() => {
    setPdfCanvasReady(false);
    setPdfErrorMessage('');
    setPdfTextSample('');
    setWordHtml('');
    setSheetsData([]);
    setActiveSheetIdx(0);
  }, [fileUrl, docType, localArrayBuffer]);

  useEffect(() => {
    if (docType !== 'pdf') {
      setBrowserPdfUrl('');
      return;
    }
    if (localArrayBuffer && localArrayBuffer.byteLength > 0 && hasPdfHeader(localArrayBuffer)) {
      const blob = new Blob([localArrayBuffer], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      setBrowserPdfUrl(url);
      return () => URL.revokeObjectURL(url);
    }
    setBrowserPdfUrl('');
  }, [docType, localArrayBuffer]);

  useEffect(() => {
    if (docType !== 'excel' || sheetsData.length === 0) return;
    const nextIdx = Math.min(Math.max(0, (Number(displayedPage) || 1) - 1), sheetsData.length - 1);
    setActiveSheetIdx(nextIdx);
  }, [docType, sheetsData.length, displayedPage]);

  useEffect(() => {
    const el = stageVideoRef.current;
    if (docType !== 'video' || !isVideoPresenter || !el) return;
    if (!hostPlaying) {
      el.pause();
      return;
    }
    el.play().catch((err) => {
      if (err?.name !== 'NotAllowedError') return;
      // The browser blocked sound: start silently, sound returns on the first click
      el.muted = true;
      autoMutedRef.current = el;
      el.play().catch(() => {});
    });
  }, [docType, isVideoPresenter, hostPlaying, hostVideoUrl]);

  // Sound returns by itself on the first click anywhere after a silent autoplay
  useEffect(() => {
    const restoreSound = () => {
      if (autoMutedRef.current) autoMutedRef.current.muted = false;
      autoMutedRef.current = null;
      if (studentAutoMutedRef.current) {
        studentAutoMutedRef.current = false;
        setStudentMuted(false);
      }
    };
    window.addEventListener('click', restoreSound);
    window.addEventListener('keydown', restoreSound);
    return () => {
      window.removeEventListener('click', restoreSound);
      window.removeEventListener('keydown', restoreSound);
    };
  }, []);

  // Send the trainer's video live to the room as soon as it plays
  useEffect(() => {
    const el = stageVideoRef.current;
    if (docType !== 'video' || !isVideoPresenter || !hostVideoUrl.startsWith('blob:')) return undefined;
    if (!el?.captureStream) return undefined;
    let stream = null;
    const publish = () => {
      const pick = (tracks) => tracks.find((track) => track.readyState === 'live') || null;
      onStageTracks?.({
        id: hostVideoUrl,
        audio: pick(stream.getAudioTracks()),
        video: pick(stream.getVideoTracks()),
      });
    };
    const onPlaying = () => {
      try {
        if (!stream) {
          stream = el.captureStream();
          stream.addEventListener('addtrack', publish);
        }
        publish();
      } catch (err) {
        console.warn('[stage]', err?.message);
      }
    };
    el.addEventListener('playing', onPlaying);
    if (!el.paused && el.readyState >= 3) onPlaying();
    return () => {
      el.removeEventListener('playing', onPlaying);
      stream?.removeEventListener('addtrack', publish);
      stream?.getTracks().forEach((track) => track.stop());
      onStageTracks?.(null, hostVideoUrl);
    };
  }, [docType, isVideoPresenter, hostVideoUrl, onStageTracks]);

  // Keep every student, including late ones, at the same moment of the video
  const emitVideoStateRef = useRef(onEmitVideoState);
  useEffect(() => {
    emitVideoStateRef.current = onEmitVideoState;
  });
  useEffect(() => {
    if (docType !== 'video' || !isVideoPresenter) return undefined;
    const timer = setInterval(() => {
      const el = stageVideoRef.current;
      if (!el || el.seeking) return;
      emitVideoStateRef.current?.({ isPlaying: !el.paused, currentTime: el.currentTime || 0 });
    }, 2000);
    return () => clearInterval(timer);
  }, [docType, isVideoPresenter]);

  useEffect(() => {
    if (!canRenderDirectly || docType !== 'pdf') return;
    let cancelled = false;
    let renderTask = null;

    const renderPdfPage = async () => {
      setPdfLoading(true);
      setPdfCanvasReady(false);
      setPdfErrorMessage('');
      try {
        const pdfjsLib = await loadPdfjs();
        let pdfDoc = null;
        if (localArrayBuffer && localArrayBuffer.byteLength > 0) {
          pdfDoc = await pdfjsLib.getDocument({
            data: localArrayBuffer.slice(0),
            isEvalSupported: false,
            useSystemFonts: true,
          }).promise;
        } else {
          const buf = await fetchDirectBuffer();
          pdfDoc = await pdfjsLib.getDocument({
            data: buf,
            isEvalSupported: false,
            useSystemFonts: true,
          }).promise;
        }
        if (cancelled) return;

        const numPages = pdfDoc.numPages || 1;
        onTotalPagesDetected?.(numPages);
        const safePage = Math.min(Math.max(1, Number(displayedPage) || 1), numPages);
        const pageObj = await pdfDoc.getPage(safePage);
        if (cancelled || !pdfCanvasRef.current) return;

        try {
          const textContent = await pageObj.getTextContent();
          const extracted = (textContent?.items || [])
            .map((item) => item?.str || '')
            .join(' ')
            .trim();
          if (!cancelled && extracted) {
            setPdfTextSample(extracted.slice(0, 600));
          }
        } catch {
          // Ignore text extraction fallback issues
        }

        if (cancelled || !pdfCanvasRef.current) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const canvas = pdfCanvasRef.current;
        // Render at the stage width so the page stays sharp (capped to save memory)
        const stageWidth = canvas.parentElement?.clientWidth || 1200;
        const baseWidth = pageObj.getViewport({ scale: 1 }).width;
        const targetWidth = Math.min(3000, Math.max(baseWidth * 1.5, stageWidth) * dpr);
        const viewport = pageObj.getViewport({ scale: targetWidth / baseWidth });
        const context = canvas.getContext('2d');
        canvas.height = viewport.height;
        canvas.width = viewport.width;

        renderTask = pageObj.render({ canvasContext: context, viewport });
        await renderTask.promise;
        if (cancelled) return;

        setPdfCanvasReady(true);
        if (canControlStage) {
          try {
            const frameDataUrl = buildCompressedStageFrame(canvas);
            if (frameDataUrl) {
              onPublishStageFrame?.({
                dataUrl: frameDataUrl,
                page: safePage,
                totalPages: numPages,
                fileName: activeDocument?.file_name || '',
              });
            }
          } catch {
            // Ignore canvas export error
          }
        }
      } catch (err) {
        if (!cancelled) {
          setPdfCanvasReady(false);
          setPdfErrorMessage(err?.message || 'تعذر قراءة ملف PDF مباشرة.');
        }
      } finally {
        if (!cancelled) {
          setPdfLoading(false);
        }
      }
    };

    renderPdfPage();
    return () => {
      cancelled = true;
      try {
        renderTask?.cancel?.();
      } catch {
        // Ignore cancel error
      }
    };
  }, [
    canRenderDirectly,
    canControlStage,
    docType,
    fileUrl,
    localArrayBuffer,
    displayedPage,
    activeDocument?.file_name,
    fetchDirectBuffer,
    onTotalPagesDetected,
    onPublishStageFrame,
  ]);

  useEffect(() => {
    if (!canRenderDirectly || docType !== 'word') return;
    let cancelled = false;

    const loadWordDoc = async () => {
      setWordLoading(true);
      try {
        const arrayBuffer = await fetchDirectBuffer();
        const result = await mammoth.convertToHtml({ arrayBuffer });
        if (!cancelled) {
          setWordHtml(result.value || '<p>لا يوجد نص ظاهر في المستند.</p>');
        }
      } catch {
        if (!cancelled) {
          setWordHtml('');
        }
      } finally {
        if (!cancelled) {
          setWordLoading(false);
        }
      }
    };

    loadWordDoc();
    return () => {
      cancelled = true;
    };
  }, [canRenderDirectly, docType, fileUrl, localArrayBuffer, fetchDirectBuffer]);

  useEffect(() => {
    if (!canRenderDirectly || docType !== 'excel') return;
    let cancelled = false;

    const loadExcelSheet = async () => {
      setExcelLoading(true);
      try {
        const arrayBuffer = await fetchDirectBuffer();
        const workbook = XLSX.read(arrayBuffer, { type: 'array' });
        const parsedSheets = (workbook.SheetNames || []).map((sheetName) => {
          const ws = workbook.Sheets[sheetName];
          const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
          return { name: sheetName, rows };
        });
        if (!cancelled) {
          setSheetsData(parsedSheets);
          setActiveSheetIdx(0);
          onTotalPagesDetected?.(Math.max(1, parsedSheets.length));
        }
      } catch {
        if (!cancelled) {
          setSheetsData([]);
        }
      } finally {
        if (!cancelled) {
          setExcelLoading(false);
        }
      }
    };

    loadExcelSheet();
    return () => {
      cancelled = true;
    };
  }, [canRenderDirectly, docType, fileUrl, localArrayBuffer, fetchDirectBuffer, onTotalPagesDetected]);

  useEffect(() => {
    if (!canControlStage || !activeDocument?.is_presenting) return;
    if (docType === 'pdf' || docType === 'video') return;
    if ((docType === 'word' && wordLoading) || (docType === 'excel' && excelLoading)) return;

    const timer = setTimeout(() => {
      try {
        if (docType === 'image' && fileUrl) {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            try {
              const canvas = document.createElement('canvas');
              const maxW = 960;
              const scale = img.width > maxW ? maxW / img.width : 1;
              canvas.width = Math.max(1, Math.round(img.width * scale));
              canvas.height = Math.max(1, Math.round(img.height * scale));
              const ctx = canvas.getContext('2d');
              if (ctx) {
                ctx.fillStyle = '#060a14';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                onPublishStageFrame?.({
                  dataUrl: canvas.toDataURL('image/jpeg', 0.65),
                  page: displayedPage,
                  totalPages: activeDocument.total_pages || 1,
                  fileName: activeDocument.file_name || '',
                });
              }
            } catch {
              // Ignore CORS canvas taint
            }
          };
          img.src = fileUrl;
          return;
        }

        const sourceEl = docType === 'word' ? wordContainerRef.current : excelContainerRef.current;
        const textSource =
          docType === 'word'
            ? sourceEl?.innerText || wordHtml.replace(/<[^>]+>/g, ' ')
            : (sheetsData[activeSheetIdx]?.rows || []).flat().join(' ');
        const cleanText = String(textSource || '').trim().slice(0, 1400);
        if (!cleanText) return;

        const canvas = document.createElement('canvas');
        canvas.width = 960;
        canvas.height = 600;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 18px sans-serif';
        ctx.fillText(activeDocument.file_name || 'Document', 32, 42);
        ctx.font = '14px sans-serif';
        const words = cleanText.split(/\s+/);
        let line = '';
        let y = 78;
        for (const w of words) {
          const testLine = line ? `${line} ${w}` : w;
          if (ctx.measureText(testLine).width > canvas.width - 64) {
            ctx.fillText(line, 32, y);
            line = w;
            y += 22;
            if (y > canvas.height - 32) break;
          } else {
            line = testLine;
          }
        }
        if (line && y <= canvas.height - 32) {
          ctx.fillText(line, 32, y);
        }

        onPublishStageFrame?.({
          dataUrl: canvas.toDataURL('image/jpeg', 0.65),
          page: displayedPage,
          totalPages: activeDocument.total_pages || 1,
          fileName: activeDocument.file_name || '',
        });
      } catch {
        // Ignore frame generation errors
      }
    }, 150);

    return () => clearTimeout(timer);
  }, [
    canControlStage,
    activeDocument,
    docType,
    fileUrl,
    wordLoading,
    excelLoading,
    wordHtml,
    sheetsData,
    activeSheetIdx,
    displayedPage,
    onPublishStageFrame,
  ]);

  if (docType === 'powerpoint' && canRenderDirectly) {
    return (
      <PowerPointStage
        loadBuffer={fetchDirectBuffer}
        sourceKey={localArrayBuffer || fileUrl}
        fileUrl={fileUrl}
        page={displayedPage}
        zoomScale={zoomScale}
        onTotalPages={onTotalPagesDetected}
      />
    );
  }

  if (docType === 'video' && !isVideoPresenter) {
    return (
      <div className={fitBoxClass}>
        <StudentStageVideo
          fileUrl={hasDirectFileUrl ? fileUrl : ''}
          liveStage={liveStage}
          sync={videoSyncState}
          muted={studentMuted}
          onNeedMute={() => {
              studentAutoMutedRef.current = true;
              setStudentMuted(true);
            }}
          onFileReady={onStageFileReady}
          style={fitStyle}
          className={`${fitMediaClass} bg-black`}
        />
        <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-10 w-max flex items-center gap-2 bg-slate-900/90 border border-slate-700 rounded-full px-3.5 py-1 text-[11px] text-slate-200">
          <span className={`w-2 h-2 rounded-full ${hostPlaying ? 'bg-emerald-400' : 'bg-amber-400'}`} />
          <span>{hostPlaying ? 'الفيديو قيد التشغيل' : 'الفيديو متوقف مؤقتاً بواسطة المضيف'}</span>
          <button
            type="button"
            onClick={() => {
                studentAutoMutedRef.current = false;
                setStudentMuted((prev) => !prev);
              }}
            className="mr-1 px-2 py-0.5 rounded-full bg-slate-800 hover:bg-slate-700 text-white inline-flex items-center gap-1 cursor-pointer"
          >
            {studentMuted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-400" />}
            <span>{studentMuted ? 'تشغيل الصوت' : 'كتم الصوت'}</span>
          </button>
        </div>
      </div>
    );
  }

  if (!canControlStage) {
    if (docType === 'image' && hasDirectFileUrl) {
      return (
        <div className={fitBoxClass}>
          <img
            src={fileUrl}
            alt={activeDocument?.file_name || 'صورة'}
            style={fitStyle}
            className={fitMediaClass}
          />
        </div>
      );
    }

    if (docType === 'pdf' && hasDirectFileUrl) {
      const pdfDir = resolveContentDirection(pdfTextSample, activeDocument?.file_name);
      return (
        <div
          dir={pdfDir}
          className={`w-full h-full bg-[#060a14] overflow-auto ${
            pdfDir === 'ltr' ? 'text-left' : 'text-right'
          }`}
        >
          {pdfLoading && !remoteStageFrame?.dataUrl && (
            <div className="flex items-center gap-2 text-xs font-bold text-white bg-slate-900 px-3.5 py-2 rounded-xl border border-slate-700">
              <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
              <span>جاري عرض صفحة {displayedPage}...</span>
            </div>
          )}
          <canvas
            ref={pdfCanvasRef}
            style={mediaStyle}
            className={`${
              pdfCanvasReady ? 'block' : 'hidden'
            } mx-auto h-auto bg-white`}
          />
          {!pdfCanvasReady && remoteStageFrame?.dataUrl && (
            <img
              src={remoteStageFrame.dataUrl}
              alt={activeDocument?.file_name || 'عرض المضيف'}
              style={mediaStyle}
              className="block mx-auto h-auto bg-white"
            />
          )}
          {!pdfCanvasReady && !pdfLoading && !remoteStageFrame?.dataUrl && (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-xs text-slate-300">
              <FileText className="w-8 h-8 text-blue-400" />
              <p className="font-bold text-white">{activeDocument?.file_name || 'ملف PDF'}</p>
              <p className="text-slate-400">
                {pdfErrorMessage || 'بانتظار بث صورة الصفحة من المضيف أو فتح الملف.'}
              </p>
              <a
                href={fileUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-1 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold inline-flex items-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>فتح الملف في تبويب جديد</span>
              </a>
            </div>
          )}
        </div>
      );
    }

    if (docType === 'word' && hasDirectFileUrl && wordHtml) {
      const wordDir = resolveContentDirection(wordHtml, activeDocument?.file_name);
      return (
        <div className="w-full h-full bg-[#060a14] overflow-auto">
          <div
            ref={wordContainerRef}
            dir={wordDir}
            style={textStyle}
            className={`w-full min-h-full bg-white text-slate-900 p-5 sm:p-7 prose prose-sm max-w-none break-words ${
              wordDir === 'ltr' ? 'text-left' : 'text-right'
            }`}
            dangerouslySetInnerHTML={{ __html: wordHtml }}
          />
        </div>
      );
    }

    if (docType === 'excel' && hasDirectFileUrl && sheetsData.length > 0) {
      const currentSheet = sheetsData[Math.min(activeSheetIdx, Math.max(0, sheetsData.length - 1))];
      const sheetSample = (currentSheet?.rows || []).slice(0, 10).flat().join(' ');
      const sheetDir = resolveContentDirection(sheetSample, `${currentSheet?.name || ''} ${activeDocument?.file_name}`);
      return (
        <div
          ref={excelContainerRef}
          dir={sheetDir}
          className={`w-full h-full bg-[#060a14] flex flex-col gap-2 overflow-auto ${
            sheetDir === 'ltr' ? 'text-left' : 'text-right'
          }`}
        >
          {sheetsData.length > 1 && (
            <div className="flex items-center gap-1.5 flex-wrap shrink-0">
              {sheetsData.map((sh, idx) => (
                <span
                  key={`${sh.name}-${idx}`}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                    idx === activeSheetIdx
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {sh.name}
                </span>
              ))}
            </div>
          )}
          <div
            style={textStyle}
            className="min-w-full w-max shrink-0 bg-white text-slate-900 border border-slate-300"
          >
            <table className="w-full border-collapse text-xs">
              <tbody>
                {(currentSheet?.rows || []).map((row, rIdx) => (
                  <tr key={rIdx} className={rIdx === 0 ? 'bg-slate-100 font-bold' : 'border-t border-slate-200'}>
                    {(Array.isArray(row) ? row : []).map((cell, cIdx) => (
                      <td key={cIdx} className="border border-slate-200 px-2.5 py-1.5 whitespace-nowrap">
                        {String(cell ?? '')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    if (remoteStageFrame?.dataUrl) {
      return (
        <div className={docType === 'image' ? fitBoxClass : 'w-full h-full bg-[#060a14] overflow-auto'}>
          <img
            src={remoteStageFrame.dataUrl}
            alt={activeDocument?.file_name || 'عرض المضيف'}
            style={docType === 'image' ? fitStyle : mediaStyle}
            className={docType === 'image' ? fitMediaClass : 'block mx-auto h-auto bg-white'}
          />
        </div>
      );
    }

    return (
      <div className="w-full h-full bg-[#060a14] flex flex-col items-center justify-center gap-2 text-slate-300 text-xs p-4">
        <Loader2 className="w-7 h-7 animate-spin text-blue-400" />
        <p className="font-bold text-white">{activeDocument?.file_name || 'ملف مشترك'}</p>
        <p className="text-slate-400">جاري تحميل عرض الملف من المضيف...</p>
      </div>
    );
  }

  if (!fileUrl && !hasLocalBuffer) {
    return (
      <div className="w-full h-full bg-[#060a14] flex flex-col items-center justify-center gap-2 text-slate-300 text-xs p-4">
        <FileText className="w-8 h-8 text-blue-400" />
        <p className="font-bold text-white">{activeDocument?.file_name || 'ملف مشترك'}</p>
        <p className="text-slate-400">جاري تجهيز الملف...</p>
      </div>
    );
  }

  if (docType === 'image') {
    return (
      <div className={fitBoxClass}>
        <img
          src={fileUrl}
          alt={activeDocument.file_name}
          style={fitStyle}
          className={fitMediaClass}
        />
      </div>
    );
  }

  if (docType === 'video') {
    return (
      <div className={fitBoxClass}>
        <video
          ref={stageVideoRef}
          key={hostVideoUrl}
          src={hostVideoUrl}
          controls
          playsInline
          onPlay={() => {
            onHostPlayingChange?.(true);
            if (stageVideoRef.current) {
              onEmitVideoState?.({
                isPlaying: true,
                currentTime: stageVideoRef.current.currentTime || 0,
              });
            }
          }}
          onPause={() => {
            onHostPlayingChange?.(false);
            if (stageVideoRef.current) {
              onEmitVideoState?.({
                isPlaying: false,
                currentTime: stageVideoRef.current.currentTime || 0,
              });
            }
          }}
          onSeeked={() => {
            if (stageVideoRef.current) {
              onEmitVideoState?.({
                isPlaying: !stageVideoRef.current.paused,
                currentTime: stageVideoRef.current.currentTime || 0,
              });
            }
          }}
          style={fitStyle}
          className={`${fitMediaClass} bg-black`}
        />
      </div>
    );
  }

  if (docType === 'pdf') {
    const canEmbedBlob = Boolean(browserPdfUrl && browserPdfUrl.startsWith('blob:'));
    const pdfDir = resolveContentDirection(pdfTextSample, activeDocument.file_name);
    return (
      <div
        dir={pdfDir}
        className={`relative w-full h-full bg-[#060a14] overflow-auto ${
          pdfDir === 'ltr' ? 'text-left' : 'text-right'
        }`}
      >
        {pdfLoading && (
          <div className="flex items-center gap-2 text-xs font-bold text-white bg-slate-900 px-3.5 py-2 rounded-xl border border-slate-700">
            <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
            <span>جاري عرض صفحة PDF...</span>
          </div>
        )}
        <canvas
          ref={pdfCanvasRef}
          style={mediaStyle}
          className={`${
            pdfCanvasReady ? 'block' : 'hidden'
          } mx-auto h-auto bg-white`}
        />
        {!pdfCanvasReady && !pdfLoading && canEmbedBlob && (
          <div
            dir={pdfDir}
            className="w-full h-full rounded-xl overflow-auto bg-slate-900 border border-slate-700 shadow-lg"
          >
            <iframe
              src={`${browserPdfUrl}#page=${Number(displayedPage) || 1}`}
              title={activeDocument.file_name}
              className="w-full h-full min-h-[460px] border-0 bg-white"
            />
          </div>
        )}
        {!pdfCanvasReady && !pdfLoading && !canEmbedBlob && fileUrl && (
          <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-xs text-slate-300">
            <FileText className="w-8 h-8 text-blue-400" />
            <p className="font-bold text-white">{activeDocument.file_name}</p>
            <p className="text-slate-400">
              {pdfErrorMessage || 'تعذر عرض الملف مباشرة داخل الصفحة.'}
            </p>
            <a
              href={fileUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-1 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>فتح الملف في تبويب جديد</span>
            </a>
          </div>
        )}
      </div>
    );
  }

  if (docType === 'word') {
    if (wordLoading) {
      return (
        <div className="w-full h-full bg-[#060a14] flex items-center justify-center gap-2 text-xs font-bold text-slate-200">
          <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
          <span>جاري عرض مستند Word...</span>
        </div>
      );
    }
    const wordDir = resolveContentDirection(wordHtml, activeDocument.file_name);
    return (
      <div className="w-full h-full bg-[#060a14] overflow-auto">
        <div
          ref={wordContainerRef}
          dir={wordDir}
          style={textStyle}
          className={`w-full min-h-full bg-white text-slate-900 p-5 sm:p-7 prose prose-sm max-w-none break-words ${
            wordDir === 'ltr' ? 'text-left' : 'text-right'
          }`}
          dangerouslySetInnerHTML={{ __html: wordHtml }}
        />
      </div>
    );
  }

  if (docType === 'excel') {
    if (excelLoading) {
      return (
        <div className="w-full h-full bg-[#060a14] flex items-center justify-center gap-2 text-xs font-bold text-slate-200">
          <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
          <span>جاري عرض جدول البيانات...</span>
        </div>
      );
    }
    const currentSheet = sheetsData[Math.min(activeSheetIdx, Math.max(0, sheetsData.length - 1))];
    const sheetSample = (currentSheet?.rows || [])
      .slice(0, 10)
      .flat()
      .join(' ');
    const sheetDir = resolveContentDirection(sheetSample, `${currentSheet?.name || ''} ${activeDocument.file_name}`);
    return (
      <div
        ref={excelContainerRef}
        dir={sheetDir}
        className={`w-full h-full bg-[#060a14] flex flex-col gap-2 overflow-auto ${
          sheetDir === 'ltr' ? 'text-left' : 'text-right'
        }`}
      >
        {sheetsData.length > 1 && (
          <div className="flex items-center gap-1.5 flex-wrap shrink-0">
            {sheetsData.map((sh, idx) => (
              <span
                key={`${sh.name}-${idx}`}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                  idx === activeSheetIdx
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-800 text-slate-300'
                }`}
              >
                {sh.name}
              </span>
            ))}
          </div>
        )}
        <div
          style={textStyle}
          className="min-w-full w-max shrink-0 bg-white text-slate-900 border border-slate-300"
        >
          <table className="w-full border-collapse text-xs">
            <tbody>
              {(currentSheet?.rows || []).map((row, rIdx) => (
                <tr key={rIdx} className={rIdx === 0 ? 'bg-slate-100 font-bold' : 'border-t border-slate-200'}>
                  {(Array.isArray(row) ? row : []).map((cell, cIdx) => (
                    <td key={cIdx} className="border border-slate-200 px-2.5 py-1.5 whitespace-nowrap">
                      {String(cell ?? '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full bg-[#060a14] flex flex-col items-center justify-center gap-2 text-slate-300 text-xs p-4">
      <FileText className="w-8 h-8 text-blue-400" />
      <p className="font-bold text-white">{activeDocument.file_name}</p>
      {fileUrl && !fileUrl.startsWith('blob:') && (
        <a
          href={fileUrl}
          target="_blank"
          rel="noreferrer"
          className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold inline-flex items-center gap-1.5"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          <span>فتح الملف</span>
        </a>
      )}
    </div>
  );
}

export default function Classroom() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const currentUser = readStoredUser();
  const selfUserKey = String(currentUser._id || currentUser.name || 'self');

  const [loading, setLoading] = useState(false);
  const [session, setSession] = useState(location.state?.session || null);
  const [roomCodeInput, setRoomCodeInput] = useState(location.state?.studentRoomKey || '');
  // Set when the server says the session's time is over: the room is closed for good
  const [roomClosedMessage, setRoomClosedMessage] = useState('');
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [userRole, setUserRole] = useState(currentUser.role);
  const [hasFullAccess, setHasFullAccess] = useState(false);

  const isHost = userRole !== 'student' && hasFullAccess;
  const canControlStage = isHost && (userRole === 'admin' || userRole === 'trainer');

  // Focus Mode (students): quiet notifications, lesson hidden when leaving the page, alerts to the trainer
  const [focusMode, setFocusMode] = useState(false);
  const [showFocusPrompt, setShowFocusPrompt] = useState(false);
  const [isAwayCovered, setIsAwayCovered] = useState(false);
  const [focusAlerts, setFocusAlerts] = useState({});
  useEffect(() => {
    focusModeActive = focusMode;
    return () => {
      // Leaving the classroom always brings notifications back
      focusModeActive = false;
    };
  }, [focusMode]);

  const [participantSearch, setParticipantSearch] = useState('');
  const [isParticipantsExpanded, setIsParticipantsExpanded] = useState(true);
  const [showParticipantsPanel, setShowParticipantsPanel] = useState(
    () => typeof window === 'undefined' || window.innerWidth >= 1024
  );
  const [showHostToolbar, setShowHostToolbar] = useState(false);
  const [showSessionInfoModal, setShowSessionInfoModal] = useState(false);
  const [isHandRaised, setIsHandRaised] = useState(false);
  const [raisedHandsMap, setRaisedHandsMap] = useState({});
  const [spotlightMode, setSpotlightMode] = useState(false);
  const [expandedCamKey, setExpandedCamKey] = useState('');
  const [showAllStudents, setShowAllStudents] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const stageContainerRef = useRef(null);
  // The whole stage (cameras + shared file/screen) can fill the screen like a YouTube video
  const [isContentFullscreen, setIsContentFullscreen] = useState(false);
  const [isSmallScreen, setIsSmallScreen] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches
  );
  useEffect(() => {
    const query = window.matchMedia('(max-width: 1023px)');
    const onChange = () => setIsSmallScreen(query.matches);
    query.addEventListener?.('change', onChange);
    return () => query.removeEventListener?.('change', onChange);
  }, []);

  const [isPortrait, setIsPortrait] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(orientation: portrait)').matches
  );
  useEffect(() => {
    const query = window.matchMedia('(orientation: portrait)');
    const onChange = () => setIsPortrait(query.matches);
    query.addEventListener?.('change', onChange);
    return () => query.removeEventListener?.('change', onChange);
  }, []);
  // Turns the stage sideways with CSS when the phone cannot rotate by itself (iPhone, rotation lock)
  const [rotateSideways, setRotateSideways] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const controlsTimerRef = useRef(null);

  // Full screen ended from outside (Back button, Esc, the browser's own bar)
  useEffect(() => {
    const onChange = () => {
      if (!(document.fullscreenElement || document.webkitFullscreenElement)) {
        setIsContentFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('webkitfullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('webkitfullscreenchange', onChange);
    };
  }, []);

  // While in full screen the page behind must not scroll; everything is restored on exit
  useEffect(() => {
    if (!isContentFullscreen) return undefined;
    const html = document.documentElement;
    const body = document.body;
    const previous = [html.style.overflow, body.style.overflow];
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    return () => {
      html.style.overflow = previous[0];
      body.style.overflow = previous[1];
      setRotateSideways(false);
      try {
        window.screen?.orientation?.unlock?.();
      } catch {
        // Not supported on this device
      }
    };
  }, [isContentFullscreen]);

  // Controls disappear after 3 seconds and come back on a tap, like YouTube
  const revealControls = useCallback(() => {
    setControlsVisible(true);
    clearTimeout(controlsTimerRef.current);
    controlsTimerRef.current = setTimeout(() => setControlsVisible(false), 3000);
  }, []);
  useEffect(() => {
    if (isContentFullscreen) {
      revealControls();
    } else {
      clearTimeout(controlsTimerRef.current);
      setControlsVisible(true);
    }
    return () => clearTimeout(controlsTimerRef.current);
  }, [isContentFullscreen, revealControls]);
  const [activeDocument, setActiveDocument] = useState(null);
  const activeDocumentRef = useRef(null);
  const [remoteStageFrame, setRemoteStageFrame] = useState(null);
  const latestStageFrameRef = useRef(null);
  const lastLocalDocOpenRef = useRef(0);
  const [hostPlaying, setHostPlaying] = useState(true);
  const [videoSyncState, setVideoSyncState] = useState({ isPlaying: true, currentTime: 0, at: 0 });
  // Only the person who opened the video controls it
  const isVideoPresenter =
    canControlStage &&
    Boolean(activeDocument?.local_url || activeDocument?.presenter_name === currentUser.name);
  const isVideoPresenterRef = useRef(false);
  useEffect(() => {
    isVideoPresenterRef.current = isVideoPresenter;
  }, [isVideoPresenter]);

  useEffect(() => {
    activeDocumentRef.current = activeDocument;
  }, [activeDocument]);

  const [isVideoOn, setIsVideoOn] = useState(false);
  const [isAudioOn, setIsAudioOn] = useState(false);
  const [roomSocket, setRoomSocket] = useState(null);
  const micBusyRef = useRef(false);
  const localVideoRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const isVideoOnRef = useRef(false);
  const isAudioOnRef = useRef(false);
  const isScreenSharingRef = useRef(false);
  const canControlStageRef = useRef(false);

  useEffect(() => {
    isVideoOnRef.current = isVideoOn;
  }, [isVideoOn]);

  useEffect(() => {
    isAudioOnRef.current = isAudioOn;
  }, [isAudioOn]);

  useEffect(() => {
    canControlStageRef.current = canControlStage;
  }, [canControlStage]);

  const cameraBusyRef = useRef(false);

  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [remoteScreenShare, setRemoteScreenShare] = useState(null);
  const [remoteScreenStream, setRemoteScreenStream] = useState(null);
  const screenVideoRef = useRef(null);
  const remoteScreenVideoRef = useRef(null);
  const screenStreamRef = useRef(null);
  const screenShareIdRef = useRef('');
  const screenShareBusyRef = useRef(false);
  const stopScreenShareRef = useRef(null);
  const [screenMuted, setScreenMuted] = useState(false);
  const remoteStreamRef = useRef(null);
  const peerConnectionsRef = useRef({});
  const socketRef = useRef(null);
  const sessionRef = useRef(session);

  useEffect(() => {
    isScreenSharingRef.current = isScreenSharing;
  }, [isScreenSharing]);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const [attendanceSummary, setAttendanceSummary] = useState(null);
  const [loadingAttendance, setLoadingAttendance] = useState(false);
  const [participantsMedia, setParticipantsMedia] = useState({});

  const [chatMessages, setChatMessages] = useState([
    { id: 'welcome', sender: 'النظام', senderRole: 'system', text: 'مرحباً بك في القاعة المباشرة. يمكنك طرح أسئلتك هنا.', time: 'الآن' }
  ]);
  const [newMessage, setNewMessage] = useState('');
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [incomingToastMsg, setIncomingToastMsg] = useState(null);
  const isChatOpenRef = useRef(false);
  const toastTimerRef = useRef(null);

  const [taskTitle, setTaskTitle] = useState('');
  const [timerMinutes, setTimerMinutes] = useState(2);
  const [timeLeft, setTimeLeft] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);

  const [isChatEnabled, setIsChatEnabled] = useState(true);
  const [uploadingFile, setUploadingFile] = useState(false);

  const [isRecording, setIsRecording] = useState(false);
  const recordingRef = useRef(null);
  const recordingBusyRef = useRef(false);

  useEffect(() => {
    isChatOpenRef.current = isChatOpen;
    if (isChatOpen) {
      setUnreadCount(0);
      setIncomingToastMsg(null);
    }
  }, [isChatOpen]);

  const showIncomingMessagePreview = useCallback((msgItem) => {
    if (!msgItem || msgItem.senderRole === 'system') return;
    if (isChatOpenRef.current) return;
    setUnreadCount((prev) => prev + 1);
    // Focus Mode: the message waits in the chat (counter only), no pop-up
    if (focusModeActive) return;
    setIncomingToastMsg(msgItem);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setIncomingToastMsg(null);
    }, 6000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isAuthorized) return;
    setElapsedSeconds(0);
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isAuthorized, id]);

  const getToken = () => getAuthToken();

  const publishStageFrame = useCallback(
    (framePayload) => {
      if (!canControlStageRef.current || !framePayload?.dataUrl) return;
      latestStageFrameRef.current = framePayload;
      if (socketRef.current && id) {
        socketRef.current.emit('session:stage-frame', {
          sessionId: id,
          frame: framePayload,
        });
      }
    },
    [id]
  );

  const emitVideoStateToRoom = useCallback(
    (statePayload) => {
      if (!canControlStageRef.current || !socketRef.current || !id) return;
      socketRef.current.emit('session:video-state', {
        sessionId: id,
        ...statePayload,
      });
    },
    [id]
  );

  const applyDocumentState = useCallback((docState) => {
    if (!docState || !docState.is_presenting) {
      setActiveDocument(null);
      setRemoteStageFrame(null);
      latestStageFrameRef.current = null;
      return;
    }
    const resolvedUrl = resolveMediaUrl(docState.file_url || '');
    const docType = inferDocType(docState.file_name, resolvedUrl, docState.file_type);
    const normalized = {
      is_presenting: true,
      presenter_name: docState.presenter_name || 'المدرب',
      file_url: resolvedUrl,
      localArrayBuffer: docState.localArrayBuffer || null,
      local_url: docState.local_url || '',
      file_name: docState.file_name || 'ملف مشترك',
      file_type: docType,
      page: Math.max(1, Number(docState.page) || 1),
      total_pages: Math.max(1, Number(docState.total_pages) || 1),
      zoom: Math.min(200, Math.max(60, Number(docState.zoom) || 100)),
      follow_host: true,
    };
    setActiveDocument(normalized);
    setHostPlaying(true);
    setVideoSyncState({ isPlaying: true, currentTime: 0, at: 0 });
  }, []);

  const syncDocumentToBackendAndRoom = useCallback(
    async (nextDocPayload) => {
      if (!canControlStageRef.current || !id) return;
      const resolvedUrl = resolveMediaUrl(nextDocPayload.file_url || '');
      const resolvedType = inferDocType(
        nextDocPayload.file_name,
        resolvedUrl,
        nextDocPayload.file_type
      );
      const cleanPayload = {
        is_presenting: Boolean(nextDocPayload.is_presenting),
        presenter_name: nextDocPayload.presenter_name || currentUser.name || 'المدرب',
        file_url: resolvedUrl,
        file_name: nextDocPayload.file_name || '',
        file_type: resolvedType,
        page: Math.max(1, Number(nextDocPayload.page) || 1),
        total_pages: Math.max(1, Number(nextDocPayload.total_pages) || 1),
        zoom: Math.min(200, Math.max(60, Number(nextDocPayload.zoom) || 100)),
        follow_host: true,
      };
      if (socketRef.current) {
        socketRef.current.emit('session:document-state', {
          sessionId: id,
          active_document: cleanPayload,
        });
      }
      if (cleanPayload.file_url && !cleanPayload.file_url.startsWith('blob:')) {
        try {
          const res = await fetch(`${API_URL}/live-sessions/${id}/document`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${getToken()}`,
            },
            body: JSON.stringify(cleanPayload),
          });
          const data = await res.json();
          if (res.ok && data.data) {
            setSession((prev) => ({
              ...(prev || {}),
              ...data.data,
              active_document:
                cleanPayload.is_presenting && !data.data?.active_document?.is_presenting
                  ? (prev?.active_document || cleanPayload)
                  : (data.data?.active_document || cleanPayload),
            }));
          }
        } catch (err) {
          console.warn('تعذر مزامنة حالة المستند مع الخادم:', err);
        }
      }
    },
    [id, currentUser.name]
  );

  const handleTotalPagesDetected = useCallback(
    (detectedTotal) => {
      const safeTotal = Math.max(1, Number(detectedTotal) || 1);
      setActiveDocument((prev) => {
        if (!prev || !prev.is_presenting) return prev;
        const clampedPage = Math.min(Math.max(1, Number(prev.page) || 1), safeTotal);
        if (prev.total_pages === safeTotal && prev.page === clampedPage) return prev;
        const updated = {
          ...prev,
          total_pages: safeTotal,
          page: clampedPage,
        };
        if (canControlStageRef.current) {
          syncDocumentToBackendAndRoom(updated);
        }
        return updated;
      });
    },
    [syncDocumentToBackendAndRoom]
  );

  const presentFileOnStage = useCallback(
    async (fileItem) => {
      if (!canControlStageRef.current || !fileItem) return;
      // Opening a file ends the screen share
      if (isScreenSharingRef.current) await stopScreenShareRef.current?.();
      lastLocalDocOpenRef.current = Date.now();
      setRemoteStageFrame(null);
      latestStageFrameRef.current = null;
      const resolvedUrl = resolveMediaUrl(fileItem.url || '');
      const docType = inferDocType(fileItem.name, resolvedUrl, fileItem.fileType);
      const nextPayload = {
        is_presenting: true,
        presenter_name: currentUser.name || 'المدرب',
        file_url: resolvedUrl,
        localArrayBuffer: fileItem.arrayBuffer || null,
        local_url: resolvedUrl.startsWith('blob:') ? resolvedUrl : '',
        file_name: fileItem.name || 'ملف مشترك',
        file_type: docType,
        page: 1,
        total_pages: 1,
        zoom: 100,
        follow_host: true,
      };
      applyDocumentState(nextPayload);
      await syncDocumentToBackendAndRoom(nextPayload);
      notify({
        title: 'تم عرض الملف للطلاب',
        description: nextPayload.file_name,
      });
    },
    [applyDocumentState, currentUser.name, syncDocumentToBackendAndRoom]
  );

  const changePresentedPage = useCallback(
    async (targetPage) => {
      const cur = activeDocumentRef.current;
      if (!cur?.is_presenting) return;
      const maxPages = Math.max(1, Number(cur.total_pages) || 1);
      const safePage = Math.min(maxPages, Math.max(1, Number(targetPage) || 1));
      if (safePage === Number(cur.page)) return;
      const updated = {
        ...cur,
        page: safePage,
        is_presenting: true,
      };
      setActiveDocument(updated);
      if (canControlStageRef.current) {
        await syncDocumentToBackendAndRoom(updated);
      }
    },
    [syncDocumentToBackendAndRoom]
  );

  const changePresentedZoom = useCallback(
    async (delta) => {
      const cur = activeDocumentRef.current;
      if (!cur?.is_presenting) return;
      const nextZoom = Math.min(200, Math.max(60, (Number(cur.zoom) || 100) + delta));
      const updated = {
        ...cur,
        zoom: nextZoom,
        is_presenting: true,
      };
      setActiveDocument(updated);
      if (canControlStageRef.current) {
        await syncDocumentToBackendAndRoom(updated);
      }
    },
    [syncDocumentToBackendAndRoom]
  );

  const closePresentedDocument = useCallback(async () => {
    if (!canControlStageRef.current) return;
    const stopPayload = {
      is_presenting: false,
      file_url: activeDocument?.file_url || '',
      file_name: activeDocument?.file_name || '',
      file_type: activeDocument?.file_type || 'none',
      page: 1,
    };
    setActiveDocument(null);
    setRemoteStageFrame(null);
    latestStageFrameRef.current = null;
    await syncDocumentToBackendAndRoom(stopPayload);
    notify({ title: 'تم إغلاق عرض الملف' });
  }, [activeDocument, syncDocumentToBackendAndRoom]);

  // A reopened camera always starts small again
  const shrinkCamera = useCallback((userKey) => {
    setExpandedCamKey((prev) => (prev === userKey ? '' : prev));
  }, []);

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
    setRemoteScreenStream(null);
    if (remoteScreenVideoRef.current) {
      remoteScreenVideoRef.current.srcObject = null;
    }
  }, []);

  const createHostOfferForViewer = useCallback(
    async (viewerSocketId) => {
      if (!canControlStageRef.current || !screenStreamRef.current || !socketRef.current || !viewerSocketId) return;
      if (peerConnectionsRef.current[viewerSocketId]) {
        peerConnectionsRef.current[viewerSocketId].close();
      }
      const pc = new RTCPeerConnection(RTC_CONFIG);
      peerConnectionsRef.current[viewerSocketId] = pc;
      screenStreamRef.current.getTracks().forEach((track) => {
        pc.addTrack(track, screenStreamRef.current);
      });
      await tuneSenderBitrate(pc, 6000000);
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
    [id]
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
      if (joinedSession.active_document?.is_presenting) {
        applyDocumentState(joinedSession.active_document);
      } else if (Date.now() - lastLocalDocOpenRef.current >= 1500) {
        setActiveDocument(null);
      }
      if (joinedSession.screen_share?.is_sharing) {
        setRemoteScreenShare(joinedSession.screen_share);
      } else {
        setRemoteScreenShare(null);
      }
      if (Array.isArray(joinedSession.messages) && joinedSession.messages.length > 0) {
        setChatMessages(
          joinedSession.messages.map((m, idx) => {
            const resolvedUrl = resolveMediaUrl(m.file_url || '');
            return {
              id: String(m._id || `${m.sender_id}-${idx}`),
              sender: m.sender_name || 'مشارك',
              senderRole: m.sender_role || 'student',
              text: m.text || (m.file_name ? `ملف مرفق: ${m.file_name}` : ''),
              fileUrl: resolvedUrl,
              fileName: m.file_name || '',
              fileType: inferDocType(m.file_name, resolvedUrl, m.file_type),
              time: formatClockTime(m.sent_at),
            };
          })
        );
      }
    },
    [applyDocumentState, applyTimerState]
  );

  const emitMediaState = useCallback(
    (cameraOpen, micOpen) => {
      setParticipantsMedia((prev) => ({
        ...prev,
        [selfUserKey]: {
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
          user_key: selfUserKey,
          user_id: currentUser._id,
          user_name: currentUser.name,
          role: userRole,
          is_camera_on: Boolean(cameraOpen),
          is_mic_on: Boolean(micOpen),
        });
      }
    },
    [currentUser._id, currentUser.name, id, selfUserKey, userRole]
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
    setRaisedHandsMap({});
    setRemoteScreenShare(null);
    setActiveDocument(null);
    setRemoteStageFrame(null);
    latestStageFrameRef.current = null;
    setUnreadCount(0);
    setIncomingToastMsg(null);
    cleanupPeerConnections();
  }, [id, cleanupPeerConnections]);

  useEffect(() => {
    if (!isAuthorized || !id) return;
    const socket = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      auth: { token: getToken() },
    });
    socketRef.current = socket;
    setRoomSocket(socket);

    socket.on('connect', () => {
      socket.emit('session:join-room', {
        sessionId: id,
        user_key: selfUserKey,
        user_id: currentUser._id,
        user_name: currentUser.name,
        role: userRole,
      });
      socket.emit('session:participant-media', {
        sessionId: id,
        user_key: selfUserKey,
        user_id: currentUser._id,
        user_name: currentUser.name,
        role: userRole,
        is_camera_on: isVideoOnRef.current,
        is_mic_on: isAudioOnRef.current,
      });
      socket.emit('session:request-document-state', {
        sessionId: id,
        viewer_key: selfUserKey,
        role: userRole,
      });
      if (canControlStageRef.current) {
        const curDoc = activeDocumentRef.current;
        if (curDoc?.is_presenting) {
          socket.emit('session:document-state', {
            sessionId: id,
            active_document: {
              is_presenting: true,
              presenter_name: curDoc.presenter_name || currentUser.name || 'المدرب',
              file_url: resolveMediaUrl(curDoc.file_url || ''),
              file_name: curDoc.file_name || '',
              file_type: curDoc.file_type || 'other',
              page: curDoc.page || 1,
              total_pages: curDoc.total_pages || 1,
              zoom: curDoc.zoom || 100,
              follow_host: true,
            },
          });
        }
        if (latestStageFrameRef.current?.dataUrl) {
          socket.emit('session:stage-frame', {
            sessionId: id,
            frame: latestStageFrameRef.current,
          });
        }
      } else {
        socket.emit('session:request-stage-frame', { sessionId: id });
      }
    });

    socket.on('session:request-document-state', ({ requesterSocketId } = {}) => {
      if (!canControlStageRef.current) return;
      const curDoc = activeDocumentRef.current;
      if (curDoc?.is_presenting) {
        socket.emit('session:document-state', {
          sessionId: id,
          targetSocketId: requesterSocketId,
          active_document: {
            is_presenting: true,
            presenter_name: curDoc.presenter_name || currentUser.name || 'المدرب',
            file_url: resolveMediaUrl(curDoc.file_url || ''),
            file_name: curDoc.file_name || '',
            file_type: curDoc.file_type || 'other',
            page: curDoc.page || 1,
            total_pages: curDoc.total_pages || 1,
            zoom: curDoc.zoom || 100,
            follow_host: true,
          },
        });
      }
      if (latestStageFrameRef.current?.dataUrl) {
        socket.emit('session:stage-frame', {
          sessionId: id,
          targetSocketId: requesterSocketId,
          frame: latestStageFrameRef.current,
        });
      }
    });

    socket.on('session:request-stage-frame', ({ requesterSocketId } = {}) => {
      if (canControlStageRef.current && latestStageFrameRef.current?.dataUrl) {
        socket.emit('session:stage-frame', {
          sessionId: id,
          targetSocketId: requesterSocketId,
          frame: latestStageFrameRef.current,
        });
      }
    });

    socket.on('session:stage-frame', (payload) => {
      const frame = payload?.frame || payload;
      if (frame?.dataUrl) {
        setRemoteStageFrame(frame);
        setActiveDocument((prev) => {
          if (prev?.is_presenting) {
            return {
              ...prev,
              file_name: frame.fileName || prev.file_name || 'ملف مشترك',
              page: Math.max(1, Number(frame.page) || prev.page || 1),
              total_pages: Math.max(1, Number(frame.totalPages) || prev.total_pages || 1),
            };
          }
          return {
            is_presenting: true,
            presenter_name: 'المدرب',
            file_url: '',
            localArrayBuffer: null,
            file_name: frame.fileName || 'ملف مشترك',
            file_type: inferDocType(frame.fileName, '', ''),
            page: Math.max(1, Number(frame.page) || 1),
            total_pages: Math.max(1, Number(frame.totalPages) || 1),
            zoom: 100,
            follow_host: true,
          };
        });
      }
    });

    socket.on('session:message', (payload) => {
      const msg = payload?.message || payload;
      if (!msg) return;
      const msgId = String(msg._id || `${msg.sender_id}-${msg.sent_at}-${msg.text}`);
      const resolvedUrl = resolveMediaUrl(msg.file_url || '');
      const resolvedFileType = inferDocType(msg.file_name, resolvedUrl, msg.file_type);
      const formatted = {
        id: msgId,
        sender: msg.sender_name || 'مشارك',
        senderRole: msg.sender_role || 'student',
        text: msg.text || (msg.file_name ? `ملف مرفق: ${msg.file_name}` : ''),
        fileUrl: resolvedUrl,
        fileName: msg.file_name || '',
        fileType: resolvedFileType,
        time: formatClockTime(msg.sent_at),
      };
      setChatMessages((prev) => {
        if (prev.some((item) => String(item.id) === msgId)) return prev;
        if (!currentUser._id || String(msg.sender_id) !== String(currentUser._id)) {
          showIncomingMessagePreview(formatted);
        }
        return [...prev, formatted];
      });
    });

    socket.on('session:document-state', (payload) => {
      const docState = payload?.active_document || payload;
      if (!docState) return;
      if (!docState.is_presenting) {
        if (canControlStageRef.current && Date.now() - lastLocalDocOpenRef.current < 1500) {
          return;
        }
        setActiveDocument(null);
        setRemoteStageFrame(null);
        latestStageFrameRef.current = null;
        return;
      }
      // A newly opened video starts playing by default
      if (
        !isVideoPresenterRef.current &&
        docState.file_name !== activeDocumentRef.current?.file_name
      ) {
        setHostPlaying(true);
        setVideoSyncState({ isPlaying: true, currentTime: 0, at: Date.now() });
      }
      setActiveDocument((prev) => {
        const incomingUrl = resolveMediaUrl(docState.file_url || prev?.file_url || '');
        const keepLocalBuffer =
          prev?.localArrayBuffer &&
          (!docState.file_url || prev?.file_url === incomingUrl || prev?.file_name === docState.file_name);
        return {
          is_presenting: true,
          presenter_name: docState.presenter_name || prev?.presenter_name || 'المدرب',
          file_url: incomingUrl,
          localArrayBuffer: keepLocalBuffer ? prev.localArrayBuffer : null,
          local_url: prev?.local_url && prev.file_name === docState.file_name ? prev.local_url : '',
          file_name: docState.file_name || prev?.file_name || 'ملف مشترك',
          file_type: inferDocType(
            docState.file_name || prev?.file_name,
            incomingUrl,
            docState.file_type || prev?.file_type
          ),
          page: Math.max(1, Number(docState.page) || 1),
          total_pages: Math.max(1, Number(docState.total_pages) || prev?.total_pages || 1),
          zoom: Math.min(200, Math.max(60, Number(docState.zoom) || prev?.zoom || 100)),
          follow_host: true,
        };
      });
    });

    socket.on('session:video-state', (payload) => {
      if (!payload || isVideoPresenterRef.current) return;
      if (typeof payload.isPlaying === 'boolean') {
        setHostPlaying(payload.isPlaying);
      }
      setVideoSyncState({
        at: Date.now(),
        isPlaying: payload.isPlaying !== undefined ? Boolean(payload.isPlaying) : true,
        currentTime: typeof payload.currentTime === 'number' ? payload.currentTime : 0,
      });
    });

    socket.on('session:raise-hand', (payload) => {
      const key = String(payload?.user_key || payload?.user_id || '');
      if (!key) return;
      setRaisedHandsMap((prev) => ({
        ...prev,
        [key]: Boolean(payload.raised),
      }));
    });

    socket.on('session:screen-share', (payload) => {
      const shareState = payload?.screen_share || payload;
      if (!shareState) return;
      if (shareState.is_sharing) {
        setRemoteScreenShare(shareState);
      } else {
        setRemoteScreenShare(null);
      }
    });

    socket.on('session:request-screen-stream', ({ viewerSocketId } = {}) => {
      // Screen video now travels with the cameras, nothing to do here
      void viewerSocketId;
    });

    socket.on('session:webrtc-offer', async ({ fromSocketId, sdp } = {}) => {
      if (canControlStageRef.current || !fromSocketId || !sdp) return;
      if (peerConnectionsRef.current[fromSocketId]) {
        peerConnectionsRef.current[fromSocketId].close();
      }
      const pc = new RTCPeerConnection(RTC_CONFIG);
      peerConnectionsRef.current[fromSocketId] = pc;
      const inboundStream = new MediaStream();
      remoteStreamRef.current = inboundStream;
      setRemoteScreenStream(inboundStream);
      if (remoteScreenVideoRef.current) {
        remoteScreenVideoRef.current.srcObject = inboundStream;
      }
      pc.ontrack = (event) => {
        event.streams[0]?.getTracks().forEach((track) => {
          if (!inboundStream.getTracks().includes(track)) {
            inboundStream.addTrack(track);
          }
        });
        if (event.track && !inboundStream.getTracks().includes(event.track)) {
          inboundStream.addTrack(event.track);
        }
        setRemoteScreenStream(inboundStream);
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
      if (!canControlStageRef.current || !fromSocketId || !sdp) return;
      const pc = peerConnectionsRef.current[fromSocketId];
      if (pc) {
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      }
    });

    socket.on('session:webrtc-ice', async ({ fromSocketId, candidate } = {}) => {
      if (!canControlStageRef.current || !fromSocketId || !candidate) return;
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
      const key = String(payload?.user_key || payload?.user_id || '');
      if (key) {
        setParticipantsMedia((prev) => ({
          ...prev,
          [key]: {
            user_id: payload.user_id,
            user_name: payload.user_name || 'مشارك',
            role: payload.role || 'student',
            is_camera_on: prev[key]?.is_camera_on ?? false,
            is_mic_on: prev[key]?.is_mic_on ?? false,
          },
        }));
      }
    });

    socket.on('session:participant-left', (payload) => {
      if (payload?.attendance) {
        setAttendanceSummary(payload.attendance);
      }
      const key = String(payload?.user_key || payload?.user_id || '');
      if (key) {
        shrinkCamera(key);
        setParticipantsMedia((prev) => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
      }
    });

    socket.on('session:participant-media', (payload) => {
      const key = String(payload?.user_key || payload?.user_id || '');
      if (!key) return;
      const camOpen = Boolean(payload.is_camera_on);
      setParticipantsMedia((prev) => ({
        ...prev,
        [key]: {
          user_id: payload.user_id,
          user_name: payload.user_name || prev[key]?.user_name || 'مشارك',
          role: payload.role || prev[key]?.role || 'student',
          is_camera_on: camOpen,
          is_mic_on: payload.is_mic_on !== undefined ? Boolean(payload.is_mic_on) : true,
        },
      }));
      if (!camOpen) shrinkCamera(key);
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
      setRoomSocket(null);
    };
  }, [
    isAuthorized,
    id,
    selfUserKey,
    currentUser._id,
    currentUser.name,
    userRole,
    applyTimerState,
    cleanupPeerConnections,
    createHostOfferForViewer,
    showIncomingMessagePreview,
    shrinkCamera,
  ]);

  useEffect(() => {
    if (!canControlStage && remoteScreenShare?.is_sharing && remoteScreenVideoRef.current) {
      const activeStream = remoteScreenStream || remoteStreamRef.current;
      if (activeStream && remoteScreenVideoRef.current.srcObject !== activeStream) {
        remoteScreenVideoRef.current.srcObject = activeStream;
        remoteScreenVideoRef.current.play?.().catch(() => {});
      }
    }
  }, [canControlStage, remoteScreenShare, remoteScreenStream]);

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
      if (!res.ok) {
        const joinError = new Error(data.message || 'فشل الانضمام إلى القاعة');
        joinError.code = data.code || (res.status === 410 ? 'SESSION_ENDED' : '');
        throw joinError;
      }
      const joinedSession = data.session || data.data || session;
      setSession(joinedSession);
      const serverHostAccess =
        (resolvedRole === 'admin' || resolvedRole === 'trainer') &&
        Boolean(data.is_host ?? data.has_full_access ?? location.state?.hasFullAccess ?? location.state?.isAdminHost);
      setHasFullAccess(serverHostAccess);
      hydrateFromSession(joinedSession);
      if (data.attendance) {
        setAttendanceSummary(data.attendance);
      } else if (serverHostAccess) {
        fetchAttendance();
      }
      setIsAuthorized(true);
      emitMediaState(false, false);
      notify({ title: 'تم الدخول بنجاح', description: 'أهلاً بك في قاعة التدريب المباشر' });
    } catch (err) {
      if (err.code === 'SESSION_ENDED') {
        setRoomClosedMessage(err.message);
      } else {
        notify({ title: 'خطأ في المصادقة', description: err.message, variant: 'destructive' });
      }
    } finally {
      setLoading(false);
    }
  }, [id, roomCodeInput, session, location.state, fetchAttendance, emitMediaState, hydrateFromSession]);

  useEffect(() => {
    const initialPin = location.state?.studentRoomKey;
    if (initialPin && !isAuthorized && id && !roomClosedMessage) {
      handleJoinRoom(null, initialPin);
    }
  }, [id, isAuthorized, location.state, handleJoinRoom, roomClosedMessage]);

  useEffect(() => {
    if (!isVideoOn || !mediaStreamRef.current) return;
    if (localVideoRef.current && localVideoRef.current.srcObject !== mediaStreamRef.current) {
      localVideoRef.current.srcObject = mediaStreamRef.current;
      localVideoRef.current.play?.().catch(() => {});
    }
  }, [isVideoOn, isScreenSharing, remoteScreenShare, activeDocument]);

  const {
    startMic,
    stopMic,
    soundBlocked,
    enableSound,
    voiceError,
    getVoiceStats,
    cameraStreams,
    setCameraTrack,
    setWatchQuality,
    liveStage,
    setStageTracks,
    finishLiveStage,
    sendStageClock,
    getMicTrack,
    alertHosts,
  } = useRoomVoice(roomSocket, id, {
    self: {
      user_key: selfUserKey,
      user_id: currentUser._id,
      user_name: currentUser.name,
      role: userRole,
    },
    onMicLost: () => {
      setIsAudioOn(false);
      emitMediaState(isVideoOnRef.current, false);
    },
    onFocusAlert: (alert) => {
      const key = String(alert?.user_key || '');
      if (!key) return;
      setFocusAlerts((prev) => ({ ...prev, [key]: { type: alert.type, at: Date.now() } }));
      notify({
        title: alert.type === 'screenshot' ? 'تنبيه: محاولة لقطة شاشة' : 'تنبيه: طالب غادر شاشة الدرس',
        description: `${alert.user_name || 'طالب'} — ${
          alert.type === 'screenshot' ? 'ضغط زر لقطة الشاشة أثناء الدرس.' : 'انتقل إلى تطبيق أو صفحة أخرى.'
        }`,
      });
    },
    onStageClock: (clock) => {
      if (isVideoPresenterRef.current) return;
      setHostPlaying(Boolean(clock.isPlaying));
      setVideoSyncState({
        at: Date.now(),
        isPlaying: Boolean(clock.isPlaying),
        currentTime: Number(clock.currentTime) || 0,
      });
    },
    onPeerState: (state, hasLeft = false) => {
      const key = String(state?.user_key || '');
      if (!key || key === selfUserKey) return;
      if (!state.is_camera_on) shrinkCamera(key);
      setParticipantsMedia((prev) => {
        // Someone already removed from the list must not come back
        if (hasLeft && !prev[key]) return prev;
        return {
          ...prev,
          [key]: {
            user_id: state.user_id,
            user_name: state.user_name || prev[key]?.user_name || 'مشارك',
            role: state.role || prev[key]?.role || 'student',
            is_camera_on: Boolean(state.is_camera_on),
            is_mic_on: Boolean(state.is_mic_on),
          },
        };
      });
    },
  });

  // Ask the student once per session whether to turn on Focus Mode
  useEffect(() => {
    if (!isAuthorized || canControlStage || !id) return;
    const saved = sessionStorage.getItem(`focus-mode-${id}`);
    if (saved === 'on') setFocusMode(true);
    else if (!saved) setShowFocusPrompt(true);
  }, [isAuthorized, canControlStage, id]);

  const chooseFocusMode = (enabled) => {
    setFocusMode(enabled);
    setShowFocusPrompt(false);
    setIncomingToastMsg(null);
    try {
      sessionStorage.setItem(`focus-mode-${id}`, enabled ? 'on' : 'off');
    } catch {
      // Private browsing: the choice is just not remembered
    }
  };

  // Browsers cannot block screenshots or screen recording. What a web page CAN do:
  // hide the lesson when the student leaves the page, catch the Print Screen key on
  // computers, and tell the trainer.
  useEffect(() => {
    if (!isAuthorized || canControlStage) return undefined;
    const lastSent = {};
    const tellTrainer = (type) => {
      const now = Date.now();
      if (now - (lastSent[type] || 0) < 30000) return;
      lastSent[type] = now;
      alertHosts({ type, user_key: selfUserKey, user_name: currentUser.name });
    };
    let awayTimer = null;
    // reportable: the page is really hidden (another app or tab). A plain window blur
    // (file picker, system pop-up) only covers the lesson and is not reported.
    const onAway = (reportable = false) => {
      if (!focusModeActive) return;
      setIsAwayCovered(true);
      clearTimeout(awayTimer);
      if (reportable) awayTimer = setTimeout(() => tellTrainer('left'), 3000);
    };
    const onBlur = () => onAway(false);
    const onBack = () => {
      clearTimeout(awayTimer);
      setIsAwayCovered(false);
    };
    const onVisibility = () => (document.hidden ? onAway(true) : onBack());
    const onKey = (e) => {
      if (e.key !== 'PrintScreen') return;
      navigator.clipboard?.writeText(' ').catch(() => {});
      tellTrainer('screenshot');
      notify({
        title: 'لقطات الشاشة غير مسموحة أثناء الدرس',
        description: 'تم إبلاغ المدرب.',
        variant: 'destructive',
      });
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onBack);
    window.addEventListener('keyup', onKey);
    return () => {
      clearTimeout(awayTimer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onBack);
      window.removeEventListener('keyup', onKey);
    };
  }, [isAuthorized, canControlStage, alertHosts, selfUserKey, currentUser.name]);

  useEffect(() => {
    if (!focusMode) setIsAwayCovered(false);
  }, [focusMode]);

  const closeCamera = () => {
    const stream = mediaStreamRef.current;
    mediaStreamRef.current = null;
    stream?.getTracks().forEach((track) => {
      track.onended = null;
      track.stop();
    });
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    setCameraTrack(null);
    setIsVideoOn(false);
    shrinkCamera(selfUserKey);
    emitMediaState(false, isAudioOnRef.current);
  };

  const toggleVideo = async () => {
    if (cameraBusyRef.current) return;
    if (isVideoOn) {
      closeCamera();
      return;
    }
    cameraBusyRef.current = true;
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('الكاميرا تعمل فقط عبر رابط آمن (https) أو localhost');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: CLEAR_VIDEO_CONSTRAINTS,
        audio: false,
      });
      if (!socketRef.current) {
        // Left the room while the browser was asking for permission
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const [track] = stream.getVideoTracks();
      track.onended = closeCamera;
      mediaStreamRef.current = stream;
      setCameraTrack(track);
      setIsVideoOn(true);
      emitMediaState(true, isAudioOnRef.current);
    } catch (err) {
      notify({
        title: 'تعذر تشغيل الكاميرا',
        description:
          err?.name === 'NotAllowedError'
            ? 'يرجى السماح بالوصول إلى الكاميرا من إعدادات المتصفح.'
            : err?.name === 'NotFoundError'
            ? 'لم يتم العثور على كاميرا في جهازك.'
            : err?.name === 'NotReadableError'
            ? 'الكاميرا مستخدمة في برنامج آخر. أغلقه ثم حاول مرة أخرى.'
            : err?.message,
        variant: 'destructive',
      });
    } finally {
      cameraBusyRef.current = false;
    }
  };

  // Leave the all-students view when the last student camera closes
  const hasStudentCamera = Object.values(participantsMedia).some(
    (p) => p.is_camera_on && p.role !== 'admin' && p.role !== 'trainer'
  );
  useEffect(() => {
    if (!hasStudentCamera) setShowAllStudents(false);
  }, [hasStudentCamera]);

  // Release the camera when leaving the room
  useEffect(
    () => () => {
      mediaStreamRef.current?.getTracks().forEach((track) => {
        track.onended = null;
        track.stop();
      });
      mediaStreamRef.current = null;
      setCameraTrack(null);
      setIsVideoOn(false);
    },
    [id, setCameraTrack]
  );

  useEffect(() => {
    setIsAudioOn(false);
  }, [id]);

  // Follow the microphone during recording, and save the video when leaving the room
  useEffect(() => {
    connectMicToRecording();
  }, [isAudioOn]);

  useEffect(
    () => () => {
      const recorder = recordingRef.current?.recorder;
      if (recorder && recorder.state !== 'inactive') recorder.stop();
    },
    [id]
  );

  useEffect(() => {
    if (voiceError) {
      notify({ title: 'الصوت غير متصل', description: voiceError, variant: 'destructive' });
    }
  }, [voiceError]);

  const toggleAudio = async () => {
    if (micBusyRef.current) return;
    if (isAudioOn) {
      stopMic();
      setIsAudioOn(false);
      emitMediaState(isVideoOnRef.current, false);
      return;
    }
    micBusyRef.current = true;
    try {
      await startMic();
      setIsAudioOn(true);
      emitMediaState(isVideoOnRef.current, true);
    } catch (err) {
      notify({
        title: 'تعذر تشغيل الميكروفون',
        description:
          err?.name === 'NotAllowedError'
            ? 'يرجى السماح بالوصول إلى الميكروفون من إعدادات المتصفح.'
            : err?.name === 'NotFoundError'
            ? 'لم يتم العثور على ميكروفون في جهازك.'
            : err?.message,
        variant: 'destructive',
      });
    } finally {
      micBusyRef.current = false;
    }
  };

  const toggleRaiseHand = () => {
    const next = !isHandRaised;
    setIsHandRaised(next);
    setRaisedHandsMap((prev) => ({ ...prev, [selfUserKey]: next }));
    if (socketRef.current) {
      socketRef.current.emit('session:raise-hand', {
        sessionId: id,
        user_key: selfUserKey,
        user_id: currentUser._id,
        user_name: currentUser.name,
        raised: next,
      });
    }
    notify({ title: next ? 'تم رفع اليد' : 'تم خفض اليد' });
  };

  const handleInvitePeople = () => {
    const pin = session?.room_code || roomCodeInput || '';
    const inviteText = pin
      ? `انضم إلى الاجتماع (${session?.title || 'MeetHub'}) — رمز الدخول: ${pin}`
      : window.location.href;
    navigator.clipboard?.writeText(inviteText).catch(() => {});
    notify({
      title: 'معلومات الدعوة',
      description: pin ? `تم نسخ رمز الدخول (${pin}) للحافظة.` : 'تم نسخ رابط الجلسة للحافظة.',
    });
  };

  const handleToggleFullscreen = () => toggleContentFullscreen();

  // Works on every device: the stage covers the screen itself (iPhone cannot make an area
  // full screen), and where the browser allows it the browser bars are hidden too
  function exitContentFullscreen() {
    setIsContentFullscreen(false);
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      Promise.resolve(exit?.call(document)).catch(() => {});
    }
  }

  function toggleContentFullscreen() {
    if (isContentFullscreen) {
      exitContentFullscreen();
      return;
    }
    setIsContentFullscreen(true);
    setRotateSideways(false);
    const turnSideways = () => {
      const orientation = window.screen?.orientation;
      if (!orientation?.lock) {
        setRotateSideways(true);
        return;
      }
      orientation.lock('landscape').catch(() => setRotateSideways(true));
    };
    const root = document.documentElement;
    const request = root.requestFullscreen || root.webkitRequestFullscreen;
    if (!request) {
      turnSideways();
      return;
    }
    Promise.resolve(request.call(root, { navigationUI: 'hide' })).then(turnSideways, turnSideways);
  }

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
    const stream = screenStreamRef.current;
    screenStreamRef.current = null;
    stream?.getTracks().forEach((track) => {
      track.onended = null;
      track.stop();
    });
    if (screenVideoRef.current) screenVideoRef.current.srcObject = null;
    if (screenShareIdRef.current) setStageTracks(null, screenShareIdRef.current);
    screenShareIdRef.current = '';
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
  stopScreenShareRef.current = stopScreenShare;

  const startScreenShare = async () => {
    if (!canControlStage || screenShareBusyRef.current || isScreenSharingRef.current) return;
    if (!navigator.mediaDevices?.getDisplayMedia) {
      notify({
        title: 'مشاركة الشاشة غير مدعومة',
        description: 'شارك الشاشة من متصفح Chrome أو Edge على الكمبيوتر.',
        variant: 'destructive',
      });
      return;
    }
    screenShareBusyRef.current = true;
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        // "Entire screen" opens first in the picker; window and tab stay available
        video: { frameRate: { ideal: 15, max: 30 }, displaySurface: 'monitor' },
        audio: true,
        monitorTypeSurfaces: 'include',
        systemAudio: 'include',
        selfBrowserSurface: 'exclude',
        surfaceSwitching: 'include',
      });
      const [video] = stream.getVideoTracks();
      const [audio = null] = stream.getAudioTracks();
      // Sharp text matters more than smooth motion on a shared screen
      if ('contentHint' in video) video.contentHint = 'detail';
      if (activeDocumentRef.current?.is_presenting) await closePresentedDocument();
      screenStreamRef.current = stream;
      screenShareIdRef.current = `screen:${Date.now()}`;
      setStageTracks({ id: screenShareIdRef.current, audio, video });
      setIsScreenSharing(true);
      // "Stop sharing" in the browser bar also ends it here
      video.onended = () => stopScreenShare();
      syncScreenShareBackend(true, 'screen').catch((err) =>
        console.warn('تعذر حفظ حالة مشاركة الشاشة في الخادم:', err)
      );
      notify({ title: 'بدأت مشاركة الشاشة', description: 'الطلاب يشاهدون شاشتك الآن.' });
    } catch (err) {
      if (err?.name !== 'NotAllowedError') {
        notify({ title: 'تعذرت مشاركة الشاشة', description: err?.message, variant: 'destructive' });
      }
    } finally {
      screenShareBusyRef.current = false;
    }
  };

  useEffect(() => {
    let interval = null;
    if (isTimerRunning && timeLeft > 0) {
      interval = setInterval(() => {
        setTimeLeft((prev) => prev - 1);
      }, 1000);
    } else if (timeLeft === 0 && isTimerRunning) {
      setIsTimerRunning(false);
      notify({ title: 'انتهى الوقت!', description: 'انتهى وقت التمرين المخصص للمهارة.' });
    }
    return () => clearInterval(interval);
  }, [isTimerRunning, timeLeft]);

  const startTaskTimer = async () => {
    if (!canControlStage) return;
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
    if (!canControlStage) return;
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

  // Adds the trainer's own voice to the recording while the microphone is on
  const connectMicToRecording = () => {
    const recording = recordingRef.current;
    if (!recording) return;
    recording.micSource?.disconnect();
    recording.micSource = null;
    const micTrack = getMicTrack();
    if (micTrack) {
      recording.micSource = recording.audioContext.createMediaStreamSource(new MediaStream([micTrack]));
      recording.micSource.connect(recording.audioOutput);
    }
  };

  const stopRecording = () => {
    const recorder = recordingRef.current?.recorder;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
  };

  const startRecording = async () => {
    if (!canControlStage || recordingRef.current || recordingBusyRef.current) return;
    if (!navigator.mediaDevices?.getDisplayMedia || !window.MediaRecorder) {
      notify({
        title: 'التسجيل غير مدعوم في هذا المتصفح',
        description: 'استخدم Google Chrome أو Microsoft Edge على الكمبيوتر لتسجيل منطقة العرض فقط.',
        variant: 'destructive',
      });
      return;
    }
    recordingBusyRef.current = true;
    let stream = null;
    let picture = null;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30 }, displaySurface: 'browser' },
        audio: true,
        preferCurrentTab: true,
        selfBrowserSurface: 'include',
        surfaceSwitching: 'exclude',
      });
      const [videoTrack] = stream.getVideoTracks();

      // Save only the teaching area, not the whole screen
      const surface = videoTrack.getSettings().displaySurface;
      if (surface && surface !== 'browser') {
        throw new Error('اختر "علامة التبويب هذه" (This Tab) عند بدء التسجيل حتى يتم تسجيل منطقة العرض فقط.');
      }
      picture = await createStageRecordingPicture(videoTrack, () => stageContainerRef.current);

      const audioContext = new AudioContext();
      await audioContext.resume().catch(() => {});
      const audioOutput = audioContext.createMediaStreamDestination();
      // Continuous silence keeps sound and picture in sync when the microphone is off
      const silence = audioContext.createConstantSource();
      silence.offset.value = 0;
      silence.connect(audioOutput);
      silence.start();
      if (stream.getAudioTracks().length > 0) {
        audioContext
          .createMediaStreamSource(new MediaStream(stream.getAudioTracks()))
          .connect(audioOutput);
      }

      const mimeType = RECORDING_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(
        new MediaStream([picture.track, ...audioOutput.stream.getAudioTracks()]),
        { mimeType, videoBitsPerSecond: 5000000, audioBitsPerSecond: 128000 }
      );
      const chunks = [];
      const displayStream = stream;
      const recordedPicture = picture;
      const isMp4 = Boolean(mimeType?.startsWith('video/mp4'));
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      recorder.onstop = () => {
        recordingRef.current = null;
        recordedPicture.stop();
        displayStream.getTracks().forEach((track) => track.stop());
        audioContext.close().catch(() => {});
        setIsRecording(false);
        const url = URL.createObjectURL(new Blob(chunks, { type: isMp4 ? 'video/mp4' : 'video/webm' }));
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = url;
        a.download = `live-session-${id}-${Date.now()}.${isMp4 ? 'mp4' : 'webm'}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        notify({ title: 'تم حفظ التسجيل', description: 'تم تحميل ملف الفيديو بنجاح على جهازك.' });
      };
      // "Stop sharing" in the browser bar also saves the video
      videoTrack.addEventListener('ended', stopRecording);

      recordingRef.current = { recorder, audioContext, audioOutput, micSource: null };
      connectMicToRecording();
      recorder.start(2000);
      setIsRecording(true);
      // Keep the teaching area fully visible while recording
      setShowHostToolbar(false);
      setTimeout(() => stageContainerRef.current?.scrollIntoView({ block: 'center' }), 100);
      notify({
        title: 'بدء التسجيل',
        description: 'يتم تسجيل منطقة العرض فقط. اضغط زر الإيقاف الأحمر في الأعلى لحفظ الفيديو.',
      });
    } catch (err) {
      picture?.stop();
      stream?.getTracks().forEach((track) => track.stop());
      recordingRef.current = null;
      notify({
        title: 'لم يبدأ التسجيل',
        description:
          err?.name === 'NotAllowedError' ? 'لم يتم منح إذن التسجيل.' : err?.message,
        variant: 'destructive',
      });
    } finally {
      recordingBusyRef.current = false;
    }
  };

  const sendChatMessage = async (e) => {
    e.preventDefault();
    if (!newMessage.trim()) return;
    if (!isChatEnabled && !canControlStage) {
      notify({ title: 'الدردشة مغلقة', description: 'تم تعطيل الدردشة المؤقتة من قبل المدرب.', variant: 'destructive' });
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
      notify({ title: 'تعذر الإرسال', description: err.message, variant: 'destructive' });
    }
  };

  const updateSessionControls = async (updatedFields) => {
    if (!canControlStage) return;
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
      notify({ title: 'تم التحديث بنجاح' });
    } catch (err) {
      notify({ title: 'خطأ', description: err.message, variant: 'destructive' });
    }
  };

  const handleFileUpload = async (e, openImmediatelyOnStage = false) => {
    if (!canControlStage && openImmediatelyOnStage) return;
    if (!isChatEnabled && !canControlStage) {
      notify({ title: 'الدردشة مغلقة', description: 'تم تعطيل الدردشة المؤقتة من قبل المدرب.', variant: 'destructive' });
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;
    const localBlobUrl = URL.createObjectURL(file);
    const immediateType = inferDocType(file.name, localBlobUrl, file.type);
    let localBuffer = null;
    try {
      // Videos play directly from the file, no need to read them into memory
      if (immediateType !== 'video') localBuffer = await file.arrayBuffer();
    } catch {
      localBuffer = null;
    }
    const immediateEntry = {
      name: file.name,
      size: `${(file.size / 1024).toFixed(1)} KB`,
      url: localBlobUrl,
      arrayBuffer: localBuffer,
      fileType: immediateType,
    };
    if (openImmediatelyOnStage && canControlStage) {
      await presentFileOnStage(immediateEntry);
    }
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
      const uploadedUrl = resolveMediaUrl(saved.file_url || localBlobUrl);
      const fileName = saved.file_name || file.name;
      const fileType = inferDocType(fileName, uploadedUrl, immediateType);
      // Skip if another file was opened, or this one was closed, during the upload
      const isStillShown = activeDocumentRef.current?.local_url === localBlobUrl;
      if (openImmediatelyOnStage && canControlStage && isStillShown && uploadedUrl && !uploadedUrl.startsWith('blob:')) {
        lastLocalDocOpenRef.current = Date.now();
        const syncedDoc = {
          is_presenting: true,
          presenter_name: currentUser.name || 'المدرب',
          file_url: uploadedUrl,
          localArrayBuffer: localBuffer,
          local_url: localBlobUrl,
          file_name: fileName,
          file_type: fileType,
          page: activeDocumentRef.current?.page || 1,
          total_pages: activeDocumentRef.current?.total_pages || 1,
          zoom: activeDocumentRef.current?.zoom || 100,
          follow_host: true,
        };
        setActiveDocument(syncedDoc);
        await syncDocumentToBackendAndRoom(syncedDoc);
      }
      const msgPayload = {
        id: String(saved._id || `file-${Date.now()}`),
        sender: saved.sender_name || currentUser.name || (canControlStage ? 'المدرب' : 'مشارك'),
        senderRole: saved.sender_role || userRole,
        text: `ملف مرفق: ${fileName}`,
        fileUrl: uploadedUrl,
        fileName,
        fileType,
        time: formatClockTime(saved.sent_at || new Date()),
      };
      setChatMessages((prev) => [...prev, msgPayload]);
      showIncomingMessagePreview(msgPayload);
      if (socketRef.current) {
        socketRef.current.emit('session:message', {
          sessionId: id,
          message: {
            ...saved,
            _id: msgPayload.id,
            text: msgPayload.text,
            file_url: uploadedUrl,
            file_name: fileName,
            file_type: fileType,
            sent_at: saved.sent_at || new Date().toISOString(),
          },
        });
      }
    } catch (err) {
      notify({ title: 'خطأ في الرفع', description: err.message, variant: 'destructive' });
    } finally {
      setUploadingFile(false);
      e.target.value = '';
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
    } else if (canControlStage) {
      navigate('/trainer');
    } else {
      navigate('/student/classroom');
    }
  };

  if (!isAuthorized) {
    return (
      <div className="min-h-screen bg-[#f1f3f6] flex items-center justify-center p-4 text-right" dir="rtl">
        <div className="bg-white rounded-3xl border border-slate-200 max-w-md w-full p-8 shadow-sm space-y-6">
          <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
            <ShieldCheck className="w-7 h-7" />
          </div>
          {roomClosedMessage ? (
            <div role="alert" className="text-center space-y-2">
              <h2 className="text-lg font-extrabold text-slate-900">انتهت هذه الجلسة</h2>
              <p className="text-sm text-slate-600 leading-relaxed">{roomClosedMessage}</p>
            </div>
          ) : (
          <>
          <div className="text-center space-y-2">
            <h2 className="text-lg font-extrabold text-slate-900">بوابة الدخول إلى MeetHub</h2>
            <p className="text-xs text-slate-500">أدخل رمز الدخول (PIN Code) للانضمام إلى الجلسة المباشرة.</p>
          </div>
          <form onSubmit={handleJoinRoom} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">رمز الدخول للغرفة</label>
              <Input
                type="text"
                value={roomCodeInput}
                onChange={(e) => setRoomCodeInput(e.target.value)}
                placeholder="مثال: 7066"
                className="h-11 text-center font-mono font-bold tracking-widest text-lg rounded-xl bg-slate-50 border-slate-200 text-slate-900"
                required
              />
            </div>
            <Button type="submit" disabled={loading} className="w-full bg-blue-600 hover:bg-blue-700 text-white h-11 rounded-xl text-xs font-bold gap-2">
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              دخول القاعة الآن
            </Button>
          </form>
          </>
          )}
          <Button variant="ghost" onClick={() => navigate(-1)} className="w-full text-xs text-slate-500">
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
      const isSelf = key === selfUserKey || String(rec.user_id) === String(currentUser._id);
      const mediaInfo = participantsMedia[key] || (isSelf ? participantsMedia[selfUserKey] : {}) || {};
      const cameraOn = isSelf ? Boolean(isVideoOn) : Boolean(mediaInfo.is_camera_on);
      const roleVal = rec.role || mediaInfo.role || 'student';
      map.set(key, {
        key,
        name: rec.user_name || mediaInfo.user_name || 'مشارك',
        role: roleVal,
        isMemberHost: roleVal === 'admin' || roleVal === 'trainer',
        isCameraOn: cameraOn,
        isMicOn: isSelf ? Boolean(isAudioOn) : (mediaInfo.is_mic_on !== undefined ? Boolean(mediaInfo.is_mic_on) : false),
        isHandRaised: Boolean(raisedHandsMap[key]),
        isSelf,
      });
    });
    Object.entries(participantsMedia).forEach(([key, info]) => {
      if (!map.has(key)) {
        const isSelf = key === selfUserKey || String(info.user_id) === String(currentUser._id);
        const roleVal = info.role || 'student';
        map.set(key, {
          key,
          name: info.user_name || 'مشارك',
          role: roleVal,
          isMemberHost: roleVal === 'admin' || roleVal === 'trainer',
          isCameraOn: isSelf ? Boolean(isVideoOn) : Boolean(info.is_camera_on),
          isMicOn: isSelf ? Boolean(isAudioOn) : (info.is_mic_on !== undefined ? Boolean(info.is_mic_on) : false),
          isHandRaised: Boolean(raisedHandsMap[key]),
          isSelf,
        });
      }
    });
    if (!map.has(selfUserKey)) {
      map.set(selfUserKey, {
        key: selfUserKey,
        name: currentUser.name || 'أنت',
        role: userRole,
        isMemberHost: canControlStage,
        isCameraOn: isVideoOn,
        isMicOn: isAudioOn,
        isHandRaised: isHandRaised,
        isSelf: true,
      });
    }
    return Array.from(map.values()).sort((a, b) => {
      if (a.isCameraOn === b.isCameraOn) return 0;
      return a.isCameraOn ? -1 : 1;
    });
  })();

  const filteredParticipants = participantTiles.filter((p) => {
    const q = participantSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      roleLabelAr(p.role, p.isMemberHost).toLowerCase().includes(q)
    );
  });

  const openCameraMembers = participantTiles.filter((tile) => tile.isCameraOn);
  // Trainer/admin cameras are large on top, student cameras are small at the bottom
  const hostCameras = openCameraMembers.filter((tile) => tile.isMemberHost);
  const studentCameras = openCameraMembers.filter((tile) => !tile.isMemberHost);
  const liveScreen = liveStage?.id.startsWith('screen:') ? liveStage : null;
  const hasActiveScreenShare = Boolean(isScreenSharing || liveScreen);
  const canShareScreen = canControlStage && Boolean(navigator.mediaDevices?.getDisplayMedia);
  const hasActiveDocument = Boolean(activeDocument?.is_presenting);
  const hasSharedContent = hasActiveDocument || hasActiveScreenShare;
  // Not while you share your own screen: there is nothing to watch on your side
  const canWatchFullscreen = hasActiveDocument || (hasActiveScreenShare && !isScreenSharing);
  // Full screen on a phone: face and file share the screen half and half
  const isPhoneFullscreen = isContentFullscreen && isSmallScreen;
  // Phone held upright but the screen could not rotate: turn the stage sideways ourselves
  const isRotated = isPhoneFullscreen && isPortrait && rotateSideways;
  const showSideBySide =
    isContentFullscreen && hostCameras.length > 0 && hasSharedContent && (!isPhoneFullscreen || !isPortrait || isRotated);
  // Face beside a file (computer, or full screen): the file gets 65%, the face 35%.
  // The "enlarge trainer" button still makes the face bigger outside full screen.
  const isFaceBesideFile =
    hostCameras.length > 0 && hasSharedContent && (showSideBySide || (!isContentFullscreen && !isSmallScreen));
  const faceEnlarged = spotlightMode && !isContentFullscreen;
  const splitFileLarge = isFaceBesideFile && !faceEnlarged;
  const stageFullscreenStyle = !isContentFullscreen
    ? undefined
    : isRotated
    ? {
        position: 'fixed',
        top: 0,
        left: '100vw',
        width: '100dvh',
        height: '100vw',
        transform: 'rotate(90deg)',
        transformOrigin: 'top left',
        zIndex: 9999,
        minHeight: 0,
        margin: 0,
      }
    : { position: 'fixed', inset: 0, width: '100vw', height: '100dvh', zIndex: 9999, minHeight: 0, margin: 0 };
  const displayedPage = Math.max(1, Number(activeDocument?.page) || 1);
  const totalPagesCount = Math.max(1, Number(activeDocument?.total_pages) || 1);

  const renderDocumentStageContent = () => {
    if (!activeDocument?.is_presenting) return null;
    const docType = inferDocType(
      activeDocument.file_name,
      activeDocument.file_url,
      activeDocument.file_type
    );
    const hasPagination = docType === 'pdf' || docType === 'excel' || docType === 'powerpoint';
    const docTitleDir = resolveContentDirection('', activeDocument.file_name);

    return (
      <div className="absolute inset-0 flex flex-col bg-[#060a14] rounded-2xl border border-[#252b38] overflow-hidden">
        <div className={`bg-[#0d1322] border-b border-[#1e2638] px-2 sm:px-4 py-2 sm:py-2.5 flex-wrap items-center justify-between gap-2 text-xs text-slate-100 shrink-0 ${
          isContentFullscreen && !canControlStage ? 'hidden' : 'flex'
        }`}>
          <div className="flex items-center gap-2">
            {/* Only the admin or trainer moves between pages; students just follow */}
            {!canControlStage ? null : hasPagination ? (
              <div className="flex items-center gap-1.5 bg-[#151d30] border border-[#27324a] rounded-full px-2.5 py-1">
                <button
                  type="button"
                  onClick={() => changePresentedPage(displayedPage + 1)}
                  disabled={displayedPage >= totalPagesCount}
                  title="الصفحة التالية"
                  className="text-slate-300 hover:text-white disabled:opacity-35 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono font-bold text-[11px] text-slate-200 px-1">
                  صفحة {displayedPage} / {totalPagesCount}
                </span>
                <button
                  type="button"
                  onClick={() => changePresentedPage(displayedPage - 1)}
                  disabled={displayedPage <= 1}
                  title="الصفحة السابقة"
                  className="text-slate-300 hover:text-white disabled:opacity-35 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <span className="bg-[#151d30] border border-[#27324a] rounded-full px-3 py-1 font-mono font-bold text-[11px] text-slate-200">
                صفحة {displayedPage} / {totalPagesCount}
              </span>
            )}
            {isVideoPresenter && docType === 'video' && (
              <button
                type="button"
                onClick={() => {
                  setHostPlaying((prev) => !prev);
                }}
                className="h-7 px-2.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1 text-[11px] font-bold cursor-pointer"
              >
                {hostPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{hostPlaying ? 'إيقاف' : 'تشغيل'}</span>
              </button>
            )}
            {canControlStage && (
              <div className="hidden sm:flex items-center gap-1 bg-[#151d30] border border-[#27324a] rounded-full px-2 py-0.5">
                <button
                  type="button"
                  onClick={() => changePresentedZoom(15)}
                  title="تكبير"
                  className="p-1 text-slate-300 hover:text-white cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <span className="text-[11px] font-mono text-slate-300 w-9 text-center">
                  {activeDocument.zoom || 100}%
                </span>
                <button
                  type="button"
                  onClick={() => changePresentedZoom(-15)}
                  title="تصغير"
                  className="p-1 text-slate-300 hover:text-white cursor-pointer"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 min-w-0">
            <span
              dir={docTitleDir}
              className={`font-bold text-slate-100 truncate max-w-[110px] sm:max-w-[320px] ${
                docTitleDir === 'ltr' ? 'text-left' : 'text-right'
              }`}
            >
              {activeDocument.file_name}
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 text-[10px] font-bold shrink-0">
              {docTypeLabelAr(docType)}
            </span>
            {docType === 'video' ? (
              <Film className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <Presentation className="w-4 h-4 text-indigo-400 shrink-0" />
            )}
            {canControlStage && activeDocument.file_url && !activeDocument.file_url.startsWith('blob:') && (
              <a
                href={resolveMediaUrl(activeDocument.file_url)}
                target="_blank"
                rel="noreferrer"
                title="فتح في نافذة جديدة"
                className="h-7 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-blue-300 inline-flex items-center gap-1 text-[11px] font-bold"
              >
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
            {canControlStage && (
              <button
                type="button"
                onClick={closePresentedDocument}
                className="h-7 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
              >
                إغلاق
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 min-h-0 relative bg-[#060a14] overflow-hidden">
          <div className="absolute inset-0">
          <DocumentStageViewer
            activeDocument={activeDocument}
            displayedPage={displayedPage}
            canControlStage={canControlStage}
            hostPlaying={hostPlaying}
            onHostPlayingChange={setHostPlaying}
            videoSyncState={videoSyncState}
            onEmitVideoState={(videoState) => {
              emitVideoStateToRoom(videoState);
              sendStageClock(videoState);
            }}
            onTotalPagesDetected={handleTotalPagesDetected}
            onPageChange={changePresentedPage}
            onPublishStageFrame={publishStageFrame}
            remoteStageFrame={remoteStageFrame}
            liveStage={liveStage?.id.startsWith('screen:') ? null : liveStage}
            isVideoPresenter={isVideoPresenter}
            onStageTracks={setStageTracks}
            onStageFileReady={finishLiveStage}
          />
          </div>
        </div>
      </div>
    );
  };

  const renderCameraCard = (camTile, isThumbnail = false) => {
    const remoteStream = cameraStreams[camTile.key];
    const isExpanded = isThumbnail && expandedCamKey === camTile.key;
    const toggleExpanded = () => {
      setExpandedCamKey(isExpanded ? '' : camTile.key);
      setShowAllStudents(false);
    };
    const sizeClass = !isThumbnail
      ? 'relative w-full h-full min-h-0'
      : isExpanded
      ? 'absolute inset-2 z-20 cursor-zoom-out'
      : showAllStudents
      ? 'relative w-full aspect-video cursor-zoom-in'
      : 'relative w-24 sm:w-36 aspect-video shrink-0 cursor-zoom-in';
    // Beside a document the camera fills its half of the screen so the face is large and clear
    const fitClass = isThumbnail
      ? isExpanded
        ? 'object-contain'
        : 'object-cover'
      : isPhoneFullscreen && hasSharedContent
      ? 'object-cover'
      : hasSharedContent
      ? 'object-contain lg:object-cover'
      : 'object-contain';
    const thumbnailProps = isThumbnail
      ? {
          role: 'button',
          tabIndex: 0,
          title: isExpanded ? 'تصغير' : 'تكبير',
          onClick: toggleExpanded,
          onKeyDown: (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              toggleExpanded();
            }
          },
        }
      : {};
    return (
      <div
        key={camTile.key}
        {...thumbnailProps}
        className={`${sizeClass} bg-black rounded-xl border border-slate-700/80 overflow-hidden flex items-center justify-center shadow-sm`}
      >
        {camTile.isSelf && isVideoOn ? (
          <video
            ref={(el) => {
              localVideoRef.current = el;
              if (el && mediaStreamRef.current && el.srcObject !== mediaStreamRef.current) {
                el.srcObject = mediaStreamRef.current;
              }
            }}
            autoPlay
            playsInline
            muted
            className={`w-full h-full ${fitClass} bg-black`}
          />
        ) : (
          <>
            {remoteStream ? (
              <RemoteCamera
                stream={remoteStream}
                userKey={camTile.key}
                isLarge={!isThumbnail || isExpanded}
                setWatchQuality={setWatchQuality}
                className={`w-full h-full ${fitClass} bg-black`}
              />
            ) : (
              <div className="flex flex-col items-center gap-1 text-slate-300 text-[11px] px-2 text-center">
                <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
                {(!isThumbnail || isExpanded) && <span>جاري تحميل بث كاميرا {camTile.name}...</span>}
              </div>
            )}
          </>
        )}
        <div className="absolute bottom-1 right-1 max-w-[calc(100%-0.5rem)] bg-black/75 text-white px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1">
          <span className="truncate">{camTile.name}</span>
          {(!isThumbnail || isExpanded) && (
            <span className="text-[9px] text-emerald-400 shrink-0">
              • {roleLabelAr(camTile.role, camTile.isMemberHost)}
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="h-[100dvh] overflow-hidden lg:h-auto lg:min-h-screen lg:overflow-visible bg-[#f1f3f6] text-slate-900 flex flex-col justify-between text-right select-none" dir="rtl">
      <header className="bg-white border-b border-slate-200/80 px-3 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-3 shrink-0">
        <div className="flex items-center gap-3 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm">
            <Video className="w-5 h-5" />
          </div>
          <span className="hidden sm:inline font-extrabold text-base sm:text-lg tracking-tight text-slate-900">
            MeetHub
          </span>
          <span className="hidden xl:inline-flex whitespace-nowrap items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-700 text-xs font-bold">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>اجتماع نشط</span>
          </span>
        </div>
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          {isRecording && (
            <button
              type="button"
              onClick={stopRecording}
              title="إيقاف التسجيل وحفظ الفيديو"
              className="h-8 px-3 shrink-0 rounded-full bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Square className="w-3 h-3 fill-current" />
              <span>إيقاف التسجيل</span>
            </button>
          )}
          {!canControlStage && (
            <button
              type="button"
              onClick={() => chooseFocusMode(!focusMode)}
              title={focusMode ? 'إيقاف وضع التركيز' : 'تشغيل وضع التركيز'}
              className={`h-8 px-2.5 shrink-0 rounded-full border text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer ${
                focusMode
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-slate-100 border-slate-200/70 text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              <Target className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{focusMode ? 'التركيز مفعّل' : 'وضع التركيز'}</span>
            </button>
          )}
          <VoiceStatus getVoiceStats={getVoiceStats} />
          <div className="px-3 py-1.5 rounded-full bg-slate-100 border border-slate-200/70 text-slate-700 text-xs font-mono font-bold hidden sm:flex shrink-0 items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-slate-500" />
            <span>{formatElapsedDuration(elapsedSeconds)}</span>
          </div>
          <button
            type="button"
            onClick={() => setShowSessionInfoModal((prev) => !prev)}
            className={`w-9 h-9 shrink-0 rounded-full font-extrabold text-xs flex items-center justify-center shadow-sm cursor-pointer ${getAvatarColorClass(currentUser.name || selfUserKey)}`}
            title={currentUser.name}
          >
            {(currentUser.name || 'م').slice(0, 1).toUpperCase()}
          </button>
        </div>
      </header>

      <main className="flex-1 flex flex-col lg:flex-row gap-3.5 p-2 sm:p-4 min-h-0 overflow-y-auto lg:overflow-visible">
        {showParticipantsPanel && (
          <aside className="fixed inset-x-2 bottom-20 z-30 max-h-[65dvh] overflow-y-auto shadow-2xl lg:static lg:z-auto lg:max-h-none lg:overflow-visible lg:shadow-none lg:w-[290px] xl:w-[310px] bg-white rounded-2xl border border-slate-200/90 p-3.5 flex flex-col justify-between gap-3 shrink-0">
            <div className="space-y-3 min-h-0 flex flex-col">
              <button
                type="button"
                onClick={() => setIsParticipantsExpanded((prev) => !prev)}
                className="w-full flex items-center justify-between text-right cursor-pointer py-0.5"
              >
                <span className="flex items-center gap-2 font-extrabold text-sm text-slate-900">
                  <Users className="w-4 h-4 text-blue-600" />
                  <span>المشاركون ({participantTiles.length})</span>
                </span>
                {isParticipantsExpanded ? (
                  <ChevronUp className="w-4 h-4 text-slate-500" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-500" />
                )}
              </button>
              {isParticipantsExpanded && (
                <>
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={participantSearch}
                      onChange={(e) => setParticipantSearch(e.target.value)}
                      placeholder="البحث عن مشارك..."
                      className="w-full h-9 pr-9 pl-3 rounded-xl bg-slate-100/90 border border-transparent focus:border-blue-400 focus:bg-white text-xs text-slate-800 placeholder:text-slate-400 outline-none transition"
                    />
                  </div>
                  <div className="space-y-1 max-h-[340px] lg:max-h-[420px] overflow-y-auto pr-0.5">
                    {filteredParticipants.map((member) => {
                      const avatarColor = getAvatarColorClass(member.key || member.name);
                      return (
                        <div
                          key={member.key}
                          className={`group flex items-center justify-between gap-2 px-2 py-2 rounded-xl transition ${
                            member.isCameraOn
                              ? 'bg-blue-50/60 border border-blue-200/70'
                              : 'hover:bg-slate-50 border border-transparent'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="relative shrink-0">
                              <div className={`w-8 h-8 rounded-full font-bold text-xs flex items-center justify-center ${avatarColor}`}>
                                {member.name.slice(0, 1).toUpperCase()}
                              </div>
                              {member.isCameraOn && (
                                <span
                                  className="w-2.5 h-2.5 rounded-full bg-blue-500 ring-2 ring-white absolute -top-0.5 -right-0.5"
                                  title="الكاميرا مفتوحة"
                                />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1 text-xs font-bold text-slate-900 truncate">
                                <span className="truncate">{member.name}</span>
                                {member.isMemberHost && (
                                  <span className="text-amber-500 text-xs shrink-0" title="مضيف الاجتماع">👑</span>
                                )}
                                {member.isHandRaised && (
                                  <span className="text-amber-500 text-xs shrink-0" title="رافع اليد">✋</span>
                                )}
                                {canControlStage && focusAlerts[member.key] && (
                                  <span
                                    className="shrink-0"
                                    title={
                                      focusAlerts[member.key].type === 'screenshot'
                                        ? 'حاول أخذ لقطة شاشة'
                                        : 'غادر شاشة الدرس'
                                    }
                                  >
                                    <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate">
                                {roleLabelAr(member.role, member.isMemberHost)}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 text-slate-400 shrink-0">
                            {member.isMicOn ? (
                              <Mic className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <MicOff className="w-3.5 h-3.5 text-slate-400" />
                            )}
                            {member.isCameraOn ? (
                              <Video className="w-3.5 h-3.5 text-blue-600" />
                            ) : (
                              <VideoOff className="w-3.5 h-3.5 text-slate-400" />
                            )}
                            <MoreVertical className="w-3.5 h-3.5 text-slate-400 opacity-75" />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
            {/* Only the trainer or admin can invite people; students do not see this button */}
            {canControlStage && (
              <button
                type="button"
                onClick={handleInvitePeople}
                className="w-full h-10 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-800 text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <UserPlus className="w-4 h-4 text-slate-600" />
                <span>دعوة أشخاص</span>
              </button>
            )}
          </aside>
        )}

        <div className="flex-1 flex flex-col gap-3 min-w-0">
          <div
            ref={stageContainerRef}
            style={stageFullscreenStyle}
            onPointerDown={isContentFullscreen ? revealControls : undefined}
            onPointerMove={isContentFullscreen ? revealControls : undefined}
            onContextMenu={canControlStage ? undefined : (e) => e.preventDefault()}
            onDragStart={canControlStage ? undefined : (e) => e.preventDefault()}
            className={`w-full flex-1 ${
              hostCameras.length > 0 && hasSharedContent
                ? 'min-h-[480px]'
                : 'min-h-[320px] lg:min-h-[460px]'
            } lg:flex-none lg:h-[calc(100vh-160px)] bg-[#16181c] rounded-2xl border border-slate-800/80 relative overflow-hidden flex flex-col p-1.5 sm:p-2.5 gap-1.5 sm:gap-2.5 ${
              isContentFullscreen ? '!rounded-none !border-0 !p-0 !gap-1' : ''
            }`}
          >
            {/* Large screens and full screen: camera and document side by side. Small screens: stacked */}
            <div
              className={`flex-1 min-h-0 w-full flex ${isContentFullscreen ? 'gap-1' : 'gap-1.5 sm:gap-2.5'} ${
                showSideBySide
                  ? 'flex-row'
                  : isContentFullscreen
                  ? 'flex-col'
                  : 'flex-col lg:flex-row'
              }`}
            >
            {hostCameras.length > 0 && (
              <section
                className={`basis-0 min-h-0 min-w-0 grid auto-rows-fr gap-2 ${
                  hostCameras.length === 1
                    ? 'grid-cols-1'
                    : hasSharedContent
                    ? 'grid-cols-2 lg:grid-cols-1'
                    : 'grid-cols-2'
                }`}
                style={{ flexGrow: splitFileLarge ? 35 : faceEnlarged ? 2 : 1 }}
              >
                {hostCameras.map((camTile) => renderCameraCard(camTile))}
              </section>
            )}

            {(hasSharedContent || hostCameras.length === 0) && (
            <div
              style={splitFileLarge ? { flexGrow: 65 } : undefined}
              onDoubleClick={canWatchFullscreen ? toggleContentFullscreen : undefined}
              className={`flex-1 basis-0 min-w-0 flex items-center justify-center rounded-xl relative overflow-hidden ${
                hasActiveDocument || hasActiveScreenShare
                  ? 'w-full min-h-0 bg-[#060a14]'
                  : 'min-h-[180px] bg-black/40 border border-slate-800/80 p-3'
              }`}
            >
              {hasActiveDocument ? (
                renderDocumentStageContent()
              ) : hasActiveScreenShare ? (
                <div className="w-full h-full flex items-center justify-center relative">
                  {isScreenSharing ? (
                    // No preview of your own screen: it would repeat itself inside itself
                    <div className="text-center space-y-3 px-4">
                      <div className="w-16 h-16 rounded-full bg-emerald-600/20 text-emerald-400 flex items-center justify-center mx-auto">
                        <ScreenShare className="w-8 h-8" />
                      </div>
                      <p className="text-white text-base sm:text-lg font-bold">أنت تشارك شاشتك مع الطلاب</p>
                      <p className="text-slate-400 text-xs sm:text-sm">
                        الطلاب يشاهدون شاشتك الآن. انتقل إلى النافذة التي تريد عرضها.
                      </p>
                      <button
                        type="button"
                        onClick={() => stopScreenShare()}
                        className="h-10 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                      >
                        <ScreenShareOff className="w-4 h-4" />
                        <span>إيقاف المشاركة</span>
                      </button>
                    </div>
                  ) : (
                    <StudentStageVideo
                      fileUrl=""
                      liveStage={liveScreen}
                      sync={videoSyncState}
                      muted={screenMuted}
                      onNeedMute={() => setScreenMuted(true)}
                      className="w-full h-full object-contain rounded-lg bg-black"
                    />
                  )}
                  <div className="absolute top-2 right-2 flex items-center gap-2">
                    <span className="bg-emerald-600/90 text-white px-2.5 py-0.5 rounded-full text-[11px] font-bold">
                      {isScreenSharing ? 'أنت تشارك شاشتك الآن' : 'مشاركة الشاشة'}
                    </span>
                    {isScreenSharing ? (
                      <button
                        type="button"
                        onClick={() => stopScreenShare()}
                        className="bg-rose-600 hover:bg-rose-700 text-white px-2.5 py-0.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <ScreenShareOff className="w-3.5 h-3.5" />
                        <span>إيقاف المشاركة</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setScreenMuted((prev) => !prev)}
                        className="bg-slate-900/85 hover:bg-slate-800 text-white px-2.5 py-0.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        {screenMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                        <span>{screenMuted ? 'تشغيل الصوت' : 'كتم الصوت'}</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                !isTimerRunning && (
                  <div className="text-center space-y-2.5 sm:space-y-4 max-w-md mx-auto">
                    <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-full bg-[#2b2e35] text-slate-300 flex items-center justify-center mx-auto">
                      <Presentation className="w-8 h-8 text-blue-400" />
                    </div>
                    <div className="space-y-1">
                      <h2 className="text-base sm:text-xl font-extrabold text-white">
                        قاعة العرض المباشر
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-400">
                        {canControlStage
                          ? 'افتح ملف PDF أو Word أو Excel أو PowerPoint أو صورة أو فيديو لعرضه للطلاب مباشرة'
                          : 'بانتظار عرض ملف أو فيديو أو صورة من قبل المضيف أو المدرب'}
                      </p>
                    </div>
                    <div className="flex items-center justify-center gap-3 pt-1 flex-wrap">
                      <button
                        type="button"
                        onClick={toggleVideo}
                        className="h-10 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-sm transition cursor-pointer"
                      >
                        <Video className="w-4 h-4" />
                        <span>تشغيل الكاميرا</span>
                      </button>
                      {canShareScreen && (
                        <button
                          type="button"
                          onClick={startScreenShare}
                          className="h-10 px-4 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition cursor-pointer"
                        >
                          <ScreenShare className="w-4 h-4" />
                          <span>مشاركة الشاشة</span>
                        </button>
                      )}
                      {canControlStage && (
                        <label className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition cursor-pointer">
                          <Upload className="w-4 h-4" />
                          <span>{uploadingFile ? 'جاري الرفع...' : 'فتح ملف أو فيديو أو صورة'}</span>
                          <input
                            type="file"
                            onChange={(e) => handleFileUpload(e, true)}
                            className="hidden"
                            accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,.png,.jpg,.jpeg,.webp,.mp4,.webm,.mov,.ogg"
                          />
                        </label>
                      )}
                    </div>
                  </div>
                )
              )}
            </div>
            )}

            </div>

            {studentCameras.length > 0 && !isPhoneFullscreen && (
              <section
                className={
                  showAllStudents
                    ? 'absolute inset-0 z-20 bg-[#16181c] p-2 grid gap-2 content-start overflow-y-auto grid-cols-[repeat(auto-fill,minmax(150px,1fr))] lg:grid-cols-[repeat(auto-fill,minmax(220px,1fr))]'
                    : 'w-full shrink-0 flex gap-2 overflow-x-auto'
                }
                aria-label="كاميرات الطلاب"
              >
                {(studentCameras.length > 1 || showAllStudents) && (
                  <button
                    key="show-all"
                    type="button"
                    onClick={() => {
                      setShowAllStudents((prev) => !prev);
                      setExpandedCamKey('');
                    }}
                    className={`shrink-0 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                      showAllStudents ? 'col-span-full h-10' : 'flex-col w-16'
                    }`}
                  >
                    <LayoutGrid className="w-4 h-4" />
                    <span>{showAllStudents ? 'رجوع' : `الكل (${studentCameras.length})`}</span>
                  </button>
                )}
                {studentCameras.map((camTile) => renderCameraCard(camTile, true))}
              </section>
            )}

            {(canWatchFullscreen || hostCameras.length > 0) && (
              <div
                className={`absolute left-3 z-30 flex items-center gap-2 transition-opacity duration-300 ${
                  studentCameras.length > 0 && !showAllStudents && !isPhoneFullscreen ? 'bottom-[76px] sm:bottom-[104px]' : 'bottom-3'
                } ${isContentFullscreen && !controlsVisible ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
              >
              <button
                type="button"
                onClick={toggleContentFullscreen}
                title={isContentFullscreen ? 'الخروج من ملء الشاشة' : 'ملء الشاشة'}
                aria-label={isContentFullscreen ? 'الخروج من ملء الشاشة' : 'ملء الشاشة'}
                className="h-10 px-3 rounded-full bg-black/70 hover:bg-black/90 text-white border border-white/15 backdrop-blur-sm flex items-center gap-1.5 text-xs font-bold shadow-lg transition cursor-pointer"
              >
                {isContentFullscreen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
                <span className="hidden sm:inline">{isContentFullscreen ? 'تصغير' : 'ملء الشاشة'}</span>
              </button>
              {/* Upright phone: switch between sideways and upright by hand */}
              {isPhoneFullscreen && isPortrait && (
                <button
                  type="button"
                  onClick={() => setRotateSideways((prev) => !prev)}
                  title={isRotated ? 'عرض عمودي' : 'عرض أفقي'}
                  aria-label={isRotated ? 'عرض عمودي' : 'عرض أفقي'}
                  className="h-10 w-10 rounded-full bg-black/70 hover:bg-black/90 text-white border border-white/15 backdrop-blur-sm flex items-center justify-center shadow-lg transition cursor-pointer"
                >
                  <RotateCw className="w-5 h-5" />
                </button>
              )}
              </div>
            )}

            {/* The student's own name over the lesson: a copied picture shows who took it */}
            {!canControlStage && hasSharedContent && (
              <div className="absolute inset-0 z-[25] pointer-events-none overflow-hidden select-none" aria-hidden="true">
                <div className="absolute -inset-1/2 grid grid-cols-3 gap-x-16 gap-y-24 place-items-center -rotate-[25deg]">
                  {Array.from({ length: 24 }, (_, i) => (
                    <span key={i} className="text-white/[0.09] text-sm sm:text-base font-bold whitespace-nowrap">
                      {currentUser.name}
                      {currentUser.email ? ` · ${currentUser.email}` : ''}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {isAwayCovered && (
              <div className="absolute inset-0 z-40 bg-[#0b0d12] flex flex-col items-center justify-center gap-2 text-center px-6">
                <EyeOff className="w-8 h-8 text-slate-400" />
                <p className="text-white font-bold text-sm">محتوى الدرس مخفي</p>
                <p className="text-slate-400 text-xs">عد إلى هذه الصفحة لمتابعة الدرس.</p>
              </div>
            )}

            {isTimerRunning && (
              <div className="inset-0 absolute flex items-center justify-center pointer-events-none p-4 z-30">
                <div className="bg-slate-900/95 backdrop-blur-md border-2 border-blue-500/70 text-white px-7 py-5 rounded-3xl flex flex-col items-center gap-2 shadow-2xl text-center max-w-sm">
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

          {canControlStage && showHostToolbar && (
            <div className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3 text-xs shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-slate-700">المهمة والمؤقت:</span>
                  <Input
                    type="text"
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    placeholder="عنوان المهمة (اختياري)"
                    className="h-8 w-40 bg-slate-50 border-slate-200 text-xs text-slate-900 rounded-xl"
                  />
                  <select
                    value={timerMinutes}
                    onChange={(e) => setTimerMinutes(Number(e.target.value))}
                    className="bg-slate-50 border border-slate-200 rounded-xl px-2 py-1 text-slate-900 font-bold h-8"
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
                    className="bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 h-8 rounded-xl font-bold gap-1"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingAttendance ? 'animate-spin' : ''}`} />
                    تحديث الحضور
                  </Button>
                  <label className="cursor-pointer bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5 text-xs">
                    <Upload className="w-3.5 h-3.5" /> {uploadingFile ? 'جاري الرفع...' : 'رفع وعرض ملف/فيديو'}
                    <input
                      type="file"
                      onChange={(e) => handleFileUpload(e, true)}
                      className="hidden"
                      accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,.png,.jpg,.jpeg,.webp,.mp4,.webm,.mov,.ogg"
                    />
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
              <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3 space-y-2">
                <div className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-blue-600" />
                  حضور الطلاب ({attendanceSummary?.online_students_count ?? 0} متواجد الآن / {attendanceSummary?.total_students ?? 0} إجمالي)
                </div>
                {attendanceRecords.length === 0 ? (
                  <p className="text-[11px] text-slate-500">
                    لا يوجد طلاب مسجلون في سجل الحضور حتى الآن.
                  </p>
                ) : (
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-32 overflow-y-auto">
                    {attendanceRecords.map((item, idx) => (
                      <div
                        key={item._id || `${item.user_id}-${idx}`}
                        className="rounded-xl bg-white border border-slate-200 px-3 py-2 flex flex-col gap-0.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-900 truncate">{item.user_name}</span>
                          <span className={item.is_online ? 'text-emerald-600 text-[11px] font-bold' : 'text-slate-400 text-[11px]'}>
                            {item.is_online ? 'داخل الآن' : 'غادر'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          دخول: <bdi>{formatClockTime(item.joined_at)}</bdi>
                          {' · '}
                          خروج: <bdi>{item.left_at ? formatClockTime(item.left_at) : 'ما زال متواجداً'}</bdi>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </main>

      {showFocusPrompt && !canControlStage && (
        <div
          role="dialog"
          aria-labelledby="focus-mode-title"
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 w-[calc(100vw-2rem)] max-w-sm bg-white border border-slate-200 rounded-2xl shadow-2xl p-4 space-y-3"
        >
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <Target className="w-5 h-5" />
            </span>
            <div className="min-w-0 space-y-1">
              <h3 id="focus-mode-title" className="text-sm font-extrabold text-slate-900">
                فعّل وضع التركيز؟
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                يكتم تنبيهات المنصة والرسائل المنبثقة أثناء الدرس، وتعود تلقائياً عند مغادرة القاعة.
              </p>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                لكتم إشعارات التطبيقات الأخرى، فعّل «عدم الإزعاج» في هاتفك أو جهازك.
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => chooseFocusMode(true)}
              className="flex-1 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
            >
              تفعيل وضع التركيز
            </button>
            <button
              type="button"
              onClick={() => chooseFocusMode(false)}
              className="h-10 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
            >
              ليس الآن
            </button>
          </div>
        </div>
      )}

      {soundBlocked && (
        <button
          type="button"
          onClick={enableSound}
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 h-11 px-5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center gap-2 shadow-xl cursor-pointer"
        >
          <Volume2 className="w-5 h-5" />
          <span>اضغط لسماع صوت القاعة</span>
        </button>
      )}

      {showSessionInfoModal && (
        <div className="fixed bottom-20 right-4 z-40 w-72 bg-white border border-slate-200 rounded-2xl p-4 shadow-xl text-xs space-y-2">
          <div className="flex items-center justify-between font-extrabold text-slate-900">
            <span>تفاصيل الجلسة</span>
            <button type="button" onClick={() => setShowSessionInfoModal(false)} className="text-slate-400 hover:text-slate-700">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="text-slate-600 sm:hidden">المدة: <span className="font-mono font-bold text-slate-900">{formatElapsedDuration(elapsedSeconds)}</span></div>
          <div className="text-slate-600">العنوان: <span className="font-bold text-slate-900">{session?.title || 'القاعة التدريبية المباشرة'}</span></div>
          {canControlStage && session?.room_code && (
            <div className="text-slate-600">رمز الغرفة: <span className="font-mono font-bold text-blue-600">{session.room_code}</span></div>
          )}
          <div className="text-slate-600">الكاميرات المفتوحة: <span className="font-bold text-emerald-600">{openCameraMembers.length}</span></div>
          {hasActiveDocument && (
            <div className="text-blue-600 font-bold">يعرض الآن: {activeDocument.file_name}</div>
          )}
          {hasActiveScreenShare && (
            <div className="text-emerald-600 font-bold">مشاركة الشاشة نشطة الآن</div>
          )}
        </div>
      )}

      {incomingToastMsg && !isChatOpen && (
        <div className="fixed bottom-20 left-4 z-40 max-w-xs w-full bg-white border border-blue-200 rounded-2xl p-3.5 shadow-xl space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-blue-600 truncate">
              {incomingToastMsg.sender} ({roleLabelAr(incomingToastMsg.senderRole, incomingToastMsg.senderRole === 'admin' || incomingToastMsg.senderRole === 'trainer')})
            </span>
            <button
              type="button"
              onClick={() => setIncomingToastMsg(null)}
              className="text-slate-400 hover:text-slate-700"
              aria-label="إغلاق التنبيه"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-xs text-slate-700 line-clamp-2">{incomingToastMsg.text}</p>
          <div className="flex items-center justify-between pt-1">
            <span className="text-[10px] text-slate-400">{incomingToastMsg.time}</span>
            <button
              type="button"
              onClick={() => {
                setIsChatOpen(true);
                setUnreadCount(0);
                setIncomingToastMsg(null);
              }}
              className="text-[11px] font-bold text-blue-600 hover:underline"
            >
              فتح الرسالة والرد ←
            </button>
          </div>
        </div>
      )}

      {isChatOpen && (
        <div className="fixed bottom-20 left-4 z-50 w-[calc(100vw-2rem)] sm:w-96 h-[470px] max-h-[80vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
          <div className="p-3.5 border-b border-slate-200 bg-slate-50 font-extrabold text-xs flex items-center justify-between text-slate-900 shrink-0">
            <span className="flex items-center gap-2 text-blue-600">
              <MessageSquare className="w-4 h-4" /> دردشة الغرفة
            </span>
            <div className="flex items-center gap-2">
              {canControlStage && (
                <button
                  type="button"
                  onClick={() => {
                    const next = !isChatEnabled;
                    setIsChatEnabled(next);
                    updateSessionControls({ is_chat_enabled: next });
                  }}
                  title="فتح/قفل الدردشة للطلاب"
                  className="text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  {isChatEnabled ? <Eye className="w-4 h-4 text-emerald-600" /> : <EyeOff className="w-4 h-4 text-rose-500" />}
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsChatOpen(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="إغلاق الدردشة"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="flex-1 min-h-0 p-3 overflow-y-auto space-y-2.5 text-xs bg-slate-50/40">
            {chatMessages.map((msg, i) => (
              <div key={msg.id || i} className="bg-white p-2.5 rounded-xl border border-slate-200/80 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="font-extrabold text-blue-600">{msg.sender}</span>
                    {msg.senderRole === 'student' && (
                      <span className="mr-1.5 text-[10px] text-emerald-600 font-semibold">(طالب)</span>
                    )}
                    {(msg.senderRole === 'admin' || msg.senderRole === 'trainer') && (
                      <span className="mr-1.5 text-[10px] text-amber-600 font-semibold">(مضيف)</span>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-400">{msg.time}</span>
                </div>
                <div className="text-slate-700">{msg.text}</div>
                {msg.fileUrl && (
                  <a
                    href={resolveMediaUrl(msg.fileUrl)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-blue-600 hover:underline pt-0.5"
                  >
                    <FileText className="w-3 h-3" />
                    <span>{msg.fileName || 'فتح الملف المرفق'}</span>
                  </a>
                )}
              </div>
            ))}
          </div>
          <form onSubmit={sendChatMessage} className="p-3 border-t border-slate-200 bg-white flex items-center gap-2 shrink-0">
            <label
              title="إرسال ملف"
              className={`w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 flex items-center justify-center shrink-0 transition ${
                !isChatEnabled && !canControlStage ? 'opacity-40 pointer-events-none' : 'cursor-pointer'
              }`}
            >
              {uploadingFile ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
              ) : (
                <Paperclip className="w-3.5 h-3.5" />
              )}
              <input
                type="file"
                onChange={(e) => handleFileUpload(e, false)}
                disabled={!isChatEnabled && !canControlStage}
                className="hidden"
                accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,.png,.jpg,.jpeg,.webp,.mp4,.webm,.mov,.ogg"
              />
            </label>
            <Input
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              placeholder={isChatEnabled || canControlStage ? "اكتب سؤالك أو رسالتك..." : "الدردشة مقفلة من المدرب"}
              disabled={!isChatEnabled && !canControlStage}
              className="h-9 bg-slate-100 border-transparent text-xs text-slate-900 rounded-xl"
            />
            <Button type="submit" disabled={!isChatEnabled && !canControlStage} size="sm" className="bg-blue-600 hover:bg-blue-700 text-white h-9 px-3 rounded-xl shrink-0">
              <Send className="w-3.5 h-3.5" />
            </Button>
          </form>
        </div>
      )}

      <footer className="bg-white border-t border-slate-200/90 px-2 sm:px-6 pt-2.5 sm:pt-3 pb-[max(0.625rem,env(safe-area-inset-bottom))] flex items-center justify-between gap-1 sm:gap-3 shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => canControlStage && setShowHostToolbar((prev) => !prev)}
            title={canControlStage ? 'أدوات المضيف والمؤقت والتسجيل' : 'حماية الجلسة'}
            className={`hidden sm:flex w-10 h-10 rounded-full items-center justify-center transition cursor-pointer ${
              canControlStage && showHostToolbar
                ? 'bg-blue-100 text-blue-700'
                : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700'
            }`}
          >
            <Shield className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowParticipantsPanel((prev) => !prev)}
            title="إظهار/إخفاء المشاركين"
            className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center transition cursor-pointer ${
              showParticipantsPanel
                ? 'bg-blue-100 text-blue-700'
                : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700'
            }`}
          >
            <Users className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setIsChatOpen((prev) => !prev);
              setUnreadCount(0);
              setIncomingToastMsg(null);
            }}
            title="الرسائل"
            className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center transition relative cursor-pointer ${
              isChatOpen
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700'
            }`}
          >
            <MessageSquare className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="w-4 h-4 rounded-full bg-red-500 text-white text-[10px] font-extrabold flex items-center justify-center absolute -top-1 -right-1">
                {unreadCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={toggleRaiseHand}
            title="رفع اليد"
            className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center transition cursor-pointer ${
              isHandRaised
                ? 'bg-amber-100 text-amber-700 ring-1 ring-amber-300'
                : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700'
            }`}
          >
            <Hand className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-3">
          <button
            type="button"
            onClick={toggleAudio}
            title={isAudioOn ? 'كتم الميكروفون' : 'تشغيل الميكروفون'}
            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center transition cursor-pointer ${
              isAudioOn
                ? 'bg-slate-200/80 hover:bg-slate-300/80 text-slate-800'
                : 'bg-rose-100 hover:bg-rose-200 text-rose-600'
            }`}
          >
            {isAudioOn ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
          </button>
          <button
            type="button"
            onClick={toggleVideo}
            title={isVideoOn ? 'إيقاف الكاميرا' : 'تشغيل الكاميرا'}
            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center transition cursor-pointer ${
              isVideoOn
                ? 'bg-blue-600 hover:bg-blue-700 text-white'
                : 'bg-slate-200/80 hover:bg-slate-300/80 text-slate-800'
            }`}
          >
            {isVideoOn ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
          </button>
          {canShareScreen && (
            <button
              type="button"
              onClick={() => (isScreenSharing ? stopScreenShare() : startScreenShare())}
              title={isScreenSharing ? 'إيقاف مشاركة الشاشة' : 'مشاركة الشاشة'}
              className={`hidden sm:flex w-11 h-11 rounded-full items-center justify-center transition cursor-pointer ${
                isScreenSharing
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-slate-200/80 hover:bg-slate-300/80 text-slate-800'
              }`}
            >
              {isScreenSharing ? <ScreenShareOff className="w-5 h-5" /> : <ScreenShare className="w-5 h-5" />}
            </button>
          )}
          <button
            type="button"
            onClick={handleLeaveRoom}
            title="مغادرة القاعة"
            className="w-11 h-10 sm:w-12 sm:h-11 rounded-full bg-red-500 hover:bg-red-600 text-white flex items-center justify-center shadow-sm transition cursor-pointer"
          >
            <PhoneOff className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (canControlStage) {
                setShowHostToolbar((prev) => !prev);
              } else {
                setShowSessionInfoModal((prev) => !prev);
              }
            }}
            title={canControlStage ? 'أدوات المضيف والمؤقت والتسجيل' : 'المزيد'}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-slate-100 hover:bg-slate-200/80 text-slate-700 flex items-center justify-center transition cursor-pointer"
          >
            <MoreVertical className="w-4 h-4" />
          </button>
        </div>

        <div className="hidden md:flex items-center gap-2">
          {canControlStage && (
            <label
              title="فتح ملف أو فيديو أو عرض تقديمي على المنصة"
              className="h-9 px-3 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
            >
              <Presentation className="w-4 h-4" />
              <span>{uploadingFile ? 'جاري الرفع...' : 'عرض ملف / فيديو'}</span>
              <input
                type="file"
                onChange={(e) => handleFileUpload(e, true)}
                className="hidden"
                accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,.png,.jpg,.jpeg,.webp,.mp4,.webm,.mov,.ogg"
              />
            </label>
          )}
          <button
            type="button"
            onClick={() => setSpotlightMode((prev) => !prev)}
            title="تكبير صورة المدرب / تساوي الحجم"
            className={`w-9 h-9 rounded-xl flex items-center justify-center transition cursor-pointer ${
              spotlightMode ? 'bg-blue-100 text-blue-700' : 'hover:bg-slate-100 text-slate-700'
            }`}
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowSessionInfoModal((prev) => !prev)}
            title="معلومات الجلسة"
            className="w-9 h-9 rounded-xl hover:bg-slate-100 text-slate-700 flex items-center justify-center transition cursor-pointer"
          >
            <Info className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleToggleFullscreen}
            title="ملء الشاشة"
            className="w-9 h-9 rounded-xl hover:bg-slate-100 text-slate-700 flex items-center justify-center transition cursor-pointer"
          >
            {document.fullscreenElement ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>
        </div>
      </footer>
    </div>
  );
}
