import { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Image } from '@/components/ui/image';

export default function ImageUpload({ value, onChange, label = 'صورة' }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const upload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const { file_url } = await base44.integrations.Core.UploadPublicFile({ file });
      onChange(file_url);
    } catch (err) {
      setError('تعذر رفع الصورة، حاول مرة أخرى.');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-2">
      <label className="text-xs font-semibold text-muted-foreground">{label}</label>
      {value && (
        <div className="rounded-xl overflow-hidden border border-border h-32 w-full">
          <Image src={value} alt="معاينة" className="h-32 w-full" />
        </div>
      )}
      <input
        type="file"
        accept="image/*"
        onChange={upload}
        disabled={busy}
        className="w-full rounded-xl border border-input bg-transparent px-3 py-2 text-sm file:ml-3 file:rounded-lg file:border-0 file:bg-secondary file:px-3 file:py-1.5 file:text-xs file:font-semibold"
      />
      {busy && <p className="text-xs text-muted-foreground">جارٍ رفع الصورة…</p>}
      {error && <p className="text-xs text-destructive">{error}</p>}
      {value && (
        <button type="button" onClick={() => onChange('')} className="text-xs text-destructive hover:opacity-80">
          إزالة الصورة
        </button>
      )}
    </div>
  );
}