import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { io } from 'socket.io-client';
import mammoth from 'mammoth';
import * as XLSX from 'xlsx';
import {
  Video, VideoOff, Mic, MicOff, MessageSquare,
  Clock, Play, Square, ShieldCheck, FileText, Send,
  Upload, Eye, EyeOff, Loader2, MonitorUp, MonitorOff,
  Users, RefreshCw, Search, UserPlus, Hand, Shield,
  LayoutGrid, Info, Maximize2, Minimize2, MoreVertical,
  PhoneOff, X, ChevronUp, ChevronDown, ChevronLeft, ChevronRight,
  Presentation, ZoomIn, ZoomOut, ExternalLink, Film, Table, Pause, Volume2, VolumeX
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/use-toast';

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/+$/, '');
const SOCKET_URL = API_URL.endsWith('/api') ? API_URL.slice(0, -4) : API_URL;

const RTC_CONFIG = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

const AVATAR_COLORS = [
  'bg-blue-600 text-white',
  'bg-purple-600 text-white',
  'bg-emerald-600 text-white',
  'bg-orange-500 text-white',
  'bg-teal-600 text-white',
  'bg-indigo-600 text-white',
];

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
  if (explicitType && explicitType !== 'none' && explicitType !== 'other') return explicitType;
  const target = `${fileName} ${fileUrl}`.toLowerCase();
  if (target.includes('.pdf')) return 'pdf';
  if (/\.(png|jpe?g|gif|webp|svg|bmp)(\?|$)/i.test(target)) return 'image';
  if (/\.(mp4|webm|ogg|mov|m4v)(\?|$)/i.test(target)) return 'video';
  if (/\.(ppt|pptx)(\?|$)/i.test(target)) return 'powerpoint';
  if (/\.(doc|docx)(\?|$)/i.test(target)) return 'word';
  if (/\.(xls|xlsx|csv)(\?|$)/i.test(target)) return 'excel';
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

