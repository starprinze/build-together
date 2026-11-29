/**
 * YouTube Live — embed only. There is no YouTube API integration: organisers
 * paste a link and control the live status manually.
 */
export type StreamStatus = "scheduled" | "live" | "ended";

export interface LiveStream {
  id: string;
  event_id: string;
  match_id: string | null;
  title: string;
  provider: string;
  embed_url: string;
  status: StreamStatus;
  sort_order: number;
}

/** Turn any common YouTube URL (watch, youtu.be, live, shorts, embed) into an embed URL. */
export function toYouTubeEmbed(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw.startsWith("http") ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^www\.|^m\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = url.pathname.slice(1).split("/")[0] || null;
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (url.pathname === "/watch") id = url.searchParams.get("v");
    else {
      const m = url.pathname.match(/^\/(embed|live|shorts)\/([^/?#]+)/);
      if (m) id = m[2];
    }
  }
  if (!id || !/^[A-Za-z0-9_-]{6,20}$/.test(id)) return null;
  return `https://www.youtube-nocookie.com/embed/${id}`;
}