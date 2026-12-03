import { useEffect, useRef } from 'react';
import { animate, useInView, useReducedMotion } from 'framer-motion';

export default function Counter({ value }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true });
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!inView || !ref.current) return;
    if (reduce) {
      ref.current.textContent = Math.round(value).toLocaleString('en-US');
      return;
    }
    const controls = animate(0, value, {
      duration: 0.9,
      ease: 'easeOut',
      onUpdate: (v) => {
        if (ref.current) ref.current.textContent = Math.round(v).toLocaleString('en-US');
      },
    });
    return () => controls.stop();
  }, [inView, value, reduce]);

  return (
    <bdi ref={ref} dir="ltr" className="tabular-nums">
      {reduce ? Math.round(value).toLocaleString('en-US') : 0}
    </bdi>
  );
}