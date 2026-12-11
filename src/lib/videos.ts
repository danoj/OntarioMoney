// Kids videos (made by recording the real tools; scripts by Muse, approved by Daniel).
// Files live in the private R2 bucket ontariomoney-media and are served by our Worker at /media/*:
// no YouTube player on /kids/, so no tracking and no ads.
import list from "../data/kids-videos.json";

export const VIDEO_BASE = "/media/videos/kids";

export interface KidsVideo { id: string; title: string; tool_url: string; seconds: number; script: string; take: number }

export const KIDS_VIDEOS: Record<string, KidsVideo> = Object.fromEntries((list as KidsVideo[]).map((v) => [v.id, v]));

/** The one-minute explainer for each Grade 10 test topic (data/grade10-practice.json topic ids). */
export const TOPIC_VIDEOS: Record<string, string> = {
  budgeting: "k7-budgeting",
  interest: "compound-interest",
  earning: "k7-earning-saving",
  taxes: "k7-taxes",
  credit: "k7-credit-debt",
  consumer: "k7-consumer-awareness",
  fraud: "k7-financial-fraud",
};

export const videoFiles = (id: string) => ({
  mp4: `${VIDEO_BASE}/${id}/${id}.mp4`,
  vtt: `${VIDEO_BASE}/${id}/${id}.vtt`,
  poster: `${VIDEO_BASE}/${id}/poster.jpg`,
});

export const videoLength = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
