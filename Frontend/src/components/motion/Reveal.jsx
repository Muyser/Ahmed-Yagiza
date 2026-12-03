import { motion, useReducedMotion } from 'framer-motion';
import { reveal, viewportOnce } from '@/lib/motion';

export default function Reveal({ children, className = '' }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      variants={reveal}
      initial={reduce ? false : 'hidden'}
      whileInView="visible"
      viewport={viewportOnce}
    >
      {children}
    </motion.div>
  );
}