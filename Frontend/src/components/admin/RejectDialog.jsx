import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';

export default function RejectDialog({ open, onOpenChange, program }) {
  const qc = useQueryClient();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setReason('');
      setError('');
    }
  }, [open]);

  const confirm = async () => {
    if (!reason.trim()) {
      setError('يرجى توضيح سبب الرفض.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await base44.functions.invoke('manageProgramStatus', {
        program_id: program.id,
        action: 'reject',
        reason: reason.trim(),
      });
      if (res.data?.error) {
        setError(res.data.error);
      } else {
        qc.invalidateQueries({ queryKey: ['programs'] });
        onOpenChange(false);
      }
    } catch (e) {
      setError(e.response?.data?.error || 'تعذر رفض البرنامج، حاول مجدداً.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>رفض البرنامج</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">رفض «{program?.title}». سيصل سبب الرفض إلى المدرب كإشعار.</p>
          <div className="space-y-1.5">
            <Label>سبب الرفض *</Label>
            <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="اكتب سبب الرفض ليطّلع عليه المدرب…" />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" className="rounded-xl" onClick={() => onOpenChange(false)}>إلغاء</Button>
          <Button variant="destructive" className="rounded-xl" disabled={busy} onClick={confirm}>
            {busy ? 'جارٍ الرفض…' : 'رفض البرنامج'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}