
function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function renderContent(value) {
  return String(value || "")
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map(paragraph => paragraph.trim())
    .filter(Boolean)
    .map(paragraph =>
      `<p>${escapeHtml(paragraph).replace(/\n/g, "<br>")}</p>`
    )
    .join("\n");
}

async function readPages(env) {
  try {
    const object = await env.IMAGES.get("pages.json");

    if (!object) return [];

    const data = await object.json();

    return data && Array.isArray(data.pages)
      ? data.pages
      : [];
  } catch {
    return [];
  }
}

function pageHtml(page) {
  const title = escapeHtml(page.title);
  const subtitle = escapeHtml(page.subtitle);
  const seoTitle = escapeHtml(page.seoTitle || page.title);
  const seoDescription = escapeHtml(
    page.seoDescription || page.subtitle || page.title
  );

  const content = renderContent(page.content);

  return `<!doctype html>
<html lang="bg">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">

  <title>${seoTitle} | INTER DECOR</title>
  <meta name="description" content="${seoDescription}">
  <meta name="robots" content="index, follow">

  <link rel="stylesheet" href="/style.css">
  <link rel="stylesheet" href="/style-new.css">

  <style>
    body {
      background: var(--paper, #FBFAF7);
    }

    .cms-header {
      min-height: 84px;
      padding: 16px 6%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 25px;
      background: rgba(251,250,247,.97);
      border-bottom: 1px solid var(--line, #DED3C2);
    }

    .cms-brand {
      display: flex;
      flex-direction: column;
      line-height: 1.15;
      letter-spacing: .13em;
      flex-shrink: 0;
    }

    .cms-brand strong {
      font-size: 19px;
      color: var(--ink, #292923);
    }

    .cms-brand small {
      font-size: 9px;
      letter-spacing: .19em;
      margin-top: 6px;
      color: var(--muted, #777064);
    }

    .cms-nav {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      justify-content: center;
      gap: 22px;
      font-size: 12px;
      color: var(--ink, #292923);
    }

    .cms-nav a:hover {
      color: var(--accent-dark, #89775F);
    }

    .cms-phone {
      font-size: 13px;
      font-weight: 700;
      white-space: nowrap;
    }

    .cms-main {
      min-height: 65vh;
      padding: 85px 8% 100px;
    }

    .cms-container {
      max-width: 1050px;
      margin: 0 auto;
    }

    .cms-eyebrow {
      font-size: 10px;
      letter-spacing: .2em;
      font-weight: 700;
      color: var(--accent-dark, #89775F);
      margin-bottom: 22px;
    }

    .cms-title {
      font-family: 'Playfair Display', Georgia, serif;
      font-size: clamp(38px, 5vw, 58px);
      font-weight: 500;
      line-height: 1.15;
      letter-spacing: -.02em;
      color: var(--ink, #292923);
      margin: 0 0 24px;
    }

    .cms-subtitle {
      max-width: 760px;
      font-size: 16px;
      line-height: 1.9;
      color: var(--muted, #777064);
      margin: 0;
    }

    .cms-divider {
      width: 65px;
      height: 2px;
      background: var(--accent, #A99579);
      margin: 42px 0;
    }

    .cms-content {
      max-width: 800px;
      color: var(--ink, #292923);
      font-size: 15px;
      line-height: 2;
    }

    .cms-content p {
      margin: 0 0 22px;
    }

    .cms-contact {
      background: var(--cream, #F7F4ED);
      padding: 55px 8%;
      text-align: center;
    }

    .cms-contact h2 {
      font-family: 'Playfair Display', Georgia, serif;
      font-weight: 500;
      font-size: clamp(28px, 4vw, 40px);
      margin: 0 0 15px;
    }

    .cms-contact p {
      color: var(--muted, #777064);
      font-size: 14px;
      margin: 0 0 20px;
    }

    .cms-footer {
      padding: 30px 6%;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 20px;
      font-size: 11px;
      color: var(--muted, #777064);
    }

    .cms-footer a:hover {
      color: var(--accent-dark, #89775F);
    }

    @media(max-width: 850px) {
      .cms-header {
        flex-wrap: wrap;
      }

      .cms-nav {
        order: 3;
        width: 100%;
        gap: 12px;
        justify-content: flex-start;
      }

      .cms-main {
        padding: 65px 7% 75px;
      }
    }

    @media(max-width: 560px) {
      .cms-nav {
        font-size: 11px;
        gap: 10px 15px;
      }

      .cms-phone {
        font-size: 12px;
      }

      .cms-footer {
        flex-direction: column;
        align-items: flex-start;
      }
    }
  </style>
</head>

<body>

  <header class="cms-header">
    <a class="cms-brand" href="/">
      <strong>INTER DECOR</strong>
      <small>ИНТЕРИОРЕН ТЕКСТИЛ</small>
    </a>

    <nav class="cms-nav">
      <a href="/">Начало</a>
      <a href="/curtains/">Пердета</a>
      <a href="/fabrics/">Платове</a>
      <a href="/blinds/">Щори</a>
      <a href="/cornices/">Корнизи</a>
      <a href="/projects/">Проекти</a>
      <a href="/blog/">Блог</a>
      <a href="/contacts/">Контакти</a>
    </nav>

    <a class="cms-phone" href="tel:0877833602">
      0877 833 602
    </a>
  </header>

  <main class="cms-main">
    <div class="cms-container">

      <div class="cms-eyebrow">INTER DECOR · ИНТЕРИОРЕН ТЕКСТИЛ</div>

      <h1 class="cms-title">${title}</h1>

      ${subtitle
        ? `<p class="cms-subtitle">${subtitle}</p>`
        : ""
      }

      <div class="cms-divider"></div>

      <div class="cms-content">
        ${content}
      </div>

    </div>
  </main>

  <section class="cms-contact">
    <h2>Вашият дом. Вашият стил.</h2>
    <p>Свържете се с нас за индивидуална консултация.</p>
    <a class="btn" href="/contacts/">СВЪРЖЕТЕ СЕ С НАС</a>
  </section>

  <footer class="cms-footer">
    <a class="cms-brand" href="/">
      <strong>INTER DECOR</strong>
      <small>ИНТЕРИОРЕН ТЕКСТИЛ</small>
    </a>

    <span>© ${new Date().getFullYear()} INTER DECOR</span>

    <a href="mailto:interdecorbuild@gmail.com">
      interdecorbuild@gmail.com
    </a>
  </footer>

</body>
</html>`;
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";

  // Началната страница и статичните файлове остават непроменени.
  if (
    path === "/" ||
    path === "/admin" ||
    path.includes(".") ||
    request.method !== "GET"
  ) {
    return context.next();
  }

  // CMS адресите са с един сегмент, например /curtains/
  const slug = path.slice(1);

  if (!slug || slug.includes("/") || !/^[a-z0-9-]+$/.test(slug)) {
    return context.next();
  }

  if (!env.IMAGES) {
    return new Response("Системата временно не е достъпна.", {
      status: 503,
      headers: { "content-type": "text/plain; charset=utf-8" }
    });
  }

  const pages = await readPages(env);

  const page = pages.find(item =>
    item.slug === slug && item.status === "published"
  );

  if (!page) {
    return new Response(
      `<!doctype html>
      <html lang="bg">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width,initial-scale=1">
        <title>Страницата не е намерена | INTER DECOR</title>
        <link rel="stylesheet" href="/style.css">
        <link rel="stylesheet" href="/style-new.css">
      </head>
      <body style="text-align:center;padding:100px 20px">
        <h1>Страницата не е намерена</h1>
        <p>Възможно е страницата да не е публикувана или адресът да е грешен.</p>
        <a class="btn" href="/">КЪМ НАЧАЛОТО</a>
      </body>
      </html>`,
      {
        status: 404,
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-store"
        }
      }
    );
  }

  return new Response(pageHtml(page), {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff"
    }
  });
}
