// The centerpiece: large artwork, track metadata, scrubber, and full transport
// controls driven by the shared player engine.

import { Button, EmptyState, Slider, Text, ToggleButton } from "@glaze/core/components";
import {
  Loader2,
  Music2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
} from "lucide-react";

import { artworkUrl } from "../lib/apple-music";
import { player, usePlayer } from "../lib/player";
import { formatTime } from "../lib/format";

export function NowPlaying({ connected, onConnect }: { connected: boolean; onConnect: () => void }) {
  const p = usePlayer();
  const track = p.currentTrack;

  if (!track) {
    return (
      <EmptyState
        className="h-full"
        media={
          <div className="flex size-20 items-center justify-center rounded-card bg-control">
            <Music2 className="size-9 text-tertiary" />
          </div>
        }
        title="Nothing playing"
        description="Pick a track from your search to start listening."
      />
    );
  }

  const art = artworkUrl(track.artworkTemplate, 600);
  const duration = p.durationMs || track.durationMs || 1;
  const position = Math.min(p.positionMs, duration);

  return (
    <div className="flex h-full flex-col items-center justify-center gap-6 px-8 py-10">
      {art ? (
        <img
          src={art}
          alt={`${track.album || track.title} cover`}
          className="size-64 rounded-card object-cover shadow-2xl"
        />
      ) : (
        <div className="flex size-64 items-center justify-center rounded-card bg-control shadow-2xl">
          <Music2 className="size-16 text-tertiary" />
        </div>
      )}

      <div className="flex max-w-md flex-col items-center gap-1 text-center">
        <Text variant="heading1" truncate className="max-w-md">
          {track.title}
        </Text>
        <Text variant="large" color="secondary" truncate className="max-w-md">
          {track.artist}
        </Text>
        {track.album ? (
          <Text variant="small" color="tertiary" truncate className="max-w-md">
            {track.album}
          </Text>
        ) : null}
      </div>

      <div className="flex w-full max-w-md flex-col gap-1">
        <Slider
          value={[position]}
          min={0}
          max={duration}
          onValueChange={(vals) => player.seek(vals[0] ?? 0)}
          aria-label="Seek"
        />
        <div className="flex justify-between">
          <Text variant="small" color="tertiary" className="tabular-nums">
            {formatTime(position)}
          </Text>
          <Text variant="small" color="tertiary" className="tabular-nums">
            {formatTime(duration)}
          </Text>
        </div>
      </div>

      <div className="flex items-center gap-5">
        <ToggleButton
          variant="transparent"
          size="large"
          iconOnly
          pressed={p.shuffle}
          onPressedChange={() => player.toggleShuffle()}
          aria-label="Shuffle"
        >
          <Shuffle className="size-5" />
        </ToggleButton>
        <Button variant="transparent" size="large" iconOnly onClick={() => player.prev()} aria-label="Previous">
          <SkipBack className="size-6" />
        </Button>
        <Button
          variant="accent"
          iconOnly
          onClick={() => player.togglePlay()}
          aria-label={p.isPlaying ? "Pause" : "Play"}
          className="size-16 rounded-full"
        >
          {p.isLoading ? (
            <Loader2 className="size-7 animate-spin" />
          ) : p.isPlaying ? (
            <Pause className="size-7" />
          ) : (
            <Play className="size-7" />
          )}
        </Button>
        <Button variant="transparent" size="large" iconOnly onClick={() => player.next()} aria-label="Next">
          <SkipForward className="size-6" />
        </Button>
        <Button
          variant="transparent"
          size="large"
          iconOnly
          onClick={() => player.cycleRepeat()}
          aria-label="Repeat"
          className={p.repeat !== "off" ? "text-accent" : undefined}
        >
          {p.repeat === "one" ? <Repeat1 className="size-5" /> : <Repeat className="size-5" />}
        </Button>
      </div>

      <div className="flex w-full max-w-xs items-center gap-3">
        <Volume2 className="size-4 shrink-0 text-tertiary" />
        <Slider
          value={[Math.round(p.volume * 100)]}
          min={0}
          max={100}
          onValueChange={(vals) => player.setVolume((vals[0] ?? 0) / 100)}
          aria-label="Volume"
        />
      </div>

      <div className="flex h-6 items-center gap-2">
        {p.fullPlayback ? (
          <Text variant="small" color="secondary">
            Playing full track
          </Text>
        ) : (
          <>
            <Text variant="small" color="tertiary">
              30-second preview
            </Text>
            {!connected ? (
              <Button variant="transparent" size="small" onClick={onConnect}>
                Connect for full songs
              </Button>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
