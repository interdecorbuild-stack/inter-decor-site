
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
          
? `<div class="cms-split-image">${
    picture.replace("<img ", `<img style="
     object-fit:${s.imageFit === "contain" ? "contain" : "cover"} !important;
      width:${number(s.imageScale,100,10,100)}%;
     height:${s.imageFit === "contain"
  ? "auto"
  : number(s.imageScale,100,10,100) + "%"};
max-height:100%;
      inset:auto;
      left:${s.imagePositionX === "left" ? 0 : s.imagePositionX === "right" ? 100 : 50}%;
      top:${s.imagePositionY === "top" ? 0 : s.imagePositionY === "bottom" ? 100 : 50}%;
      transform:translate(
        -${s.imagePositionX === "left" ? 0 : s.imagePositionX === "right" ? 100 : 50}%,
        -${s.imagePositionY === "top" ? 0 : s.imagePositionY === "bottom" ? 100 : 50}%
      );
      object-position:${["left","center","right"].includes(s.imagePositionX) ? s.imagePositionX : "center"} ${["top","center","bottom"].includes(s.imagePositionY) ? s.imagePositionY : "center"};
    " `)
  }</div>`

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
  : "/blog/" + item.slug + "/"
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
<link rel="canonical" href="https://interdecor.bg/${e(String(page.slug || '').replace(/^\/+|\/+$/g, ''))}/">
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
  grid-template-columns:minmax(0,1fr) minmax(0,1fr);
  align-items:stretch;
}

@media(min-width:651px) {
  .cms-split-image {
    min-width:0;
  }

  .cms-split-image img {
    max-width:100%;
    max-height:100%;
  }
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

${(() => {
 const links = [
  {
    url: settings.facebook,
    label: "Facebook",
    icon: '<svg width="46" height="46" viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="#0866FF"/><path fill="#FFFFFF" d="M13.9 24v-8.4h2.8l.5-3.5h-3.3V9.8c0-1 .5-1.9 2-1.9h1.5v-3s-1.4-.2-2.7-.2c-2.8 0-4.6 1.7-4.6 4.7v2.7H7.1v3.5h3V24z"/></svg>'
  },
  {
    url: settings.instagram,
    label: "Instagram",
    icon: '<svg width="46" height="46" viewBox="0 0 46 46"><defs><linearGradient id="idInstagramGradient" x1="0%" y1="100%" x2="100%" y2="0%"><stop offset="0%" stop-color="#FEDA75"/><stop offset="35%" stop-color="#FA7E1E"/><stop offset="65%" stop-color="#D62976"/><stop offset="100%" stop-color="#4F5BD5"/></linearGradient></defs><circle cx="23" cy="23" r="23" fill="url(#idInstagramGradient)"/><rect x="11" y="11" width="24" height="24" rx="7" stroke="white" stroke-width="2.5" fill="none"/><circle cx="23" cy="23" r="6" stroke="white" stroke-width="2.5" fill="none"/><circle cx="30.5" cy="15.5" r="1.7" fill="white"/></svg>'
  },
  {
    url: settings.googleBusiness,
    label: "Google отзиви",
    icon: '<svg width="46" height="46" viewBox="0 0 46 46"><circle cx="23" cy="23" r="23" fill="#FFFFFF"/><g transform="translate(10 10) scale(.55)"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.73 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.27 5.48-4.79 7.18l7.73 6C44.38 38.04 46.98 31.9 46.98 24.55z"/><path fill="#FBBC05" d="M10.53 28.59C10.05 27.14 9.77 25.6 9.77 24s.28-3.14.77-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.87.93 7.53 2.56 10.78z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.15 1.45-4.92 2.3-8.18 2.3-6.27 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></g></svg>'
  }
].filter(item => safeUrl(item.url).startsWith("https://"));

  if (!links.length) return "";

  return `
    <div style="background:#F4F1E9;padding:30px 6%;text-align:center;">
      <p style="font-size:13px;color:#897555;margin:0 0 18px;">
        Последвайте ни
      </p>
      <div style="display:flex;justify-content:center;gap:14px;flex-wrap:wrap;">
        ${links.map(item => `
          <a href="${e(safeUrl(item.url))}"
             target="_blank"
             rel="noopener noreferrer"
             style="display:flex;flex-direction:column;align-items:center;gap:8px;width:84px;flex-shrink:0;color:#897555;text-decoration:none;font-size:12px;">
            <span style="display:flex;align-items:center;justify-content:center;width:46px;height:46px;background:#E9E2D5;border-radius:50%;">
              ${item.icon}
            </span>
            ${item.label}
          </a>
        `).join("")}
      </div>
    </div>
  `;
})()}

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
  /* INTER DECOR – INDIVIDUAL PROJECT ROUTES */

  const projectMatch = path.match(
    /^\/projects\/([a-z0-9-]+)$/
  );

  if (projectMatch) {

    const projectHeaders = {
      "content-type":"text/html; charset=utf-8",
      "cache-control":"no-store",
      "x-content-type-options":"nosniff"
    };

    try {

      const cms = await readCMS(env);

      const project = publishedInteriorProjects(cms)
        .find(item => item.slug === projectMatch[1]);

      if (!project) {

        return new Response(`
          <!doctype html>
          <html lang="bg">
          <head>
            <meta charset="utf-8">
            <meta name="viewport"
              content="width=device-width,initial-scale=1">
            <meta name="robots" content="noindex">
            <title>Проектът не е намерен</title>
            <link rel="stylesheet" href="/style.css">
          </head>
          <body style="text-align:center;padding:80px 20px">
            <h1>Проектът не е намерен</h1>
            <p>Възможно е да не е публикуван.</p>
            <a href="/projects/">
              Всички реализирани проекти
            </a>
          </body>
          </html>
        `,{
          status:404,
          headers:projectHeaders
        });

      }

      return new Response(
        interiorProjectDetailHtml(project,cms),
        {
          status:200,
          headers:projectHeaders
        }
      );

    } catch(error) {

      console.error("INTER DECOR project error",error);

      return new Response(
        "Проектът временно не е достъпен.",
        {
          status:503,
          headers:projectHeaders
        }
      );

    }

  }

  /* END – INDIVIDUAL PROJECT ROUTES */
    /* INTER DECOR – INDIVIDUAL BLOG ROUTES */

  const blogMatch = path.match(
    /^\/blog\/([a-z0-9-]+)$/
  );

  if (blogMatch) {

    const blogHeaders = {
      "content-type":"text/html; charset=utf-8",
      "cache-control":"no-store",
      "x-content-type-options":"nosniff"
    };

    try {

      const cms = await readCMS(env);

      const article = (cms.articles || []).find(
        item =>
          item.slug === blogMatch[1] &&
          item.status === "published"
      );

      if (!article) {

        return new Response(`
          <!doctype html>
          <html lang="bg">
          <head>
            <meta charset="utf-8">
            <meta name="viewport"
              content="width=device-width,initial-scale=1">
            <meta name="robots" content="noindex">
            <title>Публикацията не е намерена</title>
            <link rel="stylesheet" href="/style.css">
          </head>
          <body style="text-align:center;padding:80px 20px">

            <h1>Публикацията не е намерена</h1>

            <p>Възможно е да не е публикувана.</p>

            <a href="/blog/">Обратно към блога</a>

          </body>
          </html>
        `,{
          status:404,
          headers:blogHeaders
        });

      }

      return new Response(
        blogArticleHtml(article,cms),
        {
          status:200,
          headers:blogHeaders
        }
      );

    } catch(error) {

      console.error("INTER DECOR blog error",error);

      return new Response(
        "Публикацията временно не е достъпна.",
        {
          status:503,
          headers:blogHeaders
        }
      );

    }

  }

  /* END – INDIVIDUAL BLOG ROUTES */
    /* INTER DECOR – AUTOMATIC BLOG LIST */

  if (path === "/blog") {

    const blogHeaders = {
      "content-type":"text/html; charset=utf-8",
      "cache-control":"no-store",
      "x-content-type-options":"nosniff"
    };

    try {

      const cms = await readCMS(env);

      const articles = (cms.articles || [])
        .filter(item =>
          item.status === "published" &&
          /^[a-z0-9-]+$/.test(item.slug || "")
        )
        .sort((a,b) => b.createdAt - a.createdAt);

      const page = {
        title:"Блог",
        slug:"blog",
        subtitle:"Вдъхновение, идеи и професионални съвети за Вашия интериор.",
        content:"",
        layout:"blog",
        heroImage:"",
        seoTitle:"Блог и интериорни съвети | INTER DECOR",
        seoDescription:"Идеи за пердета, завеси, щори и интериорен текстил."
      };

      const sections = [{
        type:"blog",
        visible:true,
        title:"Последни публикации",
        subtitle:"ВДЪХНОВЕНИЕ И ИДЕИ",
        content:articles.length
          ? ""
          : "Очаквайте нашите първи публикации.",
        background:"#FFFFFF",
        textColor:"#51483D",
        alignment:"left",
        columns:3,
        padding:40,
        fullWidth:false,
        items:articles.map(article => ({
          title:article.title,
          subtitle:article.subtitle,
          image:article.image,
          url:"/blog/" + article.slug + "/"
        }))
      }];

      return new Response(
        pageHtml(page,cms,sections),
        {
          status:200,
          headers:blogHeaders
        }
      );

    } catch(error) {

      console.error("INTER DECOR blog list error",error);

      return new Response(
        "Блогът временно не е достъпен.",
        {
          status:503,
          headers:blogHeaders
        }
      );

    }

  }

  /* END – AUTOMATIC BLOG LIST */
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

            <div id="id-inquiry-turnstile"
              class="cf-turnstile"
              data-sitekey="0x4AAAAAAHFnzdaRitYPx4VY"
              data-action="inquiry"
              data-theme="light"
              data-language="bg"
              data-size="flexible"
              data-appearance="interaction-only">
            </div>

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

    <script
      src="https://challenges.cloudflare.com/turnstile/v0/api.js"
      async defer></script>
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

          const data = new FormData(form);
          const token = data.get("cf-turnstile-response");

          if (typeof token !== "string" || !token.trim()) {
            showMessage(
              "Моля, изчакайте или завършете проверката за сигурност и опитайте отново.",
              "error"
            );
            return;
          }

          submit.disabled = true;
          submit.textContent = "ИЗПРАЩАНЕ...";

          showMessage("", "");

          try {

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

            if (window.turnstile) {
              try {
                window.turnstile.reset("#id-inquiry-turnstile");
              } catch (_) {
                // A reload will reinitialize the security widget if needed.
              }
            }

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
/* INTER DECOR – PREMIUM PROJECTS */

const previousProjectsPageHtml = pageHtml;

const projectsStyles = `
<style>

.id-projects-hero {
  background:#70434C;
  color:#FFFFFF;
  text-align:center;
  padding:85px 6%;
}

.id-projects-hero .cms-eyebrow {
  color:#D8C6A8;
}

.id-projects-hero h1 {
  font-family:'Playfair Display',Georgia,serif;
  font-size:clamp(38px,6vw,72px);
  font-weight:500;
  color:#FFFFFF;
  line-height:1.2;
  margin:15px 0 22px;
}

.id-projects-hero p {
  color:#FFFFFF;
  font-size:18px;
  max-width:800px;
  margin:0 auto;
  line-height:1.8;
}

.id-projects-intro {
  max-width:900px;
  margin:auto;
  padding:55px 6% 20px;
  text-align:center;
  color:#51483D;
  line-height:1.9;
}

.id-projects-list {
  max-width:1500px;
  margin:0 auto;
  padding:45px 6% 90px;
}

.id-projects-grid {
  display:grid;
  grid-template-columns:repeat(3,minmax(0,1fr));
  gap:32px;
}

.id-project-card {
  display:block;
  min-width:0;
  background:#FFFFFF;
  border:1px solid #E5DBCB;
  border-radius:8px;
  overflow:hidden;
  color:#51483D;
  text-decoration:none;
  transition:transform .3s ease,
             box-shadow .3s ease,
             border-color .3s ease;
}

.id-project-card:hover {
  transform:translateY(-5px);
  border-color:#B39A70;
  box-shadow:0 12px 30px rgba(81,72,61,.10);
}

.id-project-card:focus-visible {
  outline:3px solid #70434C;
  outline-offset:4px;
}

.id-project-photo {
  aspect-ratio:4/3;
  overflow:hidden;
  background:#F1E9DC;
}

.id-project-photo img {
  display:block;
  width:100%;
  height:100%;
  object-fit:cover;
  transition:transform .5s ease;
}

.id-project-card:hover .id-project-photo img {
  transform:scale(1.05);
}

.id-project-placeholder {
  height:100%;
  display:flex;
  align-items:center;
  justify-content:center;
  color:#776C5E;
  font-size:13px;
}

.id-project-copy {
  padding:26px;
}

.id-project-category {
  color:#70434C;
  font-size:11px;
  font-weight:600;
  letter-spacing:.13em;
  text-transform:uppercase;
  margin-bottom:13px;
}

.id-project-copy h2 {
  font-family:'Playfair Display',Georgia,serif;
  font-size:26px;
  font-weight:500;
  line-height:1.35;
  color:#51483D;
  margin:0 0 14px;
}

.id-project-copy p {
  font-size:14px;
  color:#776C5E;
  line-height:1.8;
  margin:0;
}

.id-project-line {
  width:40px;
  height:2px;
  background:#D8C6A8;
  margin:20px 0;
}

.id-projects-empty {
  text-align:center;
  padding:50px 20px;
  background:#F7F4ED;
  color:#776C5E;
}

.id-project-detail {
  max-width:1320px;
  margin:auto;
  padding:50px 6%;
}

.id-project-detail-cover {
  max-width:1440px;
  margin:0 auto;
  padding:45px 6% 0;
}

.id-project-detail-cover img {
  display:block;
  width:100%;
  max-height:750px;
  object-fit:contain;
  border-radius:6px;
}

.id-project-description {
  max-width:850px;
  margin:auto;
  font-size:17px;
  line-height:1.9;
  color:#51483D;
}

.id-project-detail-gallery {
  display:grid;
  grid-template-columns:repeat(2,minmax(0,1fr));
  gap:25px;
  margin-top:40px;
}

.id-project-detail-gallery a {
  display:block;
  overflow:hidden;
  border-radius:6px;
}

.id-project-detail-gallery img {
  display:block;
  width:100%;
  height:auto;
}

.id-project-back {
  max-width:1320px;
  margin:0 auto;
  padding:30px 6% 60px;
  color:#70434C;
  font-size:14px;
}

.id-project-back a:hover {
  text-decoration:underline;
}

@media(max-width:1000px) {

  .id-projects-grid {
    grid-template-columns:repeat(2,minmax(0,1fr));
    gap:22px;
  }

}

@media(max-width:650px) {

  .id-projects-hero {
    padding:55px 6%;
  }

  .id-projects-grid,
  .id-project-detail-gallery {
    grid-template-columns:1fr;
  }

  .id-projects-list {
    padding:30px 5% 50px;
  }

  .id-project-copy {
    padding:22px;
  }

  .id-project-copy h2 {
    font-size:24px;
  }

}

@media(prefers-reduced-motion:reduce) {

  .id-project-card,
  .id-project-photo img {
    transition:none;
  }

  .id-project-card:hover,
  .id-project-card:hover .id-project-photo img {
    transform:none;
  }

}

</style>
`;

function publishedInteriorProjects(cms) {

  return (Array.isArray(cms.projects)
    ? cms.projects
    : [])
    .filter(project =>
      project &&
      project.status === "published" &&
      /^[a-z0-9-]+$/.test(project.slug || "")
    );

}

function interiorProjectCard(project) {

  const cover = project.image ||
    (Array.isArray(project.images)
      ? project.images.find(key => mediaUrl(key))
      : "");

  const photo = image(cover, project.title);

  const rawDescription = String(
    project.subtitle || project.content || ""
  ).trim();

  const description = rawDescription.length > 200
    ? rawDescription.slice(0,197).trimEnd() + "..."
    : rawDescription;

  return `
    <a class="id-project-card"
       href="/projects/${e(project.slug)}/">

      <div class="id-project-photo">

        ${photo || `
          <div class="id-project-placeholder">
            INTER DECOR
          </div>
        `}

      </div>

      <div class="id-project-copy">

        ${project.category ? `
          <div class="id-project-category">
            ${e(project.category)}
          </div>
        ` : ""}

        <h2>${e(project.title)}</h2>

        <div class="id-project-line"></div>

        <p>${e(description)}</p>

      </div>

    </a>
  `;

}

function interiorProjectsHero(title, subtitle) {

  return `
    <section class="id-projects-hero">

      <div class="cms-eyebrow">
        INTER DECOR · ПОРТФОЛИО
      </div>

      <h1>${e(title)}</h1>

      ${subtitle ? `<p>${e(subtitle)}</p>` : ""}

    </section>
  `;

}

pageHtml = function(page, cms, sections) {

  if (page.slug !== "projects") {

    return previousProjectsPageHtml(
      page, cms, sections
    );

  }

  const html = previousProjectsPageHtml(
    page, cms, []
  );

  const projects = publishedInteriorProjects(cms);

  const content = `

    <main class="cms-main">

      ${interiorProjectsHero(
        page.title || "Реализирани проекти",
        page.subtitle
      )}

      ${page.content ? `
        <div class="id-projects-intro">
          ${renderContent(page.content)}
        </div>
      ` : ""}

      <section class="id-projects-list">

        ${projects.length ? `
          <div class="id-projects-grid">
            ${projects.map(interiorProjectCard).join("")}
          </div>
        ` : `
          <div class="id-projects-empty">
            Скоро ще Ви представим нашите
            реализирани интериорни проекти.
          </div>
        `}

      </section>

      ${(Array.isArray(sections) ? sections : [])
        .map(s => renderSection(s,cms))
        .join("")}

    </main>
  `;

  return html
    .replace("</head>", () =>
      projectsStyles + "</head>"
    )
    .replace(
      /<main class="cms-main">[\s\S]*?<\/main>/,
      () => content
    )
    .replace(
      /<section class="cms-contact">[\s\S]*?<\/section>/,
      ""
    );

};

function interiorProjectDetailHtml(project,cms) {

  const page = {
    title:project.title,
  slug:"projects/" + project.slug,
    subtitle:project.subtitle,
    content:"",
    layout:"gallery",
    heroImage:"",
    seoTitle:project.seoTitle || project.title,
    seoDescription:project.seoDescription ||
      project.subtitle || project.title
  };

  const html = previousProjectsPageHtml(
    page,cms,[]
  );

  const cover = image(
    project.image,
    project.title,
    true
  );

  const gallery = Array.isArray(project.images)
    ? project.images.filter(key =>
        key !== project.image && mediaUrl(key)
      )
    : [];

  const sections = Array.isArray(project.sections)
    ? project.sections
    : [];

  const content = `

    <main class="cms-main">

      ${interiorProjectsHero(
        project.title,
        project.subtitle
      )}

      ${cover ? `
        <div class="id-project-detail-cover">
          ${cover}
        </div>
      ` : ""}

      <section class="id-project-detail">

        <div class="id-project-description">

          ${project.category ? `
            <div class="id-project-category">
              ${e(project.category)}
            </div>
          ` : ""}

          ${renderContent(project.content)}

        </div>

        ${gallery.length ? `
          <div class="id-project-detail-gallery">
            ${renderGallery(gallery,project.title)}
          </div>
        ` : ""}

      </section>

      ${sections.map(s =>
        renderSection(s,cms)
      ).join("")}

      <div class="id-project-back">
        <a href="/projects/">
          ← Всички реализирани проекти
        </a>
      </div>

    </main>
  `;

  return html
    .replace("</head>", () =>
      projectsStyles + "</head>"
    )
    .replace(
      /<div class="cms-breadcrumb">[\s\S]*?<\/div>/,
      () => `
        <div class="cms-breadcrumb">
          <a href="/">Начало</a> /
          <a href="/projects/">Проекти</a> /
          ${e(project.title)}
        </div>
      `
    )
    .replace(
      /<main class="cms-main">[\s\S]*?<\/main>/,
      () => content
    )
    .replace(
      /<section class="cms-contact">[\s\S]*?<\/section>/,
      ""
    );

}

/* END – PREMIUM PROJECTS */
/* INTER DECOR – PHOTO PROTECTION AND LIGHTBOX */

const photoProtectionBlock = `

