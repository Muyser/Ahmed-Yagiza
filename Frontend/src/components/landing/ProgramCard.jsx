import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { Clock, Users, Tag, Wallet } from 'lucide-react';
import { Image } from '@/components/ui/image';
import { reveal } from '@/lib/motion';

const toLineItems = (value) => {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value
      .flatMap((entry) =>
        typeof entry === 'string' ? entry.split(/\r?\n/) : [entry]
      )
      .map((line) => String(line ?? '').trim())
      .filter(Boolean);
  }
  if (typeof value === 'string') {
    return value
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  }
  return [String(value).trim()].filter(Boolean);
};

export default function ProgramCard({ p }) {
  // دعم المعرف سواء كان _id (من MongoDB) أو id تقليدي
  const programId = p?._id || p?.id;
  const hasPrice = p?.price !== undefined && p?.price !== null && p?.price !== '';
  const numericPrice = Number(p?.price);
  const formattedPrice =
    numericPrice === 0
      ? 'مجاني'
      : `${p?.price} ${p?.currency || 'RWF'}`;
  const descriptionLines = toLineItems(p?.description);

  return (
    <motion.article
      variants={reveal}
      whileHover={{ y: -4, scale: 1.005 }}
      transition={{ duration: 0.2 }}
      className="group rounded-2xl bg-card border border-border/70 overflow-hidden flex flex-col justify-between"
    >
      <div>
        <div className="aspect-square w-full overflow-hidden relative bg-muted/20">
          <Image
            src={p?.image_url || 'https://via.placeholder.com/1080x1080?text=Program'}
            alt={p?.title || 'برنامج تدريبي'}
            width={1080}
            height={1080}
            className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]"
          />
        </div>

        <div className="p-4 sm:p-5">
          <h3 className="font-display text-base sm:text-lg font-bold line-clamp-1">
            {p?.title}
          </h3>

          {descriptionLines.length > 0 && (
            <div className="mt-1.5 space-y-1 text-xs sm:text-sm text-muted-foreground leading-relaxed">
              {descriptionLines.map((line, idx) => (
                <p key={idx} className="line-clamp-2">
                  {line}
                </p>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mt-3 text-[11px] sm:text-xs text-muted-foreground">
            {p?.duration && (
              <span className="flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                {p.duration}
              </span>
            )}
            {p?.audience && (
              <span className="flex items-center gap-1">
                <Users className="h-3.5 w-3.5" />
                {p.audience}
              </span>
            )}
            {p?.type && (
              <span className="flex items-center gap-1">
                <Tag className="h-3.5 w-3.5" />
                {p.type}
              </span>
            )}
          </div>

          {hasPrice && (
            <div className="mt-3 pt-3 border-t border-border/60 flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <Wallet className="h-3.5 w-3.5 text-brand" />
                <span>الرسوم</span>
              </span>
              <span className="font-bold text-foreground bg-muted/60 px-2.5 py-0.5 rounded-full">
                {formattedPrice}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="px-4 sm:px-5 pb-4 sm:pb-5 pt-0.5">
        <Link
          to={programId ? `/programs/${programId}` : '/programs'}
          className="inline-flex text-xs sm:text-sm font-semibold text-brand hover:text-primary transition-colors"
        >
          تفاصيل البرنامج والتسجيل ←
        </Link>
      </div>
    </motion.article>
  );
}