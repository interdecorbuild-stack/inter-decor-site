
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

/* INTER DECOR – CONTACT PAGE */

const originalPageHtml = pageHtml;

pageHtml = function(page, cms, sections) {

  const html = originalPageHtml(page, cms, sections);

  if (page.slug !== "contacts") return html;

  const settings = cms.settings || {};

  const phone = e(settings.phone || "0877833602");
  const phoneHref = e(
    String(settings.phone || "0877833602")
      .replace(/[^\d+]/g, "")
  );

  const email = e(
    settings.email || "interdecorbuild@gmail.com"
  );

  const region = e(settings.region || "Варна и региона");
  const facebook = safeUrl(settings.facebook);

  const contactStyles = `
    <style>

      .id-contact-hero {
        background:#365B64;
        color:#FFFFFF;
        text-align:center;
        padding:85px 6%;
      }

      .id-contact-hero .cms-eyebrow {
        color:#D8C6A8;
      }

      .id-contact-hero h1 {
        font-family:'Playfair Display',Georgia,serif;
        font-size:clamp(42px,6vw,72px);
        font-weight:500;
        margin:15px 0;
        color:#FFFFFF;
      }

      .id-contact-hero p {
        font-size:19px;
        color:#FFFFFF;
        margin:15px auto;
        max-width:750px;
      }

      .id-contact-details {
        max-width:1320px;
        margin:auto;
        padding:65px 6%;
        display:grid;
        grid-template-columns:repeat(3,minmax(0,1fr));
        gap:25px;
      }

      .id-contact-card {
        text-align:center;
        padding:30px 15px;
        border:1px solid #E5DBCB;
        background:#FFFFFF;
        overflow-wrap:anywhere;
        transition:transform .25s,border-color .25s;
      }

      .id-contact-card:hover {
        transform:translateY(-4px);
        border-color:#B39A70;
      }

      .id-contact-icon {
        width:48px;
        height:48px;
        margin:0 auto 20px;
        color:#B39A70;
      }

      .id-contact-card h3 {
        font-family:'Playfair Display',Georgia,serif;
        font-size:24px;
        font-weight:500;
        margin:0 0 12px;
      }

      .id-contact-card a:hover {
        color:#8D7550;
        text-decoration:underline;
      }

      .id-contact-description {
        max-width:850px;
        margin:0 auto;
        padding:0 6% 45px;
        text-align:center;
        line-height:1.9;
      }

      .id-contact-layout {
        max-width:1320px;
        margin:0 auto;
        padding:20px 6% 85px;
        display:grid;
        grid-template-columns:1.3fr 1fr;
        gap:45px;
        align-items:stretch;
        scroll-margin-top:150px;
      }

      .id-contact-form h2,
      .id-contact-side h2 {
        font-family:'Playfair Display',Georgia,serif;
        font-size:clamp(28px,4vw,42px);
        font-weight:500;
        line-height:1.3;
        margin:0 0 22px;
      }

      .id-contact-form p {
        line-height:1.8;
      }

      .id-contact-form label {
        display:block;
        margin:17px 0;
        font-size:13px;
        font-weight:600;
      }

      .id-contact-form input:not([type="checkbox"]),
      .id-contact-form textarea {
        display:block;
        width:100%;
        box-sizing:border-box;
        padding:14px 16px;
        margin-top:7px;
        border:1px solid #D8C6A8;
        border-radius:5px;
        background:#FFFFFF;
        color:#51483D;
        font:inherit;
        font-weight:400;
      }

      .id-contact-form input:focus,
      .id-contact-form textarea:focus {
        outline:2px solid #365B64;
        outline-offset:2px;
      }

      .id-contact-form textarea {
        min-height:150px;
        resize:vertical;
      }

      .id-contact-form input[type="file"] {
        font-size:12px;
        padding:12px;
      }

      .id-contact-form .id-consent {
        display:flex;
        align-items:flex-start;
        gap:10px;
        font-weight:400;
        font-size:12px;
        line-height:1.7;
      }

      .id-consent input {
        flex-shrink:0;
        margin-top:4px;
        accent-color:#365B64;
      }

      .id-contact-submit {
        border:0;
        border-radius:40px;
        padding:17px 30px;
        background:#365B64;
        color:#FFFFFF;
        font:inherit;
        font-size:12px;
        font-weight:700;
        letter-spacing:.08em;
        cursor:pointer;
        transition:background .2s;
      }

      .id-contact-submit:hover {
        background:#29464D;
      }

      .id-contact-submit:disabled {
        opacity:.55;
        cursor:wait;
      }

      .id-contact-side {
        background:#B77F65;
        color:#29231B;
        padding:55px 10%;
        display:flex;
        flex-direction:column;
        justify-content:center;
      }

      .id-contact-side h2,
      .id-contact-side p {
        color:inherit;
      }

      .id-contact-side p {
        font-size:16px;
        line-height:1.9;
      }

      .id-contact-side .id-contact-icon {
        width:60px;
        height:60px;
        color:#29231B;
        margin:0 0 25px;
      }

      .id-contact-side hr {
        border:0;
        border-top:1px solid #29231B66;
        width:100%;
        margin:30px 0;
      }

      .id-social-link {
        display:inline-flex;
        align-items:center;
        justify-content:center;
        border:1px solid #29231B;
        border-radius:40px;
        padding:14px 22px;
        color:#29231B;
        font-size:13px;
        transition:background .2s,color .2s;
      }

      .id-social-link:hover {
        background:#FFFFFF;
        color:#51483D;
      }

      .id-contact-status {
        margin-top:18px;
        font-size:14px;
        line-height:1.7;
      }

      .id-contact-status.success {
        color:#456345;
      }

      .id-contact-status.error {
        color:#A13C35;
      }

      .id-contact-note {
        font-size:12px;
        color:#776C5E;
      }

      @media(max-width:850px) {

        .id-contact-layout {
          grid-template-columns:1fr;
          gap:35px;
        }

        .id-contact-details {
          gap:12px;
        }

      }

      @media(max-width:650px) {

        .id-contact-hero {
          padding:55px 6%;
        }

        .id-contact-details {
          grid-template-columns:1fr;
          padding:35px 6%;
        }

        .id-contact-layout {
          padding:20px 6% 45px;
        }

        .id-contact-side {
          padding:40px 8%;
        }

        .id-contact-submit {
          width:100%;
        }

      }

      @media(prefers-reduced-motion:reduce) {
        .id-contact-card,
        .id-contact-submit,
        .id-social-link {
          transition:none;
        }

        .id-contact-card:hover {
          transform:none;
        }
      }

    </style>
  `;

  const icon = path => `
    <svg class="id-contact-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.3"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true">
      ${path}
    </svg>
  `;

  const phoneIcon = icon(`
    <path d="M22 16.9v3a2 2 0 0 1-2.2 2
      18 18 0 0 1-7.9-2.8
      18 18 0 0 1-5.5-5.5
      18 18 0 0 1-2.8-8
      A2 2 0 0 1 5.6 3.4h3
      a2 2 0 0 1 2 1.7l.5 3
      a2 2 0 0 1-.6 2.1l-1.3 1.3
      a14 14 0 0 0 5.5 5.5l1.3-1.3
      a2 2 0 0 1 2.1-.6l2.2.5
      a2 2 0 0 1 1.7 1.3z"/>
  `);

  const mailIcon = icon(`
    <rect x="2" y="4" width="20" height="16" rx="2"/>
    <path d="m2 6 10 7L22 6"/>
  `);

  const locationIcon = icon(`
    <path d="M20 10c0 6-8 12-8 12S4 16 4 10
      a8 8 0 1 1 16 0z"/>
    <circle cx="12" cy="10" r="3"/>
  `);

  const homeIcon = icon(`
    <path d="m3 10 9-7 9 7"/>
    <path d="M5 9v12h14V9"/>
    <path d="M9 21v-8h6v8"/>
  `);

  const contactContent = `

    <main class="cms-main">

      <section class="id-contact-hero">

        <div class="cms-eyebrow">
          INTER DECOR · ИНТЕРИОРЕН ТЕКСТИЛ
        </div>

        <h1>${e(page.title || "Контакти")}</h1>

        <p>${e(page.subtitle ||
          "Нека създадем нещо красиво заедно.")}</p>

        <a class="cms-btn" href="#contact-form">
          СВЪРЖЕТЕ СЕ С НАС
        </a>

      </section>

      <section class="id-contact-details">

        <article class="id-contact-card">

          ${phoneIcon}

          <h3>Телефон</h3>

          <a href="tel:${phoneHref}">
            ${phone}
          </a>

        </article>

        <article class="id-contact-card">

          ${mailIcon}

          <h3>Имейл</h3>

          <a href="mailto:${email}">
            ${email}
          </a>

        </article>

        <article class="id-contact-card">

          ${locationIcon}

          <h3>Обслужван район</h3>

          <p>${region}</p>

        </article>

      </section>

      ${page.content ? `
        <div class="id-contact-description">
          ${renderContent(page.content)}
        </div>
      ` : ""}

      <section class="id-contact-layout" id="contact-form">

        <div class="id-contact-form">

          <div class="cms-eyebrow">
            ИНДИВИДУАЛЕН ПОДХОД
          </div>

          <h2>Разкажете ни за Вашия проект</h2>

          <p>
            Изпратете запитване за пердета,
            завеси, щори или корнизи.
            Ще се свържем с Вас за уточняване
            на подробностите.
          </p>

          <form id="id-inquiry-form"
            method="post"
            action="/api/inquiry"
            enctype="multipart/form-data">

            <label>
              Вашето име *
              <input type="text"
                name="name"
                autocomplete="name"
                maxlength="120"
                required>
            </label>

            <label>
              Телефон
              <input type="tel"
                name="phone"
                autocomplete="tel"
                maxlength="40">
            </label>

            <label>
              Имейл
              <input type="email"
                name="email"
                autocomplete="email"
                maxlength="200">
            </label>

            <label>
              Вашето запитване *
              <textarea name="message"
                maxlength="3000"
                required
                placeholder="Разкажете ни какво търсите..."></textarea>
            </label>

            <label>
              Прикачете снимка
              <input type="file"
                name="attachment"
                accept="image/jpeg,image/png,image/webp,image/avif">
            </label>

            <p class="id-contact-note">
              Незадължително. JPG, PNG, WEBP или AVIF.
              Максимален размер 10 MB.
            </p>

            <div hidden>
              <input type="text"
                name="website"
                tabindex="-1"
                autocomplete="off">
            </div>

            <label class="id-consent">

              <input type="checkbox"
                name="consent"
                value="yes"
                required>

              <span>
                Съгласен/на съм предоставените от мен
                лични данни да бъдат обработени
                за целите на настоящото запитване
                и обратната връзка с мен.
              </span>

            </label>

            <button type="submit"
              class="id-contact-submit">
              ИЗПРАТЕТЕ ЗАПИТВАНЕ
            </button>

            <div id="id-contact-status"
              class="id-contact-status"
              role="status"
              aria-live="polite"></div>

          </form>

        </div>

        <aside class="id-contact-side">

          ${homeIcon}

          <h2>Ние идваме при Вас.</h2>

          <p>
            Вярваме, че най-добрите текстилни решения
            се създават на място, в естествената
            атмосфера на Вашия интериор.
          </p>

          <p>
            Предлагаме индивидуална консултация,
            избор на материи и прецизно вземане
            на размери във Вашия дом или офис.
          </p>

          <hr>

          <div class="cms-eyebrow">
            ВАРНА И РЕГИОНА
          </div>

          <p>
            Посещения на място
            след предварителна уговорка.
          </p>

          ${facebook ? `
            <a class="id-social-link"
              href="${e(facebook)}"
              target="_blank"
              rel="noopener noreferrer">
              INTER DECOR във Facebook
            </a>
          ` : ""}

        </aside>

      </section>

      ${(Array.isArray(sections) ? sections : [])
        .map(s => renderSection(s, cms))
        .join("")}

    </main>

    <script>

      (function(){

        const form =
          document.getElementById("id-inquiry-form");

        const status =
          document.getElementById("id-contact-status");

        if (!form || !status) return;

        const submit =
          form.querySelector('button[type="submit"]');

        function showMessage(message, type) {

          status.textContent = message;
          status.className =
            "id-contact-status " + type;

        }

        form.addEventListener("submit", async function(event){

          event.preventDefault();

          if (submit.disabled) return;

          const phone = form.elements.phone.value.trim();
          const email = form.elements.email.value.trim();

          if (!phone && !email) {

            showMessage(
              "Моля, въведете телефон или имейл за обратна връзка.",
              "error"
            );

            form.elements.phone.focus();

            return;
          }

          const file =
            form.elements.attachment.files[0];

          if (file && file.size > 10 * 1024 * 1024) {

            showMessage(
              "Снимката трябва да бъде до 10 MB.",
              "error"
            );

            return;
          }

          const allowed = [
            "image/jpeg",
            "image/png",
            "image/webp",
            "image/avif"
          ];

          if (file && !allowed.includes(file.type)) {

            showMessage(
              "Моля, изберете снимка във формат JPG, PNG, WEBP или AVIF.",
              "error"
            );

            return;
          }

          submit.disabled = true;
          submit.textContent = "ИЗПРАЩАНЕ...";

          showMessage("", "");

          try {

            const data = new FormData(form);

            if (!file) {
              data.delete("attachment");
            }

            const response = await fetch("/api/inquiry", {
              method:"POST",
              body:data
            });

            const result = await response.json();

            if (!response.ok || result.ok !== true) {

              throw new Error(
                "Запитването не беше потвърдено."
              );

            }

            form.reset();

            showMessage(
              "Благодарим Ви! Вашето запитване е изпратено успешно.",
              "success"
            );

          } catch(error) {

            showMessage(
              "Не получихме потвърждение за изпращането. Моля, свържете се с нас по телефон или опитайте отново.",
              "error"
            );

          } finally {

            submit.disabled = false;
            submit.textContent = "ИЗПРАТЕТЕ ЗАПИТВАНЕ";

          }

        });

      })();

    </script>
  `;

  return html
    .replace("</head>", () =>
      contactStyles + "</head>"
    )
    .replace(
      /<main class="cms-main">[\s\S]*?<\/main>/,
      () => contactContent
    )
    .replace(
      /<section class="cms-contact">[\s\S]*?<\/section>/,
      ""
    );

};

/* END – CONTACT PAGE */