<style>

.cms-main img,
.cms-brand img,
#id-lightbox img {
  -webkit-user-drag:none;
  -webkit-user-select:none;
  user-select:none;
  -webkit-touch-callout:none;
}

.cms-gallery-photo {
  cursor:zoom-in;
  -webkit-touch-callout:none;
}

#id-lightbox {
  position:fixed;
  inset:0;
  width:100%;
  height:100%;
  max-width:none;
  max-height:none;
  margin:0;
  padding:0;
  border:0;
  background:#191918;
  color:#FFFFFF;
  overflow:hidden;
}

#id-lightbox::backdrop {
  background:#191918;
}

#id-lightbox[open] {
  display:flex;
  flex-direction:column;
}

.id-lightbox-header {
  display:flex;
  align-items:center;
  justify-content:space-between;
  padding:15px 25px;
  flex-shrink:0;
}

.id-lightbox-brand {
  font-family:'Playfair Display',Georgia,serif;
  font-size:19px;
  letter-spacing:.15em;
  color:#D8C6A8;
}

#id-lightbox button {
  display:flex;
  align-items:center;
  justify-content:center;
  width:46px;
  height:46px;
  flex-shrink:0;
  padding:0;
  background:#FFFFFF12;
  border:1px solid #FFFFFF30;
  border-radius:50%;
  color:#FFFFFF;
  font-size:28px;
  cursor:pointer;
}

#id-lightbox button:hover {
  background:#FFFFFF30;
}

#id-lightbox button:focus-visible {
  outline:2px solid #D8C6A8;
  outline-offset:3px;
}

#id-lightbox button:disabled {
  opacity:.25;
  cursor:default;
}

.id-lightbox-stage {
  display:grid;
  grid-template-columns:46px minmax(0,1fr) 46px;
  align-items:center;
  gap:20px;
  flex:1;
  min-height:0;
  padding:10px 25px;
}

.id-lightbox-picture {
  position:relative;
  display:flex;
  align-items:center;
  justify-content:center;
  height:100%;
  min-height:0;
  overflow:hidden;
}

#id-lightbox-image {
  display:block;
  width:100%;
  height:100%;
  object-fit:contain;
  pointer-events:none;
}

.id-lightbox-watermark {
  position:absolute;
  right:15px;
  bottom:15px;
  padding:8px 12px;
  color:#D8C6A8;
  background:#19191899;
  font-size:12px;
  letter-spacing:.12em;
  pointer-events:none;
}

.id-lightbox-footer {
  flex-shrink:0;
  text-align:center;
  padding:15px 20px 22px;
}

#id-lightbox-caption {
  font-size:15px;
  color:#FFFFFF;
  margin-bottom:8px;
}

#id-lightbox-counter {
  font-size:12px;
  letter-spacing:.15em;
  color:#D8C6A8;
}

@media(max-width:650px) {

  .id-lightbox-header {
    padding:12px 15px;
  }

  .id-lightbox-brand {
    font-size:15px;
  }

  .id-lightbox-stage {
    grid-template-columns:34px minmax(0,1fr) 34px;
    gap:5px;
    padding:5px;
  }

  #id-lightbox button {
    width:34px;
    height:34px;
    font-size:22px;
  }

  .id-lightbox-watermark {
    font-size:9px;
    right:5px;
    bottom:5px;
  }

}

</style>

<dialog id="id-lightbox"
  aria-label="Фотогалерия INTER DECOR">

  <div class="id-lightbox-header">

    <div class="id-lightbox-brand">
      INTER DECOR
    </div>

    <button type="button"
      id="id-lightbox-close"
      aria-label="Затвори">
      ×
    </button>

  </div>

  <div class="id-lightbox-stage">

    <button type="button"
      id="id-lightbox-prev"
      aria-label="Предходна снимка">
      ‹
    </button>

    <div class="id-lightbox-picture">

      <img id="id-lightbox-image"
        alt=""
        draggable="false">

      <div class="id-lightbox-watermark">
        © INTER DECOR
      </div>

    </div>

    <button type="button"
      id="id-lightbox-next"
      aria-label="Следваща снимка">
      ›
    </button>

  </div>

  <div class="id-lightbox-footer">

    <div id="id-lightbox-caption"></div>

    <div id="id-lightbox-counter"
      aria-live="polite"></div>

  </div>

</dialog>

<script>

(function(){

  const viewer =
    document.getElementById("id-lightbox");

  const photo =
    document.getElementById("id-lightbox-image");

  const caption =
    document.getElementById("id-lightbox-caption");

  const counter =
    document.getElementById("id-lightbox-counter");

  const previous =
    document.getElementById("id-lightbox-prev");

  const next =
    document.getElementById("id-lightbox-next");

  const close =
    document.getElementById("id-lightbox-close");

  if (!viewer || !photo) return;

  let pictures = [];
  let current = 0;
  let previousOverflow = "";
  let openingElement = null;
  let touchStartX = 0;
  let touchStartY = 0;

  function showPhoto(index) {

    if (!pictures.length) return;

    current =
      (index + pictures.length) % pictures.length;

    const item = pictures[current];

    photo.src = item.src;
    photo.alt = item.alt;

    caption.textContent = item.alt;

    counter.textContent =
      (current + 1) + " / " + pictures.length;

    previous.disabled = pictures.length < 2;
    next.disabled = pictures.length < 2;

  }

  function openGallery(items, index, trigger) {

    if (!items.length || viewer.open) return;

    pictures = items;
    openingElement = trigger;

    previousOverflow =
      document.body.style.overflow;

    showPhoto(index);

    viewer.showModal();

    document.body.style.overflow = "hidden";

    close.focus();

  }

  function closeGallery() {

    if (viewer.open) viewer.close();

  }

  viewer.addEventListener("close", function(){

    document.body.style.overflow =
      previousOverflow;

    photo.removeAttribute("src");

    if (openingElement) {
      openingElement.focus();
    }

  });

  document.querySelectorAll(
    ".cms-gallery-photo"
  ).forEach(function(link){

    const source = link.getAttribute("href");

    if (!source) return;

    link.dataset.photoSource = source;

    link.removeAttribute("href");
    link.removeAttribute("target");

    link.setAttribute("role","button");
    link.setAttribute("tabindex","0");

    link.setAttribute(
      "aria-label",
      "Разгледай снимката"
    );

  });

  function openFromLink(link) {

    const group = link.closest(
      ".cms-gallery, .id-project-detail-gallery"
    ) || link.parentElement;

    const links = Array.from(
      group.querySelectorAll(
        ".cms-gallery-photo[data-photo-source]"
      )
    );

    const items = links.map(function(item){

      const img = item.querySelector("img");

      return {
        src:item.dataset.photoSource,
        alt:img ? img.alt : ""
      };

    });

    openGallery(
      items,
      links.indexOf(link),
      link
    );

  }

  document.addEventListener("click",function(event){

    const link = event.target.closest(
      ".cms-gallery-photo[data-photo-source]"
    );

    if (link) {

      event.preventDefault();

      openFromLink(link);

    }

  });

  document.addEventListener("keydown",function(event){

    if (viewer.open) {

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        showPhoto(current - 1);
      }

      if (event.key === "ArrowRight") {
        event.preventDefault();
        showPhoto(current + 1);
      }

      return;

    }

    const link = event.target.closest(
      ".cms-gallery-photo[data-photo-source]"
    );

    if (
      link &&
      (event.key === "Enter" || event.key === " ")
    ) {

      event.preventDefault();

      openFromLink(link);

    }

  });

  close.addEventListener("click",closeGallery);

  previous.addEventListener("click",function(){

    showPhoto(current - 1);

  });

  next.addEventListener("click",function(){

    showPhoto(current + 1);

  });

  viewer.addEventListener("touchstart",function(event){

    touchStartX = event.changedTouches[0].clientX;
    touchStartY = event.changedTouches[0].clientY;

  },{passive:true});

  viewer.addEventListener("touchend",function(event){

    const dx =
      event.changedTouches[0].clientX - touchStartX;

    const dy =
      event.changedTouches[0].clientY - touchStartY;

    if (
      Math.abs(dx) > 50 &&
      Math.abs(dx) > Math.abs(dy)
    ) {

      showPhoto(current + (dx < 0 ? 1 : -1));

    }

  },{passive:true});

  function isProtectedPhoto(target) {

    return target instanceof Element &&
      target.closest(
        "img, .cms-gallery-photo, " +
        ".cms-banner-inner.with-photo, " +
        "#id-lightbox"
      );

  }

  document.addEventListener(
    "contextmenu",
    function(event){

      if (isProtectedPhoto(event.target)) {
        event.preventDefault();
      }

    }
  );

  document.addEventListener(
    "dragstart",
    function(event){

      if (isProtectedPhoto(event.target)) {
        event.preventDefault();
      }

    }
  );

  document.querySelectorAll("img")
    .forEach(function(img){

      img.draggable = false;

    });

})();

</script>

`;

function addPhotoProtection(html) {

  if (html.includes('id="id-lightbox"')) {
    return html;
  }

  return html.replace(
    "</body>",
    () => photoProtectionBlock + "</body>"
  );

}

const pageHtmlBeforePhotoProtection = pageHtml;

pageHtml = function(page,cms,sections) {

  return addPhotoProtection(
    pageHtmlBeforePhotoProtection(
      page,cms,sections
    )
  );

};

const projectHtmlBeforePhotoProtection =
  interiorProjectDetailHtml;

interiorProjectDetailHtml = function(project,cms) {

  return addPhotoProtection(
    projectHtmlBeforePhotoProtection(
      project,cms
    )
  );

};

/* END – PHOTO PROTECTION AND LIGHTBOX */
/* INTER DECOR – COMPACT ROUNDED PORTFOLIO */

const compactPortfolioStyles = `
<style>

.id-projects-hero {
  max-width:1200px;
  margin:12px auto 0;
  padding:30px 5% !important;
  border-radius:20px;
}

.id-projects-hero h1 {
  font-size:clamp(28px,4vw,42px) !important;
  margin:8px 0 12px !important;
}

.id-projects-hero h1::after {
  margin:15px auto 0 !important;
}

.id-projects-hero p {
  font-size:14px !important;
  margin:10px auto 0;
}

.id-projects-intro {
  max-width:850px !important;
  padding:22px 5% 5px !important;
  font-size:14px;
  line-height:1.7;
}

.id-projects-list {
  max-width:1200px !important;
  padding:25px 4% 45px !important;
}

.id-projects-grid {
  grid-template-columns:
    repeat(3,minmax(0,1fr)) !important;
  gap:20px !important;
}

.id-project-card {
  border:1px solid #E5DBCB !important;
  border-radius:18px !important;
  background:#FFFFFF !important;
  padding:8px !important;
  overflow:hidden;
  box-shadow:0 4px 18px #51483D08 !important;
  transition:border-color .25s,box-shadow .25s;
}

.id-project-card:hover {
  border-color:#B39A70 !important;
  box-shadow:0 6px 22px #51483D15 !important;
}

.id-project-photo {
  aspect-ratio:4/3 !important;
  border-radius:12px !important;
  overflow:hidden;
}

.id-project-copy {
  padding:16px 12px !important;
}

.id-project-copy h2 {
  font-size:23px !important;
  line-height:1.3;
}

.id-project-copy p {
  font-size:13px !important;
  line-height:1.6 !important;
}

.id-project-category {
  font-size:10px !important;
  margin-bottom:8px !important;
}

.id-compact-project {
  max-width:960px;
  margin:0 auto;
  padding:22px 4% 40px;
}

.id-compact-description {
  position:relative;
  text-align:center;
  font-size:14px;
  line-height:1.9;
  margin:20px auto 30px;
  padding:45px 7%;
  background:#F4EFE6;
  border:1px solid #D8C6A8;
  border-radius:20px;
}


.id-compact-description::before,
.id-compact-description::after {
  content:"";
  display:block;
  width:280px;
  max-width:90%;
  height:50px;
  margin-left:auto;
  margin-right:auto;
  background-repeat:no-repeat;
  background-position:center;
  background-size:contain;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 60'%3E%3Cg fill='none' stroke='%23B39A70' stroke-width='1.25'%3E%3Cpath d='M10 30H90 C110 30 112 8 130 14 C146 20 132 38 122 29 C113 20 129 16 131 25 M55 35H103 C121 35 135 54 148 39 M108 30 Q137 30 155 17 M142 30 Q150 17 158 30'/%3E%3Cpath transform='translate(320 0) scale(-1 1)' d='M10 30H90 C110 30 112 8 130 14 C146 20 132 38 122 29 C113 20 129 16 131 25 M55 35H103 C121 35 135 54 148 39 M108 30 Q137 30 155 17 M142 30 Q150 17 158 30'/%3E%3C/g%3E%3Cpath fill='%23B39A70' d='M160 20L165 30 160 40 155 30Z'/%3E%3C/svg%3E");
}


.id-compact-description::before {
  margin-bottom:22px;
}

.id-compact-description::after {
  margin-top:22px;
}

@media(max-width:650px) {
  .id-compact-description {
    padding:28px 6%;
    border-radius:16px;
  }
}

.id-room-gallery.cms-gallery {
  display:block !important;
  margin:0 0 14px !important;
}

.id-room-card.cms-gallery-photo {
  display:grid !important;
  grid-template-columns:190px minmax(0,1fr) 32px;
  align-items:center;
  gap:22px;
  padding:10px;
  border:1px solid #E5DBCB;
  border-radius:18px;
  background:#FFFFFF;
  text-align:left;
  color:#51483D;
  cursor:pointer;
  transition:background .25s,border-color .25s;
}

.id-room-card:hover {
  background:#FBF9F5;
  border-color:#B39A70;
}

.id-room-card:focus-visible {
  outline:2px solid #70434C;
  outline-offset:3px;
}

.id-room-preview {
  width:100%;
  aspect-ratio:4/3;
  overflow:hidden;
  border-radius:12px;
  background:#F1E9DC;
}

.id-room-preview img {
  display:block !important;
  width:100% !important;
  height:100% !important;
  aspect-ratio:4/3 !important;
  object-fit:cover !important;
  border-radius:12px !important;
  transition:transform .35s;
}

.id-room-card:hover .id-room-preview img {
  transform:scale(1.035);
}

.id-room-copy {
  padding:8px 0;
  min-width:0;
}

.id-room-copy h2 {
  font-family:'Playfair Display',Georgia,serif;
  font-size:clamp(20px,3vw,27px);
  font-weight:500;
  line-height:1.25;
  color:#51483D;
  margin:0 0 8px;
}

.id-room-subtitle {
  font-size:11px;
  letter-spacing:.08em;
  color:#776C5E;
  margin:0 0 10px;
}

.id-room-description {
  font-size:13px;
  line-height:1.6;
}

.id-room-description p {
  margin:0 0 8px;
}

.id-room-open {
  font-size:12px;
  color:#70434C;
  font-weight:600;
}

.id-room-count {
  display:block;
  color:#776C5E;
  font-size:11px;
  margin-top:5px;
}

.id-room-arrow {
  display:flex;
  align-items:center;
  justify-content:center;
  width:30px;
  height:30px;
  border-radius:50%;
  background:#F1E9DC;
  color:#70434C;
  font-size:22px;
}

.id-room-hidden {
  display:none !important;
}

.id-compact-project .cms-section {
  padding:20px 0;
  margin-bottom:15px;
}

.id-compact-project .cms-video {
  max-height:420px;
  border-radius:16px;
}

.id-project-back {
  padding:20px 5% 40px !important;
  text-align:center;
}

.id-project-back a {
  display:inline-flex;
  border:1px solid #D8C6A8;
  border-radius:30px;
  padding:12px 24px;
  color:#70434C;
  font-size:13px;
}

@media(max-width:1000px) {

  .id-projects-grid {
    grid-template-columns:
      repeat(2,minmax(0,1fr)) !important;
  }

  .id-projects-hero {
    margin:10px 4% 0;
  }

}

@media(max-width:600px) {

  .id-projects-grid {
    grid-template-columns:1fr !important;
    gap:16px !important;
  }

  .id-projects-hero {
    padding:25px 5% !important;
    border-radius:16px;
  }

  .id-room-card.cms-gallery-photo {
    grid-template-columns:
      105px minmax(0,1fr) 20px;
    gap:12px;
    padding:8px;
    border-radius:14px;
  }

  .id-room-copy h2 {
    font-size:19px;
  }

  .id-room-subtitle {
    font-size:9px;
    letter-spacing:.03em;
  }

  .id-room-open {
    font-size:11px;
  }

  .id-room-arrow {
    width:20px;
    height:20px;
    font-size:17px;
  }

}

@media(prefers-reduced-motion:reduce) {

  .id-project-card,
  .id-room-card,
  .id-room-preview img {
    transition:none !important;
  }

}

