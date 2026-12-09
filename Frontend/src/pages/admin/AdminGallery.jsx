import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus, Trash2, Video, Pencil, X, Search, Image as ImageIcon, UploadCloud, Loader2, Play,
  CheckCircle2, AlertCircle, Images, Check, RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/+$/, '');
const LOCALE = 'ar-EG-u-nu-latn';
const MAX_IMAGE_MB = 10;
const MAX_VIDEO_MB = 200;

const getToken = () => {
  try {
    const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
    return userInfo.token || localStorage.getItem('token') || '';
  } catch {
    return localStorage.getItem('token') || '';
  }
};

const idOf = (v) => String(v?._id || v?.id || v || '');

const fetchGalleryItems = async () => {
  const res = await fetch(`${API_URL}/gallery`);
  if (!res.ok) throw new Error('فشل في جلب عناصر المعرض');
  const data = await res.json();
  return Array.isArray(data) ? data : data.items || data.data || [];
};

// XHR instead of fetch so large videos show real upload progress
const uploadWithProgress = (method, url, formData, onProgress) =>
  new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    xhr.setRequestHeader('Authorization', `Bearer ${getToken()}`);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      let data = {};
      try { data = JSON.parse(xhr.responseText || '{}'); } catch { /* not JSON */ }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(new Error(data.message || 'تعذر حفظ العنصر، حاول مرة أخرى.'));
    };
    xhr.onerror = () => reject(new Error('تعذر الاتصال بالخادم.'));
    xhr.send(formData);
  });

