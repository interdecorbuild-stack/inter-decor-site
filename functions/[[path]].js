
import { readCMS, getPageSections } from "./api/cms-core.js";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

const e = escapeHtml;

function renderContent(value) {
  return String(value || "")
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map(p => p.trim())
    .filter(Boolean)
    .map(p => `<p>${e(p).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

function safeUrl(value) {
  const url = String(value || "").trim();

  if (
    url.startsWith("/") &&
    !url.startsWith("//") &&
    !url.includes("\\") &&
    !/[\u0000-\u001f]/.test(url)
  ) {
    return url;
  }

  if (/^https:\/\//i.test(url)) {
    try {
      return new URL(url).href;
    } catch {}
  }

  return "";
}

function mediaUrl(value, video = false) {
  const key = String(value || "").replace(/^\/media\//, "");

  const pattern = video
    ? /^(projects|media)\/[a-f0-9-]+\.(mp4|webm)$/i
    : /^(projects|media)\/[a-f0-9-]+\.(jpg|png|webp|avif)$/i;

  return pattern.test(key) ? "/media/" + key : "";
}

function color(value, fallback = "") {
  return /^#[0-9a-f]{6}$/i.test(value || "")
    ? value
    : fallback;
}

function number(value, fallback, min, max) {
  const n = Number(value);
  return value !== "" && Number.isFinite(n)
    ? Math.max(min, Math.min(max, n))
    : fallback;
}

function image(value, alt = "", eager = false) {
  const url = mediaUrl(value);

  return url
    ? `<img src="${e(url)}" alt="${e(alt)}"
        loading="${eager ? "eager" : "lazy"}"
        decoding="async">`
    : "";
}

function button(text, url) {
  const href = safeUrl(url);

  return text && href
    ? `<a class="cms-btn" href="${e(href)}">${e(text)}</a>`
    : "";
}

async function readPages(env) {
  const object = await env.IMAGES.get("pages.json");

  if (!object) return [];

  const data = await object.json();

  return Array.isArray(data?.pages) ? data.pages : [];
}

function sectionHeading(s) {
  return `
    ${s.subtitle
      ? `<div class="cms-eyebrow">${e(s.subtitle)}</div>`
      : ""}
    ${s.title ? `<h2>${e(s.title)}</h2>` : ""}
  `;
}

function sectionText(s) {
  return `
    ${sectionHeading(s)}
    <div class="cms-richtext">
      ${renderContent(s.content)}
    </div>
    ${button(s.buttonText, s.buttonUrl)}
  `;
}

function sectionStyle(s) {
  const background = color(s.background);
  const textColor = color(s.textColor);

  const alignment = ["left", "center", "right"]
    .includes(s.alignment)
    ? s.alignment
    : "left";

  return [
    background ? `background-color:${background}` : "",
    textColor ? `color:${textColor}` : "",
    `text-align:${alignment}`,
    `--section-padding:${number(s.padding, 48, 0, 160)}px`,
    `--section-height:${number(s.height, 400, 100, 1000)}px`,
    `--section-columns:${number(s.columns, 3, 1, 4)}`
  ].filter(Boolean).join(";");
}

function renderItems(items) {
  if (!Array.isArray(items)) return "";

  return items.map(item => `
    <article class="cms-item">
      ${image(item.image, item.title)}
      <div class="cms-item-copy">
        ${item.title ? `<h3>${e(item.title)}</h3>` : ""}
        ${item.subtitle ? `<p>${e(item.subtitle)}</p>` : ""}
        ${renderContent(item.content)}
        ${item.price
          ? `<strong>${e(item.price)}</strong>`
          : ""}
        ${button(item.url ? "РАЗГЛЕДАЙТЕ" : "", item.url)}
      </div>
    </article>
  `).join("");
}

function renderGallery(images, title) {
  if (!Array.isArray(images)) return "";

  return images.map(key => {
    const url = mediaUrl(key);

    return url
      ? `<a class="cms-gallery-photo"
          href="${e(url)}" target="_blank"
          rel="noopener">
          ${image(key, title)}
        </a>`
      : "";
  }).join("");
}

function renderSection(s, cms) {
  if (!s || s.visible === false) return "";

  const style = sectionStyle(s);
  const width = s.fullWidth ? "cms-full" : "cms-contained";
  const picture = image(s.image, s.title);

  const wrap = (content, extra = "") => `
    <section class="cms-section ${width} ${extra}"
      style="${e(style)}">
      ${content}
    </section>
  `;

  switch (s.type) {

    case "hero":
    case "banner": {
      const url = mediaUrl(s.image);

      const background = url
        ? `background-image:linear-gradient(
            rgba(25,25,20,.48),
            rgba(25,25,20,.48)
          ),url('${url}');`
        : "";

      return wrap(`
        <div class="cms-banner-inner ${url ? "with-photo" : ""}"
          style="${e(background)}">
          <div class="cms-banner-copy">
            ${sectionText(s)}
          </div>
        </div>
      `, "cms-banner-section");
    }

    case "image-left":
    case "image-right":
      return wrap(`
        <div class="cms-split ${
          s.type === "image-right" ? "cms-reverse" : ""
        }">
          ${picture
            ? `<div class="cms-split-image">${picture}</div>`
            : ""}
          <div class="cms-split-copy">
            ${sectionText(s)}
          </div>
        </div>
      `, "cms-split-section");

    case "image":
      return wrap(`
        ${sectionHeading(s)}
        <div class="cms-single-image">${picture}</div>
        ${renderContent(s.content)}
        ${button(s.buttonText, s.buttonUrl)}
      `);

    case "gallery":
    case "slider":
      return wrap(`
        ${sectionHeading(s)}
        ${renderContent(s.content)}
        <div class="cms-gallery ${
          s.type === "slider" ? "cms-slider" : ""
        }">
          ${renderGallery(s.images, s.title)}
        </div>
        ${button(s.buttonText, s.buttonUrl)}
      `);

    case "categories":
      return wrap(`
        ${sectionHeading(s)}
        ${renderContent(s.content)}
        <div class="cms-items">
          ${renderItems(s.items?.length
            ? s.items
            : (cms.categories || []).map(c => ({
                title: c.title,
                content: c.description,
                image: c.image,
                url: "/" + c.slug + "/"
              }))
          )}
        </div>
      `);

    case "video": {
      const video = mediaUrl(s.video, true);
      const external = safeUrl(s.videoUrl);

      return wrap(`
        ${sectionHeading(s)}
        ${video
          ? `<video class="cms-video"
              src="${e(video)}"
              controls playsinline
              preload="metadata"></video>`
          : button("ГЛЕДАЙТЕ ВИДЕОТО", external)}
        ${renderContent(s.content)}
      `);
    }

    case "prices":
      return wrap(`
        ${sectionHeading(s)}
        ${renderContent(s.content)}
        <div class="cms-prices">
          ${(s.items || []).map(item => `
            <div class="cms-price-row">
              <span>${e(item.title)}</span>
              <strong>${e(item.price)}</strong>
            </div>
          `).join("")}
        </div>
      `);

    case "reviews":
      return wrap(`
        ${sectionHeading(s)}
        <div class="cms-items">
          ${(s.items || []).map(item => `
            <article class="cms-review">
              <div class="cms-stars">${
                "★".repeat(Math.round(
                  number(item.rating, 5, 1, 5)
                ))
              }</div>
              ${renderContent(item.content)}
              <strong>${e(item.author || item.title)}</strong>
            </article>
          `).join("")}
        </div>
      `);

    case "projects":
    case "blog": {
      const entries = s.type === "projects"
        ? cms.projects
        : cms.articles;

      const items = s.items?.length
        ? s.items
        : (entries || [])
          .filter(item => item.status === "published")
          .map(item => ({
            title: item.title,
            subtitle: item.subtitle,
            image: item.image,
            url: s.type === "projects"
              ? "/projects/"
              : "/blog/"
          }));

      return wrap(`
        ${sectionHeading(s)}
        ${renderContent(s.content)}
        <div class="cms-items">${renderItems(items)}</div>
        ${button(s.buttonText, s.buttonUrl)}
      `);
    }

    case "contact":
      return wrap(`
        ${sectionHeading(s)}
        ${renderContent(s.content)}
        ${button(
          s.buttonText || "СВЪРЖЕТЕ СЕ С НАС",
          s.buttonUrl || "/contacts/"
        )}
      `);

    case "divider":
      return wrap(`<div class="cms-line"></div>`);

    case "spacer":
      return `<div style="height:${
        number(s.height, 40, 0, 400)
      }px"></div>`;

    case "text":
    default:
      return wrap(`
        <div class="cms-text-block">
          ${sectionText(s)}
          ${s.items?.length
            ? `<div class="cms-items">
                ${renderItems(s.items)}
              </div>`
            : ""}
        </div>
      `);
  }
}

