import { motion } from 'framer-motion';

const STYLES = {
  primary: 'bg-primary text-primary-foreground hover:bg-brand shadow-sm',
  brand: 'bg-brand text-primary-foreground hover:bg-primary shadow-sm',
  outline: 'bg-card text-foreground border border-border hover:bg-secondary',
  ghost: 'bg-transparent text-primary hover:bg-secondary',
};

export default function MotionButton({ variant = 'primary', href, className = '', children, ...props }) {
  const Tag = href ? motion.a : motion.button;
  return (
    <Tag
      href={href}
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.97 }}
      transition={{ duration: 0.15 }}
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-6 h-12 text-sm font-semibold cursor-pointer transition-colors disabled:opacity-50 ${STYLES[variant]} ${className}`}
      {...props}
    >
      {children}
    </Tag>
  );
}