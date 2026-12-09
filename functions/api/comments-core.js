
import { readCMS } from "./cms-core.js";

const PREFIX = "comments/";
const MAX_COMMENT = 3000;
const SITE_URL = "https://interdecor.bg";
const VERIFY_TTL = 24 * 60 * 60 * 1000;
const EMAIL_COOLDOWN = 5 * 60 * 1000;
const EMAIL_RATE_WINDOW = 60 * 60 * 1000;
const EMAIL_RATE_MAX = 3;
const EMAIL_RATE_PREFIX = "comment-email-limits/";

function clean(value, max) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff"
    }
  });
}

function error(message, status = 400) {
  return json({ error: message }, status);
}

function validId(value) {
  return typeof value === "string" &&
    /^[a-zA-Z0-9_-]{1,100}$/.test(value);
}

function validCommentId(value) {
  return typeof value === "string" &&
    /^[a-f0-9-]{36}$/i.test(value);
}

function validToken(value) {
  return typeof value === "string" &&
    /^[a-f0-9]{64}$/.test(value);
}

function createToken() {
  const bytes = crypto.getRandomValues(
    new Uint8Array(32)
  );

  return Array.from(bytes, byte =>
    byte.toString(16).padStart(2, "0")
  ).join("");
}

async function hashToken(token) {
  const bytes = new TextEncoder().encode(token);

  const hash = await crypto.subtle.digest(
    "SHA-256",
    bytes
  );

  return Array.from(
    new Uint8Array(hash),
    byte => byte.toString(16).padStart(2, "0")
  ).join("");
}

function escapeHtml(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]
  );
}

function publicComment(item) {
  return {
    id: item.id,
    articleId: item.articleId,
    name: item.publicName,
    comment: item.comment,
    reply: item.reply || "",
    replyAt: item.replyAt || null,
    createdAt: item.createdAt
  };
}

function adminComment(item) {
  const {
    verificationTokenHash,
    ...safe
  } = item;

  return safe;
}

async function findArticle(env, articleId) {
  const cms = await readCMS(env);

  return cms.articles.find(article =>
    article.id === articleId &&
    article.status === "published" &&
    article.commentsEnabled === true
  );
}

async function saveComment(env, item) {
  await env.IMAGES.put(
    `${PREFIX}${item.id}.json`,
    JSON.stringify(item),
    {
      httpMetadata: {
        contentType: "application/json"
      }
    }
  );
}

async function readComment(env, id) {
  if (!validCommentId(id)) return null;

  const stored = await env.IMAGES.get(
    `${PREFIX}${id}.json`
  );

  return stored ? await stored.json() : null;
}

async function readComments(env) {
  const items = [];
  let cursor;

  do {
    const result = await env.IMAGES.list({
      prefix: PREFIX,
      limit: 100,
      ...(cursor ? { cursor } : {})
    });

    const records = await Promise.all(
      result.objects.map(async object => {
        const stored = await env.IMAGES.get(
          object.key
        );

        return stored
          ? await stored.json()
          : null;
      })
    );

    items.push(...records.filter(Boolean));

    cursor = result.truncated
      ? result.cursor
      : undefined;

  } while (cursor);

  return items;
}

// RESEND – ИМЕЙЛ ЗА ПОТВЪРЖДЕНИЕ