function renderNavigation(items, slug) {
  if (!Array.isArray(items)) return "";

  return items
    .filter(item => item.visible !== false && safeUrl(item.url))
    .map(item => {
      const active = item.url.replace(/\/+$/, "") === "/" + slug;

      const children = (item.children || [])
        .filter(c => c.visible !== false && safeUrl(c.url));

      return `
        <div class="cms-nav-item">
          <a href="${e(safeUrl(item.url))}"
            ${active ? 'aria-current="page"' : ""}>
            ${e(item.title)}
          </a>
          ${children.length ? `
            <div class="cms-subnav">
              ${children.map(c => `
                <a href="${e(safeUrl(c.url))}">
                  ${e(c.title)}
                </a>
              `).join("")}
            </div>
          ` : ""}
        </div>
      `;
    }).join("");
}

function pageHtml(page, cms, sections) {
  const settings = cms.settings || {};
  const title = e(page.title);
  const subtitle = e(page.subtitle);
  const hero = image(page.heroImage, page.title, true);
  const product = page.layout === "product";

  const rawSeoTitle = page.seoTitle || page.title;
  const seoTitle = e(
    /INTER DECOR/i.test(rawSeoTitle)
      ? rawSeoTitle
      : rawSeoTitle + " | INTER DECOR"
  );

  const seoDescription = e(
    page.seoDescription || page.subtitle || page.title
  );

  const brand = e(settings.brand || "INTER DECOR");
  const email = e(settings.email || "interdecorbuild@gmail.com");
  const phone = e(settings.phone || "0877833602");
  const phoneHref = e(
    String(settings.phone || "0877833602")
      .replace(/[^\d+]/g, "")
  );

  const logo = image(settings.logo, brand, true);

  const brandHtml = logo || `
    <strong>${brand}</strong>
    <small>${e(settings.subtitle || "ИНТЕРИОРЕН ТЕКСТИЛ")}</small>
  `;

  const navigation = renderNavigation(
    cms.navigation,
    page.slug
  );

  const blocks = (Array.isArray(sections) ? sections : [])
    .map(s => renderSection(s, cms))
    .join("");

  return `<!doctype html>
<html lang="bg">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">

<title>${seoTitle}</title>
<meta name="description" content="${seoDescription}">
<meta name="robots" content="index, follow">

<link rel="stylesheet" href="/style.css">
<link rel="stylesheet" href="/style-new.css">

<style>
:root {
  --cms-ink:#51483D;
  --cms-muted:#776C5E;
  --cms-cream:#F1E9DC;
  --cms-gold:#B39A70;
  --cms-olive:#657461;
  --cms-line:#E5DBCB;
}

* { box-sizing:border-box; }

body {
  margin:0;
  background:#FFFFFF;
  color:var(--cms-ink);
}

.cms-header {
  position:sticky;
  top:0;
  z-index:50;
  min-height:90px;
  padding:15px 5%;
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:24px;
  background:#FFFFFF;
  border-bottom:1px solid var(--cms-line);
}

.cms-brand {
  display:flex;
  flex-direction:column;
  flex-shrink:0;
  letter-spacing:.12em;
}

.cms-brand img {
  display:block;
  width:190px;
  height:auto;
  object-fit:contain;
}

.cms-brand small {
  font-size:9px;
}

.cms-nav {
  display:flex;
  align-items:center;
  justify-content:center;
  flex-wrap:wrap;
  gap:16px;
  font-size:12px;
}

.cms-nav-item {
  position:relative;
}

.cms-nav a:hover,
.cms-nav a[aria-current="page"] {
  color:#8D7550;
}

.cms-subnav {
  display:none;
  position:absolute;
  top:100%;
  left:0;
  min-width:190px;
  background:#FFFFFF;
  padding:16px;
  border:1px solid var(--cms-line);
  box-shadow:0 10px 25px #0000000d;
}

.cms-subnav a {
  display:block;
  padding:7px 0;
}

.cms-nav-item:hover .cms-subnav,
.cms-nav-item:focus-within .cms-subnav {
  display:block;
}

.cms-phone {
  white-space:nowrap;
  font-size:13px;
  font-weight:700;
}

.cms-breadcrumb {
  max-width:1440px;
  margin:auto;
  padding:20px 6%;
  font-size:12px;
  color:var(--cms-muted);
}

.cms-main {
  background:#FFFFFF;
}

.cms-page-hero {
  max-width:1440px;
  margin:0 auto;
  padding:55px 6% 65px;
}

.cms-page-hero.has-image {
  display:grid;
  grid-template-columns:1fr 1.15fr;
  align-items:stretch;
  gap:0;
}

.cms-hero-copy {
  display:flex;
  flex-direction:column;
  justify-content:center;
  align-items:flex-start;
  padding:45px 0;
}

.has-image .cms-hero-copy {
  background:var(--cms-cream);
  padding:60px 9%;
}

.cms-hero-image {
  min-height:460px;
  position:relative;
  overflow:hidden;
}

.cms-hero-image img,
.cms-split-image img {
  position:absolute;
  inset:0;
  width:100%;
  height:100%;
  object-fit:cover;
}

.cms-eyebrow {
  font-size:10px;
  font-weight:700;
  letter-spacing:.18em;
  margin-bottom:18px;
}

.cms-title {
  font-family:'Playfair Display',Georgia,serif;
  font-size:clamp(38px,5vw,65px);
  font-weight:500;
  line-height:1.13;
  margin:0 0 24px;
}

.cms-subtitle {
  font-size:17px;
  line-height:1.8;
  margin:0 0 24px;
}

.cms-btn {
  display:inline-flex;
  align-items:center;
  justify-content:center;
  background:var(--cms-gold);
  color:#29231B;
  border:1px solid var(--cms-gold);
  border-radius:40px;
  padding:13px 25px;
  font-size:11px;
  font-weight:700;
  letter-spacing:.07em;
  text-decoration:none;
  margin-top:16px;
  transition:background .2s,color .2s;
}

.cms-btn:hover {
  background:#8D7550;
  color:#FFFFFF;
}

.cms-intro {
  max-width:900px;
  margin:auto;
  padding:20px 6% 70px;
  font-size:16px;
  line-height:1.95;
}

.cms-intro p,
.cms-richtext p {
  margin:0 0 20px;
}

.cms-section {
  padding:var(--section-padding,48px) 6%;
  overflow:hidden;
}

.cms-contained {
  max-width:1320px;
  margin:0 auto 30px;
}

.cms-full {
  width:100%;
}

.cms-section h2,
.cms-contact h2 {
  font-family:'Playfair Display',Georgia,serif;
  font-size:clamp(28px,4vw,46px);
  font-weight:500;
  line-height:1.25;
  color:inherit;
  margin:0 0 22px;
}

.cms-section h3 {
  font-family:'Playfair Display',Georgia,serif;
  font-size:25px;
  font-weight:500;
  color:inherit;
  margin:0 0 12px;
}

.cms-richtext {
  font-size:15px;
  line-height:1.9;
}

.cms-text-block {
  max-width:1000px;
  margin:auto;
}

.cms-split-section {
  background:var(--cms-cream);
}

.cms-split {
  display:grid;
  grid-template-columns:1fr 1fr;
  align-items:stretch;
}

.cms-split-image {
  min-height:var(--section-height,400px);
  position:relative;
  overflow:hidden;
}

.cms-split-copy {
  padding:45px 9%;
  display:flex;
  flex-direction:column;
  justify-content:center;
  align-items:flex-start;
}

.cms-split-copy .cms-btn {
  align-self:flex-start;
}

.cms-reverse .cms-split-image {
  order:2;
}

.cms-reverse .cms-split-copy {
  order:1;
}

.cms-split-copy:only-child {
  grid-column:1/-1;
}

.cms-single-image img {
  display:block;
  width:100%;
  max-height:var(--section-height,600px);
  object-fit:cover;
}

.cms-items,
.cms-gallery {
  display:grid;
  grid-template-columns:repeat(
    var(--section-columns,3),minmax(0,1fr)
  );
  gap:24px;
  margin-top:28px;
}

.cms-item {
  background:var(--cms-cream);
  overflow:hidden;
  color:var(--cms-ink);
}

.cms-item img {
  width:100%;
  aspect-ratio:4/5;
  object-fit:cover;
  display:block;
}

.cms-item-copy {
  padding:24px;
}

.cms-item-copy p {
  font-size:14px;
  line-height:1.8;
}

.cms-gallery-photo {
  display:block;
  overflow:hidden;
}

.cms-gallery-photo img {
  display:block;
  width:100%;
  aspect-ratio:4/5;
  object-fit:cover;
  transition:transform .35s;
}

.cms-gallery-photo:hover img {
  transform:scale(1.035);
}

.cms-slider {
  display:flex;
  overflow-x:auto;
  scroll-snap-type:x mandatory;
}

.cms-slider .cms-gallery-photo {
  flex:0 0 min(75%,480px);
  scroll-snap-align:start;
}

.cms-banner-section {
  padding:0;
}

.cms-banner-inner {
  min-height:var(--section-height,400px);
  background-color:var(--cms-olive);
  background-size:cover;
  background-position:center;
  display:flex;
  align-items:center;
  justify-content:center;
  text-align:center;
  padding:60px 8%;
  color:#FFFFFF;
}

.cms-banner-copy {
  max-width:850px;
}

.cms-banner-inner .cms-btn {
  background:#FFFFFF;
  border-color:#FFFFFF;
  color:var(--cms-ink);
}

.cms-video {
  width:100%;
  max-height:700px;
  background:#29231B;
}

.cms-review {
  background:var(--cms-cream);
  padding:28px;
  color:var(--cms-ink);
}

.cms-stars {
  color:#8D7550;
  letter-spacing:4px;
}

.cms-prices {
  max-width:900px;
  margin:auto;
}

.cms-price-row {
  display:flex;
  justify-content:space-between;
  gap:20px;
  padding:18px;
  border-bottom:1px solid var(--cms-line);
}

.cms-line {
  height:1px;
  background:var(--cms-line);
}

.cms-contact {
  background:var(--cms-olive);
  color:#FFFFFF;
  text-align:center;
  padding:65px 8%;
}

.cms-contact p {
  color:#FFFFFF;
}

.cms-contact .cms-btn {
  background:#FFFFFF;
  color:var(--cms-ink);
  border-color:#FFFFFF;
}

.cms-footer {
  display:flex;
  justify-content:space-between;
  align-items:center;
  gap:24px;
  padding:35px 6%;
  background:#FFFFFF;
  font-size:12px;
  color:var(--cms-muted);
}

.cms-footer .cms-brand img {
  width:150px;
}

@media(max-width:1000px) {
  .cms-header {
    flex-wrap:wrap;
  }

  .cms-nav {
    order:3;
    width:100%;
    justify-content:flex-start;
  }

  .cms-brand img {
    width:165px;
  }

  .cms-items,
  .cms-gallery {
    grid-template-columns:repeat(2,minmax(0,1fr));
  }
}

@media(max-width:650px) {
  .cms-header {
    padding:12px 5%;
    gap:12px;
  }

  .cms-brand img {
    width:135px;
  }

  .cms-nav {
    font-size:11px;
    gap:10px 14px;
  }

  .cms-page-hero {
    padding:20px 5% 35px;
  }

  .cms-page-hero.has-image,
  .cms-split {
    grid-template-columns:1fr;
  }

  .cms-hero-image {
    min-height:320px;
    order:-1;
  }

  .has-image .cms-hero-copy {
    padding:35px 7%;
  }

  .cms-section {
    padding:35px 5%;
  }

  .cms-banner-section {
    padding:0;
  }

  .cms-split-image {
    min-height:280px;
  }

  .cms-split-copy {
    padding:30px 7%;
  }

  .cms-reverse .cms-split-image {
    order:0;
  }

  .cms-items,
  .cms-gallery {
    gap:12px;
  }

  .cms-item-copy {
    padding:15px;
  }

  .cms-item h3 {
    font-size:21px;
  }

  .cms-footer {
    flex-direction:column;
    align-items:flex-start;
  }
}
</style>
</head>

<body>

<header class="cms-header">
  <a class="cms-brand" href="/">
    ${brandHtml}
  </a>

  <nav class="cms-nav" aria-label="Основна навигация">
    ${navigation}
  </nav>

  <a class="cms-phone" href="tel:${phoneHref}">
    ${phone}
  </a>
</header>

<div class="cms-breadcrumb">
  <a href="/">Начало</a> / ${title}
</div>

<main class="cms-main">

  <section class="cms-page-hero ${hero ? "has-image" : ""}">

    <div class="cms-hero-copy">

      <div class="cms-eyebrow">
        INTER DECOR · ИНТЕРИОРЕН ТЕКСТИЛ
      </div>

      <h1 class="cms-title">${title}</h1>

      ${subtitle
        ? `<p class="cms-subtitle">${subtitle}</p>`
        : ""}

      ${product
        ? button("ЗАЯВЕТЕ КОНСУЛТАЦИЯ", "/contacts/")
        : ""}

    </div>

    ${hero
      ? `<div class="cms-hero-image">${hero}</div>`
      : ""}

  </section>

  ${page.content ? `
    <div class="cms-intro">
      ${renderContent(page.content)}
    </div>
  ` : ""}

  ${blocks}

</main>

<section class="cms-contact">
  <h2>Вашият дом. Вашият стил.</h2>
  <p>Свържете се с нас за индивидуална консултация.</p>
  ${button("СВЪРЖЕТЕ СЕ С НАС", "/contacts/")}
</section>

<footer class="cms-footer">

  <a class="cms-brand" href="/">
    ${brandHtml}
  </a>

  <span>© ${new Date().getFullYear()} ${brand}</span>

  <a href="mailto:${email}">${email}</a>

</footer>

</body>
</html>`;
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";

  if (
    path === "/" ||
    path === "/admin" ||
    path.startsWith("/admin/") ||
    path === "/api" ||
    path.startsWith("/api/") ||
    path === "/media" ||
    path.startsWith("/media/") ||
    path.includes(".") ||
    request.method !== "GET"
  ) {
    return context.next();
  }

  const slug = path.slice(1);

  if (
    !slug ||
    slug.includes("/") ||
    !/^[a-z0-9-]+$/.test(slug)
  ) {
    return context.next();
  }

  const headers = {
    "content-type":"text/html; charset=utf-8",
    "cache-control":"no-store",
    "x-content-type-options":"nosniff"
  };

  if (!env.IMAGES) {
    return new Response(
      "Системата временно не е достъпна.",
      { status:503, headers }
    );
  }

  try {
    const pages = await readPages(env);

    const page = pages.find(item =>
      item.slug === slug &&
      item.status === "published"
    );

    if (!page) {
      return new Response(`
        <!doctype html>
        <html lang="bg">
        <head>
          <meta charset="utf-8">
          <meta name="viewport"
            content="width=device-width,initial-scale=1">
          <meta name="robots" content="noindex">
          <title>Страницата не е намерена | INTER DECOR</title>
          <link rel="stylesheet" href="/style.css">
          <link rel="stylesheet" href="/style-new.css">
        </head>
        <body style="text-align:center;padding:100px 20px">
          <h1>Страницата не е намерена</h1>
          <p>Възможно е страницата да не е публикувана.</p>
          <a class="btn" href="/">КЪМ НАЧАЛОТО</a>
        </body>
        </html>
      `, { status:404, headers });
    }

    const cms = await readCMS(env);
    const sections = await getPageSections(env, page.id);

    return new Response(
      pageHtml(page, cms, sections),
      { status:200, headers }
    );

  } catch (error) {
    console.error("INTER DECOR page error", error);

    return new Response(
      "Страницата временно не е достъпна.",
      { status:503, headers }
    );
  }
}