</style>
`;

function compactRoomGallery(section) {

  if (!section || section.visible === false) {
    return "";
  }

  const photos = Array.from(new Set(
    (Array.isArray(section.images)
      ? section.images
      : []
    ).filter(key => mediaUrl(key))
  ));

  if (!photos.length) return "";

  const title = section.title || "Фотогалерия";

  const cover = photos[0];

  const countText = photos.length === 1
    ? "1 снимка"
    : photos.length + " снимки";

  return `

    <div class="cms-gallery id-room-gallery">

      <a class="cms-gallery-photo id-room-card"
        href="${e(mediaUrl(cover))}">

        <div class="id-room-preview">

          ${image(cover,title)}

        </div>

        <div class="id-room-copy">

          <h2>${e(title)}</h2>

          ${section.subtitle ? `
            <div class="id-room-subtitle">
              ${e(section.subtitle)}
            </div>
          ` : ""}

          ${section.content ? `
            <div class="id-room-description">
              ${renderContent(section.content)}
            </div>
          ` : ""}

          <div class="id-room-open">
            Разгледайте галерията
          </div>

          <span class="id-room-count">
            ${countText}
          </span>

        </div>

        <span class="id-room-arrow"
          aria-hidden="true">
          ›
        </span>

      </a>

      <div class="id-room-hidden"
        aria-hidden="true">

        ${renderGallery(photos.slice(1),title)}

      </div>

    </div>

  `;

}

const pageHtmlBeforeCompactPortfolio = pageHtml;

pageHtml = function(page,cms,sections) {

  const html = pageHtmlBeforeCompactPortfolio(
    page,cms,sections
  );

  if (page.slug !== "projects") {
    return html;
  }

  return html.replace(
    "</head>",
    () => compactPortfolioStyles + "</head>"
  );

};

interiorProjectDetailHtml = function(project,cms) {

  const page = {

    title:project.title,
   slug:"projects/" + project.slug,
    subtitle:project.subtitle,
    content:"",
    layout:"gallery",
    heroImage:"",

    seoTitle:
      project.seoTitle || project.title,

    seoDescription:
      project.seoDescription ||
      project.subtitle ||
      project.title

  };

  const html = previousProjectsPageHtml(
    page,cms,[]
  );

  const sections = Array.isArray(project.sections)
    ? project.sections.filter(
        s => s && s.visible !== false
      )
    : [];

  const roomPhotos = new Set();

  sections.forEach(s => {

    if (
      s.type === "gallery" ||
      s.type === "slider"
    ) {

      (Array.isArray(s.images) ? s.images : [])
        .forEach(key => roomPhotos.add(key));

    }

  });

  const additionalPhotos = Array.from(new Set(
    (Array.isArray(project.images)
      ? project.images
      : []
    ).filter(key =>
      mediaUrl(key) && !roomPhotos.has(key)
    )
  ));

  if (
    !roomPhotos.size &&
    !additionalPhotos.length &&
    mediaUrl(project.image)
  ) {
    additionalPhotos.push(project.image);
  }

  const content = `

    <main class="cms-main">

      ${interiorProjectsHero(
        project.title,
        project.subtitle
      )}

      <div class="id-compact-project">

        <div class="id-compact-description">

          ${project.category ? `
            <div class="id-project-category">
              ${e(project.category)}
            </div>
          ` : ""}

          ${renderContent(project.content)}

        </div>

        ${sections.map(s => {

          if (
            s.type === "gallery" ||
            s.type === "slider"
          ) {

            return compactRoomGallery(s);

          }

                 return renderSection(s,cms);

        }).join("")}

       ${additionalPhotos.length
  ? `<div class="id-project-slider">
      <style>
        .id-project-slider .id-multi-split {
          grid-template-columns:1fr;
        }
        .id-project-slider .cms-split-copy {
          display:none;
        }
  .id-project-slider .id-multi-frame {
  height:clamp(280px,65vw,600px);
  border:1px solid #D8C6A8;
  border-radius:16px;
  overflow:hidden;
  background:#FFFFFF;
}
  height:clamp(280px,65vw,600px);
  border-radius:16px;
  overflow:hidden;
}

.id-project-slider .id-multi-frame img {
  border-radius:16px;
}
        .id-project-slider .id-multi-thumbs {
          justify-content:safe center;
        }
      </style>

      ${renderSection({
        type:"image-left",
        imageLayout:"slider",
        image:mediaUrl(project.image)
          ? project.image
          : additionalPhotos[0],
        images:additionalPhotos,
        title:project.title,
        imageFit:"contain",
        imageScale:100,
        imagePositionX:"center",
        imagePositionY:"center",
        background:"#FFFFFF",
        height:600,
        padding:0,
        visible:true
      },cms)}
    </div>`
  : ""}

    

      </div>

      <div class="id-project-back">

        <a href="/projects/">
          ← Всички реализирани проекти
        </a>

      </div>

    </main>

  `;

  const result = html

    .replace("</head>",() =>
      projectsStyles +
      compactPortfolioStyles +
      "</head>"
    )

    .replace(
      /<div class="cms-breadcrumb">[\s\S]*?<\/div>/,
      () => `

        <div class="cms-breadcrumb">

          <a href="/">Начало</a> /
          <a href="/projects/">Проекти</a> /
          ${e(project.title)}

        </div>

      `
    )

    .replace(
      /<main class="cms-main">[\s\S]*?<\/main>/,
      () => content
    )

    .replace(
      /<section class="cms-contact">[\s\S]*?<\/section>/,
      ""
    );

  return addPhotoProtection(result);

};

/* END – COMPACT ROUNDED PORTFOLIO */
/* INTER DECOR – PREMIUM SERVICES DESIGN */

const previousServicesPageHtml = pageHtml;

pageHtml = function(page, cms, sections) {

  const html = previousServicesPageHtml(
    page, cms, sections
  );

  if (page.slug !== "services") return html;

  const servicesStyles = `
    <style>

      /* ЗАГЛАВНА СЕКЦИЯ */

      .cms-page-hero {
        max-width:1320px !important;
        width:92%;
        margin:15px auto 0 !important;
        padding:45px 6% !important;
        background:#F1E9DC !important;
        border:1px solid #E5DBCB;
        border-radius:24px;
        text-align:center;
        box-sizing:border-box;
      }

      .cms-page-hero .cms-title {
        color:#51483D;
      }

      .cms-page-hero .cms-subtitle {
        color:#776C5E;
      }

      .cms-page-hero .cms-title::after {
        content:"";
        display:block;
        width:85px;
        height:1px;
        background:#B39A70;
        margin:22px auto;
      }

      /* ВЪВЕЖДАЩ ТЕКСТ */

      .cms-intro {
        width:90%;
        max-width:1050px !important;
        margin:0 auto !important;
        padding:30px 5% !important;
        text-align:center;
        line-height:1.9;
        color:#51483D;
        box-sizing:border-box;
      }

      /* ЧЕТИРИТЕ СТЪПКИ */

      .id-process {
        max-width:1440px;
        width:94%;
        margin:0 auto 30px !important;
        padding:25px 2% 35px !important;
        box-sizing:border-box;
      }

      .id-process-grid {
        display:grid;
        grid-template-columns:repeat(4,minmax(0,1fr));
        gap:18px !important;
        margin-top:30px !important;
        align-items:stretch;
      }

      .id-process-item {
        border:1px solid #E5DBCB;
        border-radius:22px;
        padding:26px 18px !important;
        box-sizing:border-box;
        min-width:0;
        overflow-wrap:break-word;
        transition:box-shadow .3s ease;
      }

      .id-process-item:nth-child(4n+1) {
        background:#F1E9DC;
        color:#51483D;
        border-color:#DED0BA;
      }

      .id-process-item:nth-child(4n+2) {
        background:#E5EAE2;
        color:#465542;
        border-color:#CBD5C6;
      }

      .id-process-item:nth-child(4n+3) {
        background:#E4ECEE;
        color:#365B64;
        border-color:#C8D9DD;
      }

      .id-process-item:nth-child(4n+4) {
        background:#F1E3DA;
        color:#805744;
        border-color:#E1C9BA;
      }

      .id-process-item:hover {
        box-shadow:0 8px 24px rgba(81,72,61,.10);
      }

      .id-process-icon {
        width:155px !important;
        height:155px !important;
        margin:0 auto 15px !important;
      }

      .id-process-item h3 {
        font-size:22px !important;
        line-height:1.35;
        color:inherit !important;
      }

      .id-process-item p {
        color:inherit !important;
        font-size:14px;
        line-height:1.75;
      }

      .id-process-number {
        color:#8D7550 !important;
      }

      .id-process-line {
        background:#B39A70;
        width:42px;
        height:1px;
      }

      /* ДОПЪЛНИТЕЛНИ СЕКЦИИ */

      .cms-main > .cms-section:not(.id-process) {
        max-width:1320px;
        width:92%;
        margin:20px auto !important;
        border-radius:22px;
        overflow:hidden;
        box-sizing:border-box;
      }

      /* ФИНАЛЕН КОНТАКТЕН БАНЕР */

      .cms-contact {
        max-width:1320px;
        width:92%;
        margin:20px auto 35px !important;
        padding:45px 6% !important;
        background:#657461 !important;
        border-radius:24px;
        color:#FFFFFF;
        box-sizing:border-box;
      }

      .cms-contact h2,
      .cms-contact p {
        color:#FFFFFF !important;
      }

      /* ТАБЛЕТИ */

      @media(max-width:1000px) {

        .id-process-grid {
          grid-template-columns:repeat(2,minmax(0,1fr));
          gap:16px !important;
        }

      }

      /* МОБИЛНИ УСТРОЙСТВА */

      @media(max-width:650px) {

        .cms-page-hero {
          padding:30px 5% !important;
          border-radius:18px;
        }

        .cms-intro {
          padding:22px 3% !important;
        }

        .id-process-grid {
          gap:10px !important;
        }

        .id-process-item {
          padding:18px 10px !important;
          border-radius:16px;
        }

        .id-process-icon {
          width:105px !important;
          height:105px !important;
        }

        .id-process-item h3 {
          font-size:18px !important;
        }

        .id-process-item p {
          font-size:13px;
        }

        .cms-contact {
          padding:35px 5% !important;
          border-radius:18px;
        }

      }

      @media(prefers-reduced-motion:reduce) {
        .id-process-item {
          transition:none;
        }
      }

    </style>
  `;

  return html.replace(
    "</head>",
    servicesStyles + "</head>"
  );

};

/* END – PREMIUM SERVICES DESIGN */
/* INTER DECOR – COMPACT SERVICES HEADER */

const previousCompactServicesHtml = pageHtml;

pageHtml = function(page, cms, sections) {

  const html = previousCompactServicesHtml(
    page, cms, sections
  );

  if (page.slug !== "services") return html;

  return html.replace("</head>", `
    <style>

      .cms-page-hero {
        padding:20px 5% !important;
        min-height:0 !important;
        border-radius:18px !important;
      }

      .cms-page-hero .cms-hero-copy {
        padding:0 !important;
        min-height:0 !important;
      }

      .cms-page-hero .cms-title {
        font-size:clamp(28px,3vw,40px) !important;
        line-height:1.2 !important;
        margin:8px 0 !important;
      }

      .cms-page-hero .cms-title::after {
        width:55px;
        margin:10px auto !important;
      }

      .cms-page-hero .cms-eyebrow {
        font-size:10px;
        margin:0 !important;
      }

      .cms-page-hero .cms-subtitle {
        font-size:15px !important;
        margin:8px auto 0 !important;
      }

      .cms-intro {
        padding:20px 5% !important;
      }

      @media(max-width:650px) {
        .cms-page-hero {
          padding:18px 4% !important;
        }
      }

    </style>
    </head>
  `);

};

/* END – COMPACT SERVICES HEADER */
/* INTER DECOR – BLOG ARTICLE DETAIL */

function blogArticleHtml(article,cms) {

  const page = {
    title:article.title,
    slug:"blog/" + article.slug,
    subtitle:article.subtitle,
    content:article.content,
    heroImage:article.image,
    seoTitle:article.seoTitle,
    seoDescription:article.seoDescription,
    layout:"standard"
  };

  const sections = [
    ...(article.sections || [])
  ];

  if (article.images?.length) {

    sections.push({
      type:"gallery",
      visible:true,
      title:"Галерия",
      images:article.images,
      columns:3,
      padding:40
    });

  }

  let html = pageHtml(page,cms,sections);

  const styles = `
    <style>

      .id-blog-meta {
        max-width:900px;
        margin:0 auto;
        padding:20px 6%;
        color:#776C5E;
        font-size:13px;
        display:flex;
        flex-wrap:wrap;
        gap:18px;
        align-items:center;
      }

      .id-blog-meta a {
        color:#8D7550;
      }

      .id-blog-bottom {
        max-width:1000px;
        margin:40px auto;
        padding:35px 6%;
        text-align:center;
        border-top:1px solid #E5DBCB;
      }

      .id-blog-decoration {
        width:90px;
        height:4px;
        border-top:1px solid #B39A70;
        border-bottom:1px solid #B39A70;
        margin:0 auto 25px;
      }

      .id-blog-bottom p {
        color:#776C5E;
      }

    </style>
  `;

  const meta = `
    <div class="id-blog-meta">

      <a href="/blog/">← Обратно към блога</a>

      <span>INTER DECOR</span>

      <span>
        ${e(new Date(article.createdAt)
          .toLocaleDateString("bg-BG"))}
      </span>

      ${article.category
        ? `<span>${e(article.category)}</span>`
        : ""}

    </div>
  `;

  const bottom = `
    <section class="id-blog-bottom">

      <div class="id-blog-decoration"></div>

      <p>INTER DECOR · ИНТЕРИОРЕН ТЕКСТИЛ</p>

      <a class="cms-btn" href="/blog/">
        ВСИЧКИ ПУБЛИКАЦИИ
      </a>

    </section>
  `;

  html = html.replace(
    "</head>",
    () => styles + "</head>"
  );

  html = html.replace(
    '<main class="cms-main">',
    () => '<main class="cms-main">' + meta
  );

    html = html.replace(
    "</main>",
    () => blogCommentsHtml(article) + bottom + "</main>"
  );

  return html;

}

/* END – BLOG ARTICLE DETAIL */
/* INTER DECOR – PUBLIC BLOG COMMENTS */

function blogCommentsHtml(article) {

  if (article.commentsEnabled !== true) {
    return "";
  }

  return `

    <style>

      .id-comments {
        max-width:900px;
        margin:50px auto;
        padding:45px 6%;
        background:#F7F4ED;
        border:1px solid #E5DBCB;
        color:#51483D;
      }

      .id-comments h2 {
        font-family:'Playfair Display',Georgia,serif;
        font-size:clamp(28px,4vw,40px);
        font-weight:500;
        text-align:center;
        margin:0 0 15px;
      }

      .id-comments-intro {
        text-align:center;
        color:#776C5E;
        margin-bottom:30px;
      }

      .id-comments-line {
        width:90px;
        height:4px;
        border-top:1px solid #B39A70;
        border-bottom:1px solid #B39A70;
        margin:20px auto;
      }

      .id-comments-grid {
        display:grid;
        grid-template-columns:1fr 1fr;
        gap:20px;
      }

      .id-comments label {
        display:block;
        font-size:13px;
        font-weight:600;
        margin:15px 0;
      }

      .id-comments input:not([type="checkbox"]),
      .id-comments textarea {
        display:block;
        width:100%;
        box-sizing:border-box;
        padding:14px;
        margin-top:7px;
        background:#FFFFFF;
        border:1px solid #D8C6A8;
        border-radius:5px;
        color:#51483D;
        font:inherit;
        font-weight:400;
      }

      .id-comments textarea {
        min-height:140px;
        resize:vertical;
      }

      .id-comments input:focus,
      .id-comments textarea:focus {
        outline:2px solid #B39A70;
        outline-offset:2px;
      }

      .id-comments-note {
        font-size:12px;
        line-height:1.7;
        color:#776C5E;
      }

      .id-comments .id-comments-consent {
        display:flex;
        align-items:flex-start;
        gap:10px;
        font-size:12px;
        font-weight:400;
        line-height:1.7;
      }

      .id-comments-consent input {
        flex-shrink:0;
        accent-color:#8D7550;
      }

      .id-comments-submit {
        border:0;
        border-radius:40px;
        padding:15px 30px;
        background:#B39A70;
        color:#29231B;
        font-size:12px;
        font-weight:700;
        letter-spacing:.06em;
      }

      .id-comments-submit:disabled {
        opacity:.55;
        cursor:not-allowed;
      }

      .id-comments-list {
        border-top:1px solid #D8C6A8;
        margin-top:35px;
        padding-top:30px;
      }

      .id-comment-item {
        background:#FFFFFF;
        padding:22px;
        margin:15px 0;
        border:1px solid #E5DBCB;
        overflow-wrap:anywhere;
      }

      .id-comment-date {
        font-size:12px;
        color:#776C5E;
      }

      .id-comment-message {
        white-space:pre-wrap;
        line-height:1.8;
      }

      .id-comment-reply {
        background:#E7DED0;
        border-left:3px solid #B39A70;
        padding:18px;
        margin-top:15px;
        white-space:pre-wrap;
      }

      @media(max-width:650px) {

        .id-comments {
          margin:25px 5%;
          padding:30px 6%;
        }

        .id-comments-grid {
          grid-template-columns:1fr;
          gap:0;
        }

        .id-comments-submit {
          width:100%;
        }

      }

    </style>

    <section class="id-comments"
      id="article-comments"
      data-article-id="${e(article.id)}">

      <h2>Споделете Вашето мнение</h2>

      <div class="id-comments-line"></div>

      <p class="id-comments-intro">
        Вашите въпроси, идеи и впечатления
        са важни за нас.
      </p>

   <fieldset
        style="border:0;padding:0;margin:0;min-width:0">

        <div class="id-comments-grid">

          <label>
            Име *
            <input type="text"
              name="firstName"
              maxlength="80"
              autocomplete="given-name"
              required>
          </label>

          <label>
            Фамилия *
            <input type="text"
              name="lastName"
              maxlength="80"
              autocomplete="family-name"
              required>
          </label>

        </div>

        <label>
          Имейл адрес *
          <input type="email"
            name="email"
            maxlength="200"
            autocomplete="email"
            required>
        </label>

        <p class="id-comments-note">
          Вашият имейл няма да бъде
          публично видим.
        </p>

        <label>
          Вашият коментар *
          <textarea
            name="comment"
            maxlength="3000"
            required
            placeholder="Споделете мнение или задайте въпрос..."></textarea>
        </label>

        <label class="id-comments-consent">

          <input type="checkbox"
            name="consent"
            required>

          <span>
            Съгласен/на съм коментарът ми да бъде
            публикуван с инициала на името
            и фамилията ми.
          </span>

        </label>

       <div style="margin:25px 0">

  <div class="cf-turnstile"
    data-sitekey="0x4AAAAAAGkL5DxSsqRYb1Oo"
    data-action="blog_comment"
    data-theme="light"
    data-language="bg"
    data-size="flexible">
  </div>

</div>

<button type="button"
  class="id-comments-submit">
  ИЗПРАТИ КОМЕНТАР
</button>
</fieldset>

<p class="id-comments-note" aria-live="polite">
  След изпращане ще получите имейл за
  потвърждение. Коментарът ще бъде публикуван
  след одобрение от INTER DECOR.
</p>

      <div class="id-comments-list">

        <h3>Коментари и дискусия</h3>

        <div id="id-public-comments"
          aria-live="polite">
          Зареждане на коментарите...
        </div>

      </div>

    </section>

   <script
  src="https://challenges.cloudflare.com/turnstile/v0/api.js"
  async
  defer>
