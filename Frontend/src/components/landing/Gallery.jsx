import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { ArrowLeft, Video } from 'lucide-react';
import { Image } from '@/components/ui/image';
import { stagger, viewportOnce, reveal } from '@/lib/motion';
import Skeleton from '@/components/shared/Skeleton';
import EmptyState from '@/components/shared/EmptyState';
import SectionTitle from './SectionTitle';

const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export default function Gallery({ limit }) {
  const [items, setItems] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    const fetchGalleryItems = async () => {
      setIsLoading(true);
      try {
        const res = await fetch(`${apiUrl}/gallery`);
        if (!res.ok) throw new Error('فشل جلب عناصر المعرض');

        const data = await res.json();
        const galleryList = Array.isArray(data) ? data : data.items || data.data || [];

        if (isMounted) {
          setItems(galleryList);
        }
      } catch (error) {
        console.error('Error fetching gallery items:', error);
        if (isMounted) setItems([]);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    fetchGalleryItems();
    return () => {
      isMounted = false;
    };
  }, []);

  const shots = items.slice(0, limit);

  return (
    <section id="gallery" className="py-20 sm:py-28 px-4 sm:px-6">
      <div className="max-w-7xl mx-auto">
        <SectionTitle
          overline="المعرض"
          title="من داخل القاعات التدريبية"
          subtitle="لمحات من الجلسات والورش التي نُفذت مع فرق وقيادات مختلفة."
        />

        {isLoading ? (
          <div className="max-w-6xl mx-auto grid sm:grid-cols-2 lg:grid-cols-3 gap-8">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="max-w-[310px] sm:max-w-none mx-auto w-full h-56 sm:h-64 rounded-xl sm:rounded-2xl bg-card overflow-hidden shadow-md"
              >
                <Skeleton className="h-full w-full rounded-none" />
              </div>
            ))}
          </div>
        ) : shots.length === 0 ? (
          <EmptyState message="لا توجد صور في المعرض حالياً." />
        ) : (
          <>
            <motion.div
              variants={stagger(0.12)}
              initial="hidden"
              whileInView="visible"
              viewport={viewportOnce}
              className="max-w-6xl mx-auto grid sm:grid-cols-2 lg:grid-cols-3 gap-8"
            >
              {shots.map((g) => {
                const itemId = g._id || g.id;
                // مطابقة تامة مع لوحة التحكم باستخدام media_url (مع دعم الحقول الاحتياطية)
                const mediaSrc = g.media_url || g.image_url || g.imageUrl || g.image || g.url || g.photo;
                const isVideo = g.media_type === 'video' || (mediaSrc && mediaSrc.match(/\.(mp4|webm|ogg)$/i));

                return (
                  <motion.figure
                    key={itemId}
                    variants={reveal}
                    className="group relative max-w-[310px] sm:max-w-none mx-auto w-full h-56 sm:h-64 rounded-xl sm:rounded-2xl overflow-hidden bg-card shadow-md hover:shadow-xl hover:-translate-y-1 transition-all duration-300"
                  >
                    {isVideo ? (
                      <div className="h-full w-full bg-muted flex flex-col items-center justify-center text-muted-foreground">
                        <Video className="h-10 w-10 mb-2" />
                        <span className="text-xs font-medium">فيديو توثيقي</span>
                      </div>
                    ) : (
                      <Image
                        src={mediaSrc || 'https://via.placeholder.com/600x400?text=Gallery+Image'}
                        alt={g.title || 'صورة المعرض'}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    )}
                    <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-foreground/85 via-foreground/40 to-transparent p-4 sm:p-5 pt-14 text-primary-foreground text-xs sm:text-sm font-semibold">
                      {g.title}
                    </figcaption>
                  </motion.figure>
                );
              })}
            </motion.div>

            {limit && (
              <div className="text-center mt-12">
                <Link
                  to="/gallery"
                  className="inline-flex items-center gap-2 text-sm font-semibold text-brand hover:text-primary transition-colors"
                >
                  <span>عرض المعرض كاملاً</span>
                  <ArrowLeft className="h-4 w-4" />
                </Link>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}