export default function EmptyState({ icon: Icon, message }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      {Icon && (
        <span className="h-12 w-12 rounded-2xl bg-secondary grid place-items-center mb-3">
          <Icon className="h-5 w-5 text-muted-foreground" />
        </span>
      )}
      <p className="text-sm text-muted-foreground">{message}</p>
    </div>
  );
}