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

/** Public YouTube channel and the 22 published videos (the 3 held until Jan 1 2027 are not listed, so they get no link). */
export const YOUTUBE_CHANNEL = "https://www.youtube.com/@OntarioMoney";
const YOUTUBE_IDS: Record<string, string> = {
  "ways-to-pay": "9k8ZYFGtWpM", "spend-save-give-jars": "bOT9J099pMc", "shopping-and-change": "YZSELBcVAac",
  "savings-goal-calculator": "2RpCOGBS5Y4", "resp-calculator": "6_3DDV5lTl8", "needs-vs-wants": "t7FNTh14HRg",
  "money-choices-sorter": "H1EOOP5zd0s", "k7-financial-fraud": "bFX0Z9dd7Yk", "k7-credit-debt": "_wbgsFwqoaI",
  "k7-consumer-awareness": "gIw3j1I3Pik", "financial-literacy-practice-test": "fWAnIYP1nzw", "currency-converter": "LESHQVvUk1Q",
  "canadian-money-game": "TxqwQDHq6uw", "budget-builder": "cBxKaJt4jQg", "allowance-compounder": "TcGG1zmDn0c",
  "credit-card-interest-calculator": "vAJSibXCe4w", "car-cost-calculator": "JYCuq_MOg5E", "buy-vs-lease-calculator": "dlBfWGQelNI",
  "appreciation-depreciation": "IjGaLp3QJfc", "annuity-calculator": "4--4S6frmjo", "compound-interest": "NYGRi3SPrLw", "k7-budgeting": "5GyZXWqrWd4",
};
export const youtubeUrl = (id: string) => (YOUTUBE_IDS[id] ? `https://www.youtube.com/watch?v=${YOUTUBE_IDS[id]}` : undefined);
