import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Eye, Check, X } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { fmtMoney, PAYMENT_METHOD, PAYMENT_STATUS } from '@/lib/format';
import StatusBadge from '@/components/shared/StatusBadge';

export default function PaymentRow({ payment, booking }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);

  const viewProof = async () => {
    if (!payment.proof_uri) return;
    setBusy(true);
    try {
      const { signed_url } = await base44.integrations.Core.CreateFileSignedUrl({ file_uri: payment.proof_uri, expires_in: 600 });
      window.open(signed_url, '_blank');
    } finally {
      setBusy(false);
    }
  };

  const decide = async (status) => {
    setBusy(true);
    try {
      await base44.entities.Payment.update(payment.id, { status });
      await base44.entities.Notification.create({
        user_id: payment.trainer_id,
        user_name: payment.trainer_name,
        title: status === 'verified' ? 'تم التحقق من دفعتك' : 'تم رفض إثبات الدفع',
        body:
          status === 'verified'
            ? `تم التحقق من دفعة "${booking?.topic || 'حجز القاعة'}" بنجاح.`
            : `تم رفض إثبات الدفع لحجز "${booking?.topic || 'حجز القاعة'}". الرجاء رفع إثبات صحيح أو التواصل مع الإدارة.`,
        type: 'payment',
        link: '/trainer/payments',
      });
      qc.invalidateQueries({ queryKey: ['adminPayments'] });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="py-4 flex items-center justify-between gap-3 flex-wrap">
      <div className="min-w-0">
        <div className="font-semibold text-sm">{booking?.topic || 'حجز قاعة'}</div>
        <div className="text-xs text-muted-foreground mt-1">
          {payment.trainer_name} · {fmtMoney(payment.amount)} · {PAYMENT_METHOD[payment.method] || payment.method}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <StatusBadge status={payment.status} labels={PAYMENT_STATUS} />
        {payment.proof_uri && (
          <Button size="sm" variant="outline" className="rounded-lg h-8" onClick={viewProof} disabled={busy}>
            <Eye className="h-3.5 w-3.5" /> الإثبات
          </Button>
        )}
        {payment.status === 'pending' && (
          <>
            <Button size="sm" className="rounded-lg h-8" onClick={() => decide('verified')} disabled={busy}>
              <Check className="h-3.5 w-3.5" /> تحقق
            </Button>
            <Button size="sm" variant="destructive" className="rounded-lg h-8" onClick={() => decide('rejected')} disabled={busy}>
              <X className="h-3.5 w-3.5" /> رفض
            </Button>
          </>
        )}
      </div>
    </div>
  );
}