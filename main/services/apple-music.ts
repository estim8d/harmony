// Apple Music (MusicKit) credential storage + developer-token minting.
//
// The user supplies their Apple Developer MusicKit credentials (Team ID, Key ID,
// and the contents of the AuthKey_XXXX.p8 private key). We store them encrypted
// with the native safeStorage backend and use them to sign a short-lived ES256
// JWT "developer token" that the frontend passes to MusicKit JS / the Apple
// Music API.

import * as fs from "fs";
import * as path from "path";

import jwt from "jsonwebtoken";
import { app, safeStorage, logger } from "@glaze/core/backend";

export interface AppleMusicCredentials {
  teamId: string;
  keyId: string;
  privateKey: string; // PEM contents of the .p8 file
}

// Developer tokens can live up to 180 days; we mint for 150 and refresh well
// before expiry so a long-running session never serves an expired token.
const TOKEN_TTL_SECONDS = 150 * 24 * 60 * 60;
const TOKEN_REFRESH_BUFFER_SECONDS = 24 * 60 * 60;

function credentialsPath(): string {
  return path.join(app.getPath("userData"), "apple-music-credentials.enc");
}

let cachedToken: { token: string; expiresAt: number } | null = null;

function normalizePrivateKey(privateKey: string): string {
  // Users may paste the key with escaped newlines or surrounding whitespace.
  return privateKey.replace(/\\n/g, "\n").trim();
}

function mintDeveloperToken(creds: AppleMusicCredentials): string {
  const key = normalizePrivateKey(creds.privateKey);
  return jwt.sign({}, key, {
    algorithm: "ES256",
    expiresIn: TOKEN_TTL_SECONDS,
    issuer: creds.teamId.trim(),
    header: { alg: "ES256", kid: creds.keyId.trim() },
  });
}

async function readStoredCredentials(): Promise<AppleMusicCredentials | null> {
  const file = credentialsPath();
  if (!fs.existsSync(file)) {
    return null;
  }
  try {
    const encrypted = await fs.promises.readFile(file);
    const json = await safeStorage.decryptString(encrypted);
    const parsed = JSON.parse(json) as AppleMusicCredentials;
    if (!parsed.teamId || !parsed.keyId || !parsed.privateKey) {
      return null;
    }
    return parsed;
  } catch (error) {
    logger.error("apple-music", "Failed to read stored credentials", error);
    return null;
  }
}

export const appleMusicService = {
  async getStatus(): Promise<{ configured: boolean }> {
    const creds = await readStoredCredentials();
    return { configured: creds !== null };
  },

  async saveCredentials(creds: AppleMusicCredentials): Promise<{ ok: true }> {
    const teamId = creds.teamId?.trim();
    const keyId = creds.keyId?.trim();
    const privateKey = normalizePrivateKey(creds.privateKey ?? "");

    if (!teamId || !keyId || !privateKey) {
      throw new Error("Team ID, Key ID, and the .p8 private key are all required.");
    }
    if (!privateKey.includes("BEGIN PRIVATE KEY")) {
      throw new Error("The private key must be the full contents of your AuthKey_XXXX.p8 file (PEM format).");
    }

    // Validate the credentials by minting a token now — surfaces bad keys immediately.
    const normalized: AppleMusicCredentials = { teamId, keyId, privateKey };
    try {
      mintDeveloperToken(normalized);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Could not sign a token with these credentials: ${message}`);
    }

    if (!(await safeStorage.isEncryptionAvailable())) {
      throw new Error("Secure storage is unavailable on this system, so credentials cannot be saved safely.");
    }

    const encrypted = await safeStorage.encryptString(JSON.stringify(normalized));
    await fs.promises.writeFile(credentialsPath(), encrypted);
    cachedToken = null;
    logger.info("apple-music", "Saved Apple Music credentials");
    return { ok: true };
  },

  async getDeveloperToken(): Promise<{ token: string }> {
    const now = Math.floor(Date.now() / 1000);
    if (cachedToken && cachedToken.expiresAt - TOKEN_REFRESH_BUFFER_SECONDS > now) {
      return { token: cachedToken.token };
    }

    const creds = await readStoredCredentials();
    if (!creds) {
      throw new Error("Apple Music credentials are not configured.");
    }

    const token = mintDeveloperToken(creds);
    cachedToken = { token, expiresAt: now + TOKEN_TTL_SECONDS };
    return { token };
  },

  async clearCredentials(): Promise<{ ok: true }> {
    const file = credentialsPath();
    if (fs.existsSync(file)) {
      await fs.promises.unlink(file);
    }
    cachedToken = null;
    logger.info("apple-music", "Cleared Apple Music credentials");
    return { ok: true };
  },
};