</script>
<script>
  (async function(){

        const section =
          document.getElementById("article-comments");

        const list =
          document.getElementById("id-public-comments");

        if (!section || !list) return;
const submitButton = section.querySelector(".id-comments-submit");
const commentNote = section.querySelector(".id-comments-note");

if (submitButton && commentNote) {

  submitButton.addEventListener("click", async function () {

    const fields = section.querySelectorAll(
      "input[required], textarea[required]"
    );

    for (const field of fields) {
      if (!field.reportValidity()) return;
    }

    const token = section.querySelector(
      '[name="cf-turnstile-response"]'
    )?.value || "";

    if (!token) {
      commentNote.textContent =
        "Моля, завършете проверката за сигурност.";
      return;
    }

    const payload = {
      articleId: section.dataset.articleId,
      firstName: section.querySelector('[name="firstName"]').value.trim(),
      lastName: section.querySelector('[name="lastName"]').value.trim(),
      email: section.querySelector('[name="email"]').value.trim(),
      comment: section.querySelector('[name="comment"]').value.trim(),
      consent: section.querySelector('[name="consent"]').checked,
      website: section.querySelector('[name="website"]')?.value || "",
      turnstileToken: token
    };

    submitButton.disabled = true;
    commentNote.textContent = "Изпращане на коментара...";

    try {

      const response = await fetch("/api/comments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });

      const data = await response.json();

      if (!response.ok || data.ok !== true) {
        throw new Error(
          data.error || "Коментарът не беше изпратен."
        );
      }

      commentNote.textContent =
        data.message || "Проверете имейла си за потвърждение.";

      fields.forEach(function (field) {
        if (field.type === "checkbox") {
          field.checked = false;
        } else {
          field.value = "";
        }
      });

    } catch (error) {

      commentNote.textContent =
        error.message || "Възникна грешка. Опитайте отново.";

    } finally {

      if (window.turnstile) {
        const widget = section.querySelector(".cf-turnstile");
        if (widget) window.turnstile.reset(widget);
      }

      submitButton.disabled = false;
    }

  });

}
        function element(tag,className,text) {

          const el = document.createElement(tag);

          if (className) {
            el.className = className;
          }

          if (text !== undefined) {
            el.textContent = text;
          }

          return el;

        }

        try {

          const response = await fetch(
            "/api/comments?articleId=" +
            encodeURIComponent(section.dataset.articleId),
            {cache:"no-store"}
          );

          if (!response.ok) {
            throw new Error("Comments unavailable");
          }

          const data = await response.json();

          const comments = Array.isArray(data.comments)
            ? data.comments
            : [];

          list.replaceChildren();

          if (!comments.length) {

            list.append(
              element(
                "p",
                "id-comments-note",
                "Все още няма публикувани коментари."
              )
            );

            return;

          }

          comments.forEach(item => {

            const card = element(
              "article",
              "id-comment-item"
            );

            card.append(
              element("strong","",item.name),
              element(
                "p",
                "id-comment-date",
                new Date(item.createdAt)
                  .toLocaleDateString("bg-BG")
              ),
              element(
                "p",
                "id-comment-message",
                item.comment
              )
            );

            if (item.reply) {

              const reply = element(
                "div",
                "id-comment-reply"
              );

              reply.append(
                element("strong","","INTER DECOR"),
                element("p","",item.reply)
              );

              card.append(reply);

            }

            list.append(card);

          });

        } catch(error) {

          list.textContent =
            "Коментарите временно не са достъпни.";

        }

      })();

    </script>

  `;

}

/* END – PUBLIC BLOG COMMENTS */
/* INTER DECOR – MOBILE NAVIGATION */
function idMobileNavigation(html) {
  const styles = `
<style>
.id-mobile-toggle { display:none; }
@media (max-width:1000px) {
  .cms-header.id-mobile-ready { gap:8px; min-height:0; }
  .cms-header.id-mobile-ready .cms-brand { margin-right:auto; }
  .cms-header.id-mobile-ready .cms-brand img { width:clamp(85px,30vw,135px); }
  .cms-header.id-mobile-ready .cms-phone { font-size:12px; }
  .cms-header.id-mobile-ready .id-mobile-toggle {
    display:inline-flex; align-items:center; justify-content:center;
    width:44px; height:44px; flex:0 0 44px; padding:0;
    background:#fff; color:#51483D; border:1px solid #E5DBCB;
    border-radius:8px; font-size:25px; cursor:pointer;
  }
  .cms-header.id-mobile-ready .cms-nav { display:none; }
  .cms-header.id-mobile-ready.id-menu-open .cms-nav {
    display:flex; flex-direction:column; align-items:stretch;
    gap:0; width:100%; order:3; max-height:65vh; overflow-y:auto;
    border-top:1px solid #E5DBCB; padding:8px 0; font-size:15px;
  }
  .cms-header.id-mobile-ready .cms-nav-item > a {
    display:block; padding:12px 8px;
  }
  .cms-header.id-mobile-ready .cms-subnav {
    display:block; position:static; min-width:0; box-shadow:none;
    border:0; padding:0 0 0 20px; font-size:14px;
  }
}
</style>`;
  const script = `
<script>
(function(){
  var header=document.querySelector('.cms-header');
  if(!header || header.classList.contains('id-mobile-ready')) return;
  var nav=header.querySelector('.cms-nav');
  if(!nav) return;
  var toggle=document.createElement('button');
  toggle.type='button';
  toggle.className='id-mobile-toggle';
  toggle.textContent='☰';
  nav.id='id-mobile-nav';
  toggle.setAttribute('aria-controls',nav.id);
  function setOpen(open){
    header.classList.toggle('id-menu-open',open);
    toggle.setAttribute('aria-expanded',String(open));
    toggle.setAttribute('aria-label',open?'Затвори менюто':'Отвори менюто');
    toggle.textContent=open?'×':'☰';
  }
  toggle.addEventListener('click',function(){
    setOpen(!header.classList.contains('id-menu-open'));
  });
  header.addEventListener('keydown',function(event){
    if(event.key==='Escape' && header.classList.contains('id-menu-open')){
      setOpen(false); toggle.focus();
    }
  });
  nav.addEventListener('click',function(event){
    if(event.target.closest('a')) setOpen(false);
  });
  header.appendChild(toggle);
  setOpen(false);
  header.classList.add('id-mobile-ready');
})();
</script>`;
  return html.replace('</head>', () => styles + '</head>')
    .replace('</body>', () => script + '</body>');
}
const idPageBeforeMobileNavigation = pageHtml;
pageHtml = function(page,cms,sections) {
  return idMobileNavigation(idPageBeforeMobileNavigation(page,cms,sections));
};
const idProjectBeforeMobileNavigation = interiorProjectDetailHtml;
interiorProjectDetailHtml = function(project,cms) {
  return idMobileNavigation(idProjectBeforeMobileNavigation(project,cms));
};
/* END – MOBILE NAVIGATION */

/* INTER DECOR – GOOGLE ANALYTICS */

function idAttachAnalytics(html) {
  if (typeof html !== "string") return html;

  if (html.includes('src="/analytics.js"')) {
    return html;
  }

  return html.replace(
    "</body>",
    '<script src="/analytics.js" defer></script></body>'
  );
}

const idPageBeforeAnalytics = pageHtml;

pageHtml = function (...args) {
  return idAttachAnalytics(
    idPageBeforeAnalytics(...args)
  );
};

const idBlogBeforeAnalytics = blogArticleHtml;

blogArticleHtml = function (...args) {
  return idAttachAnalytics(
    idBlogBeforeAnalytics(...args)
  );
};

const idProjectBeforeAnalytics = interiorProjectDetailHtml;

interiorProjectDetailHtml = function (...args) {
  return idAttachAnalytics(
    idProjectBeforeAnalytics(...args)
  );
};

/* END – GOOGLE ANALYTICS */

/* INTER DECOR – MULTIPLE IMAGE LAYOUTS */

const renderSectionBeforeImages = renderSection;

renderSection = function(s, cms) {

  if (
    !s ||
    s.visible === false ||
    !["image-left","image-right"].includes(s.type) ||
    !["stack","grid","slider"].includes(s.imageLayout)
  ) {
    return renderSectionBeforeImages(s,cms);
  }

  const photos = [...new Set([
    s.image,
    ...(s.images || [])
  ])].filter(key => mediaUrl(key));

  if (photos.length < 2) {
    return renderSectionBeforeImages(s,cms);
  }

  const fit = s.imageFit === "contain"
    ? "contain" : "cover";

  const scale = number(s.imageScale,100,10,100);

  const x = ["left","center","right"]
    .includes(s.imagePositionX)
      ? s.imagePositionX : "center";

  const y = ["top","center","bottom"]
    .includes(s.imagePositionY)
      ? s.imagePositionY : "center";

  const photoStyle = `
    width:${scale}%;
    height:${scale}%;
    object-fit:${fit};
    object-position:${x} ${y};
    position:absolute;
    left:${x === "left" ? 0 : x === "right" ? 100 : 50}%;
    top:${y === "top" ? 0 : y === "bottom" ? 100 : 50}%;
    transform:translate(
      -${x === "left" ? 0 : x === "right" ? 100 : 50}%,
      -${y === "top" ? 0 : y === "bottom" ? 100 : 50}%
    );
  `;

  const photo = key => `
    <div class="id-multi-frame">
      <img src="${e(mediaUrl(key))}"
        alt="${e(s.title)}"
        style="${photoStyle}"
        loading="lazy">
    </div>
  `;

  const gallery = s.imageLayout === "slider"
    ? `
      <div class="id-multi-slider" data-index="0">

        <div class="id-multi-stage">
          ${photo(photos[0])}

          <button type="button"
            class="id-multi-prev"
            aria-label="Предишна снимка"
            onclick="idMultiStep(this,-1)">&#10094;</button>

          <button type="button"
            class="id-multi-next"
            aria-label="Следваща снимка"
            onclick="idMultiStep(this,1)">&#10095;</button>
        </div>

        <div class="id-multi-thumbs">
          ${photos.map((key,i) => `
            <button type="button"
              class="${i === 0 ? "active" : ""}"
              data-src="${e(mediaUrl(key))}"
              aria-label="Снимка ${i+1}"
              aria-pressed="${i === 0}"
              onclick="idMultiSelect(this)">
              <img src="${e(mediaUrl(key))}"
                alt="${e(s.title)} ${i+1}"
                loading="lazy">
            </button>
          `).join("")}
        </div>
      </div>
    `
    : `
      <div class="id-multi-${s.imageLayout}">
        ${photos.map(photo).join("")}
      </div>
    `;

  return `
    <style>
      .id-multi-split {
        display:grid;
        grid-template-columns:
          minmax(0,1fr) minmax(0,1fr);
        align-items:center;
        gap:24px;
      }

      .id-multi-media {
        min-width:0;
      }

      .id-multi-right .id-multi-media {
        order:2;
      }

      .id-multi-frame {
        position:relative;
        height:var(--section-height,400px);
        overflow:hidden;
      }

      .id-multi-stack,
      .id-multi-grid {
        display:grid;
        gap:12px;
      }

      .id-multi-grid {
        grid-template-columns:
          repeat(2,minmax(0,1fr));
      }

      .id-multi-grid .id-multi-frame {
        height:calc(var(--section-height,400px) / 2);
      }

      .id-multi-stage {
        position:relative;
      }

      .id-multi-prev,
      .id-multi-next {
        position:absolute;
        top:50%;
        transform:translateY(-50%);
        width:38px;
        height:38px;
        border:1px solid #D8C6A8;
        border-radius:50%;
        background:#FFFFFF;
        color:#51483D;
        cursor:pointer;
        z-index:2;
      }

      .id-multi-prev { left:8px; }
      .id-multi-next { right:8px; }

      .id-multi-thumbs {
        display:flex;
        gap:9px;
        overflow-x:auto;
        padding:12px 0;
      }

      .id-multi-thumbs button {
        flex:0 0 78px;
        height:65px;
        padding:3px;
        border:1px solid #D8C6A8;
        border-radius:5px;
        background:#FFFFFF;
        cursor:pointer;
      }

      .id-multi-thumbs button.active {
        border:2px solid #8D7550;
      }

      .id-multi-thumbs img {
        width:100%;
        height:100%;
        object-fit:contain;
        display:block;
      }

      @media(max-width:650px) {
        .id-multi-split {
          grid-template-columns:1fr;
          gap:12px;
        }

        .id-multi-right .id-multi-media {
          order:0;
        }

        .id-multi-frame {
          height:280px;
        }

        .id-multi-grid .id-multi-frame {
          height:160px;
        }
      }
    </style>

    <section class="cms-section ${
      s.fullWidth ? "cms-full" : "cms-contained"
    }" style="${e(sectionStyle(s))}">

      <div class="id-multi-split ${
        s.type === "image-right"
          ? "id-multi-right" : ""
      }">

        <div class="id-multi-media">
          ${gallery}
        </div>

        <div class="cms-split-copy">
          ${sectionText(s)}
        </div>

      </div>

    </section>

    <script>
      window.idMultiSelect = function(btn) {

        const slider = btn.closest(".id-multi-slider");
        const thumbs = [...slider.querySelectorAll(
          ".id-multi-thumbs button"
        )];

        slider.querySelector(
          ".id-multi-stage img"
        ).src = btn.dataset.src;

        slider.dataset.index = thumbs.indexOf(btn);

        thumbs.forEach(item => {
          item.classList.toggle("active",item === btn);
          item.setAttribute(
            "aria-pressed",String(item === btn)
          );
        });
      };

      window.idMultiStep = function(btn,direction) {

        const slider = btn.closest(".id-multi-slider");

        const thumbs = [...slider.querySelectorAll(
          ".id-multi-thumbs button"
        )];

        const next = (
          Number(slider.dataset.index) +
          direction + thumbs.length
        ) % thumbs.length;

        window.idMultiSelect(thumbs[next]);
      };
    </script>
  `;
};

/* END – MULTIPLE IMAGE LAYOUTS */
/* INTER DECOR – PREMIUM BLINDS PHOTO FRAMES */

const previousBlindsPhotoHtml = pageHtml;

pageHtml = function(page, cms, sections) {
  const html = previousBlindsPhotoHtml(page, cms, sections);

  if (page.slug !== "blinds") return html;

  return html.replace("</head>", `
    <style>

      .cms-main .id-multi-frame,
      .cms-main .cms-split-image,
      .cms-main .cms-single-image img {
        border-radius:22px;
        overflow:hidden;
        box-shadow:0 0 0 1px #D8C6A8,
                   0 6px 20px rgba(81,72,61,.10);
      }

      @media(max-width:650px) {
        .cms-main .id-multi-frame,
        .cms-main .cms-split-image,
        .cms-main .cms-single-image img {
          border-radius:15px;
        }
      }
.cms-main .cms-split-copy::before,
.cms-main .cms-split-copy::after {
  content:"";
  display:block;
  width:240px;
  max-width:90%;
  height:42px;
  flex-shrink:0;
  margin-left:auto;
  margin-right:auto;
  background-repeat:no-repeat;
  background-position:center;
  background-size:contain;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 60'%3E%3Cg fill='none' stroke='%23B39A70' stroke-width='1.25'%3E%3Cpath d='M10 30H90 C110 30 112 8 130 14 C146 20 132 38 122 29 C113 20 129 16 131 25 M55 35H103 C121 35 135 54 148 39 M108 30 Q137 30 155 17 M142 30 Q150 17 158 30'/%3E%3Cpath transform='translate(320 0) scale(-1 1)' d='M10 30H90 C110 30 112 8 130 14 C146 20 132 38 122 29 C113 20 129 16 131 25 M55 35H103 C121 35 135 54 148 39 M108 30 Q137 30 155 17 M142 30 Q150 17 158 30'/%3E%3C/g%3E%3Cpath fill='%23B39A70' d='M160 20L165 30 160 40 155 30Z'/%3E%3C/svg%3E");
}

.cms-main .cms-split-copy::before {
  margin-bottom:18px;
}

.cms-main .cms-split-copy::after {
  margin-top:18px;
}

@media(max-width:650px) {
  .cms-main .cms-split-copy::before,
  .cms-main .cms-split-copy::after {
    width:180px;
    height:32px;
  }
}
    </style>
    </head>
  `);
};
/* INTER DECOR – COMPACT CURTAIN GALLERIES */

const idCurtainsRenderBefore = renderSection;

renderSection = function(s, cms) {
  if (!s?.idCurtainPhotoGroups) {
    return idCurtainsRenderBefore(s, cms);
  }

  return `
    <section class="cms-section ${s.fullWidth ? "cms-full" : "cms-contained"}"
      style="${e(sectionStyle(s))}">
      ${sectionHeading(s)}
      ${renderContent(s.content)}

      <div class="cms-items id-curtain-cards">

        ${s.items.map((item, i) => {
          const photos = s.idCurtainPhotoGroups[i];

          return `
            <article class="cms-item">

              ${photos.length ? `
                <div class="cms-gallery id-curtain-gallery">

                  <a class="cms-gallery-photo"
                    href="${e(mediaUrl(photos[0]))}">

                    ${image(photos[0], item.title)}

                    <span class="id-curtain-label">
                      ${photos.length > 1
                        ? "Разгледайте галерията"
                        : "Разгледайте снимката"}
                    </span>

                  </a>

                  <div hidden>
                    ${renderGallery(photos.slice(1), item.title)}
                  </div>

                </div>
              ` : ""}

              <div class="cms-item-copy">

                ${item.title ? `<h3>${e(item.title)}</h3>` : ""}
                ${item.subtitle ? `<p>${e(item.subtitle)}</p>` : ""}
                ${renderContent(item.content)}
                ${item.price ? `<strong>${e(item.price)}</strong>` : ""}
                ${button(item.url ? "РАЗГЛЕДАЙТЕ" : "", item.url)}

              </div>

            </article>
          `;
        }).join("")}

      </div>
    </section>
  `;
};

const idCurtainsPageBefore = pageHtml;

pageHtml = function(page, cms, sections) {

  if (page.slug !== "curtains" || !Array.isArray(sections)) {
    return idCurtainsPageBefore(page, cms, sections);
  }

  const category = sections.find(s =>
    s?.type === "categories" &&
    s.visible !== false &&
    s.items?.length
  );

  if (!category) {
    return idCurtainsPageBefore(page, cms, sections);
  }

  const norm = value =>
    String(value || "").trim().toLowerCase();

  const used = new Set();

  const groups = category.items.map(item => {

    const photos = [item.image];

    sections.forEach(s => {

      if (!s || s === category || s.visible === false) return;

      const title = norm(s.title);

      const matches =
        title === "галерия: " + norm(item.title) ||
        (
          title === "ефирни пердета" &&
          norm(item.title) === "прозрачни пердета"
        );

      if (!matches) return;

      const extra = [
        s.image,
        ...(Array.isArray(s.images) ? s.images : [])
      ].filter(key => mediaUrl(key));

      if (extra.length) {
        photos.push(...extra);
        used.add(s);
      }

    });

    return [...new Set(
      photos.filter(key => mediaUrl(key))
        .map(key => mediaUrl(key).slice(7))
    )];

  });

  const compact = sections
    .filter(s => !used.has(s))
    .map(s =>
      s === category
        ? {...s, idCurtainPhotoGroups: groups}
        : s
    );

  return idCurtainsPageBefore(page, cms, compact)
    .replace("</head>", () => `

      <style>

        .id-curtain-cards .cms-item {
          border-radius:18px;
          border:1px solid #D8C6A8;
        }

        .id-curtain-cards .id-curtain-gallery {
          display:block;
          margin:0;
        }

        .id-curtain-gallery [hidden] {
          display:none!important;
        }

        .id-curtain-label {
          display:block;
          padding:10px 6px;
          text-align:center;
          font-size:13px;
          font-weight:600;
          color:#51483D;
          background:#E5D9C6;
        }

      </style>

    </head>
  `);

};

/* END – COMPACT CURTAIN GALLERIES */
/* INTER DECOR – CURTAIN GALLERY THUMBNAILS */

const idCurtainsBeforeThumbs = pageHtml;

pageHtml = function(page, cms, sections) {

  const html = idCurtainsBeforeThumbs(page, cms, sections);

  if (page.slug !== "curtains" && !String(page.slug || "").startsWith("blog/")) return html;

  const marker = "    previous.disabled = pictures.length < 2;";

  if (!html.includes(marker) ||
      !html.includes('id="id-lightbox-counter"')) {
    return html;
  }

  return html
    .replace("</head>", () => `

      <style>

        #id-curtain-thumbs {
          display:flex;
          gap:8px;
          overflow-x:auto;
          padding:9px 5px;
          margin:4px auto;
          width:max-content;
          max-width:100%;
          box-sizing:border-box;
        }

        #id-curtain-thumbs[hidden] {
          display:none!important;
        }

        #id-lightbox #id-curtain-thumbs button {
          width:76px;
          height:54px;
          padding:2px;
          border:2px solid transparent;
          border-radius:8px;
          overflow:hidden;
          opacity:.65;
        }

        #id-lightbox #id-curtain-thumbs button[aria-current="true"] {
          opacity:1;
          border-color:#D8C6A8;
        }

        #id-curtain-thumbs img {
          width:100%;
          height:100%;
          object-fit:cover;
          border-radius:4px;
        }

        @media(max-width:650px) {

          #id-lightbox #id-curtain-thumbs button {
            width:52px;
            height:43px;
          }

        }

      </style>

      </head>
    `)

    .replace('<div id="id-lightbox-caption"></div>', () => `

      <div id="id-curtain-thumbs"
        aria-label="Миниатюри" hidden></div>

      <div id="id-lightbox-caption"></div>

    `)

    .replace(marker, () => `

      const strip = document.getElementById("id-curtain-thumbs");

      if (strip) {

        strip.hidden = pictures.length < 2;

        if (strip.galleryItems !== pictures) {

          strip.galleryItems = pictures;
          strip.replaceChildren();

          pictures.forEach(function(entry, i) {

            const btn = document.createElement("button");

            btn.type = "button";
            btn.setAttribute("aria-label", "Снимка " + (i + 1));

            const img = document.createElement("img");

            img.src = entry.src;
            img.alt = "";
            img.draggable = false;

            btn.appendChild(img);

            btn.addEventListener("click", function() {
              showPhoto(i);
            });

            strip.appendChild(btn);

          });

        }

        Array.from(strip.children).forEach(function(btn, i) {

          btn.setAttribute("aria-current", String(i === current));

        });

        const active = strip.children[current];

        if (active && viewer.open) {

          strip.scrollTo({
            left: active.offsetLeft - strip.offsetLeft
              - (strip.clientWidth - active.offsetWidth) / 2,
            behavior: "smooth"
          });

        }

      }

      ${marker}
    `);

};

/* END – CURTAIN GALLERY THUMBNAILS */
/* INTER DECOR – ELEGANT GALLERY POPUP */

const idCurtainsBeforePopup = pageHtml;

pageHtml = function(page, cms, sections) {

  const html = idCurtainsBeforePopup(page, cms, sections);

  if (page.slug !== "curtains" && !String(page.slug || "").startsWith("blog/")) return html;

  return html.replace("</head>", () => `

    <style>

      html body #id-lightbox {
        position:fixed;
        inset:0;
        margin:auto;
     width:min(74vw,850px);
