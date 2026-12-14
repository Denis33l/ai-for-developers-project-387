import { Button } from "@/components/ui/button";

type ErrorPanelProps = {
  message: string;
  onRetry: () => void;
};

export function ErrorPanel({ message, onRetry }: ErrorPanelProps) {
  return (
    <div
      className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4"
      role="alert"
    >
      <p className="text-sm text-destructive">{message}</p>
      <Button onClick={onRetry} size="sm" type="button" variant="outline">
        Повторить
      </Button>
    </div>
  );
}
