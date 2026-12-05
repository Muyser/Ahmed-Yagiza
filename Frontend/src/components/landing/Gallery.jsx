import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'react-router-dom';
import { ArrowLeft, Video, X, ZoomIn } from 'lucide-react';
import { Image } from '@/components/ui/image';
import { stagger, viewportOnce, reveal } from '@/lib/motion';
import Skeleton from '@/components/shared/Skeleton';
import EmptyState from '@/components/shared/EmptyState';
import SectionTitle from './SectionTitle';

const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const fallbackGalleryImage =
  'https://via.placeholder.com/1080x1080?text=Gallery+Image';

const resolveMediaSrc = (g) =>
  g?.media_url ||
  g?.image_url ||
  g?.imageUrl ||
  g?.image ||
  g?.url ||
  g?.photo ||
  '';

export default function Gallery({ limit }) {
  const [items, setItems] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [previewItem, setPreviewItem] = useState(null);

  useEffect(() => {
    let isMounted = true;

    const fetchGalleryItems = async () => {
      setIsLoading(true);
      try {
        const res = await fetch(`${apiUrl}/gallery`);
        if (!res.ok) throw new Error('فشل جلب عناصر المعرض');

        const data = await res.json();
        const galleryList = Array.isArray(data)
          ? data
          : Array.isArray(data?.items)
            ? data.items
            : Array.isArray(data?.data)
              ? data.data
              : [];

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

  useEffect(() => {
    if (!previewItem) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setPreviewItem(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [previewItem]);

  const safeItems = Array.isArray(items) ? items : [];
  const shots = safeItems.slice(0, limit);
  const previewImageSrc = previewItem
    ? resolveMediaSrc(previewItem) || fallbackGalleryImage
    : fallbackGalleryImage;

  return (
    <>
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
                  className="max-w-[310px] sm:max-w-none mx-auto w-full aspect-square rounded-xl sm:rounded-2xl bg-card overflow-hidden shadow-md"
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
                {shots.map((g, idx) => {
                  const itemId = g?._id || g?.id || idx;
                  // مطابقة تامة مع لوحة التحكم باستخدام media_url (مع دعم الحقول الاحتياطية)
                  const mediaSrc = resolveMediaSrc(g);
                  const isVideo =
                    g?.media_type === 'video' ||
                    Boolean(mediaSrc && mediaSrc.match(/\.(mp4|webm|ogg)$/i));
                  const imageSrc = mediaSrc || fallbackGalleryImage;

                  return (
                    <motion.figure
                      key={itemId}
                      variants={reveal}
                      className="group relative max-w-[310px] sm:max-w-none mx-auto w-full aspect-square rounded-xl sm:rounded-2xl overflow-hidden bg-card shadow-md hover:shadow-xl hover:-translate-y-1 transition-all duration-300"
                    >
                      {isVideo ? (
                        <div className="h-full w-full bg-muted flex flex-col items-center justify-center text-muted-foreground">
                          <Video className="h-10 w-10 mb-2" />
                          <span className="text-xs font-medium">فيديو توثيقي</span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setPreviewItem(g)}
                          aria-label={`عرض صورة ${g?.title || 'المعرض'} كاملة`}
                          className="block h-full w-full cursor-zoom-in text-right"
                        >
                          <Image
                            src={imageSrc}
                            alt={g?.title || 'صورة المعرض'}
                            width={1080}
                            height={1080}
                            className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
                          />
                        </button>
                      )}

                      {!isVideo && (
                        <button
                          type="button"
                          onClick={() => setPreviewItem(g)}
                          aria-label={`تكبير صورة ${g?.title || 'المعرض'}`}
                          className="absolute top-3 left-3 z-10 inline-flex items-center gap-1 rounded-full bg-black/70 hover:bg-black/85 text-white px-2.5 py-1 text-[11px] font-medium backdrop-blur-xs shadow-sm transition-colors cursor-pointer"
                        >
                          <ZoomIn className="h-3.5 w-3.5" />
                          <span>تكبير</span>
                        </button>
                      )}

                      <figcaption className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-foreground/85 via-foreground/40 to-transparent p-4 sm:p-5 pt-14 text-primary-foreground text-xs sm:text-sm font-semibold">
                        {g?.title}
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

      {/* نافذة عرض الصورة الكاملة بوضوح */}
      <AnimatePresence>
        {previewItem && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setPreviewItem(null)}
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs p-4 sm:p-8 flex items-center justify-center"
            role="dialog"
            aria-modal="true"
            aria-label={previewItem.title || 'معاينة صورة المعرض'}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-3xl w-full max-h-[90vh] flex flex-col items-center justify-center"
            >
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="self-end mb-3 inline-flex items-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
                <span>إغلاق</span>
              </button>

              <div className="w-full max-h-[80vh] flex items-center justify-center overflow-hidden rounded-2xl bg-black/40 shadow-2xl">
                <img
                  src={previewImageSrc}
                  alt={previewItem.title || 'صورة المعرض'}
                  className="max-w-full max-h-[80vh] w-auto h-auto object-contain"
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}