// Kids videos. Files are self-hosted (no YouTube player on /kids/: no tracking, no ads).
// Files live in the private R2 bucket ontariomoney-media and are served by our Worker at /media/*.
export const VIDEO_BASE = "/media/videos/kids";

export interface KidsVideo {
  id: string;            // folder name under VIDEO_BASE
  title: string;
  seconds: number;
  transcript: string;    // the voiceover script, shown under the player
}

export const KIDS_VIDEOS: Record<string, KidsVideo> = {
  "compound-interest": {
    id: "compound-interest",
    title: "Simple vs compound interest: which grows faster?",
    seconds: 78,
    transcript: "Two jars. Same thousand dollars. Same six percent a year. After twenty years, one has twenty-two hundred dollars, and the other has three thousand two hundred and seven. Same money, same rate. What's different? The simple jar only earns interest on the thousand dollars you started with. Sixty dollars a year, every year. Twenty years, twelve hundred dollars of interest, twenty-two hundred total. The compound jar earns interest on the interest too. Year one: sixty dollars. Year two: you're earning interest on a thousand and sixty, so sixty-three dollars and sixty cents instead of sixty. It starts slow, and then it takes off. By year twenty: three thousand two hundred and seven dollars. The difference is a thousand and seven dollars, and you didn't add a single dollar. That's why starting early matters. And it works the other way too. Borrow five hundred dollars on a credit card at twenty percent, pay nothing back, and the debt grows the same way, against you. Try it yourself. Race the jars on Ontario Money.",
  },
};

export const videoFiles = (id: string) => ({
  mp4: `${VIDEO_BASE}/${id}/${id}.mp4`,
  vtt: `${VIDEO_BASE}/${id}/${id}.vtt`,
  poster: `${VIDEO_BASE}/${id}/poster.jpg`,
});