height:min(76vh,650px);
height:min(76dvh,650px);
        max-width:94vw;
        max-height:94vh;
        border:1px solid #D8C6A8;
        border-radius:24px;
        background:#FBFAF7;
        color:#51483D;
        box-shadow:0 20px 70px rgba(0,0,0,.25);
        box-sizing:border-box;
      }

  html body #id-lightbox::backdrop {
  background:rgba(40,35,28,.15);
  backdrop-filter:none;
  -webkit-backdrop-filter:none;
}
      #id-lightbox .id-lightbox-brand {
        color:#A68B50;
      }

      html body #id-lightbox button {
        background:#F1E9DC;
        color:#51483D;
        border-color:#D8C6A8;
      }

      html body #id-lightbox button:hover {
        background:#D8C6A8;
      }

      #id-lightbox #id-lightbox-caption {
        color:#51483D;
      }

      #id-lightbox #id-lightbox-counter {
        color:#8D7550;
      }

      #id-lightbox .id-lightbox-picture {
        border-radius:16px;
      }
#id-lightbox .id-lightbox-header {
  padding:8px 14px;
}

#id-lightbox .id-lightbox-footer {
  padding:5px 12px 12px;
}

#id-lightbox .id-lightbox-stage {
  padding:4px 12px;
  gap:10px;
}
    @media(max-width:650px) {

  html body #id-lightbox {
    width:92vw;
    height:auto;
    max-height:78vh;
    max-height:78dvh;
    border-radius:16px;
    overflow-y:auto;
  }

  #id-lightbox .id-lightbox-header {
    padding:8px 12px;
  }

  #id-lightbox .id-lightbox-stage {
    flex:0 1 auto;
    grid-template-columns:30px minmax(0,1fr) 30px;
    padding:5px 8px;
    gap:6px;
  }

  #id-lightbox .id-lightbox-picture {
    height:auto;
  }

  #id-lightbox #id-lightbox-image {
    width:100%;
    height:auto;
    max-height:48vh;
    max-height:48dvh;
    object-fit:contain;
  }

  #id-lightbox .id-lightbox-footer {
    padding:6px 10px 12px;
  }

}

    </style>

    </head>
  `);

};

/* END – ELEGANT GALLERY POPUP */
/* INTER DECOR – AUTO SIZE GALLERY */

const idCurtainsBeforeAutoSize = pageHtml;

pageHtml = function(page, cms, sections) {

  const html = idCurtainsBeforeAutoSize(page, cms, sections);

  if (page.slug !== "curtains" && !String(page.slug || "").startsWith("blog/")) return html;

  return html.replace("</head>", () => `

    <style>

      html body #id-lightbox {
        width:fit-content !important;
        height:auto !important;
        min-width:min(270px,90vw);
        max-width:90vw !important;
        max-height:78dvh !important;
        overflow:auto;
      }

      #id-lightbox .id-lightbox-header {
        padding:6px 12px;
      }

      #id-lightbox .id-lightbox-stage {
        flex:0 0 auto;
        width:fit-content;
        max-width:100%;
        box-sizing:border-box;
        grid-template-columns:34px minmax(0,max-content) 34px;
        gap:8px;
        padding:5px 10px;
        margin:auto;
      }

      #id-lightbox .id-lightbox-picture {
        width:auto;
        height:auto;
      }

      #id-lightbox #id-lightbox-image {
        width:auto !important;
        height:auto !important;
        max-width:min(62vw,590px);
        max-height:min(49dvh,440px);
        object-fit:contain;
        border-radius:10px;
      }

      #id-lightbox .id-lightbox-footer {
        contain:inline-size;
        width:100%;
        box-sizing:border-box;
        padding:5px 10px 10px;
      }

      #id-lightbox-counter {
        display:none;
      }

      @media(max-width:650px) {

        #id-lightbox #id-lightbox-image {
          max-width:64vw;
          max-height:min(40dvh,300px);
        }

        #id-lightbox .id-lightbox-stage {
          grid-template-columns:26px minmax(0,max-content) 26px;
          gap:5px;
          padding:4px;
        }

        #id-lightbox #id-lightbox-prev,
        #id-lightbox #id-lightbox-next {
          width:26px;
          height:26px;
        }

      }
#id-lightbox .id-lightbox-brand {
  display:none;
}

#id-lightbox .id-lightbox-header {
  justify-content:flex-end;
  padding:6px 10px;
  }
  
html body #id-lightbox,
#id-lightbox #id-curtain-thumbs {
  overflow-x:hidden !important;
  overflow-y:hidden !important;
  scrollbar-width:none !important;
}

#id-lightbox *,
#id-lightbox {
  scrollbar-width:none !important;
}

#id-lightbox::-webkit-scrollbar,
#id-lightbox *::-webkit-scrollbar {
  display:none !important;
  width:0 !important;
  height:0 !important;
}
    </style>

    </head>
  `);

};

/* END – AUTO SIZE GALLERY */
/* INTER DECOR – PHOTO FRAME */

const idCurtainsBeforePhotoFrame = pageHtml;

pageHtml = function(page, cms, sections) {

  const html = idCurtainsBeforePhotoFrame(page, cms, sections);

  if (page.slug !== "curtains" && !String(page.slug || "").startsWith("blog/")) return html;

  return html
    .replace("</head>", () => `
      <style>

        html body #id-lightbox {
          isolation:isolate;
          overflow:hidden !important;
          border-radius:24px;
        }

        #id-lightbox::before {
          content:"";
          position:absolute;
          inset:0;
          background-image:
            linear-gradient(
              rgba(30,25,20,.30),
              rgba(30,25,20,.38)
            ),
            var(--id-gallery-frame, none);
          background-size:cover;
          background-position:center;
          filter:blur(6px);
          transform:scale(1.15);
          pointer-events:none;
          z-index:0;
        }

        #id-lightbox .id-lightbox-header,
        #id-lightbox .id-lightbox-stage,
        #id-lightbox .id-lightbox-footer {
          position:relative;
          z-index:1;
        }

        #id-lightbox .id-lightbox-picture {
          border-radius:16px;
          box-shadow:0 6px 24px rgba(0,0,0,.25);
        }

        #id-lightbox #id-lightbox-caption {
          color:#FFFFFF;
          text-shadow:0 2px 6px rgba(0,0,0,.7);
          font-weight:500;
        }

      </style>
      </head>
    `)
    .replace(
      "photo.src = item.src;",
      () => `
        photo.src = item.src;

        viewer.style.setProperty(
          "--id-gallery-frame",
          "url(" + JSON.stringify(item.src) + ")"
        );
      `
    );

};

/* END – PHOTO FRAME */

/* INTER DECOR – LARGER PHOTO WITH OVERLAY CONTROLS */

const idCurtainsBeforePhotoOverlay = pageHtml;

pageHtml = function(page, cms, sections) {
  const html = idCurtainsBeforePhotoOverlay(page, cms, sections);

  if (page.slug !== "curtains" && !String(page.slug || "").startsWith("blog/")) return html;

  return html
    .replace("</head>", () => `
      <style>

        html body #id-lightbox {
          min-width:0;
          max-width:94vw !important;
          max-height:92vh !important;
          max-height:92dvh !important;
        }

        #id-lightbox.id-gallery-overlay-ready .id-lightbox-header {
          display:none;
        }

        #id-lightbox.id-gallery-overlay-ready .id-lightbox-stage {
          grid-template-columns:minmax(0,max-content);
          gap:0;
          padding:8px;
          width:fit-content;
          max-width:100%;
          margin:0 auto;
        }

        #id-lightbox.id-gallery-overlay-ready .id-lightbox-picture {
          position:relative;
          width:auto;
          height:auto;
          overflow:hidden;
          border-radius:16px;
        }

        #id-lightbox.id-gallery-overlay-ready #id-lightbox-image {
          width:auto !important;
          height:auto !important;
          max-width:min(86vw,1080px);
          max-height:min(65vh,calc(92vh - 120px),780px);
          max-height:min(65dvh,calc(92dvh - 120px),780px);
          border-radius:16px;
          object-fit:contain;
        }

        #id-lightbox.id-gallery-overlay-ready .id-lightbox-picture > button {
          position:absolute;
          z-index:3;
          width:42px;
          height:42px;
          background:rgba(251,250,247,.88);
          border:1px solid rgba(216,198,168,.85);
          color:#51483D;
          box-shadow:0 2px 9px rgba(0,0,0,.18);
        }

        #id-lightbox.id-gallery-overlay-ready .id-lightbox-picture > button:hover {
          background:#F4F1E9;
        }

        #id-lightbox.id-gallery-overlay-ready #id-lightbox-close {
          top:10px;
          right:10px;
        }

        #id-lightbox.id-gallery-overlay-ready #id-lightbox-prev,
        #id-lightbox.id-gallery-overlay-ready #id-lightbox-next {
          top:50%;
          transform:translateY(-50%);
        }

        #id-lightbox.id-gallery-overlay-ready #id-lightbox-prev {
          left:10px;
        }

        #id-lightbox.id-gallery-overlay-ready #id-lightbox-next {
          right:10px;
        }

        #id-lightbox.id-gallery-overlay-ready #id-lightbox-caption {
          margin-bottom:0;
        }

@media(min-width:651px) {

  html body #id-lightbox.id-gallery-overlay-ready {
    height:fit-content !important;
    min-height:0 !important;
    inset:50% 0 auto 0;
    margin:0 auto !important;
    transform:translateY(-50%);
  }

  #id-lightbox.id-gallery-overlay-ready .id-lightbox-footer {
    padding-bottom:10px;
  }

}

@media(max-width:650px) {
html body #id-lightbox.id-gallery-overlay-ready {
  width:92vw !important;
  height:fit-content !important;
  min-height:0 !important;
  inset:50% 0 auto 0;
  margin:0 auto !important;
  transform:translateY(-50%);
}

#id-lightbox.id-gallery-overlay-ready .id-lightbox-stage {
  display:flex !important;
  justify-content:center;
  width:100% !important;
}

#id-lightbox.id-gallery-overlay-ready .id-lightbox-picture {
  width:100% !important;
  height:auto !important;
}

