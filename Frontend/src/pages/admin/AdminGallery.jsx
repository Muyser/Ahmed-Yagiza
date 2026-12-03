import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Video, Pencil, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Image } from '@/components/ui/image';
import PageHeader from '@/components/shared/PageHeader';
import Panel from '@/components/shared/Panel';
import Skeleton from '@/components/shared/Skeleton';
import EmptyState from '@/components/shared/EmptyState';

const fetchGalleryItems = async () => {
  const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
  const res = await fetch(`${baseUrl}/gallery`);
  if (!res.ok) throw new Error('فشل في جلب صور المعرض');
  return res.json();
};

const createGalleryItem = async (formData) => {
  const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
  const token = userInfo.token || localStorage.getItem('token');
  const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

  const res = await fetch(`${baseUrl}/gallery`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.message || 'فشل في إضافة العنصر');
  }
  return res.json();
};

const updateGalleryItem = async (id, formData) => {
  const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
  const token = userInfo.token || localStorage.getItem('token');
  const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

  const res = await fetch(`${baseUrl}/gallery/${id}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.message || 'فشل في تحديث العنصر');
  }
  return res.json();
};

const deleteGalleryItem = async (id) => {
  const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
  const token = userInfo.token || localStorage.getItem('token');
  const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

  const res = await fetch(`${baseUrl}/gallery/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('فشل في حذف العنصر');
  return res.json();
};

export default function AdminGallery() {
  const qc = useQueryClient();
  const { data: items = [], isLoading } = useQuery({
    queryKey: ['gallery'],
    queryFn: fetchGalleryItems,
  });

  const [form, setForm] = useState({ title: '', description: '', file: null });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  
  // حالات النافذة المنبثقة للتعديل
  const [editModal, setEditModal] = useState({ open: false, item: null });
  const [editForm, setEditForm] = useState({ title: '', description: '', file: null });
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState('');

  // حالات النافذة المنبثقة للحذف
  const [deleteModal, setDeleteModal] = useState({ open: false, item: null });
  const [deleteBusy, setDeleteBusy] = useState(false);

  const refresh = () => qc.invalidateQueries({ queryKey: ['gallery'] });

  const add = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.title.trim() || !form.file) {
      setError('عنوان الصورة/الملف والملف مطلوبان.');
      return;
    }

    setBusy(true);
    try {
      const formData = new FormData();
      formData.append('title', form.title);
      formData.append('description', form.description || '');
      formData.append('media_file', form.file);

      await createGalleryItem(formData);
      setForm({ title: '', description: '', file: null });
      refresh();
    } catch (err) {
      setError(err.message || 'تعذر إضافة العنصر، حاول مرة أخرى.');
    } finally {
      setBusy(false);
    }
  };

  const openEditModal = (item) => {
    setEditModal({ open: true, item });
    setEditForm({ title: item.title || '', description: item.description || '', file: null });
    setEditError('');
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    setEditError('');
    if (!editForm.title.trim()) {
      setEditError('العنوان مطلوب.');
      return;
    }

    setEditBusy(true);
    try {
      const formData = new FormData();
      formData.append('title', editForm.title);
      formData.append('description', editForm.description || '');
      if (editForm.file) {
        formData.append('media_file', editForm.file);
      }

      const itemId = editModal.item._id || editModal.item.id;
      await updateGalleryItem(itemId, formData);
      setEditModal({ open: false, item: null });
      refresh();
    } catch (err) {
      setEditError(err.message || 'تعذر تحديث العنصر.');
    } finally {
      setEditBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteModal.item) return;
    setDeleteBusy(true);
    try {
      const itemId = deleteModal.item._id || deleteModal.item.id;
      await deleteGalleryItem(itemId);
      setDeleteModal({ open: false, item: null });
      refresh();
    } catch (err) {
      alert(err.message);
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader title="المعرض والوسائط" subtitle="صور وفيديوهات القاعات والجلسات المعروضة في الموقع العام." />

      <Panel title="إضافة عنصر جديد للمعرض">
        <form onSubmit={add} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">العنوان *</label>
              <Input required value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="مثال: ورشة القيادة — كيغالي" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">الوصف (اختياري)</label>
              <Input value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="تفاصيل إضافية..." />
            </div>
          </div>
          
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground">ملف الوسائط (صورة أو فيديو) *</label>
            <Input 
              required 
              type="file" 
              accept="image/*,video/*"
              onChange={(e) => setForm((f) => ({ ...f, file: e.target.files[0] }))} 
              className="cursor-pointer"
            />
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button type="submit" disabled={busy} className="rounded-xl font-semibold">
            <Plus className="h-4 w-4" /> {busy ? 'جارٍ الرفع والإضافة…' : 'إضافة للمعرض'}
          </Button>
        </form>
      </Panel>

      <Panel title={`صور وفيديوهات المعرض (${items.length})`}>
        {isLoading ? (
          <div className="grid sm:grid-cols-3 lg:grid-cols-4 gap-4">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-40" />)}</div>
        ) : items.length === 0 ? (
          <EmptyState message="لا توجد عناصر في المعرض بعد." />
        ) : (
          <div className="grid sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {items.map((g) => {
              const itemId = g._id || g.id;
              const isVideo = g.media_type === 'video' || (g.media_url && g.media_url.match(/\.(mp4|webm|ogg)$/i));

              return (
                <div key={itemId} className="rounded-2xl border border-border/70 overflow-hidden group">
                  <div className="h-36 w-full relative bg-muted flex items-center justify-center">
                    {isVideo ? (
                      <div className="flex flex-col items-center justify-center text-muted-foreground">
                        <Video className="h-8 w-8 mb-1" />
                        <span className="text-[10px]">فيديو</span>
                      </div>
                    ) : (
                      <Image src={g.media_url} alt={g.title} className="h-36 w-full object-cover" />
                    )}
                  </div>
                  <div className="p-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-xs font-semibold truncate block">{g.title}</span>
                      {g.description && <span className="text-[10px] text-muted-foreground truncate block">{g.description}</span>}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button size="sm" variant="outline" className="rounded-lg h-7 px-2" onClick={() => openEditModal(g)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="sm" variant="ghost" className="rounded-lg h-7 text-destructive hover:text-destructive px-2" onClick={() => setDeleteModal({ open: true, item: g })}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Panel>

      {/* النافذة المنبثقة لتعديل العنصر */}
      {editModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-background rounded-2xl border border-border w-full max-w-lg p-6 space-y-4 shadow-xl relative">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">تعديل عنصر المعرض</h3>
              <Button size="sm" variant="ghost" className="h-8 w-8 p-0 rounded-full" onClick={() => setEditModal({ open: false, item: null })}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            <form onSubmit={handleUpdate} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">العنوان *</label>
                <Input required value={editForm.title} onChange={(e) => setEditForm((f) => ({ ...f, title: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">الوصف</label>
                <Input value={editForm.description} onChange={(e) => setEditForm((f) => ({ ...f, description: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">استبدال الملف (اختياري)</label>
                <Input 
                  type="file" 
                  accept="image/*,video/*"
                  onChange={(e) => setEditForm((f) => ({ ...f, file: e.target.files[0] }))} 
                  className="cursor-pointer"
                />
              </div>

              {editError && <p className="text-sm text-destructive">{editError}</p>}

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" className="rounded-xl" onClick={() => setEditModal({ open: false, item: null })}>
                  إلغاء
                </Button>
                <Button type="submit" disabled={editBusy} className="rounded-xl font-semibold">
                  {editBusy ? 'جارٍ الحفظ…' : 'حفظ التعديلات'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* النافذة المنبثقة لتأكيد الحذف */}
      {deleteModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-background rounded-2xl border border-border w-full max-w-md p-6 space-y-4 shadow-xl relative text-center">
            <div className="h-12 w-12 rounded-full bg-destructive/10 text-destructive flex items-center justify-center mx-auto">
              <Trash2 className="h-6 w-6" />
            </div>
            
            <div className="space-y-1">
              <h3 className="text-lg font-bold">تأكيد الحذف</h3>
              <p className="text-sm text-muted-foreground">
                هل أنت متأكد من حذف العنصر <span className="font-semibold text-foreground">"{deleteModal.item?.title}"</span> نهائياً من المعرض؟
              </p>
            </div>

            <div className="flex justify-center gap-2 pt-2">
              <Button type="button" variant="outline" className="rounded-xl px-5" onClick={() => setDeleteModal({ open: false, item: null })}>
                إلغاء
              </Button>
              <Button type="button" variant="destructive" disabled={deleteBusy} className="rounded-xl px-5 font-semibold" onClick={confirmDelete}>
                {deleteBusy ? 'جارٍ الحذف…' : 'حذف'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}