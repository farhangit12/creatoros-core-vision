import type { EvalDoc, EvalQuery } from "./eval";

// SYNTHETIC evaluation set written for this repo (not user data). Queries
// deliberately reuse some—but not all—words of the target doc, since the mock
// embedder only matches lexical overlap. Grow this set whenever retrieval changes.
export const DOCS: EvalDoc[] = [
  {
    id: "thumbnails",
    text: "Great YouTube thumbnails use high contrast colors, a single clear focal point, and large readable text. Faces with strong emotion increase click-through rate. Test two thumbnail variants and compare CTR after 48 hours.",
  },
  {
    id: "scripts",
    text: "A strong video script opens with a hook in the first five seconds, then states the promise, delivers value in short segments, and ends with a clear call to action. Keep sentences short and conversational.",
  },
  {
    id: "schedule",
    text: "Consistent posting schedule builds audience habit. Plan a content calendar a month ahead, batch record videos on one day, and schedule uploads for the hours when your subscribers are most active.",
  },
  {
    id: "monetization",
    text: "Creators earn money from ad revenue, sponsorships, affiliate links, memberships and digital products. Diversify income so that one platform algorithm change does not remove your earnings.",
  },
  {
    id: "seo",
    text: "Video SEO starts with keyword research. Put the main keyword in the title, description and first line, use relevant tags, and add chapters. Search traffic compounds over time unlike one-off viral spikes.",
  },
  {
    id: "editing",
    text: "Fast pacing keeps retention high. Cut silence, add jump cuts, use b-roll to illustrate points, and keep background music quiet under the voice. Export in 1080p or 4K with a consistent frame rate.",
  },
];

export const QUERIES: EvalQuery[] = [
  { q: "how do I make a thumbnail get more clicks", relevant: "thumbnails" },
  { q: "what text and colors work best in a thumbnail", relevant: "thumbnails" },
  { q: "how should my video script start with a hook", relevant: "scripts" },
  { q: "call to action at the end of a script", relevant: "scripts" },
  { q: "plan a content calendar and batch record", relevant: "schedule" },
  { q: "when should I schedule uploads for subscribers", relevant: "schedule" },
  { q: "ways creators earn money sponsorships affiliate", relevant: "monetization" },
  { q: "keyword research for video titles and tags", relevant: "seo" },
  { q: "how to get search traffic with SEO", relevant: "seo" },
  { q: "keep retention high with fast pacing and b-roll", relevant: "editing" },
  { q: "export video quality frame rate", relevant: "editing" },
];
