import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2, MailOpen, Mail, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import PageHeader from '@/components/shared/PageHeader';
import Panel from '@/components/shared/Panel';
import Skeleton from '@/components/shared/Skeleton';
import EmptyState from '@/components/shared/EmptyState';

// تنسيق التواريخ بشكل آمن لتجنب أخطاء Invalid time value
const safeFormatDateTime = (dateString) => {
  if (!dateString) return 'تاريخ غير محدد';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return 'تاريخ غير صالح';
    return new Intl.DateTimeFormat('ar-SA', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch (e) {
    return 'تاريخ غير محدد';
  }
};

// دوال الاتصال بـ Backend API
const fetchContactMessages = async () => {
  const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
  const token = userInfo.token || localStorage.getItem('token');
  const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

  const res = await fetch(`${baseUrl}/contact-messages`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('فشل في جلب الرسائل');
  return res.json();
};

const updateMessageReadStatus = async (id, isRead) => {
  const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
  const token = userInfo.token || localStorage.getItem('token');
  const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

  const res = await fetch(`${baseUrl}/contact-messages/${id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ is_read: isRead }),
  });
  if (!res.ok) throw new Error('فشل في تحديث حالة الرسالة');
  return res.json();
};

const deleteContactMessage = async (id) => {
  const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
  const token = userInfo.token || localStorage.getItem('token');
  const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

  const res = await fetch(`${baseUrl}/contact-messages/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('فشل في حذف الرسالة');
  return res.json();
};

export default function AdminMessages() {
  const qc = useQueryClient();
  const { data: messages = [], isLoading } = useQuery({
    queryKey: ['adminMessages'],
    queryFn: fetchContactMessages,
  });

  // حالة النافذة المنبثقة للحذف
  const [deleteModal, setDeleteModal] = useState({ open: false, message: null });
  const [deleteBusy, setDeleteBusy] = useState(false);

  const refresh = () => qc.invalidateQueries({ queryKey: ['adminMessages'] });

  const toggleRead = async (m) => {
    const msgId = m._id || m.id;
    try {
      await updateMessageReadStatus(msgId, !m.is_read);
      refresh();
    } catch (err) {
      // تجاهل الأخطاء العابرة مع تحديث الاستعلام
    }
  };

  const confirmDelete = async () => {
    if (!deleteModal.message) return;
    setDeleteBusy(true);
    try {
      const msgId = deleteModal.message._id || deleteModal.message.id;
      await deleteContactMessage(msgId);
      setDeleteModal({ open: false, message: null });
      refresh();
    } catch (err) {
      setDeleteModal({ open: false, message: null });
    } finally {
      setDeleteBusy(false);
    }
  };

  const unreadCount = messages.filter((m) => !m.is_read).length;

  return (
    <div className="space-y-8">
      <PageHeader title="رسائل التواصل" subtitle={'الرسائل الواردة من نموذج "تواصل معنا" في الموقع العام.'} />
      
      <Panel title={`الرسائل (${messages.length}) — غير مقروءة: ${unreadCount}`}>
        {isLoading ? (
          <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-20" />)}</div>
        ) : messages.length === 0 ? (
          <EmptyState message="لا توجد رسائل بعد." />
        ) : (
          <div className="divide-y divide-border/60">
            {messages.map((m) => {
              const msgId = m._id || m.id;
              return (
                <div key={msgId} className={`py-4 flex items-start justify-between gap-3 flex-wrap ${m.is_read ? '' : 'bg-accent/40'} rounded-xl px-3 transition-colors`}>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm">{m.name || 'بدون اسم'}</span>
                      <a href={`mailto:${m.email}`} className="text-xs text-brand hover:text-primary" dir="ltr">{m.email}</a>
                      {m.subject && <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[10px] font-semibold text-muted-foreground">{m.subject}</span>}
                    </div>
                    <p className="text-sm text-muted-foreground mt-2 leading-relaxed max-w-2xl">{m.message}</p>
                    <p className="text-[11px] text-muted-foreground/70 mt-1">{safeFormatDateTime(m.created_date || m.createdAt)}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button size="sm" variant="outline" className="rounded-lg h-8 text-xs font-medium" onClick={() => toggleRead(m)}>
                      {m.is_read ? <MailOpen className="h-3.5 w-3.5" /> : <Mail className="h-3.5 w-3.5" />}
                      {m.is_read ? 'تعيين كـ غير مقروءة' : 'تعيين كـ مقروءة'}
                    </Button>
                    <Button size="sm" variant="ghost" className="rounded-lg h-8 text-destructive hover:text-destructive" onClick={() => setDeleteModal({ open: true, message: m })}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Panel>

      {/* النافذة المنبثقة لتأكيد حذف الرسالة */}
      {deleteModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-background rounded-2xl border border-border w-full max-w-md p-6 space-y-4 shadow-xl relative text-center">
            <Button size="sm" variant="ghost" className="h-8 w-8 p-0 rounded-full absolute left-4 top-4" onClick={() => setDeleteModal({ open: false, message: null })}>
              <X className="h-4 w-4" />
            </Button>
            
            <div className="h-12 w-12 rounded-full bg-destructive/10 text-destructive flex items-center justify-center mx-auto">
              <Trash2 className="h-6 w-6" />
            </div>
            
            <div className="space-y-1">
              <h3 className="text-lg font-bold">تأكيد حذف الرسالة</h3>
              <p className="text-sm text-muted-foreground">
                هل أنت متأكد من حذف رسالة <span className="font-semibold text-foreground">"{deleteModal.message?.name}"</span> نهائياً؟
              </p>
            </div>

            <div className="flex justify-center gap-2 pt-2">
              <Button type="button" variant="outline" className="rounded-xl px-5" onClick={() => setDeleteModal({ open: false, message: null })}>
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