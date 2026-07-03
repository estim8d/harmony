import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Button,
  Input,
  Toolbar,
  ToolbarActions,
  ToolbarContent,
  ToolbarTitle,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  toast,
} from "@glaze/core/components";
import { Loader2, Settings } from "lucide-react";

import { SetupGate } from "./components/setup-gate";
import { SearchResults } from "./components/search-results";
import { NowPlaying } from "./components/now-playing";
import { searchSongs } from "./lib/apple-music";
import { player, usePlayer } from "./lib/player";

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

function Player() {
  const [term, setTerm] = useState("");
  const debounced = useDebounced(term, 350);
  const { connected, currentTrack } = usePlayer();

  const searchQuery = useQuery({
    queryKey: ["search", debounced],
    queryFn: () => searchSongs(debounced),
    enabled: debounced.trim().length > 0,
  });

  const connect = async () => {
    try {
      await player.connect();
      toast.success("Apple Music account connected");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Sign-in failed");
    }
  };

  const bg = currentTrack?.bgColor;
  const gradient = bg
    ? { background: `radial-gradient(120% 120% at 15% 0%, #${bg}, transparent 55%)` }
    : undefined;

  return (
    <div className="relative flex h-full flex-col overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-30 transition-[background] duration-700"
        style={gradient}
      />

      <Toolbar>
        <ToolbarContent>
          <ToolbarTitle>Harmony</ToolbarTitle>
        </ToolbarContent>
        <ToolbarActions>
          {!connected ? (
            <Button variant="glass" size="large" onClick={connect}>
              Connect Apple Music
            </Button>
          ) : null}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="glass"
                size="large"
                iconOnly
                aria-label="Settings"
                onClick={() => window.glazeAPI.glaze.ipc.invoke("window:openSettings")}
              >
                <Settings className="size-4.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Settings</TooltipContent>
          </Tooltip>
        </ToolbarActions>
      </Toolbar>

      <div className="relative flex min-h-0 flex-1">
        <div className="flex w-[380px] shrink-0 flex-col border-r border-separator">
          <div className="shrink-0 px-3 py-2">
            <Input
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="Search songs, artists, albums"
            />
          </div>
          <div className="min-h-0 flex-1">
            <SearchResults
              term={debounced}
              results={searchQuery.data ?? []}
              isLoading={searchQuery.isFetching}
              error={(searchQuery.error as Error | null) ?? null}
            />
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <NowPlaying connected={connected} onConnect={connect} />
        </div>
      </div>
    </div>
  );
}

export function HomeView() {
  const statusQuery = useQuery({
    queryKey: ["music", "status"],
    queryFn: () => window.glazeAPI.glaze.ipc.invoke<{ configured: boolean }>("music:getStatus"),
  });

  if (statusQuery.isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="size-6 animate-spin text-tertiary" />
      </div>
    );
  }

  if (!statusQuery.data?.configured) {
    return <SetupGate />;
  }

  return <Player />;
}
