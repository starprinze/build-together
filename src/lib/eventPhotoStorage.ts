export interface EventPhotoStorageReference {
  url: string | null;
  thumbnail_url: string | null;
}

const PUBLIC_OBJECT_PREFIX = "/storage/v1/object/public/event-photos/";

function safeEventPath(eventId: string, value: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return null;
  }

  const segments = decoded.split("/");
  if (
    segments.length < 2 ||
    segments[0] !== eventId ||
    segments.some((segment) => !segment || segment === "." || segment === "..") ||
    decoded.includes("\\")
  ) {
    return null;
  }
  return decoded;
}

function pathFromPublicUrl(eventId: string, value: string): string | null {
  try {
    const url = new URL(value);
    const prefixIndex = url.pathname.indexOf(PUBLIC_OBJECT_PREFIX);
    if (prefixIndex < 0) return null;
    return safeEventPath(eventId, url.pathname.slice(prefixIndex + PUBLIC_OBJECT_PREFIX.length));
  } catch {
    return null;
  }
}

/** Return only Supabase event-photo objects stored beneath this event's folder. */
export function getEventPhotoStoragePaths(
  eventId: string,
  photos: EventPhotoStorageReference[],
): string[] {
  const paths = new Set<string>();
  for (const photo of photos) {
    if (photo.thumbnail_url && !photo.thumbnail_url.startsWith("http")) {
      const path = safeEventPath(eventId, photo.thumbnail_url);
      if (path) paths.add(path);
    }
    if (photo.url) {
      const path = pathFromPublicUrl(eventId, photo.url);
      if (path) paths.add(path);
    }
  }
  return [...paths];
}