import Counter from '@/components/motion/Counter';

export default function StatCard({ label, value, num, icon: Icon, highlight = false, hint }) {
  return (
    <div
      className={`rounded-2xl p-4 sm:p-5 transition-all duration-300 hover:-translate-y-0.5 ${
        highlight
          ? 'bg-foreground text-background shadow-lg shadow-foreground/10'
          : 'bg-card border border-border/70 hover:shadow-md hover:shadow-foreground/5'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className={`text-xs sm:text-sm ${highlight ? 'text-background/70' : 'text-muted-foreground'}`}>{label}</span>
        {Icon && (
          <span className={`h-8 w-8 rounded-xl grid place-items-center shrink-0 ${highlight ? 'bg-background/10 text-background' : 'bg-accent text-primary'}`}>
            <Icon className="h-4 w-4" />
          </span>
        )}
      </div>
      <div className="mt-3 font-display text-lg sm:text-2xl font-bold tracking-tight">
        {num != null ? <Counter value={num} /> : value}
      </div>
      {hint && <div className={`mt-1 text-xs ${highlight ? 'text-background/60' : 'text-muted-foreground'}`}>{hint}</div>}
    </div>
  );
}