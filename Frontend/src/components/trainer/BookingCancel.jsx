import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';

export default function BookingCancel({ id }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);

  const cancel = async () => {
    setBusy(true);
    try {
      await base44.functions.invoke('memberActions', { action: 'cancel_booking', booking_id: id });
      qc.invalidateQueries({ queryKey: ['trainerBookings'] });
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      onClick={cancel}
      disabled={busy}
      className="text-xs font-semibold text-destructive hover:text-destructive/80 disabled:opacity-50 transition-colors"
    >
      {busy ? '…' : 'إلغاء'}
    </button>
  );
}