/* INTER DECOR – WORK PROCESS ICONS */

const originalRenderSection = renderSection;

renderSection = function(s, cms) {

  const isWorkProcess =
    s &&
    s.type === "text" &&
    String(s.subtitle || "").trim().toUpperCase() ===
      "КАК РАБОТИМ";

  if (!isWorkProcess) {
    return originalRenderSection(s, cms);
  }

  if (s.visible === false) return "";

  const items = Array.isArray(s.items) ? s.items : [];

  return `
    <style>

      .id-process {
        background:#FFFFFF;
        color:#51483D;
        text-align:center;
        padding:75px 6%;
      }

      .id-process-inner {
        max-width:1320px;
        margin:0 auto;
      }

      .id-process .cms-eyebrow {
        color:#8D7550;
        letter-spacing:.20em;
      }

      .id-process h2 {
        font-size:clamp(28px,4vw,46px);
        margin-bottom:18px;
      }

      .id-process-intro {
        max-width:750px;
        margin:0 auto;
        line-height:1.8;
      }

      .id-process-grid {
        display:grid;
        grid-template-columns:repeat(4,minmax(0,1fr));
        gap:35px;
        margin-top:45px;
      }

      .id-process-item {
        background:transparent;
        padding:10px 5px;
        text-align:center;
        position:relative;
      }

      .id-process-icon {
        width:180px;
        height:180px;
        max-width:100%;
        margin:0 auto 20px;
        display:flex;
        align-items:center;
        justify-content:center;
      }

      .id-process-icon img {
        display:block;
        width:100%;
        height:100%;
        object-fit:contain;
        background:transparent;
        transition:transform .35s ease;
      }

      .id-process-item:hover .id-process-icon img {
        transform:translateY(-5px);
      }

      .id-process-number {
        display:block;
        color:#8D7550;
        font-size:13px;
        font-weight:600;
        letter-spacing:.18em;
        margin-bottom:12px;
      }

      .id-process-item h3 {
        font-size:23px;
        line-height:1.3;
        margin:0 0 14px;
        color:inherit;
      }

      .id-process-item p {
        font-size:14px;
        line-height:1.8;
        margin:0 0 10px;
        color:inherit;
      }

      .id-process-line {
        width:36px;
        height:2px;
        background:#B39A70;
        margin:16px auto;
      }

      @media(max-width:1000px) {

        .id-process-grid {
          grid-template-columns:repeat(2,minmax(0,1fr));
          gap:35px 20px;
        }

      }

      @media(max-width:650px) {

        .id-process {
          padding:45px 5%;
        }

        .id-process-grid {
          gap:28px 14px;
          margin-top:30px;
        }

        .id-process-icon {
          width:135px;
          height:135px;
        }

        .id-process-item h3 {
          font-size:19px;
        }

        .id-process-item p {
          font-size:13px;
        }

      }

      @media(prefers-reduced-motion:reduce) {
        .id-process-icon img {
          transition:none;
        }
        .id-process-item:hover .id-process-icon img {
          transform:none;
        }
      }

    </style>

    <section class="cms-section id-process ${
      s.fullWidth ? "cms-full" : "cms-contained"
    }" style="${e(sectionStyle(s))}">

      <div class="id-process-inner">

        ${sectionHeading(s)}

        <div class="id-process-intro">
          ${renderContent(s.content)}
        </div>

        <div class="id-process-grid">

          ${items.map((item, index) => `
            <article class="id-process-item">

              <div class="id-process-icon">
                ${image(item.image, item.title)}
              </div>

              <span class="id-process-number">
                ${String(index + 1).padStart(2, "0")}
              </span>

              <h3>${e(item.title)}</h3>

              <div class="id-process-line"></div>

              ${item.subtitle
                ? `<p>${e(item.subtitle)}</p>`
                : ""}

              ${renderContent(item.content)}

            </article>
          `).join("")}

        </div>

        ${button(s.buttonText, s.buttonUrl)}

      </div>

    </section>
  `;
};

/* END – WORK PROCESS ICONS */