#id-lightbox.id-gallery-overlay-ready #id-lightbox-image {
  width:100% !important;
  height:auto !important;
  max-width:100% !important;
  object-fit:contain !important;
}
          #id-lightbox.id-gallery-overlay-ready .id-lightbox-stage {
            padding:6px;
          }

          #id-lightbox.id-gallery-overlay-ready #id-lightbox-image {
            max-width:88vw;
            max-height:min(65vh,calc(92vh - 104px));
            max-height:min(65dvh,calc(92dvh - 104px));
          }

          #id-lightbox.id-gallery-overlay-ready .id-lightbox-picture > button {
            width:34px;
            height:34px;
            font-size:23px;
          }

          #id-lightbox.id-gallery-overlay-ready #id-lightbox-close {
            top:7px;
            right:7px;
          }

          #id-lightbox.id-gallery-overlay-ready #id-lightbox-prev {
            left:7px;
          }

          #id-lightbox.id-gallery-overlay-ready #id-lightbox-next {
            right:7px;
          }

        }

      </style>
      </head>
    `)
    .replace("  if (!viewer || !photo) return;", () => `
      if (!viewer || !photo) return;

      const overlayPicture = photo.closest(".id-lightbox-picture");

      if (overlayPicture && close && previous && next) {
        overlayPicture.append(close, previous, next);
        viewer.classList.add("id-gallery-overlay-ready");
      }
    `);
};

/* END – LARGER PHOTO WITH OVERLAY CONTROLS */

/* INTER DECOR – PREMIUM BLOG DESIGN */

const idBlogBeforeDesign = blogArticleHtml;

blogArticleHtml = function(article, cms) {
  const html = idBlogBeforeDesign(article, cms);

  return html.replace("</head>", () => `
    <style>
      .cms-main {
        background:#FBFAF7;
        padding-bottom:1px;
      }

      .id-blog-meta {
        width:92%;
        max-width:1320px;
        padding:18px 0 !important;
        gap:10px 18px !important;
      }

      .cms-page-hero {
        width:92%;
        max-width:1320px;
        margin:0 auto 30px;
        padding:0 !important;
        border:1px solid #E5DBCB;
        border-radius:22px;
        overflow:hidden;
        background:#F1E9DC;
      }

      .cms-page-hero .cms-hero-copy {
        padding:clamp(22px,3vw,48px) !important;
      }

      .cms-page-hero .cms-title {
        font-size:clamp(30px,3.2vw,48px) !important;
        line-height:1.16;
        margin:0 0 16px;
      }

      .cms-page-hero .cms-subtitle {
        font-size:16px;
        line-height:1.65;
        margin:0;
      }

      .cms-page-hero .cms-hero-image {
        min-height:0;
        aspect-ratio:16/10;
      }

      .cms-main > .cms-section {
        width:92%;
        max-width:1320px;
        margin:0 auto 30px;
        padding:clamp(22px,3vw,42px) 4%;
        border-radius:20px;
        border:1px solid #E5DBCB;
        overflow:hidden;
      }

      .cms-main > .cms-section h2 {
        font-size:clamp(26px,3vw,36px);
        line-height:1.25;
        margin-bottom:16px;
      }

      .cms-text-block {
        max-width:880px;
      }

      .cms-text-block h2::after {
        content:"";
        display:block;
        width:72px;
        height:1px;
        background:#B39A70;
        margin:18px 0;
      }

      .cms-section[style*="text-align:center"] .cms-text-block h2::after {
        margin:18px auto;
      }

      .cms-main .cms-gallery {
        gap:14px;
        margin-top:18px;
      }

      .cms-main .cms-gallery-photo {
        border-radius:14px;
        background:#F1E9DC;
        border:1px solid #E5DBCB;
        overflow:hidden;
      }

      .cms-main .cms-gallery-photo img {
        width:100%;
        height:auto;
        aspect-ratio:16/10;
        object-fit:contain;
        transform:none !important;
      }

      .cms-main .id-comments {
        width:92%;
        max-width:820px;
        margin:30px auto !important;
        padding:clamp(20px,4vw,36px) !important;
        border-radius:20px;
      }

      .cms-main .id-comments h2 {
        font-size:clamp(25px,3vw,34px);
      }

      .cms-main .id-comments textarea {
        min-height:110px;
      }

      .cms-main .id-comments input:not([type="checkbox"]),
      .cms-main .id-comments textarea {
        border-radius:9px;
        padding:11px;
      }

      .cms-main .id-blog-bottom {
        margin:20px auto;
        padding:22px 4%;
      }

      @media(min-width:1001px) {
        .cms-main .cms-section[style*="--section-columns:3"] .cms-gallery:not(.cms-slider) > .cms-gallery-photo:last-child:nth-child(3n+1) {
          grid-column:2;
        }
      }

      @media(max-width:650px) {
        .cms-page-hero {
          border-radius:15px;
        }

        .cms-page-hero .cms-hero-copy {
          padding:22px !important;
        }

        .cms-page-hero .cms-hero-image {
          aspect-ratio:16/10;
        }

        .cms-main > .cms-section {
          padding:22px 5%;
          margin-bottom:20px;
          border-radius:15px;
        }

        .cms-main .cms-gallery {
          gap:9px;
        }

        .cms-main .cms-gallery-photo {
          border-radius:9px;
        }
      }
    </style>
    </head>
  `);
};

/* END – PREMIUM BLOG DESIGN */

/* INTER DECOR – BLOG LIST DESIGN */

const idBlogListBeforeDesign = pageHtml;

pageHtml = function(page, cms, sections) {
  const html = idBlogListBeforeDesign(page, cms, sections);
  if (page.slug !== "blog") return html;

  return html.replace("</head>", () => `
    <style>
      .cms-main {
        background:#FBFAF7;
        padding:20px 0 36px;
      }

      .cms-main > .cms-page-hero {
        width:92%;
        max-width:1180px;
        margin:0 auto 30px !important;
        padding:22px 5% !important;
        background:#F1E9DC;
        border:1px solid #E5DBCB;
        border-radius:20px;
        text-align:center;
        min-height:0;
      }

      .cms-page-hero .cms-hero-copy {
        align-items:center;
        padding:0 !important;
        min-height:0;
      }

      .cms-page-hero .cms-eyebrow {
        margin:0 0 8px;
      }

      .cms-page-hero .cms-title {
        font-size:clamp(34px,4vw,48px) !important;
        margin:0 0 10px;
      }

      .cms-page-hero .cms-title::after {
        content:"";
        display:block;
        width:64px;
        height:1px;
        background:#B39A70;
        margin:10px auto 0;
      }

      .cms-page-hero .cms-subtitle {
        margin:0 !important;
        font-size:15px;
        line-height:1.6;
      }

      .cms-main > .cms-section {
        width:92%;
        max-width:1180px;
        margin:0 auto !important;
        padding:0 !important;
        background:transparent !important;
      }

      .cms-main > .cms-section > .cms-eyebrow {
        display:none;
      }

      .cms-main > .cms-section > h2 {
        font-size:clamp(25px,3vw,34px);
        margin:0 0 18px;
      }

      .cms-main .cms-items {
        grid-template-columns:repeat(2,minmax(0,1fr));
        gap:22px;
        margin-top:0;
        align-items:stretch;
      }

      .cms-main .cms-item {
        display:flex;
        flex-direction:column;
        background:#F1E9DC;
        border:1px solid #E5DBCB;
        border-radius:18px;
        overflow:hidden;
        box-shadow:0 5px 16px rgba(81,72,61,.07);
        transition:box-shadow .25s ease;
      }

      .cms-main .cms-item:nth-child(even) {
        background:#E7EBE2;
        border-color:#D5DDCE;
      }

      .cms-main .cms-item:hover {
        box-shadow:0 9px 24px rgba(81,72,61,.14);
      }

      .cms-main .cms-item > img {
        width:100%;
        height:auto;
        aspect-ratio:16/9;
        object-fit:cover;
        display:block;
      }

      .cms-main .cms-item-copy {
        padding:22px;
        flex:1;
        display:flex;
        flex-direction:column;
        align-items:flex-start;
      }

      .cms-main .cms-item h3 {
        font-size:clamp(21px,2.4vw,29px);
        line-height:1.3;
        margin:0 0 12px;
      }

      .cms-main .cms-item-copy p {
        font-size:15px;
        line-height:1.65;
        margin:0 0 15px;
      }

      .cms-main .cms-item-copy .cms-btn {
        margin-top:auto;
        align-self:flex-start;
      }

      .cms-contact {
        width:92%;
        max-width:1180px;
        margin:0 auto 28px;
        padding:26px 5% !important;
        border-radius:20px;
      }

      @media(max-width:650px) {
        .cms-main {
          padding:12px 0 24px;
        }

        .cms-main > .cms-page-hero {
          padding:20px 5% !important;
          margin-bottom:22px !important;
          border-radius:15px;
        }

        .cms-main .cms-items {
          grid-template-columns:1fr;
          gap:16px;
        }

        .cms-main .cms-item {
          border-radius:15px;
        }

        .cms-main .cms-item-copy {
          padding:18px;
        }
      }
    </style>
    </head>
  `);
};

/* INTER DECOR – PREMIUM CURTAINS PAGE */

const idCurtainsBeforePremiumDesign = pageHtml;

pageHtml = function(page, cms, sections) {
  const html = idCurtainsBeforePremiumDesign(page, cms, sections);
  if (page.slug !== "curtains") return html;

  return html.replace("</head>", () => `
    <style>
      .cms-main {
        background:#FBFAF7;а
        padding-bottom:24px;
      }

      .cms-breadcrumb {
        width:92%;
        max-width:1320px;
        padding:14px 0;
      }

      .cms-main > .cms-page-hero {
        width:92%;
        max-width:1320px;
        margin:0 auto 24px;
        padding:0 !important;
        border:1px solid #E5DBCB;
        border-radius:22px;
        overflow:hidden;
        background:#F1E9DC;
      }

      .cms-page-hero .cms-hero-copy {
        padding:clamp(24px,4vw,48px) !important;
      }

      .cms-page-hero .cms-title {
        font-size:clamp(32px,4vw,54px) !important;
        line-height:1.15;
        margin:0 0 16px;
      }

      .cms-page-hero .cms-title::after {
        content:"";
        display:block;
        width:70px;
        height:1px;
        background:#B39A70;
        margin:18px 0 0;
      }

      .cms-page-hero .cms-subtitle {
        margin:0 0 14px;
      }

      .cms-main > .cms-intro {
        width:92%;
        max-width:1320px;
        margin:0 auto 24px;
        padding:24px 5% !important;
        background:#F4F1E9;
        border:1px solid #E5DBCB;
        border-radius:18px;
        font-size:15px;
        line-height:1.8;
      }

      .cms-main > .cms-intro p {
        max-width:920px;
        margin:0 auto 12px;
      }

      .cms-main > .cms-intro p:last-child {
        margin-bottom:0;
      }

      .cms-main > .cms-section:has(> .cms-text-block):not(:has(h2,h3,p,a,img,video,iframe,button,.cms-eyebrow)) {
        display:none;
      }

      .cms-main > .cms-section:has(> .cms-line) {
        width:92%;
        padding:8px 0 !important;
        margin:0 auto 12px;
      }

      .cms-main > .cms-section:has(.id-curtain-cards) {
        width:92%;
        max-width:1320px;
        padding:24px 0 12px !important;
        margin:0 auto 24px;
      }

      .cms-main > .cms-section:has(.id-curtain-cards) > h2 {
        font-size:clamp(28px,3vw,38px);
        margin:0 0 12px;
      }

      .cms-main > .cms-section:has(.id-curtain-cards) > .cms-eyebrow {
        margin-bottom:10px;
      }

      .cms-main .id-curtain-cards {
        gap:18px;
        margin-top:20px;
      }

      .cms-main .id-curtain-cards .cms-item {
        background:#F1E9DC;
        box-shadow:0 5px 16px rgba(81,72,61,.06);
      }

      .cms-main .id-curtain-cards .cms-item:nth-child(even) {
        background:#E7EBE2;
        border-color:#CFD7C8;
      }

      .cms-main .id-curtain-cards .cms-item:nth-child(even) .id-curtain-label {
        background:#DCE3D6;
      }

      .cms-main .id-curtain-cards .cms-item-copy {
        padding:18px;
      }

      .cms-main .id-curtain-cards h3 {
        font-size:clamp(20px,2vw,25px);
        line-height:1.3;
        margin-bottom:10px;
      }

      .cms-main .id-curtain-cards p {
        line-height:1.65;
        margin:0 0 10px;
      }

      .cms-main > .cms-split-section {
        width:92%;
        max-width:1320px;
        padding:0 !important;
        margin:0 auto 24px;
        border:1px solid #E5DBCB;
        border-radius:22px;
        overflow:hidden;
      }

      .cms-main .cms-split-copy {
        padding:clamp(24px,3vw,40px);
      }

      .cms-main .cms-split-copy h2 {
        font-size:clamp(27px,3vw,38px);
      }

      .cms-contact {
        width:92%;
        max-width:1320px;
        margin:0 auto 24px;
        padding:30px 5% !important;
        border-radius:22px;
      }

      @media(max-width:650px) {
        .cms-main > .cms-page-hero,
        .cms-main > .cms-split-section,
        .cms-contact {
          border-radius:15px;
        }

        .cms-page-hero .cms-hero-copy {
          padding:22px !important;
        }

        .cms-main > .cms-intro {
          padding:20px !important;
        }

        .cms-main .id-curtain-cards {
          gap:12px;
        }

        .cms-main .id-curtain-cards .cms-item-copy {
          padding:12px;
        }

        .cms-main .id-curtain-cards h3 {
          font-size:20px;
        }
      }
    </style>
    </head>
  `);
};

/* END – PREMIUM CURTAINS PAGE */
/* END – BLOG LIST DESIGN */

/* INTER DECOR – PREMIUM BLINDS PAGE */

const idBlindsBeforePremiumDesign = pageHtml;

pageHtml = function(page, cms, sections) {
  const html = idBlindsBeforePremiumDesign(page, cms, sections);

  /* Remove an empty image section on the curtains page. */
  if (page.slug === "curtains") {
    return html.replace("</head>", () => `
      <style>
        .cms-main > .cms-section:has(> .cms-single-image):not(:has(h2,h3,p,a,img,video,iframe,button,.cms-eyebrow)) {
          display:none;
        }
      </style>
      </head>
    `);
  }

  if (page.slug !== "blinds") return html;

  return html.replace("</head>", () => `
    <style>
      .cms-main {
        background:#FBFAF7;
        padding-bottom:12px;
      }

      .cms-breadcrumb {
        width:92%;
        max-width:1320px;
        padding:14px 0;
      }

      .cms-main > .cms-page-hero {
        width:92%;
        max-width:1320px;
        margin:0 auto 24px;
        padding:0 !important;
        background:#F1E9DC;
        border:1px solid #E5DBCB;
        border-radius:22px;
        overflow:hidden;
      }

      .cms-page-hero .cms-hero-copy {
        padding:clamp(24px,4vw,48px) !important;
      }

      .cms-page-hero .cms-title {
        font-size:clamp(34px,4vw,54px) !important;
        margin:0 0 16px;
      }

      .cms-page-hero .cms-title::after {
        content:"";
        display:block;
        width:70px;
        height:1px;
        background:#B39A70;
        margin:16px 0 0;
      }

      .cms-page-hero .cms-subtitle {
        margin:0;
        line-height:1.7;
      }

      .cms-main > .cms-intro {
        width:92%;
        max-width:1320px;
        margin:0 auto 24px;
        padding:24px 5% !important;
        border:1px solid #E5DBCB;
        border-radius:18px;
        background:#F4F1E9;
        font-size:15px;
        line-height:1.8;
      }

      .cms-main > .cms-intro p {
        max-width:940px;
        margin:0 auto 12px;
      }

      .cms-main > .cms-intro p:last-child {
        margin-bottom:0;
      }

      .cms-main > .cms-banner-section {
        width:92%;
        max-width:1320px;
        margin:0 auto 24px;
        border:1px solid #E5DBCB;
        border-radius:20px;
        overflow:hidden;
      }

      .cms-main > .cms-banner-section .cms-banner-inner:not(.with-photo) {
        min-height:0;
        padding:28px 5%;
        background:transparent;
        color:inherit;
      }

      .cms-main .cms-banner-inner h2 {
        font-size:clamp(25px,3vw,36px);
        margin:0 0 14px;
      }

      .cms-main .cms-banner-inner:not(.with-photo) .cms-btn {
        background:#B39A70;
        border-color:#B39A70;
      }

      .cms-main > .cms-section:has(> .id-multi-split),
      .cms-main > .cms-split-section {
        width:92%;
        max-width:1320px;
        margin:0 auto 24px;
        padding:clamp(18px,2.4vw,32px) !important;
        border:1px solid #E5DBCB;
        border-radius:22px;
        box-shadow:0 5px 16px rgba(81,72,61,.05);
      }

      .cms-main > .cms-section:has(> .id-multi-split):not([style*="background-color:"]) {
        background:#F4F1E9;
      }

      .cms-main .id-multi-split,
      .cms-main .cms-split {
        gap:clamp(14px,2vw,28px);
      }

      .cms-main .cms-split-copy {
        padding:12px 10px;
      }

      .cms-main .cms-split-copy::before,
      .cms-main .cms-split-copy::after {
        display:none !important;
        content:none !important;
      }

      .cms-main .cms-split-copy h2 {
        font-size:clamp(25px,2.6vw,35px);
        line-height:1.25;
        margin:0 0 14px;
      }

      .cms-main .cms-split-copy h2::after {
        content:"";
        display:block;
        width:64px;
        height:1px;
        background:#B39A70;
        margin-top:14px;
      }

      .cms-main .cms-split-copy .cms-richtext {
        font-size:15px;
        line-height:1.75;
      }

      .cms-main .cms-split-copy .cms-richtext p {
        margin:0 0 12px;
      }

      .cms-main .cms-split-copy .cms-richtext p:last-child {
        margin-bottom:0;
      }

      .cms-main .id-multi-thumbs button {
        border-radius:8px;
        overflow:hidden;
      }

      .cms-contact {
        width:92%;
        max-width:1320px;
        margin:0 auto 24px;
        padding:30px 5% !important;
        border-radius:22px;
      }

      @media(max-width:650px) {
        .cms-main > .cms-page-hero,
        .cms-main > .cms-section,
        .cms-contact {
          border-radius:15px;
        }

        .cms-page-hero .cms-hero-copy {
          padding:22px !important;
        }

        .cms-main > .cms-intro {
          padding:20px !important;
        }

        .cms-main > .cms-section:has(> .id-multi-split),
        .cms-main > .cms-split-section {
          padding:12px !important;
          margin-bottom:18px;
        }

        .cms-main .cms-split-copy {
          padding:12px 4px;
        }
      }
    </style>
    </head>
  `);
};

/* END – PREMIUM BLINDS PAGE */

/* INTER DECOR – PREMIUM CORNICES PAGE */

const idCornicesBeforePremiumDesign = pageHtml;

pageHtml = function(page, cms, sections) {
  const html = idCornicesBeforePremiumDesign(page, cms, sections);
  if (page.slug !== "cornices") return html;

  return html.replace("</head>", () => `
    <style>
      .cms-main {
        background:#FBFAF7;
        padding-bottom:12px;
      }

      .cms-breadcrumb {а
        width:92%;
        max-width:1320px;
        padding:14px 0;
      }

      .cms-main > .cms-page-hero {
        width:92%;
        max-width:1320px;
        margin:0 auto 24px;
        padding:0 !important;
        border:1px solid #D8C6A8;
        border-radius:22px;
        overflow:hidden;
        background:#F1E9DC;
      }

      .cms-page-hero .cms-hero-copy {
        padding:clamp(24px,4vw,48px) !important;
      }

      .cms-page-hero .cms-title {
        font-size:clamp(34px,4vw,54px) !important;
        line-height:1.15;
        margin:0 0 16px;
      }

      .cms-page-hero .cms-title::after {
        content:"";
        display:block;
        width:72px;
        height:1px;
        background:#B39A70;
        margin:16px 0 0;
      }

      .cms-page-hero .cms-subtitle {
        margin:0;
        line-height:1.7;
      }

      .cms-main > .cms-intro {
        width:92%;
        max-width:1320px;
        margin:0 auto 24px;
        padding:24px 5% !important;
        background:#F4F1E9;
        border:1px solid #E5DBCB;
        border-radius:18px;
        font-size:15px;
        line-height:1.8;
      }

      .cms-main > .cms-intro p {
        max-width:940px;
        margin:0 auto 12px;
      }

      .cms-main > .cms-intro p:last-child {
        margin-bottom:0;
      }

      .cms-main > .cms-split-section,
      .cms-main > .cms-section:has(> .id-multi-split) {
        width:92%;
        max-width:1320px;
        margin:0 auto 24px;
        padding:clamp(18px,2.4vw,32px) !important;
        border:1px solid #D8C6A8;
        border-radius:22px;
        box-shadow:0 5px 16px rgba(81,72,61,.05);
      }

      .cms-main .cms-split,
      .cms-main .id-multi-split {
        align-items:center;
        gap:clamp(16px,2.8vw,36px);
      }

      .cms-main .cms-split-image,
      .cms-main .id-multi-frame {
        border-radius:16px;
        overflow:hidden;
        box-shadow:0 0 0 1px rgba(179,154,112,.35);
      }

      .cms-main .cms-split-copy {
        padding:16px 8px;
      }

      .cms-main .cms-split-copy .cms-eyebrow {
        margin-bottom:12px;
        color:inherit;
      }

      .cms-main .cms-split-copy h2 {
        font-size:clamp(25px,2.7vw,36px);
        line-height:1.25;
        margin:0 0 14px;
      }

      .cms-main .cms-split-copy h2::after {
        content:"";
        display:block;
        width:64px;
        height:1px;
        margin-top:14px;
        background:#B39A70;
      }

      .cms-main .cms-split-copy .cms-richtext {
        font-size:15px;
        line-height:1.75;
      }

      .cms-main .cms-split-copy .cms-richtext p {
        margin:0 0 12px;
      }

      .cms-main .cms-split-copy .cms-richtext p:last-child {
        margin-bottom:0;
      }

      .cms-main .id-multi-thumbs button {
        border-radius:8px;
        overflow:hidden;
      }

      .cms-contact {
        width:92%;
        max-width:1320px;
        margin:0 auto 24px;
        padding:30px 5% !important;
        border-radius:22px;
      }

      @media(max-width:650px) {
        .cms-main > .cms-page-hero,
        .cms-main > .cms-section,
        .cms-contact {
          border-radius:15px;
        }

        .cms-page-hero .cms-hero-copy {
          padding:22px !important;
        }

        .cms-main > .cms-intro {
          padding:20px !important;
        }

        .cms-main > .cms-split-section,
        .cms-main > .cms-section:has(> .id-multi-split) {
          padding:12px !important;
          margin-bottom:18px;
        }

        .cms-main .cms-split-copy {
          padding:12px 4px;
        }

        .cms-main .cms-split-image,
        .cms-main .id-multi-frame {
          border-radius:12px;
        }
      }
    </style>
    </head>
  `);
};

/* END – PREMIUM CORNICES PAGE */

/* INTER DECOR – PROJECTS PORTFOLIO DESIGN */

const idProjectsBeforePremiumDesign = pageHtml;

pageHtml = function(page, cms, sections) {
  const html = idProjectsBeforePremiumDesign(page, cms, sections);
  if (page.slug !== "projects") return html;

  return html.replace("</head>", () => `
    <style>
      .cms-main {
        background:#FBFAF7;
        padding-bottom:28px;
      }

      .cms-breadcrumb {
        width:92%;
        max-width:1320px;
        padding:14px 0;
      }

      .cms-main .id-projects-hero {
        width:92%;
        max-width:1320px;
        margin:0 auto 24px !important;
        padding:24px 5% !important;
        border:1px solid #70434C;
        border-radius:22px;
      }

      .cms-main .id-projects-hero h1 {
        font-size:clamp(28px,4vw,42px) !important;
      }

      .cms-main .id-projects-hero .cms-eyebrow {
        margin:0 0 8px;
      }

      .cms-main .id-projects-intro {
        width:92%;
        max-width:1320px !important;
        margin:0 auto 24px;
        padding:22px 5% !important;
        background:#F4F1E9;
        border:1px solid #E5DBCB;
        border-radius:18px;
        font-size:15px;
        line-height:1.75;
      }

      .cms-main .id-projects-intro p {
        max-width:920px;
        margin:0 auto 10px;
      }

      .cms-main .id-projects-intro p:last-child {
        margin-bottom:0;
      }

      .cms-main .id-projects-list {
        width:92%;
        max-width:1320px !important;
        padding:0 !important;
        margin:0 auto 12px;
      }

      .cms-main .id-projects-grid {
        gap:18px !important;
        align-items:stretch;
      }

      .cms-main .id-project-card {
        display:flex;
        flex-direction:column;
        padding:0 !important;
        background:#F1E9DC !important;
        border:1px solid #D8C6A8 !important;
        border-radius:20px !important;
      }

      .cms-main .id-project-photo {
        aspect-ratio:4/3 !important;
        border-radius:0 !important;
      }

      .cms-main .id-project-copy {
        display:flex;
        flex-direction:column;
        align-items:flex-start;
        flex:1;
        padding:18px 20px !important;
      }

      .cms-main .id-project-copy h2 {
        font-size:clamp(20px,2.1vw,25px) !important;
        line-height:1.3;
        margin:0 0 10px;
      }

      .cms-main .id-project-copy p {
        font-size:14px !important;
        line-height:1.65 !important;
        margin:0 0 16px;
      }

      .cms-main .id-project-copy::after {
        content:"Разгледайте проекта →";
        display:block;
        margin-top:auto;
        padding-top:12px;
        border-top:1px solid #D8C6A8;
        color:#70434C;
        font-size:13px;
        font-weight:600;
      }

      .cms-main > .cms-section:has(> .cms-gallery):not(:has(.cms-gallery-photo,img,video,iframe,a,button)) {
        display:none;
      }

      .cms-main > .cms-section:has(> .cms-gallery) {
        width:92%;
        max-width:1320px;
        margin:24px auto 0;
        padding:22px 0;
      }

      @media(max-width:650px) {
        .cms-main .id-projects-hero,
        .cms-main .id-projects-intro,
        .cms-main .id-project-card {
          border-radius:15px !important;
        }

        .cms-main .id-projects-grid {
          grid-template-columns:1fr !important;
          gap:16px !important;
        }

        .cms-main .id-project-copy {
          padding:18px !important;
        }
      }
    </style>
    </head>
  `);
};

/* END – PROJECTS PORTFOLIO DESIGN */

/* INTER DECOR – PREMIUM ABOUT PAGE */

const idAboutBeforePremiumDesign = pageHtml;

pageHtml = function(page, cms, sections) {
  const html = idAboutBeforePremiumDesign(page, cms, sections);
  if (page.slug !== "about") return html;

  return html.replace("</head>", () => `
    <style>
      .cms-main {
        background:#FBFAF7;
        padding-bottom:12px;
      }

      .cms-breadcrumb {
        width:92%;
        max-width:1320px;
        margin:auto;
        padding:14px 0;
      }

      .cms-main > .cms-page-hero {
        width:92%;
        max-width:1320px;
        margin:0 auto 24px;
        padding:0 !important;
        background:#F1E9DC;
        border:1px solid #D8C6A8;
        border-radius:22px;
        overflow:hidden;
      }

      .cms-page-hero .cms-hero-copy {
        padding:clamp(24px,4vw,48px) !important;
      }

      .cms-page-hero .cms-title {
        font-size:clamp(34px,4vw,54px) !important;
        line-height:1.15;
        margin:0 0 16px;
      }

      .cms-page-hero .cms-subtitle {
        margin:0;
        line-height:1.7;
      }

      .cms-page-hero .cms-hero-image {
        min-height:0;
        display:flex;
        align-items:center;
        background:#E7DECB;
      }

      .cms-page-hero .cms-hero-image img {
        position:relative;
        display:block;
        inset:auto;
        width:100%;
        height:auto;
        max-height:none;
        object-fit:contain;
      }

      .cms-main > .cms-intro {
        width:92%;
        max-width:1320px;
        margin:0 auto 24px;
        padding:26px 5% !important;
        background:#F4F1E9;
        border:1px solid #E5DBCB;
        border-radius:18px;
        font-size:16px;
        line-height:1.8;
      }

      .cms-main > .cms-intro p {
        max-width:960px;
        margin:0 auto 12px;
      }

      .cms-main > .cms-intro p:last-child {
        margin-bottom:0;
      }

      .cms-main > .cms-split-section {
        width:92%;
        max-width:1320px;
        margin:0 auto 24px;
        padding:clamp(16px,2.4vw,32px) !important;
        border:1px solid #D8C6A8;
        border-radius:22px;
        box-shadow:0 5px 16px rgba(81,72,61,.05);
      }

      .cms-main .cms-split {
        align-items:center;
        gap:clamp(16px,3vw,40px);
      }

      .cms-main .cms-split-image {
        min-height:0 !important;
        height:auto !important;
        border-radius:14px;
        overflow:hidden;
        box-shadow:0 0 0 1px rgba(179,154,112,.35);
      }

      .cms-main .cms-split-image img {
        position:relative !important;
        display:block;
        inset:auto !important;
        transform:none !important;
        width:100% !important;
        height:auto !important;
        max-height:none !important;
      }

      .cms-main .cms-split-copy {
        padding:14px 8px;
      }

      .cms-main .cms-split-copy .cms-eyebrow {
        color:#4F624C;
        border-bottom:1px solid #B39A70;
        padding-bottom:9px;
        margin-bottom:14px;
        font-size:12px;
        letter-spacing:.1em;
      }

      .cms-main .cms-split-copy h2 {
        font-size:clamp(25px,2.8vw,36px);
        line-height:1.25;
        margin:0 0 16px;
      }

      .cms-main .cms-split-copy .cms-richtext {
        font-size:15px;
        line-height:1.75;
      }

      .cms-main .cms-split-copy .cms-richtext p {
        margin:0 0 12px;
      }

      .cms-main .cms-split-copy .cms-richtext p:last-child {
        margin-bottom:0;
      }

      .cms-contact {
        width:92%;
        max-width:1320px;
        margin:0 auto 24px;
        padding:30px 5% !important;
        background:#657461;
        color:#FFFFFF;
        border-radius:22px;
      }

      .cms-contact h2 {
        font-size:clamp(26px,3vw,36px);
        margin:0 0 12px;
      }

      @media(max-width:850px) {
        .cms-main .cms-page-hero.has-image,
        .cms-main .cms-split {
          grid-template-columns:1fr;
        }

        .cms-main .cms-split-image,
        .cms-main .cms-reverse .cms-split-image {
          order:-1;
        }

        .cms-main .cms-reverse .cms-split-copy {
          order:0;
        }
      }

      @media(max-width:650px) {
        .cms-main > .cms-page-hero,
        .cms-main > .cms-intro,
        .cms-main > .cms-section,
        .cms-contact {
          border-radius:15px;
          margin-bottom:18px;
        }

        .cms-page-hero .cms-hero-copy {
          padding:22px !important;
        }

        .cms-main > .cms-intro {
          padding:20px !important;
        }

        .cms-main > .cms-split-section {
          padding:12px !important;
        }

        .cms-main .cms-split-copy {
          padding:10px 4px;
        }

        .cms-main .cms-split-image {
          border-radius:12px;
        }
      }
    </style>
    </head>
  `);
};

/* INTER DECOR – PREMIUM CONTACTS PAGE */

const idContactsBeforePremiumDesign = pageHtml;

pageHtml = function(page, cms, sections) {
  const html = idContactsBeforePremiumDesign(page, cms, sections);
  if (page.slug !== "contacts") return html;

  return html.replace("</head>", () => `
    <style>
      .cms-main {
        background:#FBFAF7;
        padding-bottom:24px;
      }

      .cms-breadcrumb {
        width:92%;
        max-width:1320px;
        margin:auto;
        padding:14px 0;
      }

      .cms-main > .id-contact-hero {
        width:92%;
        max-width:1320px;
        margin:0 auto 24px;
        padding:30px 5% !important;
        border:1px solid #365B64;
        border-radius:22px;
      }

      .id-contact-hero .cms-eyebrow {
        margin:0 0 10px;
      }

      .id-contact-hero h1 {
        font-size:clamp(34px,4.5vw,52px) !important;
        line-height:1.15;
        margin:0 0 12px;
      }

      .id-contact-hero p {
        font-size:16px;
        margin:0 auto 6px;
        line-height:1.65;
      }

      .id-contact-hero .cms-btn {
        margin-top:12px;
      }

      .cms-main > .id-contact-details {
        width:92%;
        max-width:1320px;
        margin:0 auto 24px;
        padding:0 !important;
        gap:18px;
      }

      .id-contact-details .id-contact-card {
        min-width:0;
        padding:20px 14px !important;
        background:#F1E9DC;
        border:1px solid #D8C6A8;
        border-radius:18px;
        box-shadow:0 4px 12px rgba(81,72,61,.05);
      }

      .id-contact-card .id-contact-icon {
        width:34px;
        height:34px;
        margin:0 auto 9px;
        color:#8D7550;
      }

      .id-contact-card h3 {
        font-size:clamp(19px,2vw,24px);
        line-height:1.25;
        margin:0 0 6px;
      }

      .id-contact-card p {
        margin:0;
      }

      .id-contact-card a {
        text-underline-offset:3px;
      }

      .cms-main > .id-contact-description {
        width:92%;
        max-width:1320px;
        margin:0 auto 24px;
        padding:22px 5% !important;
        background:#F4F1E9;
        border:1px solid #E5DBCB;
        border-radius:18px;
        text-align:center;
        font-size:15px;
        line-height:1.75;
      }

      .id-contact-description p {
        max-width:900px;
        margin:0 auto;
      }

      .cms-main > .id-contact-layout {
        width:92%;
        max-width:1320px;
        padding:0 !important;
        margin:0 auto;
        gap:22px;
        grid-template-columns:minmax(0,1.45fr) minmax(0,1fr);
        align-items:start;
      }

      .id-contact-layout .id-contact-form {
        min-width:0;
        padding:clamp(20px,3vw,34px);
        background:#F4F1E9;
        border:1px solid #D8C6A8;
        border-radius:22px;
      }

      .id-contact-form .cms-eyebrow {
        margin-bottom:10px;
      }

      .id-contact-form h2,
      .id-contact-side h2 {
        font-size:clamp(25px,2.7vw,34px);
        margin:0 0 12px;
      }

      .id-contact-form > p {
        margin:0 0 18px;
        line-height:1.65;
      }

      .id-contact-form #id-inquiry-form {
        display:grid;
        grid-template-columns:repeat(2,minmax(0,1fr));
        gap:12px 14px;
      }

      #id-inquiry-form > * {
        grid-column:1/-1;
        min-width:0;
        margin:0;
      }

      #id-inquiry-form > label:has(input[name="phone"]),
      #id-inquiry-form > label:has(input[name="email"]) {
        grid-column:span 1;
      }

      .id-contact-form #id-inquiry-form input:not([type="checkbox"]),
      .id-contact-form #id-inquiry-form textarea {
        padding:11px 12px;
        margin-top:6px;
        border-radius:9px;
        font-size:16px;
      }

      .id-contact-form #id-inquiry-form textarea {
        min-height:130px;
      }

      .id-contact-form #id-inquiry-form input[type="file"] {
        font-size:12px;
      }

      .id-contact-form .id-consent {
        margin:4px 0;
      }

      .id-contact-form .id-contact-submit {
        justify-self:start;
      }

      .id-contact-form .id-contact-status:empty {
        margin:0;
      }

      .id-contact-layout .id-contact-side {
        min-width:0;
        background:#E7DECB;
        color:#494238;
        padding:clamp(24px,3vw,40px);
        border:1px solid #D8C6A8;
        border-radius:22px;
      }

      .id-contact-side .id-contact-icon {
        color:#365B64;
        width:44px;
        height:44px;
        margin:0 0 16px;
      }

      .id-contact-side p {
        font-size:15px;
        line-height:1.75;
        margin:0 0 12px;
      }

      .id-contact-side hr {
        margin:18px 0;
        border-color:#B39A70;
      }

      .id-contact-side .cms-eyebrow {
        color:#365B64;
        margin-bottom:8px;
      }

      .id-contact-side .id-social-link {
        border-color:#365B64;
        color:#365B64;
        margin-top:6px;
      }

      @media(max-width:850px) {
        .cms-main > .id-contact-layout {
          grid-template-columns:1fr;
          gap:18px;
        }
      }

      @media(max-width:650px) {
        .cms-main > .id-contact-details {
          grid-template-columns:1fr;
          gap:10px;
        }

        .cms-main > .id-contact-hero,
        .cms-main > .id-contact-description,
        .id-contact-details .id-contact-card,
        .id-contact-layout .id-contact-form,
        .id-contact-layout .id-contact-side {
          border-radius:15px;
        }

        .cms-main > .id-contact-hero {
          padding:24px 18px !important;
        }

        .id-contact-details .id-contact-card {
          padding:16px !important;
        }

        .id-contact-form #id-inquiry-form {
          grid-template-columns:1fr;
        }

        .id-contact-form .id-contact-submit {
          width:100%;
          justify-self:stretch;
        }
      }
    </style>
    </head>
  `);
};

/* END – PREMIUM CONTACTS PAGE */
/* END – PREMIUM ABOUT PAGE */
/* INTER DECOR – SAME GALLERY VIEWER FOR PROJECTS */

function idProjectGalleryThumbs(html) {
  const marker = "    previous.disabled = pictures.length < 2;";

  if (!html.includes(marker) ||
      !html.includes('id="id-lightbox-counter"')) {
    return html;
  }

  return html
    .replace("</head>", () => `

      <style>

        #id-curtain-thumbs {
          display:flex;
          gap:8px;
          overflow-x:auto;
          padding:9px 5px;
          margin:4px auto;
          width:max-content;
          max-width:100%;
          box-sizing:border-box;
        }

        #id-curtain-thumbs[hidden] {
          display:none!important;
        }

        #id-lightbox #id-curtain-thumbs button {
          width:76px;
          height:54px;
          padding:2px;
          border:2px solid transparent;
          border-radius:8px;
          overflow:hidden;
          opacity:.65;
        }

        #id-lightbox #id-curtain-thumbs button[aria-current="true"] {
          opacity:1;
          border-color:#D8C6A8;
        }

        #id-curtain-thumbs img {
          width:100%;
          height:100%;
          object-fit:cover;
          border-radius:4px;
        }

        @media(max-width:650px) {

          #id-lightbox #id-curtain-thumbs button {
            width:52px;
            height:43px;
          }

        }

      </style>

      </head>
    `)

    .replace('<div id="id-lightbox-caption"></div>', () => `

      <div id="id-curtain-thumbs"
        aria-label="Миниатюри" hidden></div>

      <div id="id-lightbox-caption"></div>

    `)

    .replace(marker, () => `

      const strip = document.getElementById("id-curtain-thumbs");

      if (strip) {

        strip.hidden = pictures.length < 2;

        if (strip.galleryItems !== pictures) {

          strip.galleryItems = pictures;
          strip.replaceChildren();

          pictures.forEach(function(entry, i) {

            const btn = document.createElement("button");

            btn.type = "button";
            btn.setAttribute("aria-label", "Снимка " + (i + 1));

            const img = document.createElement("img");

            img.src = entry.src;
            img.alt = "";
            img.draggable = false;

            btn.appendChild(img);

            btn.addEventListener("click", function() {
              showPhoto(i);
            });

            strip.appendChild(btn);

          });

        }

        Array.from(strip.children).forEach(function(btn, i) {

          btn.setAttribute("aria-current", String(i === current));

        });

        const active = strip.children[current];

        if (active && viewer.open) {

          strip.scrollTo({
            left: active.offsetLeft - strip.offsetLeft
              - (strip.clientWidth - active.offsetWidth) / 2,
            behavior: "smooth"
          });

        }

      }

      ${marker}
    `);
}

function idProjectGalleryPopup(html) {
  return html.replace("</head>", () => `

    <style>

      html body #id-lightbox {
        position:fixed;
        inset:0;
        margin:auto;
     width:min(74vw,850px);