async function sendVerificationEmail(
  env,
  item,
  token
) {
  if (
    !env.RESEND_API_KEY ||
    !env.RESEND_FROM_EMAIL
  ) {
    throw new Error(
      "Email service is not configured."
    );
  }

  const verifyUrl = new URL(
    "/api/comments/verify",
    SITE_URL
  );

  verifyUrl.searchParams.set("id", item.id);
  verifyUrl.searchParams.set("token", token);

  const link = verifyUrl.toString();
  const safeLink = escapeHtml(link);
  const name = escapeHtml(item.firstName);
  const article = escapeHtml(item.articleTitle);

  const html = `
<!DOCTYPE html>
<html lang="bg">
<head>
<meta charset="UTF-8">
</head>
<body style="
  margin:0;
  padding:30px 15px;
  background:#F7F4ED;
  font-family:Arial,sans-serif;
  color:#51483D;
">

<div style="
  max-width:580px;
  margin:auto;
  background:#ffffff;
  border:1px solid #E5DBCB;
">

  <div style="
    padding:30px;
    text-align:center;
    background:#F1E9DC;
    border-bottom:1px solid #B39A70;
  ">

    <div style="
      font-size:26px;
      letter-spacing:4px;
      font-weight:bold;
    ">
      INTER DECOR
    </div>

    <div style="
      font-size:11px;
      letter-spacing:2px;
      margin-top:8px;
    ">
      ИНТЕРИОРЕН ТЕКСТИЛ
    </div>

  </div>

  <div style="
    padding:35px;
    line-height:1.7;
  ">

    <h2 style="
      font-size:23px;
      font-weight:normal;
      margin-top:0;
    ">
      Потвърдете Вашия имейл
    </h2>

    <p>Здравейте, ${name},</p>

    <p>
      Благодарим Ви за интереса към
      блога на INTER DECOR.
    </p>

    <p>
      Получихме Вашия коментар към
      публикацията:
    </p>

    <p style="font-weight:bold;">
      ${article}
    </p>

    <p>
      За да потвърдите имейл адреса си,
      използвайте бутона по-долу.
    </p>

    <div style="
      text-align:center;
      margin:35px 0;
    ">

      <a href="${safeLink}" style="
        display:inline-block;
        padding:15px 25px;
        background:#A99579;
        color:#ffffff;
        text-decoration:none;
        border-radius:30px;
        font-size:13px;
        font-weight:bold;
      ">
        ПОТВЪРДЕТЕ ИМЕЙЛА
      </a>

    </div>

    <p style="
      font-size:13px;
      color:#776C5E;
    ">
      Линкът е валиден 24 часа.
      След потвърждението коментарът
      ще бъде прегледан от нашия екип
      преди публикуване.
    </p>

    <p style="
      font-size:13px;
      color:#776C5E;
    ">
      Ако не сте изпращали коментар,
      можете да пренебрегнете
      това съобщение.
    </p>

  </div>

  <div style="
    background:#F1E9DC;
    padding:25px;
    text-align:center;
    font-size:12px;
    color:#776C5E;
  ">

    INTER DECOR – Варна

    <br><br>

    <a href="${SITE_URL}" style="
      color:#51483D;
      text-decoration:none;
    ">
      www.interdecor.bg
    </a>

    <br><br>

    Това е автоматично съобщение.

  </div>

</div>

</body>
</html>
`;

  const text = [
    `Здравейте, ${item.firstName},`,
    "",
    "Получихме Вашия коментар към:",
    item.articleTitle,
    "",
    "Потвърдете имейла си чрез:",
    link,
    "",
    "Линкът е валиден 24 часа.",
    "Коментарът подлежи на одобрение.",
    "",
    "Ако не сте изпращали коментар,",
    "пренебрегнете това съобщение.",
    "",
    "INTER DECOR – Варна",
    SITE_URL
  ].join("\n");

  const response = await fetch(
    "https://api.resend.com/emails",
    {
      method: "POST",
      headers: {
        "Authorization":
          `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        "Idempotency-Key":
          `comment-verification-${item.id}`
      },
      body: JSON.stringify({
        from: env.RESEND_FROM_EMAIL,
        to: [item.email],
        subject:
          "Потвърдете Вашия коментар | INTER DECOR",
        html,
        text
      })
    }
  );

  if (!response.ok) {
    throw new Error(
      `Resend error: ${response.status}`
    );
  }

  return true;
}

// ИЗПРАЩАНЕ НА КОМЕНТАР

export async function submitComment(
  request,
  env
) {
  const length = Number(
    request.headers.get("content-length") || 0
  );

  if (length > 16000) {
    return error(
      "Заявката е прекалено голяма.",
      413
    );
  }

  const raw = await request.text();

  if (
    new TextEncoder().encode(raw).length >
    16000
  ) {
    return error(
      "Заявката е прекалено голяма.",
      413
    );
  }

  let body;

  try {
    body = JSON.parse(raw);
  } catch {
    return error("Невалидни данни.");
  }

  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body)
  ) {
    return error("Невалидни данни.");
  }

  // Скрито поле срещу автоматични заявки.

  if (clean(body.website, 200)) {
    return json({ ok: true });
  }

  const articleId = clean(
    body.articleId,
    100
  );

  const firstName = clean(
    body.firstName,
    80
  );

  const lastName = clean(
    body.lastName,
    80
  );

  const email = clean(
    body.email,
    200
  );

  const comment = clean(
    body.comment,
    MAX_COMMENT
  );

  if (!validId(articleId)) {
    return error("Невалидна публикация.");
  }

  if (
    !firstName ||
    !lastName ||
    !email ||
    !comment
  ) {
    return error(
      "Попълнете всички задължителни полета."
    );
  }

  const namePattern =
    /^[\p{L}\p{M}][\p{L}\p{M} '\-’]*$/u;

  if (
    !namePattern.test(firstName) ||
    !namePattern.test(lastName)
  ) {
    return error(
      "Въведете валидно име и фамилия."
    );
  }

  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    return error(
      "Въведете валиден имейл адрес."
    );
  }

  if (comment.length < 5) {
    return error(
      "Коментарът е прекалено кратък."
    );
  }

  if (body.consent !== true) {
    return error(
      "Необходимо е да приемете условията за коментиране."
    );
  }

  const verified = await verifyCommentTurnstile(
    body.turnstileToken,
    request,
    env
  );

  if (!verified) {
    return error(
      "Проверката за сигурност е неуспешна. Опитайте отново.",
      403
    );
  }

  const article = await findArticle(
    env,
    articleId
  );

  if (!article) {
    return error(
      "Публикацията не е намерена.",
      404
    );
  }

  const initial = Array.from(firstName)[0]
    .toLocaleUpperCase("bg-BG");

  const token = createToken();
  const tokenHash = await hashToken(token);
  const now = Date.now();

  const item = {
    id: crypto.randomUUID(),
    articleId,
    articleTitle: article.title,
    firstName,
    lastName,
    email,
    publicName: `${initial}. ${lastName}`,
    comment,
    consent: true,
    consentAt: now,
    status: "pending",
    emailVerified: false,
    emailVerifiedAt: null,
    verificationTokenHash: tokenHash,
    verificationExpiresAt: now + VERIFY_TTL,
    reply: "",
    replyAt: null,
    createdAt: now,
    updatedAt: now
  };

 const emailAllowed = await reserveVerificationEmail(
  env,
  item.email
);

if (!emailAllowed) {
  return error(
    "Достигнат е лимитът за изпращане на имейли. Моля, опитайте по-късно.",
    429
  );
}

await saveComment(env, item);

  try {

    await sendVerificationEmail(
      env,
      item,
      token
    );

  } catch (err) {

    console.error(
      "Comment verification email failed:",
      err.message
    );

    return error(
      "Не успяхме да изпратим имейл за потвърждение. Моля, опитайте отново по-късно.",
      503
    );

  }

  return json({
    ok: true,
    message:
      "Изпратихме Ви имейл за потвърждение. Проверете входящата си поща и папката за нежелани съобщения."
  }, 201);
}

// СТРАНИЦА ЗА ПОТВЪРЖДЕНИЕ

function verificationPage(
  title,
  message,
  status = 200,
  form = ""
) {
  const html = `
<!DOCTYPE html>
<html lang="bg">
<head>

<meta charset="UTF-8">

<meta name="viewport"
  content="width=device-width, initial-scale=1">

<meta name="robots"
  content="noindex,nofollow">

<meta name="referrer"
  content="no-referrer">

<title>
  ${escapeHtml(title)} | INTER DECOR
</title>

<style>

* {
  box-sizing:border-box;
}

body {
  margin:0;
  min-height:100vh;
  display:flex;
  align-items:center;
  justify-content:center;
  padding:25px;
  background:#F7F4ED;
  color:#51483D;
  font-family:Arial,sans-serif;
}

.card {
  width:100%;
  max-width:580px;
  background:#fff;
  border:1px solid #E5DBCB;
  padding:45px 30px;
  text-align:center;
  border-radius:12px;
}

.brand {
  font-size:26px;
  letter-spacing:4px;
  font-weight:bold;
}

.subtitle {
  font-size:11px;
  letter-spacing:2px;
  margin-top:10px;
  color:#776C5E;
}

.line {
  height:1px;
  background:#B39A70;
  margin:30px auto;
  width:100px;
}

h1 {
  font-size:26px;
  font-weight:normal;
}

p {
  line-height:1.8;
  color:#776C5E;
}

.button {
  display:inline-block;
  background:#A99579;
  color:white;
  padding:15px 25px;
  border-radius:30px;
  text-decoration:none;
  font-size:13px;
  border:0;
  cursor:pointer;
  margin-top:20px;
}

</style>

</head>

<body>

<div class="card">

  <div class="brand">INTER DECOR</div>

  <div class="subtitle">
    ИНТЕРИОРЕН ТЕКСТИЛ
  </div>

  <div class="line"></div>

  <h1>${escapeHtml(title)}</h1>

  <p>${escapeHtml(message)}</p>

  ${form}

  <a class="button" href="${SITE_URL}">
    КЪМ НАЧАЛНАТА СТРАНИЦА
  </a>

</div>

</body>
</html>
`;

  return new Response(html, {
    status,
    headers: {
      "content-type":
        "text/html; charset=utf-8",
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
      "x-content-type-options": "nosniff",
      "x-frame-options": "DENY",
      "content-security-policy":
        "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"
    }
  });
}

// ПОТВЪРЖДАВАНЕ НА ИМЕЙЛ

export async function verifyCommentEmail(
  request,
  env
) {
  const url = new URL(request.url);

  let id;
  let token;

  if (request.method === "GET") {

    id = url.searchParams.get("id") || "";
    token = url.searchParams.get("token") || "";

  } else if (request.method === "POST") {

    if (
      request.headers.get("origin") !==
      url.origin
    ) {
      return verificationPage(
        "Невалидна заявка",
        "Моля, използвайте линка от имейла.",
        403
      );
    }

    try {

      const form = await request.formData();

      id = form.get("id");
      token = form.get("token");

    } catch {

      return verificationPage(
        "Невалидна заявка",
        "Моля, използвайте линка от имейла.",
        400
      );

    }

  } else {

    return verificationPage(
      "Невалидна заявка",
      "Този метод не е разрешен.",
      405
    );

  }

  if (
    !validCommentId(id) ||
    !validToken(token)
  ) {
    return verificationPage(
      "Невалиден линк",
      "Линкът за потвърждение е невалиден.",
      400
    );
  }

  const key = `${PREFIX}${id}.json`;

  const stored = await env.IMAGES.get(key);

  if (!stored) {
    return verificationPage(
      "Коментарът не е намерен",
      "Възможно е коментарът да е изтрит.",
      404
    );
  }

  const item = await stored.json();

  if (item.emailVerified === true) {
    return verificationPage(
      "Линкът вече е използван",
      "Не е необходимо повторно потвърждение."
    );
  }

  if (
    !item.verificationExpiresAt ||
    Date.now() > item.verificationExpiresAt
  ) {
    return verificationPage(
      "Изтекъл линк",
      "Срокът за потвърждение е изтекъл. Можете да изпратите нов коментар.",
      410
    );
  }

  const tokenHash = await hashToken(token);

  if (
    tokenHash !== item.verificationTokenHash
  ) {
    return verificationPage(
      "Невалиден линк",
      "Потвърждението е неуспешно.",
      403
    );
  }

  if (!await findArticle(env, item.articleId)) {
    return verificationPage(
      "Коментирането е недостъпно",
      "Публикацията вече не приема коментари.",
      404
    );
  }

  // GET показва бутон, без да променя данни.
  // Така автоматичните проверки на линкове
  // от пощенските системи не потвърждават
  // коментара вместо посетителя.

  if (request.method === "GET") {

    const form = `
      <form method="POST"
        action="/api/comments/verify">

        <input type="hidden"
          name="id"
          value="${escapeHtml(id)}">

        <input type="hidden"
          name="token"
          value="${escapeHtml(token)}">

        <button class="button" type="submit">
          ПОТВЪРДЕТЕ КОМЕНТАРА
        </button>

      </form>
    `;

    return verificationPage(
      "Потвърдете Вашия коментар",
      "Натиснете бутона, за да потвърдите имейл адреса си.",
      200,
      form
    );

  }

  item.emailVerified = true;
  item.emailVerifiedAt = Date.now();
  item.verificationTokenHash = null;
  item.verificationExpiresAt = null;
  item.updatedAt = Date.now();

  // Условен запис срещу едновременна промяна.

  const saved = await env.IMAGES.put(
    key,
    JSON.stringify(item),
    {
      onlyIf: {
        etagMatches: stored.etag
      },
      httpMetadata: {
        contentType: "application/json"
      }
    }
  );

  if (!saved) {
    return verificationPage(
      "Опитайте отново",
      "Коментарът е променен. Отворете отново линка от имейла.",
      409
    );
  }

  return verificationPage(
    "Успешно потвърждение!",
    "Благодарим Ви! Вашият имейл е потвърден. Коментарът ще бъде прегледан от екипа на INTER DECOR преди публикуване."
  );
}

// ПУБЛИЧНИ КОМЕНТАРИ

export async function getPublicComments(
  request,
  env
) {
  const url = new URL(request.url);

  const articleId =
    url.searchParams.get("articleId") || "";

  if (!validId(articleId)) {
    return error("Невалидна публикация.");
  }

  if (!await findArticle(env, articleId)) {
    return error(
      "Публикацията не е намерена.",
      404
    );
  }

  const items = await readComments(env);

  const comments = items
    .filter(item =>
      item.articleId === articleId &&
      item.status === "approved" &&
      item.emailVerified === true
    )
    .sort((a, b) =>
      a.createdAt - b.createdAt
    )
    .map(publicComment);

  return json({ comments });
}

// АДМИНИСТРАТИВЕН СПИСЪК

export async function getAdminComments(
  request,
  env
) {
  const url = new URL(request.url);

  const status =
    url.searchParams.get("status") || "all";

  let items = await readComments(env);

  if (status !== "all") {
    items = items.filter(item =>
      item.status === status
    );
  }

  items.sort((a, b) =>
    b.createdAt - a.createdAt
  );

  return json({
    comments: items.map(adminComment),
    total: items.length
  });
}

// ОДОБРЯВАНЕ И ОТХВЪРЛЯНЕ

export async function updateComment(
  request,
  env
) {
  let body;

  try {
    body = await request.json();
  } catch {
    return error("Невалидни данни.");
  }

  if (!body || !validCommentId(body.id)) {
    return error("Невалиден коментар.");
  }

  const key = `${PREFIX}${body.id}.json`;

  const stored = await env.IMAGES.get(key);

  if (!stored) {
    return error(
      "Коментарът не е намерен.",
      404
    );
  }

  const item = await stored.json();

  if (body.status !== undefined) {

    if (
      !["pending", "approved", "rejected"]
        .includes(body.status)
    ) {
      return error("Невалиден статус.");
    }

    if (
      body.status === "approved" &&
      item.emailVerified !== true
    ) {
      return error(
        "Имейл адресът на автора все още не е потвърден.",
        409
      );
    }

    item.status = body.status;

  }

  // Официален отговор от INTER DECOR.

  if (body.reply !== undefined) {

    item.reply = clean(body.reply, 5000);

    item.replyAt = item.reply
      ? Date.now()
      : null;

  }

  item.updatedAt = Date.now();

  const saved = await env.IMAGES.put(
    key,
    JSON.stringify(item),
    {
      onlyIf: {
        etagMatches: stored.etag
      },
      httpMetadata: {
        contentType: "application/json"
      }
    }
  );

  if (!saved) {
    return error(
      "Коментарът е променен. Обновете списъка и опитайте отново.",
      409
    );
  }

  return json({
    ok: true,
    comment: adminComment(item)
  });
}

// ИЗТРИВАНЕ НА КОМЕНТАР

export async function deleteComment(
  request,
  env
) {
  let body;

  try {
    body = await request.json();
  } catch {
    return error("Невалидни данни.");
  }

  if (!body || !validCommentId(body.id)) {
    return error("Невалиден коментар.");
  }

  const item = await readComment(
    env,
    body.id
  );

  if (!item) {
    return error(
      "Коментарът не е намерен.",
      404
    );
  }

  await env.IMAGES.delete(
    `${PREFIX}${body.id}.json`
  );

  return json({ ok: true });
}

// CLOUDFLARE TURNSTILE

async function verifyCommentTurnstile(
  token,
  request,
  env
) {
  if (!env.TURNSTILE_SECRET_KEY) {
    return false;
  }

  if (
    typeof token !== "string" ||
    !token ||
    token.length > 2048
  ) {
    return false;
  }

  const form = new URLSearchParams();

  form.set(
    "secret",
    env.TURNSTILE_SECRET_KEY
  );

  form.set("response", token);

  const ip = request.headers.get(
    "CF-Connecting-IP"
  );

  if (ip) {
    form.set("remoteip", ip);
  }

  try {

    const response = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        body: form
      }
    );

    if (!response.ok) {
      return false;
    }

    const result = await response.json();

 const allowedHosts = [
  "interdecor.bg",
  "www.interdecor.bg"
];

    const requestHost =
      new URL(request.url).hostname;

    return (
      result.success === true &&
      allowedHosts.includes(result.hostname) &&
      result.hostname === requestHost &&
      result.action === "blog_comment"
    );

  } catch {

    return false;

  }
}

/* END – INTER DECOR COMMENTS */
/* INTER DECOR - EMAIL RATE LIMIT */

async function reserveVerificationEmail(env, email) {
  const normalized = email.trim().toLowerCase();

  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(normalized)
  );

  const emailHash = Array.from(new Uint8Array(hash))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");

  const key = `${EMAIL_RATE_PREFIX}${emailHash}.json`;

  for (let attempt = 0; attempt < 5; attempt++) {
    const now = Date.now();
    const stored = await env.IMAGES.get(key);

    const data = stored
      ? await stored.json()
      : { timestamps: [] };

    const timestamps = data.timestamps.filter(
      time => time > now - EMAIL_RATE_WINDOW
    );

    if (timestamps.length >= EMAIL_RATE_MAX) {
      return false;
    }

    if (
      timestamps.length &&
      now - Math.max(...timestamps) < EMAIL_COOLDOWN
    ) {
      return false;
    }

    timestamps.push(now);

    const result = await env.IMAGES.put(
      key,
      JSON.stringify({ timestamps }),
      {
        onlyIf: stored
          ? { etagMatches: stored.etag }
          : { etagDoesNotMatch: "*" },
        httpMetadata: {
          contentType: "application/json"
        }
      }
    );

    if (result !== null) {
      return true;
    }
  }

  return false;
}

/* END - EMAIL RATE LIMIT */
