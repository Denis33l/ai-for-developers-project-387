type LoadingSkeletonProps = {
  label?: string;
};

export function LoadingSkeleton({ label = "Загрузка…" }: LoadingSkeletonProps) {
  return (
    <div aria-live="polite" className="space-y-3" role="status">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="h-16 animate-pulse rounded-lg bg-muted" />
      <div aria-hidden="true" className="h-16 animate-pulse rounded-lg bg-muted" />
    </div>
  );
}
