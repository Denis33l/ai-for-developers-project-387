import type { MeetingType } from "@app/api-client";

import { ErrorPanel } from "@/components/ErrorPanel";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { MeetingTypeList } from "@/components/MeetingTypeList";
import { ShowMoreButton } from "@/components/ShowMoreButton";
import { useMeetingTypes } from "@/queries/meeting-types";

type MeetingTypesPanelProps = {
  onSelect?: (meetingType: MeetingType) => void;
  selectedId?: string | null;
};

export function MeetingTypesPanel({ onSelect, selectedId = null }: MeetingTypesPanelProps) {
  const query = useMeetingTypes();

  if (query.isPending) {
    return <LoadingSkeleton label="Загрузка типов встреч…" />;
  }

  if (query.isError) {
    return (
      <ErrorPanel
        message="Не удалось загрузить типы встреч"
        onRetry={() => {
          void query.refetch();
        }}
      />
    );
  }

  const items = query.data.pages.flatMap((page) => page.items);

  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground">Пока нет типов встреч</p>;
  }

  return (
    <div className="space-y-4">
      <MeetingTypeList items={items} onSelect={onSelect} selectedId={selectedId} />
      {query.hasNextPage ? (
        <ShowMoreButton
          isLoading={query.isFetchingNextPage}
          onClick={() => {
            void query.fetchNextPage();
          }}
        />
      ) : null}
    </div>
  );
}
