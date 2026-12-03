export default function Panel({ title, action, children, className = '' }) {
  return (
    <section className={`rounded-2xl bg-card border border-border/70 p-4 sm:p-6 ${className}`}>
      {(title || action) && (
        <div className="flex items-center justify-between gap-3 mb-4">
          {title && <h2 className="font-display font-semibold text-base">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}