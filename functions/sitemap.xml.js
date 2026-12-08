import { readCMS } from "./api/cms-core.js";

const DOMAIN = "https://interdecor.bg";

function validSlug(value) {
  return typeof value === "string" &&
    /^[a-z0-9-]+$/.test(value);
}

function escapeXML(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function onRequestGet({ env }) {
  try {
    const cms = await readCMS(env);

    const stored = await env.IMAGES.get("pages.json");
    const data = stored
      ? await stored.json()
      : { pages: [] };

    const pages = Array.isArray(data.pages)
      ? data.pages
      : [];

    const urls = new Set();

    // Начална страница
    urls.add(DOMAIN + "/");

    // Основни публикувани страници
    for (const page of pages) {
      if (
        page.status === "published" &&
        validSlug(page.slug) &&
        !["admin", "api", "media", "test-page"]
          .includes(page.slug)
      ) {
        urls.add(DOMAIN + "/" + page.slug + "/");
      }
    }

    // Блог
    urls.add(DOMAIN + "/blog/");

    // Публикувани проекти
    for (const project of cms.projects || []) {
      if (
        project.status === "published" &&
        validSlug(project.slug)
      ) {
        urls.add(
          DOMAIN + "/projects/" + project.slug + "/"
        );
      }
    }

    // Публикувани статии
    for (const article of cms.articles || []) {
      if (
        article.status === "published" &&
        validSlug(article.slug)
      ) {
        urls.add(
          DOMAIN + "/blog/" + article.slug + "/"
        );
      }
    }

    const entries = Array.from(urls)
      .map(url => [
        "  <url>",
        "    <loc>" + escapeXML(url) + "</loc>",
        "  </url>"
      ].join("\n"))
      .join("\n");

    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      entries,
      '</urlset>'
    ].join("\n");

    return new Response(xml, {
      status: 200,
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "public, max-age=300",
        "X-Content-Type-Options": "nosniff"
      }
    });

  } catch (error) {
    console.error("Sitemap error:", error);

    return new Response(
      "Sitemap temporarily unavailable.",
      {
        status: 503,
        headers: {
          "Cache-Control": "no-store"
        }
      }
    );
  }
}
