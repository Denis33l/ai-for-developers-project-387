import { Button } from "@/components/ui/button";

type ShowMoreButtonProps = {
  isLoading: boolean;
  onClick: () => void;
};

export function ShowMoreButton({ isLoading, onClick }: ShowMoreButtonProps) {
  return (
    <Button disabled={isLoading} onClick={onClick} type="button" variant="outline">
      {isLoading ? "Загрузка…" : "Показать ещё"}
    </Button>
  );
}
