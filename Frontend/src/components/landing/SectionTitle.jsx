import Reveal from '@/components/motion/Reveal';

export default function SectionTitle({ overline, title, subtitle }) {
  return (
    <Reveal className="text-center max-w-2xl mx-auto mb-12 sm:mb-16">
      {overline && (
        <span className="inline-flex items-center gap-2 rounded-full bg-accent text-accent-foreground px-4 py-1.5 text-xs font-semibold">
          {overline}
        </span>
      )}
      <h2 className="font-display text-3xl sm:text-4xl font-bold mt-4 leading-snug">{title}</h2>
      {subtitle && <p className="text-muted-foreground mt-4 leading-relaxed">{subtitle}</p>}
    </Reveal>
  );
}