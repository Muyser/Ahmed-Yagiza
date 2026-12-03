import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { Clock, Users, Tag } from 'lucide-react';
import { Image } from '@/components/ui/image';
import { reveal } from '@/lib/motion';

export default function ProgramCard({ p }) {
  // دعم المعرف سواء كان _id (من MongoDB) أو id تقليدي
  const programId = p._id || p.id;

  return (
    <motion.article
      variants={reveal}
      whileHover={{ y: -6, scale: 1.01 }}
      transition={{ duration: 0.25 }}
      className="group rounded-3xl bg-card border border-border/70 overflow-hidden flex flex-col justify-between"
    >
      <div>
        <div className="h-48 overflow-hidden relative">
          <Image 
            src={p.image_url || 'https://via.placeholder.com/600x400?text=Program'} 
            alt={p.title} 
            className="h-48 w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" 
          />
          {p.price !== undefined && (
            <span className="absolute bottom-3 left-3 bg-background/90 backdrop-blur-md px-3 py-1 rounded-full text-xs font-bold text-foreground border border-border/50">
              {p.price === 0 ? 'مجاني' : `${p.price} ${p.currency || 'RWF'}`}
            </span>
          )}
        </div>
        <div className="p-6">
          <h3 className="font-display text-lg font-bold">{p.title}</h3>
          <p className="text-sm text-muted-foreground mt-2 leading-relaxed line-clamp-2">{p.description}</p>
          
          <div className="flex flex-wrap items-center gap-4 mt-4 text-xs text-muted-foreground">
            {p.duration && (
              <span className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                {p.duration}
              </span>
            )}
            {p.audience && (
              <span className="flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5" />
                {p.audience}
              </span>
            )}
            {p.type && (
              <span className="flex items-center gap-1.5">
                <Tag className="h-3.5 w-3.5" />
                {p.type}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="px-6 pb-6 pt-2">
        {/* التوجيه إلى صفحة تفاصيل البرنامج باستخدام الـ ID الخاص به */}
        <Link 
          to={programId ? `/programs/${programId}` : '/programs'} 
          className="inline-flex text-sm font-semibold text-brand hover:text-primary transition-colors"
        >
          تفاصيل البرنامج والتسجيل ←
        </Link>
      </div>
    </motion.article>
  );
}