height:min(76vh,650px);
height:min(76dvh,650px);
        max-width:94vw;
        max-height:94vh;
        border:1px solid #D8C6A8;
        border-radius:24px;
        background:#FBFAF7;
        color:#51483D;
        box-shadow:0 20px 70px rgba(0,0,0,.25);
        box-sizing:border-box;
      }

  html body #id-lightbox::backdrop {
  background:rgba(40,35,28,.15);
  backdrop-filter:none;
  -webkit-backdrop-filter:none;
}
      #id-lightbox .id-lightbox-brand {
        color:#A68B50;
      }

      html body #id-lightbox button {
        background:#F1E9DC;
        color:#51483D;
        border-color:#D8C6A8;
      }

      html body #id-lightbox button:hover {
        background:#D8C6A8;
      }

      #id-lightbox #id-lightbox-caption {
        color:#51483D;
      }

      #id-lightbox #id-lightbox-counter {
        color:#8D7550;
      }

      #id-lightbox .id-lightbox-picture {
        border-radius:16px;
      }
#id-lightbox .id-lightbox-header {
  padding:8px 14px;
}

#id-lightbox .id-lightbox-footer {
  padding:5px 12px 12px;
}

#id-lightbox .id-lightbox-stage {
  padding:4px 12px;
  gap:10px;
}
    @media(max-width:650px) {

  html body #id-lightbox {
    width:92vw;
    height:auto;
    max-height:78vh;
    max-height:78dvh;
    border-radius:16px;
    overflow-y:auto;
  }

  #id-lightbox .id-lightbox-header {
    padding:8px 12px;
  }

  #id-lightbox .id-lightbox-stage {
    flex:0 1 auto;
    grid-template-columns:30px minmax(0,1fr) 30px;
    padding:5px 8px;
    gap:6px;
  }

  #id-lightbox .id-lightbox-picture {
    height:auto;
  }

  #id-lightbox #id-lightbox-image {
    width:100%;
    height:auto;
    max-height:48vh;
    max-height:48dvh;
    object-fit:contain;
  }

  #id-lightbox .id-lightbox-footer {
    padding:6px 10px 12px;
  }

}

    </style>

    </head>
  `);
}

function idProjectGalleryAutoSize(html) {
  return html.replace("</head>", () => `

    <style>

      html body #id-lightbox {
        width:fit-content !important;
        height:auto !important;
        min-width:min(270px,90vw);
        max-width:90vw !important;
        max-height:78dvh !important;
        overflow:auto;
      }

      #id-lightbox .id-lightbox-header {
        padding:6px 12px;
      }

      #id-lightbox .id-lightbox-stage {
        flex:0 0 auto;
        width:fit-content;
        max-width:100%;
        box-sizing:border-box;
        grid-template-columns:34px minmax(0,max-content) 34px;
        gap:8px;
        padding:5px 10px;
        margin:auto;
      }

      #id-lightbox .id-lightbox-picture {
        width:auto;
        height:auto;
      }

      #id-lightbox #id-lightbox-image {
        width:auto !important;
        height:auto !important;
        max-width:min(62vw,590px);
        max-height:min(49dvh,440px);
        object-fit:contain;
        border-radius:10px;
      }

      #id-lightbox .id-lightbox-footer {
        contain:inline-size;
        width:100%;
        box-sizing:border-box;
        padding:5px 10px 10px;
      }

      #id-lightbox-counter {
        display:none;
      }

      @media(max-width:650px) {

        #id-lightbox #id-lightbox-image {
          max-width:64vw;
          max-height:min(40dvh,300px);
        }

        #id-lightbox .id-lightbox-stage {
          grid-template-columns:26px minmax(0,max-content) 26px;
          gap:5px;
          padding:4px;
        }

        #id-lightbox #id-lightbox-prev,
        #id-lightbox #id-lightbox-next {
          width:26px;
          height:26px;
        }

      }
#id-lightbox .id-lightbox-brand {
  display:none;
}

#id-lightbox .id-lightbox-header {
  justify-content:flex-end;
  padding:6px 10px;
  }
  
html body #id-lightbox,
#id-lightbox #id-curtain-thumbs {
  overflow-x:hidden !important;
  overflow-y:hidden !important;
  scrollbar-width:none !important;
}

#id-lightbox *,
#id-lightbox {
  scrollbar-width:none !important;
}

