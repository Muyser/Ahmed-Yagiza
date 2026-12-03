import { Link } from 'react-router-dom';
import { Clock, CalendarDays, MapPin, Tag } from 'lucide-react';
import { Image } from '@/components/ui/image';
import { fmtMoney, fmtDate, PROGRAM_TYPE, ATTENDANCE_LABELS } from '@/lib/format';

export default function CatalogCard({ p }) {
  return (
    <Link
      to={`/browse/${p.id}`}
      className="group flex flex-col rounded-2xl bg-card border border-border/70 overflow-hidden hover:shadow-lg hover:border-border transition-all duration-200"
    >
      <div className="h-44 overflow-hidden">
        <Image
          src={p.image_url}
          alt={p.title}
          className="h-44 w-full transition-transform duration-500 group-hover:scale-[1.03]"
        />
      </div>
      <div className="p-5 flex flex-col gap-3 flex-1">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="rounded-full bg-secondary px-2.5 py-1 text-[11px] font-bold text-secondary-foreground">
            {PROGRAM_TYPE[p.type] || 'برنامج'}
          </span>
          {p.trainer_name && (
            <span className="rounded-full bg-accent px-2.5 py-1 text-[11px] font-bold text-accent-foreground">
              المدرب: {p.trainer_name}
            </span>
          )}
        </div>
        <h3 className="font-display text-base font-bold leading-snug">{p.title}</h3>
        <p className="text-sm text-muted-foreground line-clamp-2 leading-relaxed">{p.description}</p>
        <div className="mt-auto space-y-1.5 text-xs text-muted-foreground">
          {p.price > 0 && (
            <div className="flex items-center gap-1.5">
              <Tag className="h-3.5 w-3.5" />
              <span className="font-semibold text-foreground">{fmtMoney(p.price)}</span>
            </div>
          )}
          {p.date && (
            <div className="flex items-center gap-1.5">
              <CalendarDays className="h-3.5 w-3.5" />
              {fmtDate(p.date)}{p.time ? ` · ${p.time}` : ''}
            </div>
          )}
          <div className="flex items-center gap-3 flex-wrap">
            {p.duration && (
              <span className="flex items-center gap-1.5"><Clock className="h-3.5 w-3.5" />{p.duration}</span>
            )}
            <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" />{ATTENDANCE_LABELS[p.attendance] || 'حضوري'}</span>
          </div>
        </div>
      </div>
    </Link>
  );
}