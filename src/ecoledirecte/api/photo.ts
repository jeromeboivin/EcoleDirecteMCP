/**
 * Student photo URLs.
 *
 * The API exposes a student's picture as a `photo` field (family profile,
 * class rosters, councils…) that points at `doc1.ecoledirecte.com/PhotoEleves/…`.
 * The path embeds an opaque per-student token, and the image is served without
 * any session cookie or token — the web app just loads it in an `<img>` with
 * `Referer: https://www.ecoledirecte.com/`.
 */

const PHOTO_BASE_URL = "https://doc1.ecoledirecte.com";

/** Referer the web app sends with photo requests. */
export const PHOTO_REFERER = "https://www.ecoledirecte.com/";

/**
 * Turn a raw `photo` value into an absolute https URL on an EcoleDirecte host.
 *
 * Accepts protocol-relative (`//doc1…`), root-relative (`/PhotoEleves/…`) and
 * absolute URLs. Returns `undefined` for empty values and for anything that
 * does not resolve to https on `ecoledirecte.com`, so a tampered payload can
 * never make the server fetch an arbitrary host.
 */
export function resolvePhotoUrl(value: string | undefined | null): string | undefined {
  const raw = value?.trim();
  if (!raw) return undefined;

  let candidate: string;
  if (raw.startsWith("//")) candidate = `https:${raw}`;
  else if (raw.startsWith("/")) candidate = `${PHOTO_BASE_URL}${raw}`;
  else candidate = raw;

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return undefined;
  }

  if (url.protocol !== "https:") return undefined;
  if (url.username || url.password) return undefined;
  if (url.hostname !== "ecoledirecte.com" && !url.hostname.endsWith(".ecoledirecte.com")) {
    return undefined;
  }
  return url.toString();
}
