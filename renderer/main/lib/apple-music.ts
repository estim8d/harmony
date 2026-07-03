// Apple Music catalog client + MusicKit JS bootstrap.
//
// Catalog search runs against the Apple Music API using only the backend-minted
// developer token, so it works without the user signing in. MusicKit JS is used
// for user authorization and full-length playback when available.

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  /** Artwork URL template containing {w}/{h} placeholders. */
  artworkTemplate: string | null;
  /** Hex (no leading #) background color supplied by Apple for this artwork. */
  bgColor: string | null;
  textColor: string | null;
  previewUrl: string | null;
  durationMs: number;
}

// Minimal shapes for the slices of the Apple Music API response we consume.
interface AppleArtwork {
  url?: string;
  bgColor?: string;
  textColor1?: string;
}
interface AppleSongAttributes {
  name?: string;
  artistName?: string;
  albumName?: string;
  durationInMillis?: number;
  artwork?: AppleArtwork;
  previews?: { url?: string }[];
}
interface AppleSong {
  id: string;
  attributes?: AppleSongAttributes;
}

function invoke<T>(channel: string, ...args: unknown[]): Promise<T> {
  return window.glazeAPI.glaze.ipc.invoke<T>(channel, ...args);
}

let cachedToken: string | null = null;

async function getDeveloperToken(): Promise<string> {
  if (cachedToken) return cachedToken;
  const { token } = await invoke<{ token: string }>("music:getDeveloperToken");
  cachedToken = token;
  return token;
}

export function resetTokenCache(): void {
  cachedToken = null;
}

/** Build a concrete artwork URL from Apple's {w}x{h} template. */
export function artworkUrl(template: string | null, size: number): string | null {
  if (!template) return null;
  return template.replace("{w}", String(size)).replace("{h}", String(size)).replace("{f}", "jpg");
}

function toTrack(song: AppleSong): Track {
  const a = song.attributes ?? {};
  return {
    id: song.id,
    title: a.name ?? "Unknown",
    artist: a.artistName ?? "Unknown Artist",
    album: a.albumName ?? "",
    artworkTemplate: a.artwork?.url ?? null,
    bgColor: a.artwork?.bgColor ?? null,
    textColor: a.artwork?.textColor1 ?? null,
    previewUrl: a.previews?.[0]?.url ?? null,
    durationMs: a.durationInMillis ?? 0,
  };
}

export async function searchSongs(term: string, storefront = "us"): Promise<Track[]> {
  const trimmed = term.trim();
  if (!trimmed) return [];
  const token = await getDeveloperToken();
  const url =
    `https://api.music.apple.com/v1/catalog/${storefront}/search` +
    `?term=${encodeURIComponent(trimmed)}&types=songs&limit=25`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Apple Music search failed (${res.status})${body ? `: ${body.slice(0, 200)}` : ""}`);
  }
  const json = (await res.json()) as { results?: { songs?: { data?: AppleSong[] } } };
  return (json.results?.songs?.data ?? []).map(toTrack);
}

// ── MusicKit JS ─────────────────────────────────────────────────────────

// MusicKit JS attaches a global; we keep its surface loosely typed since the
// library ships no first-party types for the CDN build.
type MusicKitGlobal = {
  configure: (opts: unknown) => Promise<unknown>;
  getInstance: () => MusicKitInstance;
};
export type MusicKitInstance = {
  isAuthorized: boolean;
  authorize: () => Promise<string>;
  unauthorize: () => Promise<void>;
  setQueue: (opts: { song?: string; songs?: string[]; startPlaying?: boolean }) => Promise<unknown>;
  play: () => Promise<void>;
  pause: () => void;
  stop: () => void;
  seekToTime: (seconds: number) => Promise<void>;
  volume: number;
  addEventListener: (name: string, cb: (e: unknown) => void) => void;
  currentPlaybackTime: number;
  currentPlaybackDuration: number;
};

declare global {
  interface Window {
    MusicKit?: MusicKitGlobal;
  }
}

function waitForMusicKit(): Promise<MusicKitGlobal> {
  return new Promise((resolve, reject) => {
    if (window.MusicKit) {
      resolve(window.MusicKit);
      return;
    }
    const timeout = window.setTimeout(
      () => reject(new Error("MusicKit JS failed to load (check your network connection).")),
      15000,
    );
    document.addEventListener(
      "musickitloaded",
      () => {
        window.clearTimeout(timeout);
        if (window.MusicKit) resolve(window.MusicKit);
        else reject(new Error("MusicKit JS loaded but is unavailable."));
      },
      { once: true },
    );
  });
}

let instancePromise: Promise<MusicKitInstance> | null = null;

export function configureMusicKit(): Promise<MusicKitInstance> {
  if (!instancePromise) {
    instancePromise = (async () => {
      const MusicKit = await waitForMusicKit();
      const token = await getDeveloperToken();
      await MusicKit.configure({
        developerToken: token,
        app: { name: "Harmony", build: "1.0.0" },
      });
      return MusicKit.getInstance();
    })().catch((err) => {
      instancePromise = null;
      throw err;
    });
  }
  return instancePromise;
}
