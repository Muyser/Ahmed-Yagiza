// نظام حركة موحد لمنصة أحمد يقظه — Subtle + Meaningful + Smooth
export const fadeUp = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: 'easeOut' } },
};

export const reveal = {
  hidden: { opacity: 0, y: 30 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.65, ease: 'easeOut' } },
};

export const stagger = (gap = 0.1) => ({
  hidden: {},
  visible: { transition: { staggerChildren: gap } },
});

export const viewportOnce = { once: true, amount: 0.2 };

export const springSoft = { type: 'spring', stiffness: 260, damping: 24 };