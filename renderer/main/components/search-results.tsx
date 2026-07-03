// Left-hand results panel: a selectable list of catalog songs that feed the
// player queue when clicked.

import { List, ScrollArea, EmptyState, Text } from "@glaze/core/components";
import { Music } from "lucide-react";

import { artworkUrl, type Track } from "../lib/apple-music";
import { player, usePlayer } from "../lib/player";
import { formatTime } from "../lib/format";

function SkeletonList() {
  return (
    <div className="flex flex-col gap-1 px-4 py-2">
      {Array.from({ length: 9 }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 py-1.5">
          <div className="size-10 shrink-0 rounded-md bg-control-subtle" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <div className="h-3 w-2/3 rounded-md bg-control-subtle" />
            <div className="h-2.5 w-1/3 rounded-md bg-control-subtle" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SearchResults({
  term,
  results,
  isLoading,
  error,
}: {
  term: string;
  results: Track[];
  isLoading: boolean;
  error: Error | null;
}) {
  const { currentTrack, isPlaying } = usePlayer();

  if (error) {
    return <EmptyState className="h-full" title="Search failed" description={error.message} />;
  }
  if (!term.trim()) {
    return (
      <EmptyState
        className="h-full"
        title="Search Apple Music"
        description="Find any song, artist, or album to start listening."
      />
    );
  }
  if (isLoading && results.length === 0) {
    return <SkeletonList />;
  }
  if (results.length === 0) {
    return <EmptyState className="h-full" title="No results" description={`Nothing found for “${term}”.`} />;
  }

  return (
    <ScrollArea className="h-full">
      <List.Root items={results} getItemKey={(t) => t.id} className="px-2 py-1">
        {results.map((track, index) => {
          const active = currentTrack?.id === track.id;
          const art = artworkUrl(track.artworkTemplate, 100);
          return (
            <List.Item key={track.id} item={track} onClick={() => player.playQueue(results, index)}>
              <List.ItemIcon>
                {art ? (
                  <img src={art} alt="" className="size-10 rounded-md object-cover" />
                ) : (
                  <div className="flex size-10 items-center justify-center rounded-md bg-control">
                    <Music className="size-4 text-tertiary" />
                  </div>
                )}
              </List.ItemIcon>
              <List.ItemContent>
                <List.ItemTitle>{track.title}</List.ItemTitle>
                <List.ItemDescription>{track.artist}</List.ItemDescription>
              </List.ItemContent>
              <List.ItemAccessory>
                {active ? (
                  <Text variant="small" color="accent">
                    {isPlaying ? "Playing" : "Paused"}
                  </Text>
                ) : (
                  <Text variant="small" color="tertiary" className="tabular-nums">
                    {formatTime(track.durationMs)}
                  </Text>
                )}
              </List.ItemAccessory>
            </List.Item>
          );
        })}
      </List.Root>
    </ScrollArea>
  );
}