#id-lightbox::-webkit-scrollbar,
#id-lightbox *::-webkit-scrollbar {
  display:none !important;
  width:0 !important;
  height:0 !important;
}
    </style>

    </head>
  `);
}

function idProjectGalleryPhotoFrame(html) {
  return html
    .replace("</head>", () => `
      <style>

        html body #id-lightbox {
          isolation:isolate;
          overflow:hidden !important;
          border-radius:24px;
        }

        #id-lightbox::before {
          content:"";
          position:absolute;
          inset:0;
          background-image:
            linear-gradient(
              rgba(30,25,20,.30),
              rgba(30,25,20,.38)
            ),
            var(--id-gallery-frame, none);
          background-size:cover;
          background-position:center;
          filter:blur(6px);
          transform:scale(1.15);
          pointer-events:none;
          z-index:0;
        }

        #id-lightbox .id-lightbox-header,
        #id-lightbox .id-lightbox-stage,
        #id-lightbox .id-lightbox-footer {
          position:relative;
          z-index:1;
        }

        #id-lightbox .id-lightbox-picture {
          border-radius:16px;
          box-shadow:0 6px 24px rgba(0,0,0,.25);
        }

        #id-lightbox #id-lightbox-caption {
          color:#FFFFFF;
          text-shadow:0 2px 6px rgba(0,0,0,.7);
          font-weight:500;
        }

      </style>
      </head>
    `)
    .replace(
      "photo.src = item.src;",
      () => `
        photo.src = item.src;

        viewer.style.setProperty(
          "--id-gallery-frame",
          "url(" + JSON.stringify(item.src) + ")"
        );
      `
    );
}

function idProjectGalleryPhotoOverlay(html) {
  return html
    .replace("</head>", () => `
      <style>

        html body #id-lightbox {
          min-width:0;
          max-width:94vw !important;
          max-height:92vh !important;
          max-height:92dvh !important;
        }

        #id-lightbox.id-gallery-overlay-ready .id-lightbox-header {
          display:none;
        }

        #id-lightbox.id-gallery-overlay-ready .id-lightbox-stage {
          grid-template-columns:minmax(0,max-content);
          gap:0;
          padding:8px;
          width:fit-content;
          max-width:100%;
          margin:0 auto;
        }

        #id-lightbox.id-gallery-overlay-ready .id-lightbox-picture {
          position:relative;
          width:auto;
          height:auto;
          overflow:hidden;
          border-radius:16px;
        }

        #id-lightbox.id-gallery-overlay-ready #id-lightbox-image {
          width:auto !important;
          height:auto !important;
          max-width:min(86vw,1080px);
          max-height:min(65vh,calc(92vh - 120px),780px);
          max-height:min(65dvh,calc(92dvh - 120px),780px);
          border-radius:16px;
          object-fit:contain;
        }

        #id-lightbox.id-gallery-overlay-ready .id-lightbox-picture > button {
          position:absolute;
          z-index:3;
          width:42px;
          height:42px;
          background:rgba(251,250,247,.88);
          border:1px solid rgba(216,198,168,.85);
          color:#51483D;
          box-shadow:0 2px 9px rgba(0,0,0,.18);
        }

        #id-lightbox.id-gallery-overlay-ready .id-lightbox-picture > button:hover {
          background:#F4F1E9;
        }

        #id-lightbox.id-gallery-overlay-ready #id-lightbox-close {
          top:10px;
          right:10px;
        }

        #id-lightbox.id-gallery-overlay-ready #id-lightbox-prev,
        #id-lightbox.id-gallery-overlay-ready #id-lightbox-next {
          top:50%;
          transform:translateY(-50%);
        }

        #id-lightbox.id-gallery-overlay-ready #id-lightbox-prev {
          left:10px;
        }

        #id-lightbox.id-gallery-overlay-ready #id-lightbox-next {
          right:10px;
        }

        #id-lightbox.id-gallery-overlay-ready #id-lightbox-caption {
          margin-bottom:0;
        }

@media(min-width:651px) {

  html body #id-lightbox.id-gallery-overlay-ready {
    height:fit-content !important;
    min-height:0 !important;
    inset:50% 0 auto 0;
    margin:0 auto !important;
    transform:translateY(-50%);
  }

  #id-lightbox.id-gallery-overlay-ready .id-lightbox-footer {
    padding-bottom:10px;
  }

}

@media(max-width:650px) {
html body #id-lightbox.id-gallery-overlay-ready {
  width:92vw !important;
  height:fit-content !important;
  min-height:0 !important;
  inset:50% 0 auto 0;
  margin:0 auto !important;
  transform:translateY(-50%);
}

#id-lightbox.id-gallery-overlay-ready .id-lightbox-stage {
  display:flex !important;
  justify-content:center;
  width:100% !important;
}

#id-lightbox.id-gallery-overlay-ready .id-lightbox-picture {
  width:100% !important;
  height:auto !important;
}

#id-lightbox.id-gallery-overlay-ready #id-lightbox-image {
  width:100% !important;
  height:auto !important;
  max-width:100% !important;
  object-fit:contain !important;
}
          #id-lightbox.id-gallery-overlay-ready .id-lightbox-stage {
            padding:6px;
          }

          #id-lightbox.id-gallery-overlay-ready #id-lightbox-image {
            max-width:88vw;
            max-height:min(65vh,calc(92vh - 104px));
            max-height:min(65dvh,calc(92dvh - 104px));
          }

          #id-lightbox.id-gallery-overlay-ready .id-lightbox-picture > button {
            width:34px;
            height:34px;
            font-size:23px;
          }

          #id-lightbox.id-gallery-overlay-ready #id-lightbox-close {
            top:7px;
            right:7px;
          }

          #id-lightbox.id-gallery-overlay-ready #id-lightbox-prev {
            left:7px;
          }

          #id-lightbox.id-gallery-overlay-ready #id-lightbox-next {
            right:7px;
          }

        }

      </style>
      </head>
    `)
    .replace("  if (!viewer || !photo) return;", () => `
      if (!viewer || !photo) return;

      const overlayPicture = photo.closest(".id-lightbox-picture");

      if (overlayPicture && close && previous && next) {
        overlayPicture.append(close, previous, next);
        viewer.classList.add("id-gallery-overlay-ready");
      }
    `);
}

const idProjectBeforeSharedGallery = interiorProjectDetailHtml;
interiorProjectDetailHtml = function(project,cms) {
  let html = idProjectBeforeSharedGallery(project,cms);
  if (!html.includes('id="id-lightbox"')) return html;
  if (html.includes('id="id-curtain-thumbs"')) return html;

  html = idProjectGalleryThumbs(html);
  html = idProjectGalleryPopup(html);
  html = idProjectGalleryAutoSize(html);
  html = idProjectGalleryPhotoFrame(html);
  html = idProjectGalleryPhotoOverlay(html);

  // The main image in the project slider opens the same viewer.
  return html.replace('  function openFromLink(link) {', () => `
    function openProjectSlider(trigger) {
      const slider = trigger.closest(".id-multi-slider");
      const buttons = slider ? Array.from(slider.querySelectorAll(".id-multi-thumbs button[data-src]")) : [];
      const items = buttons.length ? buttons.map(function(btn) {
        const img = btn.querySelector("img");
        return {src:btn.dataset.src, alt:img ? img.alt : ""};
      }) : [{src:trigger.currentSrc || trigger.src, alt:trigger.alt}];
      const index = slider ? Number(slider.dataset.index) || 0 : 0;
      openGallery(items, index, trigger);
    }

    document.querySelectorAll(".id-project-slider .id-multi-stage img, .id-project-slider .cms-split-image img").forEach(function(img) {
      img.style.cursor = "zoom-in";
      img.tabIndex = 0;
      img.setAttribute("role","button");
      img.setAttribute("aria-label","Разгледай снимката");
      img.addEventListener("click",function(event) {
        event.preventDefault();
        openProjectSlider(img);
      });
      img.addEventListener("keydown",function(event) {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openProjectSlider(img);
        }
      });
    });

    function openFromLink(link) {
  `);
};

/* END – SAME GALLERY VIEWER FOR PROJECTS */
/* INTER DECOR – PROJECT THUMBNAILS */
const idProjectBeforeThumbClick = interiorProjectDetailHtml;

interiorProjectDetailHtml = function(project, cms) {
  const html = idProjectBeforeThumbClick(project, cms);

  if (!html.includes('id="id-lightbox"')) return html;

  return html.replace('  function openFromLink(link) {', () => `
    document.querySelectorAll(
      ".id-project-slider .id-multi-thumbs button[data-src]"
    ).forEach(function(button) {
      button.addEventListener("click", function(event) {
        event.preventDefault();

        const slider = button.closest(".id-multi-slider");
        const buttons = Array.from(slider.querySelectorAll(
          ".id-multi-thumbs button[data-src]"
        ));

        const items = buttons.map(function(item) {
          const img = item.querySelector("img");
          return {
            src: item.dataset.src,
            alt: img ? img.alt : ""
          };
        });

        openGallery(items, buttons.indexOf(button), button);
      });
    });

    function openFromLink(link) {
  `);
};


/* INTER DECOR – SERVICES REDESIGN */

const idServicesBeforeEditorialDesign = pageHtml;

pageHtml = function(page, cms, sections) {
  if (page.slug !== "services") {
    return idServicesBeforeEditorialDesign(page, cms, sections);
  }

  // The explicitly selected image always has priority.
  // If none is selected, use a photo from the published Borovets-Yug project.
  let heroKey = mediaUrl(page.heroImage) ? page.heroImage : "";
  if (!heroKey) {
    const projects = Array.isArray(cms.projects) ? cms.projects : [];
    const borovets = projects.find(p =>
      p && p.status === "published" &&
      String(p.slug || "").toLowerCase() === "kashta-borovets-yug-varna"
    );
    if (borovets) {
      heroKey = [borovets.image, ...(Array.isArray(borovets.images)
        ? borovets.images : [])].find(key => mediaUrl(key)) || "";
    }
  }

  const displayPage = heroKey ? {...page, heroImage:heroKey} : page;
  const html = idServicesBeforeEditorialDesign(displayPage, cms, sections);

  return html.replace("</head>", () => `
    <style id="id-services-editorial-design">

      body {
        background:#F8F5EE;
      }

      .cms-main {
        background:linear-gradient(180deg,#F8F5EE 0%,#FFFEFB 100%) !important;
        padding-bottom:18px;
      }

      .cms-main > .cms-page-hero {
        width:92%;
        max-width:1320px !important;
        margin:12px auto 28px !important;
        padding:0 !important;
        min-height:210px !important;
        background:#45594D !important;
        border:1px solid #AD956C;
        border-radius:20px !important;
        overflow:hidden;
        box-shadow:0 12px 30px rgba(44,55,43,.12);
      }

      .cms-main > .cms-page-hero .cms-hero-copy {
        padding:clamp(28px,5vw,64px) !important;
        min-height:210px !important;
        background:linear-gradient(123deg,#3B5146,#687763) !important;
        color:#FFFDF5;
        display:flex;
        align-items:center;
        justify-content:center;
        text-align:center;
        box-shadow:inset 0 0 0 9px rgba(59,81,70,.20),
                   inset 0 0 0 10px rgba(215,190,144,.55);
      }

      .cms-main > .cms-page-hero.has-image {
        grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);
        align-items:stretch;
      }

      .cms-main > .cms-page-hero.has-image .cms-hero-copy {
        align-items:flex-start;
        text-align:left;
      }

      .cms-main > .cms-page-hero .cms-eyebrow {
        color:#E9D1A5 !important;
        font-size:11px;
        margin:0 0 14px !important;
        letter-spacing:.15em;
      }

      .cms-main > .cms-page-hero .cms-title {
        color:#FFFDF5 !important;
        font-size:clamp(38px,5vw,62px) !important;
        font-weight:500;
        line-height:1.08 !important;
        margin:0 !important;
      }

      .cms-main > .cms-page-hero .cms-title::after {
        width:88px;
        height:2px;
        margin:18px auto !important;
        background:linear-gradient(90deg,#D8BC87,#F5E3C0,#D8BC87);
      }

      .cms-main > .cms-page-hero.has-image .cms-title::after {
        margin:18px 0 !important;
      }

      .cms-main > .cms-page-hero .cms-subtitle {
        color:#F4EDE0 !important;
        font-size:clamp(15px,1.7vw,19px) !important;
        line-height:1.65;
        margin:0 !important;
        max-width:430px;
        text-align:inherit !important;
      }

      .cms-main > .cms-page-hero .cms-hero-image {
        position:relative;
        background:#DCD2C3;
        min-height:0 !important;
        display:flex;
        align-items:center;
        justify-content:center;
      }

      .cms-main > .cms-page-hero .cms-hero-image img {
        position:relative !important;
        display:block;
        inset:auto !important;
        width:100%;
        height:auto !important;
        max-height:330px;
        object-fit:contain;
      }

      .cms-main > .cms-intro {
        width:92%;
        max-width:1320px !important;
        margin:0 auto 34px !important;
        padding:24px clamp(22px,6vw,80px) !important;
        background:#F1E9DC !important;
        border:1px solid #DFD1B8;
        border-left:4px solid #B39A70;
        border-radius:12px;
        text-align:center;
      }

      .cms-main > .cms-intro p {
        max-width:900px;
        margin:0 auto 12px;
        line-height:1.85;
      }

      .cms-main > .cms-intro p:last-child {
        margin-bottom:0;
      }

      .cms-main .id-process {
        width:92%;
        max-width:1320px;
        padding:0 0 30px !important;
        background:transparent !important;
        margin:0 auto 22px !important;
        text-align:center !important;
        overflow:visible !important;
      }

      .cms-main .id-process-inner > .cms-eyebrow {
        margin:0 0 12px;
        color:#897555;
        text-align:center !important;
      }

      .cms-main .id-process-inner > h2 {
        font-size:clamp(29px,3.8vw,46px);
        text-align:center !important;
        margin:0 auto 14px;
      }

      .cms-main .id-process-inner > h2::after {
        content:"";
        display:block;
        width:120px;
        height:2px;
        margin:18px auto 0;
        background:linear-gradient(90deg,transparent,#B39A70,transparent);
      }

      .cms-main .id-process-intro {
        text-align:center;
      }

      .cms-main .id-process-grid {
        grid-template-columns:repeat(2,minmax(0,1fr)) !important;
        gap:22px !important;
        margin-top:28px !important;
        align-items:stretch;
      }

      .cms-main .id-process-item {
        display:flex;
        flex-direction:column;
        align-items:center;
        border-radius:18px;
        padding:14px 14px 26px !important;
        min-width:0;
        box-shadow:0 7px 20px rgba(81,72,61,.07);
        transition:transform .25s ease, box-shadow .25s ease;
      }

      .cms-main .id-process-item:nth-child(4n+1) {
        background:#EDE0CD;
        border-color:#D7BE97;
        color:#51483D;
      }

      .cms-main .id-process-item:nth-child(4n+2) {
        background:#DDE8DD;
        border-color:#B8CDBA;
        color:#3F5946;
      }

      .cms-main .id-process-item:nth-child(4n+3) {
        background:#DFE9ED;
        border-color:#B9CFD9;
        color:#365B64;
      }

      .cms-main .id-process-item:nth-child(4n+4) {
        background:#F0DFD3;
        border-color:#D9B6A3;
        color:#714D3D;
      }

      .cms-main .id-process-icon {
        width:100% !important;
        height:clamp(150px,17vw,235px) !important;
        margin:0 0 19px !important;
        background:rgba(255,255,255,.52);
        border:1px solid rgba(179,154,112,.25);
        border-radius:13px;
        padding:10px;
        overflow:hidden;
      }

      .cms-main .id-process-icon img {
        width:100%;
        height:100%;
        object-fit:contain;
      }

      .cms-main .id-process-number {
        margin:0 0 8px;
        font-size:12px;
      }

      .cms-main .id-process-item h3 {
        font-size:clamp(23px,2.4vw,30px) !important;
        line-height:1.2;
        margin:0 10px !important;
      }

      .cms-main .id-process-line {
        width:55px;
        margin:13px auto;
      }

      .cms-main .id-process-item p {
        max-width:470px;
        padding:0 12px;
        margin:0 0 10px;
        font-size:15px;
        line-height:1.75;
        text-align:center;
      }

      .cms-main .id-process-item p:last-child {
        margin-bottom:0;
      }

      @media(hover:hover) and (pointer:fine) {
        .cms-main .id-process-item:hover {
          transform:translateY(-5px);
          box-shadow:0 14px 32px rgba(81,72,61,.15);
        }
      }

      .cms-contact {
        background:linear-gradient(120deg,#405549,#61745D) !important;
        border:1px solid #B39A70 !important;
        border-radius:20px;
        box-shadow:inset 0 0 0 7px rgba(64,85,73,.18),
                   inset 0 0 0 8px rgba(232,213,176,.65),
                   0 8px 26px rgba(55,65,50,.12);
      }

      .cms-contact .cms-btn {
        background:#E8D0A7 !important;
        border-color:#E8D0A7 !important;
        color:#332D25 !important;
      }

      .cms-contact .cms-btn:hover {
        background:#F6E5CB !important;
      }

      @media(max-width:850px) {
        .cms-main > .cms-page-hero.has-image {
          grid-template-columns:1fr;
        }
        .cms-main > .cms-page-hero.has-image .cms-hero-copy {
          align-items:center;
          text-align:center;
          min-height:0 !important;
        }
        .cms-main > .cms-page-hero.has-image .cms-title::after {
          margin:18px auto !important;
        }
        .cms-main > .cms-page-hero .cms-hero-image {
          order:0;
        }
        .cms-main > .cms-page-hero .cms-hero-image img {
          max-height:270px;
        }
      }

      @media(max-width:650px) {
        .cms-main > .cms-page-hero {
          border-radius:15px !important;
          min-height:0 !important;
        }
        .cms-main > .cms-page-hero .cms-hero-copy {
          padding:30px 22px !important;
          min-height:0 !important;
        }
        .cms-main > .cms-intro {
          padding:20px 16px !important;
          margin-bottom:26px !important;
        }
        .cms-main .id-process-grid {
          grid-template-columns:1fr !important;
          gap:16px !important;
        }
        .cms-main .id-process-item {
          padding:10px 10px 24px !important;
        }
        .cms-main .id-process-icon {
          height:190px !important;
        }
        .cms-main .id-process-item h3 {
          font-size:25px !important;
        }
        .cms-main .id-process-item p {
          font-size:14px;
        }
      }

      @media(prefers-reduced-motion:reduce) {
        .cms-main .id-process-item {
          transition:none;
        }
        .cms-main .id-process-item:hover {
          transform:none;
        }
      }

    
      /* The same gold ornament used in the project descriptions. */
      .cms-main > .cms-intro::before,
      .cms-main > .cms-intro::after,
      .cms-main .id-process-inner > h2::after,
      .cms-main .id-process-line {
        background-color:transparent !important;
        background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 60'%3E%3Cg fill='none' stroke='%23B39A70' stroke-width='1.25'%3E%3Cpath d='M10 30H90 C110 30 112 8 130 14 C146 20 132 38 122 29 C113 20 129 16 131 25 M55 35H103 C121 35 135 54 148 39 M108 30 Q137 30 155 17 M142 30 Q150 17 158 30'/%3E%3Cpath transform='translate(320 0) scale(-1 1)' d='M10 30H90 C110 30 112 8 130 14 C146 20 132 38 122 29 C113 20 129 16 131 25 M55 35H103 C121 35 135 54 148 39 M108 30 Q137 30 155 17 M142 30 Q150 17 158 30'/%3E%3C/g%3E%3Cpath fill='%23B39A70' d='M160 20L165 30 160 40 155 30Z'/%3E%3C/svg%3E") !important;
        background-repeat:no-repeat !important;
        background-position:center !important;
        background-size:contain !important;
      }

      .cms-main > .cms-intro::before,
      .cms-main > .cms-intro::after {
        content:"";
        display:block;
        width:280px;
        max-width:90%;
        height:50px;
        margin-left:auto;
        margin-right:auto;
      }

      .cms-main > .cms-intro::before {
        margin-top:0;
        margin-bottom:18px;
      }

      .cms-main > .cms-intro::after {
        margin-top:18px;
        margin-bottom:0;
      }

      .cms-main .id-process-inner > h2::after {
        width:240px;
        max-width:90%;
        height:42px;
        margin:12px auto 0;
      }

      .cms-main .id-process-line {
        width:150px;
        max-width:85%;
        height:26px;
        margin:10px auto;
      }

      @media(max-width:650px) {
        .cms-main > .cms-intro::before,
        .cms-main > .cms-intro::after {
          width:230px;
          height:40px;
        }
        .cms-main .id-process-inner > h2::after {
          width:200px;
          height:36px;
        }
      }

    </style>
    </head>
  `);
};

/* END – SERVICES REDESIGN */
