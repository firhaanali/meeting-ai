import "server-only";
import { BlobNotFoundError, del, get, head, issueSignedToken, list, presignUrl, put } from "@vercel/blob";

export const MAX_AUDIO_BYTES = 500 * 1024 * 1024;
export const audioRetentionDays = () => Number(process.env.AUDIO_RETENTION_DAYS ?? 30);

// Browsers and iOS Shortcuts send different Content-Type aliases.
export const AUDIO_EXTENSIONS: Record<string, string[]> = {
  m4a: ["audio/mp4", "audio/x-m4a", "audio/m4a", "audio/aac"],
  mp4: ["audio/mp4", "video/mp4"],
  mp3: ["audio/mpeg", "audio/mp3"],
  wav: ["audio/wav", "audio/x-wav", "audio/wave"],
  webm: ["audio/webm", "video/webm"],
  ogg: ["audio/ogg"],
  aac: ["audio/aac"],
  flac: ["audio/flac", "audio/x-flac"],
};

export const audioPathname = (meetingId: string, ext: string) => `meetings/${meetingId}/original.${ext}`;
export const speechResultPathname = (meetingId: string) => `meetings/${meetingId}/speech_result.json`;

export async function createUploadUrl(pathname: string, allowedContentTypes: string[]) {
  const validUntil = Date.now() + 60 * 60 * 1000;
  const constraints = { allowedContentTypes, maximumSizeInBytes: MAX_AUDIO_BYTES };
  const token = await issueSignedToken({ pathname, operations: ["put"], validUntil, ...constraints });
  const { presignedUrl } = await presignUrl(token, {
    operation: "put",
    access: "private",
    pathname,
    validUntil,
    allowOverwrite: false,
    addRandomSuffix: false,
    ...constraints,
  });
  return { url: presignedUrl, validUntil };
}

export async function createReadUrl(pathname: string, ttlMs: number) {
  const validUntil = Date.now() + ttlMs;
  const token = await issueSignedToken({ pathname, operations: ["get"], validUntil });
  const { presignedUrl } = await presignUrl(token, { operation: "get", access: "private", pathname, validUntil });
  return presignedUrl;
}

export async function headOrNull(pathname: string) {
  try {
    return await head(pathname);
  } catch (err) {
    if (err instanceof BlobNotFoundError) return null;
    throw err;
  }
}

export async function putJson(pathname: string, data: unknown) {
  await put(pathname, JSON.stringify(data), {
    access: "private",
    contentType: "application/json",
    allowOverwrite: true,
  });
}

export async function readJson<T>(pathname: string): Promise<T | null> {
  const res = await get(pathname, { access: "private", useCache: false });
  if (!res || res.statusCode !== 200) return null;
  return JSON.parse(await new Response(res.stream).text()) as T;
}

export async function deleteMeetingBlobs(meetingId: string) {
  let cursor: string | undefined;
  do {
    const page = await list({ prefix: `meetings/${meetingId}/`, cursor });
    if (page.blobs.length) await del(page.blobs.map((b) => b.pathname));
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
}

export async function deleteBlobs(pathnames: string[]) {
  if (pathnames.length) await del(pathnames);
}
