const STYLES = {
  pending: 'bg-accent text-accent-foreground',
  scheduled: 'bg-accent text-accent-foreground',
  approved: 'bg-chart-2/15 text-chart-2',
  confirmed: 'bg-chart-2/15 text-chart-2',
  verified: 'bg-chart-2/15 text-chart-2',
  live: 'bg-destructive/10 text-destructive',
  rejected: 'bg-destructive/10 text-destructive',
  draft: 'bg-secondary text-muted-foreground',
  published: 'bg-primary/10 text-primary',
  cancelled: 'bg-secondary text-muted-foreground',
  completed: 'bg-secondary text-muted-foreground',
};

export default function StatusBadge({ status, labels = {} }) {
  return (
    <span className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold ${STYLES[status] || 'bg-secondary text-muted-foreground'}`}>
      {labels[status] || status}
    </span>
  );
}