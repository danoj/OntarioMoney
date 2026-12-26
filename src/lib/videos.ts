// Kids videos (made by recording the real tools; scripts by Muse, approved by Daniel).
// Files live in the private R2 bucket ontariomoney-media and are served by our Worker at /media/*:
// no YouTube player on /kids/, so no tracking and no ads.
import list from "../data/kids-videos.json";

export const VIDEO_BASE = "/media/videos/kids";

export interface KidsVideo { id: string; title: string; tool_url: string; seconds: number; script: string; take: number }

export const KIDS_VIDEOS: Record<string, KidsVideo> = Object.fromEntries((list as KidsVideo[]).map((v) => [v.id, v]));

export const videoFiles = (id: string) => ({
  mp4: `${VIDEO_BASE}/${id}/${id}.mp4`,
  vtt: `${VIDEO_BASE}/${id}/${id}.vtt`,
  poster: `${VIDEO_BASE}/${id}/poster.jpg`,
});

export const videoLength = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Public YouTube channel and the RESP video (the kids videos were removed with the kids pages). */
export const YOUTUBE_CHANNEL = "https://www.youtube.com/@OntarioMoney";
const YOUTUBE_IDS: Record<string, string> = { "resp-calculator": "6_3DDV5lTl8" };
export const youtubeUrl = (id: string) => (YOUTUBE_IDS[id] ? `https://www.youtube.com/watch?v=${YOUTUBE_IDS[id]}` : undefined);
