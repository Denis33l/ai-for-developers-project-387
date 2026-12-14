type SuccessBannerProps = {
  details?: string;
  message: string;
};

export function SuccessBanner({ details, message }: SuccessBannerProps) {
  return (
    <div
      aria-live="polite"
      className="space-y-1 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-emerald-900"
      role="status"
    >
      <p className="text-sm font-semibold">{message}</p>
      {details ? <p className="text-sm">{details}</p> : null}
    </div>
  );
}
