import type { APIRoute } from "astro";

// A small static sitemap for the polished pages. As the site grows we'll
// expand this — likely with a build-time job that bakes top-N word pages.
export const prerender = true;

const SITE = "https://wordcoach.io";

const urls = [
  { loc: "/", changefreq: "weekly", priority: "1.0" },
  { loc: "/about", changefreq: "monthly", priority: "0.5" },
  { loc: "/contact", changefreq: "yearly", priority: "0.3" },
  { loc: "/privacy", changefreq: "yearly", priority: "0.3" },
  { loc: "/terms", changefreq: "yearly", priority: "0.3" },
  // Guide pages
  { loc: "/guides/how-to-unscramble-words", changefreq: "monthly", priority: "0.8" },
  { loc: "/guides/esl-vocabulary-practice", changefreq: "monthly", priority: "0.8" },
  { loc: "/guides/word-games-for-kids", changefreq: "monthly", priority: "0.8" },
  { loc: "/guides/common-english-words", changefreq: "monthly", priority: "0.8" },
  { loc: "/guides/scrabble-word-finder", changefreq: "monthly", priority: "0.8" },
  // Seed words — popular examples linked from the homepage.
  { loc: "/word/eating", changefreq: "monthly", priority: "0.7" },
  { loc: "/word/listen", changefreq: "monthly", priority: "0.7" },
  { loc: "/word/garden", changefreq: "monthly", priority: "0.7" },
  { loc: "/word/teacher", changefreq: "monthly", priority: "0.7" },
  { loc: "/word/imagine", changefreq: "monthly", priority: "0.7" },
];

export const GET: APIRoute = () => {
  const today = new Date().toISOString().slice(0, 10);
  const body =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    urls
      .map(
        (u) =>
          `  <url>\n    <loc>${SITE}${u.loc}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`,
      )
      .join("\n") +
    `\n</urlset>\n`;
  return new Response(body, {
    status: 200,
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
};
