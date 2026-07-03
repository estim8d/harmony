// IPC handlers for Apple Music credential management + developer-token access.
// Thin boundary: validate input, delegate to the service.

import { ipcMain } from "@glaze/core/backend";

import { appleMusicService, type AppleMusicCredentials } from "../services/apple-music.js";

function parseCredentials(input: unknown): AppleMusicCredentials {
  if (typeof input !== "object" || input === null) {
    throw new Error("Invalid credentials payload.");
  }
  const { teamId, keyId, privateKey } = input as Record<string, unknown>;
  if (typeof teamId !== "string" || typeof keyId !== "string" || typeof privateKey !== "string") {
    throw new Error("teamId, keyId, and privateKey must all be strings.");
  }
  return { teamId, keyId, privateKey };
}

export function registerMusicHandlers(): void {
  ipcMain.handle("music:getStatus", async () => appleMusicService.getStatus());

  ipcMain.handle("music:saveCredentials", async (_event, payload: unknown) =>
    appleMusicService.saveCredentials(parseCredentials(payload)),
  );

  ipcMain.handle("music:getDeveloperToken", async () => appleMusicService.getDeveloperToken());

  ipcMain.handle("music:clearCredentials", async () => appleMusicService.clearCredentials());
}