const deleteGalleryItem = async (id) => {
  const res = await fetch(`${API_URL}/gallery/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${getToken()}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'فشل في حذف العنصر');
  return data;
};

const isVideoItem = (g) => g.media_type === 'video' || /\.(mp4|webm|ogg|mov)(\?|$)/i.test(g.media_url || '');

const fmtSize = (bytes) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

const fmtDate = (iso) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' });
};

const checkFile = (file) => {
  if (!file) return '';
  const isImage = file.type.startsWith('image/');
  const isVideo = file.type.startsWith('video/');
  if (!isImage && !isVideo) return 'الملف يجب أن يكون صورة أو فيديو.';
  const maxMb = isVideo ? MAX_VIDEO_MB : MAX_IMAGE_MB;
  if (file.size > maxMb * 1024 * 1024) return `حجم ${isVideo ? 'الفيديو' : 'الصورة'} يجب ألا يتجاوز ${maxMb} MB.`;
  return '';
};

// Drop zone with a preview of the chosen file (or the current media when editing)
function MediaPicker({ file, onFile, currentItem, error }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const previewUrl = useMemo(() => (file ? URL.createObjectURL(file) : ''), [file]);
  useEffect(() => () => previewUrl && URL.revokeObjectURL(previewUrl), [previewUrl]);

  const pick = (f) => f && onFile(f);
  const showUrl = previewUrl || currentItem?.media_url || '';
  const showVideo = file ? file.type.startsWith('video/') : currentItem ? isVideoItem(currentItem) : false;

  return (
    <div className="space-y-1.5">
      <input
        ref={inputRef}
        type="file"
        accept="image/*,video/*"
        className="hidden"
        onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }}
      />
      {showUrl ? (
        <div className="relative rounded-2xl overflow-hidden border border-border/60 bg-slate-900">
          {showVideo ? (
            <video src={showUrl} controls className="w-full h-52 object-contain bg-black" />
          ) : (
            <img src={showUrl} alt="" className="w-full h-52 object-contain" />
          )}
          <div className="absolute top-2 inset-x-2 flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold px-2 py-1 rounded-lg bg-black/60 text-white truncate max-w-[60%]">
              {file ? `${file.name} · ${fmtSize(file.size)}` : 'الملف الحالي'}
            </span>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="h-7 px-2.5 rounded-lg bg-white/90 text-slate-800 text-[11px] font-bold flex items-center gap-1 hover:bg-white"
              >
                <RefreshCw className="w-3 h-3" /> {file || currentItem ? 'استبدال' : 'تغيير'}
              </button>
              {file && (
                <button
                  type="button"
                  onClick={() => onFile(null)}
                  className="h-7 w-7 rounded-lg bg-white/90 text-slate-800 flex items-center justify-center hover:bg-white"
                  aria-label="إزالة الملف"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files?.[0]); }}
          className={`w-full h-44 rounded-2xl border-2 border-dashed flex flex-col items-center justify-center gap-2 transition ${
            error ? 'border-rose-300 bg-rose-50/50' : dragging ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50 hover:bg-secondary/50'
          }`}
        >
          <span className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
            <UploadCloud className="w-6 h-6" />
          </span>
          <span className="text-xs font-bold text-foreground">اسحب الملف هنا أو اضغط للاختيار</span>
          <span className="text-[10px] text-muted-foreground">
            صورة حتى {MAX_IMAGE_MB} MB أو فيديو حتى {MAX_VIDEO_MB} MB
          </span>
        </button>
      )}
      {error && <p className="text-[11px] font-bold text-rose-600">{error}</p>}
    </div>
  );
}

export default function AdminGallery() {
  const qc = useQueryClient();
  const { data: items = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['gallery'],
    queryFn: fetchGalleryItems,
  });

  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [editor, setEditor] = useState(null); // { item: null | galleryItem }
  const [form, setForm] = useState({ title: '', description: '', file: null });
  const [formError, setFormError] = useState({});
  const [progress, setProgress] = useState(null); // null | 0..100
  const [viewer, setViewer] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [message, setMessage] = useState(null);

  const counts = {
    all: items.length,
    image: items.filter((g) => !isVideoItem(g)).length,
    video: items.filter((g) => isVideoItem(g)).length,
  };

  const q = search.trim().toLowerCase();
  const visible = items
    .filter((g) => filter === 'all' || (filter === 'video' ? isVideoItem(g) : !isVideoItem(g)))
    .filter((g) => !q || `${g.title || ''} ${g.description || ''}`.toLowerCase().includes(q));

  const saving = progress !== null;

  const openAdd = () => {
    setEditor({ item: null });
    setForm({ title: '', description: '', file: null });
    setFormError({});
  };
  const openEdit = (item) => {
    setEditor({ item });
    setForm({ title: item.title || '', description: item.description || '', file: null });
    setFormError({});
  };
  const closeEditor = () => {
    if (saving) return;
    setEditor(null);
  };

  const setFile = (file) => {
    const err = checkFile(file);
    setFormError((e) => ({ ...e, file: err, server: '' }));
    setForm((f) => ({ ...f, file: err ? null : file }));
    // Suggest a title from the file name when the title is still empty
    if (file && !err && !form.title.trim()) {
      setForm((f) => ({ ...f, title: file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 80) }));
    }
  };

  const save = async (e) => {
    e.preventDefault();
    const isNew = !editor?.item;
    const errors = {};
    if (!form.title.trim()) errors.title = 'العنوان مطلوب.';
    if (isNew && !form.file) errors.file = 'اختر صورة أو فيديو.';
    setFormError(errors);
    if (Object.keys(errors).length) return;

    const fd = new FormData();
    fd.append('title', form.title.trim());
    fd.append('description', form.description.trim());
    if (form.file) fd.append('media_file', form.file);

    setProgress(0);
    try {
      await uploadWithProgress(
        isNew ? 'POST' : 'PUT',
        isNew ? `${API_URL}/gallery` : `${API_URL}/gallery/${idOf(editor.item)}`,
        fd,
        setProgress
      );
      qc.invalidateQueries({ queryKey: ['gallery'] });
      setEditor(null);
      setMessage({ type: 'success', text: isNew ? `تمت إضافة «${form.title.trim()}» إلى المعرض.` : 'تم حفظ التعديلات.' });
    } catch (err) {
      setFormError({ server: err.message });
    } finally {
      setProgress(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await deleteGalleryItem(idOf(deleting));
      qc.setQueryData(['gallery'], (old = []) => old.filter((g) => idOf(g) !== idOf(deleting)));
      setMessage({ type: 'success', text: `تم حذف «${deleting.title}».` });
      setDeleting(null);
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
      setDeleting(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  const FILTERS = [
    { key: 'all', label: 'الكل', icon: Images },
    { key: 'image', label: 'صور', icon: ImageIcon },
    { key: 'video', label: 'فيديو', icon: Video },
  ];

  return (
    <div className="space-y-6 text-right" dir="rtl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-foreground">المعرض</h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">صور وفيديوهات القاعات والجلسات التي تظهر في صفحة المعرض بالموقع.</p>
        </div>
        <Button onClick={openAdd} className="h-10 px-5 rounded-xl text-xs font-bold bg-primary text-primary-foreground gap-2 shrink-0">
          <Plus className="w-4 h-4" />
          إضافة صورة أو فيديو
        </Button>
      </div>

      {message && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-bold flex items-start justify-between gap-3 ${
            message.type === 'error' ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'
          }`}
        >
          <span className="flex items-start gap-2">
            {message.type === 'error' ? <AlertCircle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
            {message.text}
          </span>
          <button type="button" onClick={() => setMessage(null)} aria-label="إغلاق" className="shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Toolbar */}
      <div className="bg-card rounded-2xl border border-border/60 shadow-sm p-2 flex flex-col md:flex-row md:items-center justify-between gap-2">
        <div role="tablist" className="flex items-center gap-1">
          {FILTERS.map((f) => {
            const active = filter === f.key;
            const Icon = f.icon;
            return (
              <button
                key={f.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(f.key)}
                className={`px-3.5 h-9 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center gap-1.5 ${
                  active ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {f.label}
                <span className={`min-w-5 h-5 px-1.5 rounded-full text-[10px] flex items-center justify-center ${active ? 'bg-white/20 text-white' : 'bg-secondary text-foreground/70'}`}>
                  {isLoading ? '–' : counts[f.key]}
                </span>
              </button>
            );
          })}
        </div>
        <div className="relative w-full md:w-64">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث بالعنوان أو الوصف..."
            className="w-full pr-9 pl-3 h-9 text-xs border border-border/60 bg-secondary/40 rounded-xl text-right outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>
      </div>

      {/* Grid */}
      {isLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="bg-card rounded-2xl border border-border/60 overflow-hidden animate-pulse">
              <div className="aspect-[4/3] bg-secondary" />
              <div className="p-3 space-y-2"><div className="h-3.5 w-2/3 bg-secondary rounded" /><div className="h-3 w-1/3 bg-secondary rounded" /></div>
            </div>
          ))}
        </div>
      ) : isError ? (
        <div className="bg-card rounded-2xl border border-rose-200 p-8 text-center space-y-3">
          <p className="text-sm font-bold text-rose-700">تعذر تحميل المعرض.</p>
          <Button onClick={() => refetch()} className="rounded-xl h-9 text-xs font-bold bg-primary text-primary-foreground">إعادة المحاولة</Button>
        </div>
      ) : visible.length === 0 ? (
        <div className="bg-card rounded-2xl border border-dashed border-border p-10 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto"><Images className="w-7 h-7" /></div>
          <h3 className="font-extrabold text-foreground">{items.length === 0 ? 'المعرض فارغ' : 'لا توجد نتائج'}</h3>
          <p className="text-xs text-muted-foreground">
            {items.length === 0 ? 'أضف أول صورة أو فيديو ليظهر في صفحة المعرض بالموقع.' : 'جرّب تبويباً آخر أو كلمة بحث مختلفة.'}
          </p>
          {items.length === 0 && (
            <Button onClick={openAdd} className="rounded-xl h-9 text-xs font-bold bg-primary text-primary-foreground gap-1.5">
              <Plus className="w-4 h-4" /> إضافة أول عنصر
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
          {visible.map((g) => {
            const video = isVideoItem(g);
            return (
              <article key={idOf(g)} className="group relative bg-card rounded-2xl border border-border/60 shadow-sm overflow-hidden hover:shadow-md hover:border-primary/30 transition">
                <button
                  type="button"
                  onClick={() => setViewer(g)}
                  className="relative block w-full aspect-[4/3] bg-slate-900 overflow-hidden"
                  aria-label={`عرض ${g.title}`}
                >
                  {video ? (
                    <>
                      <video src={`${g.media_url}#t=0.5`} muted preload="metadata" className="w-full h-full object-cover opacity-90" />
                      <span className="absolute inset-0 flex items-center justify-center">
                        <span className="w-11 h-11 rounded-full bg-white/90 text-slate-900 flex items-center justify-center shadow-lg group-hover:scale-110 transition">
                          <Play className="w-5 h-5 fill-current -mr-0.5" />
                        </span>
                      </span>
                    </>
                  ) : (
                    <img src={g.media_url} alt={g.title} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition duration-300" />
                  )}
                  <span className="absolute top-2 right-2 text-[10px] font-bold px-2 py-0.5 rounded-md bg-black/55 text-white flex items-center gap-1">
                    {video ? <Video className="w-3 h-3" /> : <ImageIcon className="w-3 h-3" />}
                    {video ? 'فيديو' : 'صورة'}
                  </span>
                </button>
                <div className="absolute top-2 left-2 flex gap-1">
                  <button
                    type="button"
                    onClick={() => openEdit(g)}
                    className="w-8 h-8 rounded-lg bg-white/90 text-slate-700 shadow flex items-center justify-center hover:bg-white hover:text-primary"
                    aria-label="تعديل"
                    title="تعديل"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleting(g)}
                    className="w-8 h-8 rounded-lg bg-white/90 text-slate-700 shadow flex items-center justify-center hover:bg-white hover:text-rose-600"
                    aria-label="حذف"
                    title="حذف"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="p-2.5 sm:p-3 min-w-0">
                  <h3 className="text-xs sm:text-sm font-bold text-foreground truncate">{g.title}</h3>
                  <p className="text-[10px] sm:text-[11px] text-muted-foreground truncate">{g.description || fmtDate(g.created_date)}</p>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Add / edit */}
      {editor && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4" onClick={closeEditor}>
          <form
            onSubmit={save}
            onClick={(e) => e.stopPropagation()}
            className="bg-card rounded-3xl border border-border/50 w-full max-w-lg max-h-[92vh] overflow-y-auto p-5 sm:p-6 shadow-2xl space-y-4 text-right"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-foreground text-base">{editor.item ? 'تعديل عنصر المعرض' : 'إضافة إلى المعرض'}</h3>
              <button type="button" onClick={closeEditor} disabled={saving} className="text-muted-foreground hover:text-foreground p-1" aria-label="إغلاق">
                <X className="w-5 h-5" />
              </button>
            </div>

            <MediaPicker file={form.file} onFile={setFile} currentItem={editor.item} error={formError.file} />

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-foreground">العنوان <span className="text-rose-500">*</span></label>
              <input
                value={form.title}
                maxLength={80}
                onChange={(e) => { setForm((f) => ({ ...f, title: e.target.value })); setFormError((er) => ({ ...er, title: '' })); }}
                placeholder="مثال: ورشة القيادة — كيغالي"
                className={`w-full h-10 px-3 text-sm rounded-xl border bg-secondary/40 outline-none focus:ring-2 focus:ring-primary/30 text-right ${formError.title ? 'border-rose-300' : 'border-border/60'}`}
              />
              {formError.title && <p className="text-[11px] font-bold text-rose-600">{formError.title}</p>}
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-foreground">الوصف <span className="text-muted-foreground font-normal">(اختياري)</span></label>
              <textarea
                rows={2}
                maxLength={300}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="تفاصيل قصيرة تظهر تحت الصورة..."
                className="w-full p-3 text-sm rounded-xl border border-border/60 bg-secondary/40 outline-none focus:ring-2 focus:ring-primary/30 text-right"
              />
            </div>

            {formError.server && (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-bold text-rose-700">{formError.server}</p>
            )}

            {saving && (
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-bold text-muted-foreground">
                  <span>{progress < 100 ? 'جارٍ رفع الملف…' : 'جارٍ المعالجة والحفظ…'}</span>
                  <span>{progress}%</span>
                </div>
                <div className="h-2 rounded-full bg-secondary overflow-hidden">
                  <div className="h-full bg-primary transition-all" style={{ width: `${progress}%` }} />
                </div>
              </div>
            )}

            <div className="flex items-center gap-3 pt-1">
              <Button type="button" variant="outline" onClick={closeEditor} disabled={saving} className="flex-1 rounded-xl text-xs font-bold h-10">
                إلغاء
              </Button>
              <Button type="submit" disabled={saving} className="flex-1 rounded-xl text-xs font-bold h-10 bg-primary text-primary-foreground gap-2">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : editor.item ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                {editor.item ? 'حفظ التعديلات' : 'إضافة للمعرض'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Viewer */}
      {viewer && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4" onClick={() => setViewer(null)}>
          <div className="w-full max-w-4xl space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3 text-white">
              <div className="min-w-0">
                <h3 className="font-extrabold text-sm sm:text-base truncate">{viewer.title}</h3>
                {viewer.description && <p className="text-xs text-white/70 mt-0.5">{viewer.description}</p>}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => { const g = viewer; setViewer(null); openEdit(g); }}
                  className="h-9 px-3 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold flex items-center gap-1.5"
                >
                  <Pencil className="w-3.5 h-3.5" /> تعديل
                </button>
                <button type="button" onClick={() => setViewer(null)} className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center" aria-label="إغلاق">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            {isVideoItem(viewer) ? (
              <video src={viewer.media_url} controls autoPlay className="w-full max-h-[78vh] rounded-2xl bg-black" />
            ) : (
              <img src={viewer.media_url} alt={viewer.title} className="w-full max-h-[78vh] object-contain rounded-2xl" />
            )}
          </div>
        </div>
      )}

      {/* Delete */}
      {deleting && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card rounded-3xl max-w-sm w-full p-6 shadow-2xl space-y-4 text-right">
            <div className="flex items-center gap-3">
              <div className="w-14 h-14 rounded-xl overflow-hidden bg-slate-900 shrink-0">
                {isVideoItem(deleting) ? (
                  <div className="w-full h-full flex items-center justify-center text-white"><Video className="w-5 h-5" /></div>
                ) : (
                  <img src={deleting.media_url} alt="" className="w-full h-full object-cover" />
                )}
              </div>
              <div className="min-w-0">
                <h3 className="font-extrabold text-foreground text-base">حذف من المعرض</h3>
                <p className="text-[11px] text-muted-foreground truncate">«{deleting.title}»</p>
              </div>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">سيختفي من صفحة المعرض في الموقع. لا يمكن التراجع عن الحذف.</p>
            <div className="flex gap-3">
              <Button type="button" variant="outline" onClick={() => setDeleting(null)} className="flex-1 rounded-xl text-xs font-bold">رجوع</Button>
              <Button
                type="button"
                onClick={confirmDelete}
                disabled={deleteBusy}
                className="flex-1 bg-destructive hover:bg-destructive/90 text-white rounded-xl text-xs font-bold gap-2"
              >
                {deleteBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                حذف
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