function DocumentStageViewer({
  sessionId,
  token,
  activeDocument,
  displayedPage,
  isHost,
  hostPlaying,
  onHostPlayingChange,
  videoSyncState,
  onEmitVideoState,
  onTotalPagesDetected,
  onPageChange,
}) {
  const docType = inferDocType(
    activeDocument?.file_name,
    activeDocument?.file_url,
    activeDocument?.file_type
  );
  const fileUrl = activeDocument?.file_url || '';
  const zoomScale = (Number(activeDocument?.zoom) || 100) / 100;

  const pdfCanvasRef = useRef(null);
  const stageVideoRef = useRef(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState('');

  const [wordHtml, setWordHtml] = useState('');
  const [wordLoading, setWordLoading] = useState(false);
  const [wordError, setWordError] = useState('');

  const [sheetsData, setSheetsData] = useState([]);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [excelLoading, setExcelLoading] = useState(false);
  const [excelError, setExcelError] = useState('');

  const [studentMuted, setStudentMuted] = useState(false);

  const fetchDocumentArrayBuffer = useCallback(async () => {
    const proxyUrl = `${API_URL}/live-sessions/${sessionId}/document-content?url=${encodeURIComponent(fileUrl)}&name=${encodeURIComponent(activeDocument?.file_name || '')}`;
    try {
      const proxyRes = await fetch(proxyUrl, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (proxyRes.ok) {
        return await proxyRes.arrayBuffer();
      }
    } catch {
      // Fallback to direct fetch below
    }

    const directRes = await fetch(fileUrl);
    if (!directRes.ok) {
      throw new Error('تعذر تحميل الملف');
    }
    return await directRes.arrayBuffer();
  }, [sessionId, token, fileUrl, activeDocument?.file_name]);

  useEffect(() => {
    setPdfError('');
    setWordHtml('');
    setWordError('');
    setSheetsData([]);
    setActiveSheetIdx(0);
    setExcelError('');
    onHostPlayingChange?.(true);
  }, [fileUrl, docType, onHostPlayingChange]);

  useEffect(() => {
    if (docType !== 'video' || !stageVideoRef.current || isHost || !videoSyncState) return;
    const el = stageVideoRef.current;
    if (typeof videoSyncState.currentTime === 'number' && Math.abs(el.currentTime - videoSyncState.currentTime) > 1.25) {
      el.currentTime = videoSyncState.currentTime;
    }
    if (videoSyncState.isPlaying === false) {
      el.pause?.();
      onHostPlayingChange?.(false);
    } else if (videoSyncState.isPlaying === true) {
      el.play?.().catch(() => {});
      onHostPlayingChange?.(true);
    }
  }, [docType, isHost, videoSyncState, onHostPlayingChange]);

  useEffect(() => {
    if (docType !== 'pdf' || (!fileUrl && !sessionId)) return;

    let cancelled = false;
    let renderTask = null;

    const renderPdfPage = async () => {
      setPdfLoading(true);
      setPdfError('');
      try {
        const pdfjsLib = await loadPdfjs();
        const buffer = await fetchDocumentArrayBuffer();
        const loadingTask = pdfjsLib.getDocument({ data: buffer });
        const pdfDoc = await loadingTask.promise;
        if (cancelled) return;

        const numPages = pdfDoc.numPages || 1;
        onTotalPagesDetected?.(numPages);

        const safePage = Math.min(Math.max(1, Number(displayedPage) || 1), numPages);
        const pageObj = await pdfDoc.getPage(safePage);
        if (cancelled || !pdfCanvasRef.current) return;

        const viewport = pageObj.getViewport({ scale: 1.35 });
        const canvas = pdfCanvasRef.current;
        const context = canvas.getContext('2d');
        canvas.height = viewport.height;
        canvas.width = viewport.width;

        renderTask = pageObj.render({ canvasContext: context, viewport });
        await renderTask.promise;
      } catch {
        if (!cancelled) {
          setPdfError('تعذر عرض محتوى PDF مباشرة. يمكنك فتح الملف عبر زر "فتح".');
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
  }, [docType, fileUrl, sessionId, displayedPage, fetchDocumentArrayBuffer, onTotalPagesDetected]);

  useEffect(() => {
    if (docType !== 'word' || (!fileUrl && !sessionId)) return;
    let cancelled = false;

    const loadWordDoc = async () => {
      setWordLoading(true);
      setWordError('');
      try {
        const arrayBuffer = await fetchDocumentArrayBuffer();
        const result = await mammoth.convertToHtml({ arrayBuffer });
        if (!cancelled) {
          setWordHtml(result.value || '<p>لا يوجد نص ظاهر في المستند.</p>');
        }
      } catch {
        if (!cancelled) {
          setWordError('تعذر عرض محتوى Word مباشرة داخل المتصفح. يمكنك فتحه عبر زر "فتح".');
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
  }, [docType, fileUrl, sessionId, fetchDocumentArrayBuffer]);

  useEffect(() => {
    if (docType !== 'excel' || (!fileUrl && !sessionId)) return;
    let cancelled = false;

    const loadExcelSheet = async () => {
      setExcelLoading(true);
      setExcelError('');
      try {
        const arrayBuffer = await fetchDocumentArrayBuffer();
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
          setExcelError('تعذر عرض جدول البيانات مباشرة داخل المتصفح. يمكنك فتحه عبر زر "فتح".');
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
  }, [docType, fileUrl, sessionId, fetchDocumentArrayBuffer, onTotalPagesDetected]);

  if (!fileUrl) {
    return (
      <div className="text-center space-y-2 text-slate-300 text-xs">
        <FileText className="w-8 h-8 mx-auto text-blue-400" />
        <p className="font-bold">{activeDocument?.file_name || 'ملف مشترك'}</p>
        <p className="text-slate-400">رابط الملف غير متاح للمعاينة المباشرة.</p>
      </div>
    );
  }

  if (docType === 'image') {
    return (
      <img
        src={fileUrl}
        alt={activeDocument.file_name}
        style={{ transform: `scale(${zoomScale})`, transformOrigin: 'center center' }}
        className="max-h-full max-w-full object-contain rounded-lg transition-transform duration-150"
      />
    );
  }

  if (docType === 'video') {
    return (
      <div
        style={{ transform: `scale(${zoomScale})`, transformOrigin: 'center center' }}
        className="w-full h-full flex flex-col items-center justify-center gap-2.5 transition-transform duration-150"
      >
        <video
          ref={stageVideoRef}
          key={fileUrl}
          src={fileUrl}
          controls={isHost}
          muted={!isHost && studentMuted}
          autoPlay
          playsInline
          onPlay={() => {
            onHostPlayingChange?.(true);
            if (isHost && stageVideoRef.current) {
              onEmitVideoState?.({
                isPlaying: true,
                currentTime: stageVideoRef.current.currentTime || 0,
              });
            }
          }}
          onPause={() => {
            onHostPlayingChange?.(false);
            if (isHost && stageVideoRef.current) {
              onEmitVideoState?.({
                isPlaying: false,
                currentTime: stageVideoRef.current.currentTime || 0,
              });
            }
          }}
          onSeeked={() => {
            if (isHost && stageVideoRef.current) {
              onEmitVideoState?.({
                isPlaying: !stageVideoRef.current.paused,
                currentTime: stageVideoRef.current.currentTime || 0,
              });
            }
          }}
          className="max-h-[82%] max-w-full rounded-xl bg-black shadow-lg"
        />

        {!isHost && (
          <div className="flex items-center gap-2 bg-slate-900/90 border border-slate-700 rounded-full px-3.5 py-1 text-[11px] text-slate-200">
            <span className={`w-2 h-2 rounded-full ${hostPlaying ? 'bg-emerald-400' : 'bg-amber-400'}`} />
            <span>{hostPlaying ? 'الفيديو قيد التشغيل بواسطة المضيف' : 'الفيديو متوقف مؤقتاً بواسطة المضيف'}</span>
            <button
              type="button"
              onClick={() => setStudentMuted((prev) => !prev)}
              className="mr-1 px-2 py-0.5 rounded-full bg-slate-800 hover:bg-slate-700 text-white inline-flex items-center gap-1 cursor-pointer"
            >
              {studentMuted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-400" />}
              <span>{studentMuted ? 'تشغيل الصوت' : 'كتم الصوت'}</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  if (docType === 'pdf') {
    if (pdfError) {
      return (
        <div className="max-w-md w-full bg-slate-900 border border-slate-700 rounded-2xl p-6 text-center space-y-3">
          <FileText className="w-7 h-7 mx-auto text-blue-400" />
          <p className="text-xs text-slate-300">{pdfError}</p>
          <a
            href={fileUrl}
            target="_blank"
            rel="noreferrer"
            className="h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>فتح / تحميل الملف</span>
          </a>
        </div>
      );
    }

    return (
      <div className="relative w-full h-full flex items-center justify-center overflow-auto">
        {pdfLoading && (
          <div className="absolute inset-0 bg-slate-950/60 flex items-center justify-center z-10 rounded-lg">
            <div className="flex items-center gap-2 text-xs font-bold text-white bg-slate-900 px-3.5 py-2 rounded-xl border border-slate-700">
              <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
              <span>جاري تحميل صفحة PDF...</span>
            </div>
          </div>
        )}
        <canvas
          ref={pdfCanvasRef}
          style={{ transform: `scale(${zoomScale})`, transformOrigin: 'top center' }}
          className="max-w-full h-auto rounded-lg shadow-lg bg-white transition-transform duration-150"
        />
      </div>
    );
  }

  if (docType === 'word') {
    if (wordLoading) {
      return (
        <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
          <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
          <span>جاري قراءة محتوى مستند Word...</span>
        </div>
      );
    }
    if (wordError) {
      return (
        <div className="max-w-md w-full bg-slate-900 border border-slate-700 rounded-2xl p-6 text-center space-y-3">
          <FileText className="w-7 h-7 mx-auto text-blue-400" />
          <p className="text-xs text-slate-300">{wordError}</p>
          <a
            href={fileUrl}
            target="_blank"
            rel="noreferrer"
            className="h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>فتح / تحميل الملف</span>
          </a>
        </div>
      );
    }
    return (
      <div
        dir="auto"
        style={{ transform: `scale(${zoomScale})`, transformOrigin: 'top center' }}
        className="w-full h-full bg-white text-slate-900 rounded-xl p-5 sm:p-7 overflow-auto prose prose-sm max-w-none shadow transition-transform duration-150"
        dangerouslySetInnerHTML={{ __html: wordHtml }}
      />
    );
  }

  if (docType === 'excel') {
    if (excelLoading) {
      return (
        <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
          <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
          <span>جاري تحميل جدول البيانات...</span>
        </div>
      );
    }
    if (excelError || sheetsData.length === 0) {
      return (
        <div className="max-w-md w-full bg-slate-900 border border-slate-700 rounded-2xl p-6 text-center space-y-3">
          <Table className="w-7 h-7 mx-auto text-emerald-400" />
          <p className="text-xs text-slate-300">
            {excelError || 'لا توجد بيانات لعرضها في الجدول.'}
          </p>
          <a
            href={fileUrl}
            target="_blank"
            rel="noreferrer"
            className="h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>فتح / تحميل الملف</span>
          </a>
        </div>
      );
    }

    const currentSheet = sheetsData[Math.min(activeSheetIdx, sheetsData.length - 1)];
    return (
      <div className="w-full h-full flex flex-col gap-2 overflow-hidden">
        {sheetsData.length > 1 && (
          <div className="flex items-center gap-1.5 flex-wrap shrink-0">
            {sheetsData.map((sh, idx) => (
              <button
                key={`${sh.name}-${idx}`}
                type="button"
                onClick={() => {
                  setActiveSheetIdx(idx);
                  if (isHost) onPageChange?.(idx + 1);
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                  idx === activeSheetIdx
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {sh.name}
              </button>
            ))}
          </div>
        )}
        <div
          style={{ transform: `scale(${zoomScale})`, transformOrigin: 'top center' }}
          className="flex-1 bg-white text-slate-900 rounded-xl overflow-auto border border-slate-700 transition-transform duration-150"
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
    <div className="max-w-md w-full bg-slate-900 border border-slate-700 rounded-2xl p-6 text-center space-y-3">
      <Presentation className="w-8 h-8 mx-auto text-blue-400" />
      <div className="space-y-1">
        <h3 className="text-sm font-extrabold text-white">{activeDocument.file_name}</h3>
        <p className="text-xs text-slate-400">
          {docTypeLabelAr(docType)} — افتح الملف مباشرة لعرض الشرائح أو المحتوى.
        </p>
      </div>
      <a
        href={fileUrl}
        target="_blank"
        rel="noreferrer"
        className="h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
      >
        <ExternalLink className="w-3.5 h-3.5" />
        <span>فتح / تحميل الملف</span>
      </a>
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
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [userRole, setUserRole] = useState(currentUser.role);
  const [hasFullAccess, setHasFullAccess] = useState(false);

  const isHost = userRole !== 'student' && hasFullAccess;

  const [participantSearch, setParticipantSearch] = useState('');
  const [isParticipantsExpanded, setIsParticipantsExpanded] = useState(true);
  const [showParticipantsPanel, setShowParticipantsPanel] = useState(true);
  const [showHostToolbar, setShowHostToolbar] = useState(false);
  const [showSessionInfoModal, setShowSessionInfoModal] = useState(false);
  const [isHandRaised, setIsHandRaised] = useState(false);
  const [raisedHandsMap, setRaisedHandsMap] = useState({});
  const [spotlightMode, setSpotlightMode] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const stageContainerRef = useRef(null);

  const [activeDocument, setActiveDocument] = useState(null);
  const [studentFollowHost, setStudentFollowHost] = useState(true);
  const [studentLocalPage, setStudentLocalPage] = useState(1);
  const [hostPlaying, setHostPlaying] = useState(true);
  const [videoSyncState, setVideoSyncState] = useState({ isPlaying: true, currentTime: 0 });

  const [isVideoOn, setIsVideoOn] = useState(false);
  const [isAudioOn, setIsAudioOn] = useState(true);
  const localVideoRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const isVideoOnRef = useRef(false);
  const isAudioOnRef = useRef(true);
  const isScreenSharingRef = useRef(false);
  const isHostRef = useRef(false);

  useEffect(() => {
    isVideoOnRef.current = isVideoOn;
  }, [isVideoOn]);

  useEffect(() => {
    isAudioOnRef.current = isAudioOn;
  }, [isAudioOn]);

  useEffect(() => {
    isHostRef.current = isHost;
  }, [isHost]);

  const [remoteCameraStreams, setRemoteCameraStreams] = useState({});
  const remoteCamStreamsRef = useRef({});
  const remoteVideoElementsRef = useRef({});
  const camPeerConnectionsRef = useRef({});

  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [remoteScreenShare, setRemoteScreenShare] = useState(null);
  const [remoteScreenStream, setRemoteScreenStream] = useState(null);
  const screenVideoRef = useRef(null);
  const remoteScreenVideoRef = useRef(null);
  const screenStreamRef = useRef(null);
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

  const [sharedFiles, setSharedFiles] = useState([]);
  const [uploadingFile, setUploadingFile] = useState(false);

  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef(null);
  const recordedChunksRef = useRef([]);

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

  const getToken = () => {
    try {
      const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
      return userInfo.token || userInfo.accessToken || localStorage.getItem('token') || '';
    } catch {
      return localStorage.getItem('token') || '';
    }
  };

  const emitVideoStateToRoom = useCallback(
    (statePayload) => {
      if (!isHostRef.current || !socketRef.current || !id) return;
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
      setStudentLocalPage(1);
      return;
    }
    const docType = inferDocType(docState.file_name, docState.file_url, docState.file_type);
    const normalized = {
      is_presenting: true,
      presenter_name: docState.presenter_name || 'المدرب',
      file_url: docState.file_url || '',
      file_name: docState.file_name || 'ملف مشترك',
      file_type: docType,
      page: Math.max(1, Number(docState.page) || 1),
      total_pages: Math.max(1, Number(docState.total_pages) || (docType === 'image' || docType === 'video' ? 1 : 10)),
      zoom: Math.min(200, Math.max(60, Number(docState.zoom) || 100)),
      follow_host: docState.follow_host !== undefined ? Boolean(docState.follow_host) : true,
    };
    setActiveDocument(normalized);
    setStudentLocalPage(normalized.page);
    setHostPlaying(true);
    setVideoSyncState({ isPlaying: true, currentTime: 0 });
  }, []);

  const syncDocumentToBackendAndRoom = useCallback(
    async (nextDocPayload) => {
      if (!isHostRef.current || !id) return;

      if (socketRef.current) {
        socketRef.current.emit('session:document-state', {
          sessionId: id,
          active_document: nextDocPayload,
        });
      }

      try {
        const res = await fetch(`${API_URL}/live-sessions/${id}/document`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${getToken()}`,
          },
          body: JSON.stringify(nextDocPayload),
        });
        const data = await res.json();
        if (res.ok && data.data) {
          setSession(data.data);
        }
      } catch (err) {
        console.warn('تعذر مزامنة حالة المستند مع الخادم:', err);
      }
    },
    [id]
  );

  const handleTotalPagesDetected = useCallback(
    (detectedTotal) => {
      const safeTotal = Math.max(1, Number(detectedTotal) || 1);
      setActiveDocument((prev) => {
        if (!prev || !prev.is_presenting || prev.total_pages === safeTotal) return prev;
        const updated = {
          ...prev,
          total_pages: safeTotal,
          page: Math.min(prev.page || 1, safeTotal),
        };
        if (isHostRef.current) {
          syncDocumentToBackendAndRoom(updated);
        }
        return updated;
      });
    },
    [syncDocumentToBackendAndRoom]
  );

  const presentFileOnStage = useCallback(
    async (fileItem) => {
      if (!isHostRef.current || !fileItem) return;
      const docType = inferDocType(fileItem.name, fileItem.url, fileItem.fileType);
      const nextPayload = {
        is_presenting: true,
        presenter_name: currentUser.name || 'المدرب',
        file_url: fileItem.url || '',
        file_name: fileItem.name || 'ملف مشترك',
        file_type: docType,
        page: 1,
        total_pages: docType === 'image' || docType === 'video' ? 1 : 10,
        zoom: 100,
        follow_host: true,
      };
      applyDocumentState(nextPayload);
      await syncDocumentToBackendAndRoom(nextPayload);
      toast({
        title: 'تم فتح الملف على المنصة',
        description: `يعرض الآن "${nextPayload.file_name}" لجميع المشاركين.`,
      });
    },
    [applyDocumentState, currentUser.name, syncDocumentToBackendAndRoom]
  );

  const changePresentedPage = useCallback(
    async (targetPage) => {
      if (!activeDocument?.is_presenting) return;
      const safePage = Math.min(
        Math.max(1, Number(activeDocument.total_pages) || 1),
        Math.max(1, Number(targetPage) || 1)
      );

      if (!isHostRef.current) {
        setStudentFollowHost(false);
        setStudentLocalPage(safePage);
        return;
      }

      const updated = {
        ...activeDocument,
        page: safePage,
        is_presenting: true,
      };
      setActiveDocument(updated);
      setStudentLocalPage(safePage);
      await syncDocumentToBackendAndRoom(updated);
    },
    [activeDocument, syncDocumentToBackendAndRoom]
  );

  const changePresentedZoom = useCallback(
    async (delta) => {
      if (!activeDocument?.is_presenting) return;
      const nextZoom = Math.min(200, Math.max(60, (Number(activeDocument.zoom) || 100) + delta));
      const updated = {
        ...activeDocument,
        zoom: nextZoom,
        is_presenting: true,
      };
      setActiveDocument(updated);
      if (isHostRef.current) {
        await syncDocumentToBackendAndRoom(updated);
      }
    },
    [activeDocument, syncDocumentToBackendAndRoom]
  );

  const closePresentedDocument = useCallback(async () => {
    if (!isHostRef.current) {
      setActiveDocument(null);
      return;
    }
    const stopPayload = {
      is_presenting: false,
      file_url: activeDocument?.file_url || '',
      file_name: activeDocument?.file_name || '',
      file_type: activeDocument?.file_type || 'none',
      page: 1,
    };
    setActiveDocument(null);
    setStudentLocalPage(1);
    await syncDocumentToBackendAndRoom(stopPayload);
    toast({ title: 'تم إغلاق عرض الملف' });
  }, [activeDocument, syncDocumentToBackendAndRoom]);

  const setRemoteVideoElementRef = useCallback((userKey, el) => {
    if (!userKey) return;
    if (el) {
      remoteVideoElementsRef.current[userKey] = el;
      const stream = remoteCamStreamsRef.current[userKey];
      if (stream && el.srcObject !== stream) {
        el.srcObject = stream;
        el.play?.().catch(() => {});
      }
    } else {
      delete remoteVideoElementsRef.current[userKey];
    }
  }, []);

  const removeRemoteCameraStream = useCallback((userKey) => {
    if (!userKey) return;
    Object.keys(camPeerConnectionsRef.current).forEach((peerKey) => {
      if (peerKey.endsWith(`:${userKey}`)) {
        try {
          camPeerConnectionsRef.current[peerKey].close();
        } catch {
          // Ignore
        }
        delete camPeerConnectionsRef.current[peerKey];
      }
    });
    const existing = remoteCamStreamsRef.current[userKey];
    if (existing) {
      existing.getTracks().forEach((t) => t.stop());
      delete remoteCamStreamsRef.current[userKey];
    }
    if (remoteVideoElementsRef.current[userKey]) {
      remoteVideoElementsRef.current[userKey].srcObject = null;
    }
    setRemoteCameraStreams((prev) => {
      const next = { ...prev };
      delete next[userKey];
      return next;
    });
  }, []);

  const cleanupAllCameraConnections = useCallback(() => {
    Object.keys(camPeerConnectionsRef.current).forEach((key) => {
      try {
        camPeerConnectionsRef.current[key].close();
      } catch {
        // Ignore
      }
    });
    camPeerConnectionsRef.current = {};

    Object.keys(remoteCamStreamsRef.current).forEach((key) => {
      remoteCamStreamsRef.current[key].getTracks().forEach((t) => t.stop());
    });
    remoteCamStreamsRef.current = {};
    setRemoteCameraStreams({});
  }, []);

  const sendLocalCameraOfferToPeer = useCallback(
    async (targetSocketId, targetUserKey) => {
      const stream = mediaStreamRef.current;
      const videoTrack = stream?.getVideoTracks()?.[0];
      if (!videoTrack || !socketRef.current || !targetSocketId) return;

      const peerKey = `${targetSocketId}:${targetUserKey || ''}`;
      if (camPeerConnectionsRef.current[peerKey]) {
        camPeerConnectionsRef.current[peerKey].close();
      }

      const pc = new RTCPeerConnection(RTC_CONFIG);
      camPeerConnectionsRef.current[peerKey] = pc;

      stream.getTracks().forEach((track) => {
        pc.addTrack(track, stream);
      });

      pc.onicecandidate = (event) => {
        if (event.candidate && socketRef.current) {
          socketRef.current.emit('session:cam-ice', {
            sessionId: id,
            targetSocketId,
            sender_user_key: selfUserKey,
            candidate: event.candidate,
          });
        }
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      socketRef.current.emit('session:cam-offer', {
        sessionId: id,
        targetSocketId,
        sender_user_key: selfUserKey,
        sender_user_id: currentUser._id,
        sender_name: currentUser.name,
        sdp: pc.localDescription,
      });
    },
    [id, currentUser._id, currentUser.name, selfUserKey]
  );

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
      if (!isHostRef.current || !screenStreamRef.current || !socketRef.current || !viewerSocketId) return;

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
      } else {
        setActiveDocument(null);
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
            fileType: inferDocType(m.file_name, m.file_url, m.file_type),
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
            fileType: inferDocType(m.file_name, m.file_url, m.file_type),
            time: formatClockTime(m.sent_at),
          }))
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
    setUnreadCount(0);
    setIncomingToastMsg(null);
    cleanupPeerConnections();
    cleanupAllCameraConnections();
  }, [id, cleanupPeerConnections, cleanupAllCameraConnections]);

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
      socket.emit('session:request-cam-stream', {
        sessionId: id,
        viewer_key: selfUserKey,
        viewer_id: currentUser._id,
      });
      if (!isHostRef.current && sessionRef.current?.screen_share?.is_sharing) {
        socket.emit('session:request-screen-stream', {
          sessionId: id,
          viewer_id: currentUser._id,
          viewer_name: currentUser.name,
        });
      }
    });

    socket.on('session:message', (payload) => {
      const msg = payload?.message || payload;
      if (!msg) return;
      const msgId = String(msg._id || `${msg.sender_id}-${msg.sent_at}-${msg.text}`);
      const resolvedFileType = inferDocType(msg.file_name, msg.file_url, msg.file_type);

      if (msg.file_url || msg.file_name) {
        setSharedFiles((prev) => {
          if (prev.some((f) => f.url === msg.file_url && f.name === msg.file_name)) return prev;
          return [
            ...prev,
            {
              name: msg.file_name || 'ملف مشترك',
              size: msg.file_size_bytes ? `${(Number(msg.file_size_bytes) / 1024).toFixed(1)} KB` : '',
              url: msg.file_url,
              fileType: resolvedFileType,
            },
          ];
        });
      }

      const formatted = {
        id: msgId,
        sender: msg.sender_name || 'مشارك',
        senderRole: msg.sender_role || 'student',
        text: msg.text || (msg.file_name ? `ملف مرفق: ${msg.file_name}` : ''),
        fileUrl: msg.file_url || '',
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
        setActiveDocument(null);
        setStudentLocalPage(1);
        return;
      }
      setActiveDocument((prev) => {
        const nextDoc = {
          is_presenting: true,
          presenter_name: docState.presenter_name || prev?.presenter_name || 'المدرب',
          file_url: docState.file_url || prev?.file_url || '',
          file_name: docState.file_name || prev?.file_name || 'ملف مشترك',
          file_type: inferDocType(
            docState.file_name || prev?.file_name,
            docState.file_url || prev?.file_url,
            docState.file_type || prev?.file_type
          ),
          page: Math.max(1, Number(docState.page) || 1),
          total_pages: Math.max(1, Number(docState.total_pages) || prev?.total_pages || 1),
          zoom: Math.min(200, Math.max(60, Number(docState.zoom) || prev?.zoom || 100)),
          follow_host: docState.follow_host !== undefined ? Boolean(docState.follow_host) : true,
        };
        if (isHostRef.current || studentFollowHost || !prev || prev.file_url !== nextDoc.file_url) {
          setStudentLocalPage(nextDoc.page);
        }
        return nextDoc;
      });
    });

    socket.on('session:video-state', (payload) => {
      if (!payload) return;
      if (typeof payload.isPlaying === 'boolean') {
        setHostPlaying(payload.isPlaying);
      }
      setVideoSyncState({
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

    socket.on('session:request-cam-stream', ({ viewerSocketId, viewer_key } = {}) => {
      if (isVideoOnRef.current && mediaStreamRef.current?.getVideoTracks()?.length && viewerSocketId) {
        sendLocalCameraOfferToPeer(viewerSocketId, viewer_key);
      }
    });

    socket.on('session:cam-offer', async ({ fromSocketId, sender_user_key, sender_user_id, sdp } = {}) => {
      if (!fromSocketId || !sdp) return;
      const remoteKey = String(sender_user_key || sender_user_id || fromSocketId);
      if (remoteKey === selfUserKey) return;

      const peerKey = `${fromSocketId}:${remoteKey}`;
      if (camPeerConnectionsRef.current[peerKey]) {
        camPeerConnectionsRef.current[peerKey].close();
      }

      const pc = new RTCPeerConnection(RTC_CONFIG);
      camPeerConnectionsRef.current[peerKey] = pc;

      const inboundStream = new MediaStream();
      remoteCamStreamsRef.current[remoteKey] = inboundStream;
      setRemoteCameraStreams((prev) => ({ ...prev, [remoteKey]: inboundStream }));

      const vidEl = remoteVideoElementsRef.current[remoteKey];
      if (vidEl) {
        vidEl.srcObject = inboundStream;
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
        const el = remoteVideoElementsRef.current[remoteKey];
        if (el) {
          el.srcObject = inboundStream;
          el.play?.().catch(() => {});
        }
      };

      pc.onicecandidate = (event) => {
        if (event.candidate && socketRef.current) {
          socketRef.current.emit('session:cam-ice', {
            sessionId: id,
            targetSocketId: fromSocketId,
            sender_user_key: selfUserKey,
            candidate: event.candidate,
          });
        }
      };

      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      socket.emit('session:cam-answer', {
        sessionId: id,
        targetSocketId: fromSocketId,
        sender_user_key: selfUserKey,
        sdp: pc.localDescription,
      });
    });

    socket.on('session:cam-answer', async ({ fromSocketId, sender_user_key, sdp } = {}) => {
      if (!fromSocketId || !sdp) return;
      const peerKey = `${fromSocketId}:${sender_user_key || ''}`;
      const pc = camPeerConnectionsRef.current[peerKey] || Object.entries(camPeerConnectionsRef.current).find(([k]) => k.startsWith(`${fromSocketId}:`))?.[1];
      if (pc) {
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      }
    });

    socket.on('session:cam-ice', async ({ fromSocketId, sender_user_key, candidate } = {}) => {
      if (!fromSocketId || !candidate) return;
      const peerKey = `${fromSocketId}:${sender_user_key || ''}`;
      const pc = camPeerConnectionsRef.current[peerKey] || Object.entries(camPeerConnectionsRef.current).find(([k]) => k.startsWith(`${fromSocketId}:`))?.[1];
      if (pc) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch {
          // Ignore early candidate error
        }
      }
    });

    socket.on('session:screen-share', (payload) => {
      const shareState = payload?.screen_share || payload;
      if (!shareState) return;
      if (shareState.is_sharing) {
        setRemoteScreenShare(shareState);
        if (!isHostRef.current) {
          socket.emit('session:request-screen-stream', {
            sessionId: id,
            targetSocketId: payload?.presenterSocketId,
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
      if (isHostRef.current && isScreenSharingRef.current && viewerSocketId) {
        createHostOfferForViewer(viewerSocketId);
      }
    });

    socket.on('session:webrtc-offer', async ({ fromSocketId, sdp } = {}) => {
      if (isHostRef.current || !fromSocketId || !sdp) return;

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
      if (!isHostRef.current || !fromSocketId || !sdp) return;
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
      const key = String(payload?.user_key || payload?.user_id || '');
      if (key) {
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
      const key = String(payload?.user_key || payload?.user_id || '');
      if (key) {
        removeRemoteCameraStream(key);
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

      if (!camOpen && key !== selfUserKey) {
        removeRemoteCameraStream(key);
      } else if (camOpen && key !== selfUserKey && payload.socketId) {
        socket.emit('session:request-cam-stream', {
          sessionId: id,
          targetSocketId: payload.socketId,
          viewer_key: selfUserKey,
          viewer_id: currentUser._id,
        });
      }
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
      cleanupAllCameraConnections();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [
    isAuthorized,
    id,
    selfUserKey,
    currentUser._id,
    currentUser.name,
    userRole,
    studentFollowHost,
    applyTimerState,
    cleanupPeerConnections,
    cleanupAllCameraConnections,
    createHostOfferForViewer,
    showIncomingMessagePreview,
    sendLocalCameraOfferToPeer,
    removeRemoteCameraStream,
  ]);

  useEffect(() => {
    if (!isHost && remoteScreenShare?.is_sharing && remoteScreenVideoRef.current) {
      const activeStream = remoteScreenStream || remoteStreamRef.current;
      if (activeStream && remoteScreenVideoRef.current.srcObject !== activeStream) {
        remoteScreenVideoRef.current.srcObject = activeStream;
        remoteScreenVideoRef.current.play?.().catch(() => {});
      }
    }
  }, [isHost, remoteScreenShare, remoteScreenStream]);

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
    if (!isVideoOn || !mediaStreamRef.current) return;
    if (localVideoRef.current && localVideoRef.current.srcObject !== mediaStreamRef.current) {
      localVideoRef.current.srcObject = mediaStreamRef.current;
      localVideoRef.current.play?.().catch(() => {});
    }
  }, [isVideoOn, isScreenSharing, remoteScreenShare, activeDocument]);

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
        if (socketRef.current) {
          socketRef.current.emit('session:cam-ready', {
            sessionId: id,
            sender_user_key: selfUserKey,
            sender_user_id: currentUser._id,
            sender_name: currentUser.name,
          });
        }
      } catch {
        toast({ title: 'تعذر تشغيل الكاميرا', description: 'يرجى السماح بالوصول للكاميرا.', variant: 'destructive' });
      }
    } else {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getVideoTracks().forEach(track => track.stop());
        mediaStreamRef.current = null;
      }
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = null;
      }
      Object.keys(camPeerConnectionsRef.current).forEach((k) => {
        try {
          camPeerConnectionsRef.current[k].close();
        } catch {
          // Ignore
        }
        delete camPeerConnectionsRef.current[k];
      });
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
    toast({ title: next ? 'تم رفع اليد' : 'تم خفض اليد' });
  };

  const handleInvitePeople = () => {
    const pin = session?.room_code || roomCodeInput || '';
    const inviteText = pin
      ? `انضم إلى الاجتماع (${session?.title || 'MeetHub'}) — رمز الدخول: ${pin}`
      : window.location.href;
    navigator.clipboard?.writeText(inviteText).catch(() => {});
    toast({
      title: 'معلومات الدعوة',
      description: pin ? `تم نسخ رمز الدخول (${pin}) للحافظة.` : 'تم نسخ رابط الجلسة للحافظة.',
    });
  };

  const handleToggleFullscreen = () => {
    const target = stageContainerRef.current || document.documentElement;
    if (!document.fullscreenElement) {
      target.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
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
        video: {
          selfBrowserSurface: 'exclude',
          frameRate: { ideal: 30, max: 30 }
        },
        audio: false
      });

      const [videoTrack] = stream.getVideoTracks();
      const settings = videoTrack?.getSettings?.() || {};
      const trackLabel = String(videoTrack?.label || '').toLowerCase();
      const classroomTitle = String(session?.title || '').trim().toLowerCase();

      const isCurrentClassroomSurface =
        settings.displaySurface !== 'monitor' &&
        (
          trackLabel.includes(`/classroom/${id}`) ||
          trackLabel.includes('localhost:5173') ||
          trackLabel.includes('meethub') ||
          (classroomTitle && trackLabel.includes(classroomTitle))
        );

      if (isCurrentClassroomSurface) {
        stream.getTracks().forEach((track) => track.stop());
        toast({
          title: 'اختر نافذة أو تبويباً آخر فقط',
          description: 'تم منع مشاركة نافذة القاعة نفسها لتجنب التكرار اللانهائي. اختر نافذة أو تبويباً آخر.',
          variant: 'destructive'
        });
        return;
      }

      const normalizedType =
        settings.displaySurface === 'window' || settings.displaySurface === 'browser'
          ? settings.displaySurface
          : 'screen';

      await syncScreenShareBackend(true, normalizedType);

      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      screenStreamRef.current = stream;
      setRemoteScreenShare(null);
      setIsScreenSharing(true);

      if (screenVideoRef.current) {
        screenVideoRef.current.srcObject = stream;
      }

      if (isVideoOn && mediaStreamRef.current) {
        emitMediaState(true, isAudioOn);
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

      toast({
        title: 'بدأت مشاركة الشاشة',
        description: 'الشاشة مشتركة الآن ويمكن للمضيف والطلاب إبقاء الكاميرات مفتوحة.'
      });
    } catch (err) {
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((track) => track.stop());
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

  const handleFileUpload = async (e, openImmediatelyOnStage = false) => {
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
      const fileType = inferDocType(fileName, fileUrl, saved.file_type);
      const fileEntry = {
        name: fileName,
        size: `${(file.size / 1024).toFixed(1)} KB`,
        url: fileUrl,
        fileType,
      };

      setSharedFiles((prev) => [...prev, fileEntry]);

      const msgPayload = {
        id: String(saved._id || `file-${Date.now()}`),
        sender: saved.sender_name || currentUser.name || 'المدرب',
        senderRole: saved.sender_role || userRole,
        text: `شارك ملفاً: ${fileName}`,
        fileUrl,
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
            _id: msgPayload.id,
            sender_name: msgPayload.sender,
            sender_role: msgPayload.senderRole,
            text: msgPayload.text,
            file_url: fileUrl,
            file_name: fileName,
            file_type: fileType,
            sent_at: saved.sent_at || new Date().toISOString(),
          },
        });
      }

      if (openImmediatelyOnStage) {
        await presentFileOnStage(fileEntry);
      } else {
        toast({ title: 'تم رفع الملف بنجاح', description: `الملف "${fileName}" متاح الآن للعرض على المنصة.` });
      }
    } catch (err) {
      toast({ title: 'خطأ في الرفع', description: err.message, variant: 'destructive' });
    } finally {
      setUploadingFile(false);
      e.target.value = '';
    }
  };

  const handleLeaveRoom = async () => {
    await stopScreenShare(false);
    cleanupAllCameraConnections();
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
      <div className="min-h-screen bg-[#f1f3f6] flex items-center justify-center p-4 text-right" dir="rtl">
        <div className="bg-white rounded-3xl border border-slate-200 max-w-md w-full p-8 shadow-sm space-y-6">
          <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
            <ShieldCheck className="w-7 h-7" />
          </div>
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
        isMemberHost: isHost,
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
  const hasActiveScreenShare = Boolean(isScreenSharing || remoteScreenShare?.is_sharing);
  const hasActiveDocument = Boolean(activeDocument?.is_presenting);
  const displayedPage = isHost || studentFollowHost
    ? (activeDocument?.page || 1)
    : studentLocalPage;

  const renderDocumentStageContent = () => {
    if (!activeDocument?.is_presenting) return null;

    const docType = inferDocType(
      activeDocument.file_name,
      activeDocument.file_url,
      activeDocument.file_type
    );
    const hasPagination = docType === 'pdf' || docType === 'excel' || docType === 'powerpoint';

    return (
      <div className="w-full h-full flex flex-col bg-[#1b1e24] rounded-xl border border-slate-700/80 overflow-hidden">
        <div className="bg-[#252932] border-b border-slate-700/80 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-100">
          <div className="flex items-center gap-2 min-w-0">
            {docType === 'video' ? (
              <Film className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <Presentation className="w-4 h-4 text-blue-400 shrink-0" />
            )}
            <span className="font-bold truncate max-w-[200px] sm:max-w-[280px]">
              {activeDocument.file_name}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 text-[10px] font-bold shrink-0">
              {docTypeLabelAr(docType)}
            </span>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {isHost && docType === 'video' && (
              <button
                type="button"
                onClick={() => {
                  const nextPlaying = !hostPlaying;
                  setHostPlaying(nextPlaying);
                  setVideoSyncState((prev) => ({ ...prev, isPlaying: nextPlaying }));
                  emitVideoStateToRoom({ isPlaying: nextPlaying });
                }}
                className="h-7 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1 text-[11px] font-bold cursor-pointer"
              >
                {hostPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{hostPlaying ? 'إيقاف الفيديو' : 'تشغيل الفيديو'}</span>
              </button>
            )}

            {hasPagination && (
              <>
                <button
                  type="button"
                  onClick={() => changePresentedPage(displayedPage + 1)}
                  title="الصفحة التالية"
                  className="h-7 px-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white flex items-center gap-1 text-[11px] font-bold cursor-pointer"
                >
                  <span>التالي</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>

                <span className="px-2 py-0.5 rounded-lg bg-slate-900/80 text-slate-200 font-mono text-[11px]">
                  صفحة {displayedPage} / {activeDocument.total_pages || 1}
                </span>

                <button
                  type="button"
                  onClick={() => changePresentedPage(displayedPage - 1)}
                  disabled={displayedPage <= 1}
                  title="الصفحة السابقة"
                  className="h-7 px-2 rounded-lg bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-white flex items-center gap-1 text-[11px] font-bold cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>السابق</span>
                </button>
              </>
            )}

            {!isHost && !studentFollowHost && hasPagination && (
              <button
                type="button"
                onClick={() => {
                  setStudentFollowHost(true);
                  setStudentLocalPage(activeDocument.page || 1);
                }}
                className="h-7 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
              >
                متابعة المضيف
              </button>
            )}

            <button
              type="button"
              onClick={() => changePresentedZoom(15)}
              title="تكبير"
              className="w-7 h-7 rounded-lg bg-slate-700 hover:bg-slate-600 text-white flex items-center justify-center cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <span className="text-[11px] font-mono text-slate-300 w-10 text-center">
              {activeDocument.zoom || 100}%
            </span>
            <button
              type="button"
              onClick={() => changePresentedZoom(-15)}
              title="تصغير"
              className="w-7 h-7 rounded-lg bg-slate-700 hover:bg-slate-600 text-white flex items-center justify-center cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>

            {activeDocument.file_url && (
              <a
                href={activeDocument.file_url}
                target="_blank"
                rel="noreferrer"
                title="فتح في نافذة جديدة"
                className="h-7 px-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-blue-300 inline-flex items-center gap-1 text-[11px] font-bold"
              >
                <ExternalLink className="w-3 h-3" />
                <span>فتح</span>
              </a>
            )}

            {isHost && (
              <button
                type="button"
                onClick={closePresentedDocument}
                className="h-7 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
              >
                إغلاق العرض
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 min-h-[260px] bg-slate-950/70 overflow-auto flex items-center justify-center p-3">
          <DocumentStageViewer
            sessionId={id}
            token={getToken()}
            activeDocument={activeDocument}
            displayedPage={displayedPage}
            isHost={isHost}
            hostPlaying={hostPlaying}
            onHostPlayingChange={setHostPlaying}
            videoSyncState={videoSyncState}
            onEmitVideoState={emitVideoStateToRoom}
            onTotalPagesDetected={handleTotalPagesDetected}
            onPageChange={changePresentedPage}
          />
        </div>
      </div>
    );
  };

  const renderCameraCard = (camTile, compact = false) => {
    const hasRemoteStream = Boolean(remoteCameraStreams[camTile.key]);
    return (
      <div
        key={camTile.key}
        className={`relative w-full ${
          compact ? 'aspect-video max-h-[135px]' : 'aspect-video max-h-[195px]'
        } bg-slate-900 rounded-xl border border-slate-700/80 overflow-hidden flex items-center justify-center shadow-sm`}
      >
        {camTile.isSelf && isVideoOn ? (
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-cover"
          />
        ) : (
          <>
            <video
              ref={(el) => setRemoteVideoElementRef(camTile.key, el)}
              autoPlay
              playsInline
              className={`w-full h-full object-cover ${hasRemoteStream ? 'block' : 'hidden'}`}
            />
            {!hasRemoteStream && (
              <div className="flex flex-col items-center gap-1 text-slate-300 text-[11px] px-2 text-center">
                <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
                <span>جاري تحميل بث كاميرا {camTile.name}...</span>
              </div>
            )}
          </>
        )}

        <div className="absolute bottom-1.5 right-1.5 bg-black/75 text-white px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1">
          <span className="truncate max-w-[105px]">{camTile.name}</span>
          <span className="text-[9px] text-emerald-400">
            • {roleLabelAr(camTile.role, camTile.isMemberHost)}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#f1f3f6] text-slate-900 flex flex-col justify-between text-right select-none" dir="rtl">
      <header className="bg-white border-b border-slate-200/80 px-4 sm:px-6 h-14 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm">
            <Video className="w-5 h-5" />
          </div>
          <span className="font-extrabold text-base sm:text-lg tracking-tight text-slate-900">
            MeetHub
          </span>
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-700 text-xs font-bold">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>اجتماع نشط</span>
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="px-3 py-1.5 rounded-full bg-slate-100 border border-slate-200/70 text-slate-700 text-xs font-mono font-bold flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-slate-500" />
            <span>{formatElapsedDuration(elapsedSeconds)}</span>
          </div>

          <button
            type="button"
            onClick={() => setShowSessionInfoModal((prev) => !prev)}
            className={`w-9 h-9 rounded-full font-extrabold text-xs flex items-center justify-center shadow-sm cursor-pointer ${getAvatarColorClass(currentUser.name || selfUserKey)}`}
            title={currentUser.name}
          >
            {(currentUser.name || 'م').slice(0, 1).toUpperCase()}
          </button>
        </div>
      </header>

      <main className="flex-1 flex flex-col lg:flex-row gap-3.5 p-3 sm:p-4 min-h-0">
        {showParticipantsPanel && (
          <aside className="w-full lg:w-[290px] xl:w-[310px] bg-white rounded-2xl border border-slate-200/90 shadow-xs p-3.5 flex flex-col justify-between gap-3 shrink-0">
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

            <button
              type="button"
              onClick={handleInvitePeople}
              className="w-full h-10 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-800 text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <UserPlus className="w-4 h-4 text-slate-600" />
              <span>دعوة أشخاص</span>
            </button>
          </aside>
        )}

        <div className="flex-1 flex flex-col gap-3 min-w-0">
          <div
            ref={stageContainerRef}
            className="flex-1 bg-[#16181c] rounded-2xl border border-slate-800/80 relative overflow-hidden flex flex-col lg:flex-row min-h-[380px] sm:min-h-[450px] p-3.5 gap-3.5"
          >
            <div className="flex-1 min-h-[260px] flex items-center justify-center bg-black/40 rounded-xl border border-slate-800/80 relative overflow-hidden p-3">
              {hasActiveDocument ? (
                renderDocumentStageContent()
              ) : hasActiveScreenShare ? (
                <div className="w-full h-full flex items-center justify-center relative">
                  {isScreenSharing ? (
                    <video
                      ref={screenVideoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-full object-contain rounded-lg"
                    />
                  ) : (
                    <video
                      ref={remoteScreenVideoRef}
                      autoPlay
                      playsInline
                      muted
                      controls
                      className="w-full h-full object-contain rounded-lg"
                    />
                  )}
                  <span className="absolute top-2 right-2 bg-emerald-600/90 text-white px-2.5 py-0.5 rounded-full text-[11px] font-bold">
                    مشاركة الشاشة نشطة
                  </span>
                </div>
              ) : (
                !isTimerRunning && (
                  <div className="text-center space-y-4 max-w-md mx-auto">
                    <div className="w-16 h-16 rounded-full bg-[#2b2e35] text-slate-300 flex items-center justify-center mx-auto">
                      <Presentation className="w-8 h-8 text-blue-400" />
                    </div>
                    <div className="space-y-1">
                      <h2 className="text-lg sm:text-xl font-extrabold text-white">
                        قاعة العرض المباشر
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-400">
                        افتح ملف PDF أو Word أو Excel أو PowerPoint أو صورة أو فيديو لمتابعة الطلاب مباشرة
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

                      {isHost && (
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

                    {isHost && sharedFiles.length > 0 && (
                      <div className="pt-2 space-y-1.5 text-right">
                        <div className="text-[11px] font-bold text-slate-400">الملفات المرفوعة مسبقاً (اضغط للعرض):</div>
                        <div className="flex flex-wrap gap-1.5 justify-center">
                          {sharedFiles.slice(-5).map((f, i) => (
                            <button
                              key={`${f.name}-${i}`}
                              type="button"
                              onClick={() => presentFileOnStage(f)}
                              className="px-2.5 py-1 rounded-lg bg-[#252932] hover:bg-[#313642] border border-slate-700 text-slate-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <FileText className="w-3 h-3 text-blue-400" />
                              <span className="truncate max-w-[140px]">{f.name}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )
              )}

              {isTimerRunning && (
                <div className="inset-0 absolute flex items-center justify-center pointer-events-none p-4 z-20">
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

            {openCameraMembers.length > 0 && (
              <section className="w-full lg:w-[270px] xl:w-[295px] bg-[#1e2127] rounded-xl border border-slate-700/80 p-3 flex flex-col gap-2.5 shrink-0 max-h-[420px] lg:max-h-none overflow-y-auto">
                <div className="flex items-center justify-between text-xs font-extrabold text-slate-200 pb-1 border-b border-slate-700/70">
                  <span className="flex items-center gap-1.5">
                    <Video className="w-3.5 h-3.5 text-blue-400" />
                    <span>الكاميرات المفتوحة ({openCameraMembers.length})</span>
                  </span>
                </div>

                <div
                  className={`grid gap-2.5 ${
                    spotlightMode || openCameraMembers.length === 1
                      ? 'grid-cols-1'
                      : 'grid-cols-2 lg:grid-cols-1'
                  }`}
                >
                  {openCameraMembers.map((camTile) => renderCameraCard(camTile, true))}
                </div>
              </section>
            )}
          </div>

          {isHost && showHostToolbar && (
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

      {showSessionInfoModal && (
        <div className="fixed bottom-20 right-4 z-40 w-72 bg-white border border-slate-200 rounded-2xl p-4 shadow-xl text-xs space-y-2">
          <div className="flex items-center justify-between font-extrabold text-slate-900">
            <span>تفاصيل الجلسة</span>
            <button type="button" onClick={() => setShowSessionInfoModal(false)} className="text-slate-400 hover:text-slate-700">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="text-slate-600">العنوان: <span className="font-bold text-slate-900">{session?.title || 'القاعة التدريبية المباشرة'}</span></div>
          {isHost && session?.room_code && (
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
        <div className="fixed bottom-20 left-4 z-50 w-[calc(100vw-2rem)] sm:w-96 h-[470px] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
          <div className="p-3.5 border-b border-slate-200 bg-slate-50 font-extrabold text-xs flex items-center justify-between text-slate-900">
            <span className="flex items-center gap-2 text-blue-600">
              <MessageSquare className="w-4 h-4" /> دردشة الغرفة
            </span>

            <div className="flex items-center gap-2">
              {isHost && (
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

          {sharedFiles.length > 0 && (
            <div className="p-2.5 bg-slate-50 border-b border-slate-200 space-y-1.5 text-xs">
              <div className="font-bold text-slate-500 text-[10px]">الملفات المشتركة:</div>
              {sharedFiles.map((file, idx) => (
                <div key={idx} className="flex items-center justify-between gap-1.5 p-1.5 rounded-lg bg-white border border-slate-200 text-blue-600">
                  <a href={file.url} target="_blank" rel="noreferrer" className="truncate flex items-center gap-1 min-w-0 hover:underline">
                    <FileText className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{file.name}</span>
                  </a>
                  {isHost && (
                    <button
                      type="button"
                      onClick={() => presentFileOnStage(file)}
                      className="px-2 py-0.5 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 text-[10px] font-bold shrink-0 cursor-pointer"
                    >
                      عرض
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="flex-1 p-3 overflow-y-auto space-y-2.5 text-xs bg-slate-50/40">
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
                  <div className="flex items-center gap-2 pt-0.5">
                    <a
                      href={msg.fileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-blue-600 hover:underline"
                    >
                      <FileText className="w-3 h-3" />
                      <span>{msg.fileName || 'فتح الملف المرفق'}</span>
                    </a>
                    {isHost && (
                      <button
                        type="button"
                        onClick={() =>
                          presentFileOnStage({
                            name: msg.fileName || 'ملف مرفق',
                            url: msg.fileUrl,
                            fileType: msg.fileType,
                          })
                        }
                        className="text-[10px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2 py-0.5 rounded cursor-pointer"
                      >
                        عرض على المنصة
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          <form onSubmit={sendChatMessage} className="p-3 border-t border-slate-200 bg-white flex gap-2">
            <Input
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              placeholder={isChatEnabled || isHost ? "اكتب سؤالك أو رسالتك..." : "الدردشة مقفلة من المدرب"}
              disabled={!isChatEnabled && !isHost}
              className="h-9 bg-slate-100 border-transparent text-xs text-slate-900 rounded-xl"
            />
            <Button type="submit" disabled={!isChatEnabled && !isHost} size="sm" className="bg-blue-600 hover:bg-blue-700 text-white h-9 px-3 rounded-xl">
              <Send className="w-3.5 h-3.5" />
            </Button>
          </form>
        </div>
      )}

      <footer className="bg-white border-t border-slate-200/90 px-4 sm:px-6 py-3 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => isHost && setShowHostToolbar((prev) => !prev)}
            title={isHost ? 'أدوات المضيف والمؤقت والتسجيل' : 'حماية الجلسة'}
            className={`w-10 h-10 rounded-full flex items-center justify-center transition cursor-pointer ${
              isHost && showHostToolbar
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
            className={`w-10 h-10 rounded-full flex items-center justify-center transition cursor-pointer ${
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
            className={`w-10 h-10 rounded-full flex items-center justify-center transition relative cursor-pointer ${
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
            className={`w-10 h-10 rounded-full flex items-center justify-center transition cursor-pointer ${
              isHandRaised
                ? 'bg-amber-100 text-amber-700 ring-1 ring-amber-300'
                : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700'
            }`}
          >
            <Hand className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={toggleAudio}
            title={isAudioOn ? 'كتم الميكروفون' : 'تشغيل الميكروفون'}
            className={`w-11 h-11 rounded-full flex items-center justify-center transition cursor-pointer ${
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
            className={`w-11 h-11 rounded-full flex items-center justify-center transition cursor-pointer ${
              isVideoOn
                ? 'bg-blue-600 hover:bg-blue-700 text-white'
                : 'bg-slate-200/80 hover:bg-slate-300/80 text-slate-800'
            }`}
          >
            {isVideoOn ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={handleLeaveRoom}
            title="مغادرة القاعة"
            className="w-12 h-11 rounded-full bg-red-500 hover:bg-red-600 text-white flex items-center justify-center shadow-sm transition cursor-pointer"
          >
            <PhoneOff className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (isHost) {
                setShowHostToolbar((prev) => !prev);
              } else {
                setShowSessionInfoModal((prev) => !prev);
              }
            }}
            title={isHost ? 'أدوات المضيف والمؤقت والتسجيل' : 'المزيد'}
            className="w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200/80 text-slate-700 flex items-center justify-center transition cursor-pointer"
          >
            <MoreVertical className="w-4 h-4" />
          </button>
        </div>

        <div className="hidden sm:flex items-center gap-2">
          {isHost && (
            <>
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

              <button
                type="button"
                onClick={toggleScreenShare}
                title={isScreenSharing ? 'إيقاف مشاركة الشاشة' : 'مشاركة الشاشة'}
                className={`h-9 px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  isScreenSharing
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700'
                }`}
              >
                {isScreenSharing ? <MonitorOff className="w-4 h-4" /> : <MonitorUp className="w-4 h-4" />}
                <span>{isScreenSharing ? 'إيقاف المشاركة' : 'مشاركة الشاشة'}</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setSpotlightMode((prev) => !prev)}
            title="تبديل عرض الشبكة / التركيز"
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