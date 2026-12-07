import { readCMS } from "./cms-core.js";

const PREFIX = "comments/";
const MAX_COMMENT = 3000;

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
        const stored = await env.IMAGES.get(object.key);
        return stored ? await stored.json() : null;
      })
    );

    items.push(...records.filter(Boolean));

    cursor = result.truncated
      ? result.cursor
      : undefined;

  } while (cursor);

  return items;
}

// ИЗПРАЩАНЕ НА КОМЕНТАР

export async function submitComment(request, env) {
  const length = Number(
    request.headers.get("content-length") || 0
  );

  if (length > 16000) {
    return error("Заявката е прекалено голяма.", 413);
  }

  const raw = await request.text();

  if (new TextEncoder().encode(raw).length > 16000) {
    return error("Заявката е прекалено голяма.", 413);
  }

  let body;

  try {
    body = JSON.parse(raw);
  } catch {
    return error("Невалидни данни.");
  }

  if (!body || typeof body !== "object" ||
      Array.isArray(body)) {
    return error("Невалидни данни.");
  }

  // Скрито поле срещу автоматични заявки.

  if (clean(body.website, 200)) {
    return json({ ok: true });
  }

  const articleId = clean(body.articleId, 100);
  const firstName = clean(body.firstName, 80);
  const lastName = clean(body.lastName, 80);
  const email = clean(body.email, 200);
  const comment = clean(body.comment, MAX_COMMENT);

  if (!validId(articleId)) {
    return error("Невалидна публикация.");
  }

  if (!firstName || !lastName || !email || !comment) {
    return error("Попълнете всички задължителни полета.");
  }

  const namePattern = /^[\p{L}\p{M}][\p{L}\p{M} '\-’]*$/u;

  if (!namePattern.test(firstName) ||
      !namePattern.test(lastName)) {
    return error("Въведете валидно име и фамилия.");
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return error("Въведете валиден имейл адрес.");
  }

  if (comment.length < 5) {
    return error("Коментарът е прекалено кратък.");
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
  const article = await findArticle(env, articleId);

  if (!article) {
    return error("Публикацията не е намерена.", 404);
  }

  const initial = Array.from(firstName)[0]
    .toLocaleUpperCase("bg-BG");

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
    consentAt: Date.now(),
    status: "pending",
    reply: "",
    replyAt: null,
    createdAt: Date.now(),
    updatedAt: Date.now()
  };

  await saveComment(env, item);

  return json({
    ok: true,
    message:
      "Благодарим Ви! Коментарът ще бъде публикуван след одобрение."
  }, 201);
}

// ПУБЛИЧНИ КОМЕНТАРИ

export async function getPublicComments(request, env) {
  const url = new URL(request.url);

  const articleId = url.searchParams.get("articleId") || "";

  if (!validId(articleId)) {
    return error("Невалидна публикация.");
  }

  if (!await findArticle(env, articleId)) {
    return error("Публикацията не е намерена.", 404);
  }

  const items = await readComments(env);

  const comments = items
    .filter(item =>
      item.articleId === articleId &&
      item.status === "approved"
    )
    .sort((a, b) => a.createdAt - b.createdAt)
    .map(publicComment);

  return json({ comments });
}

// АДМИНИСТРАТИВЕН СПИСЪК

export async function getAdminComments(request, env) {
  const url = new URL(request.url);
  const status = url.searchParams.get("status") || "all";

  let items = await readComments(env);

  if (status !== "all") {
    items = items.filter(item => item.status === status);
  }

  items.sort((a, b) => b.createdAt - a.createdAt);

  return json({
    comments: items,
    total: items.length
  });
}

// ОДОБРЯВАНЕ И ОТХВЪРЛЯНЕ

export async function updateComment(request, env) {
  const body = await request.json();

  if (!body || !validCommentId(body.id)) {
    return error("Невалиден коментар.");
  }

  const item = await readComment(env, body.id);

  if (!item) {
    return error("Коментарът не е намерен.", 404);
  }

  if (body.status !== undefined) {
    if (!["pending", "approved", "rejected"]
      .includes(body.status)) {
      return error("Невалиден статус.");
    }

    item.status = body.status;
  }

  // Официален отговор от INTER DECOR.

  if (body.reply !== undefined) {
    item.reply = clean(body.reply, 5000);
    item.replyAt = item.reply ? Date.now() : null;
  }

  item.updatedAt = Date.now();

  await saveComment(env, item);

  return json({
    ok: true,
    comment: item
  });
}

// ИЗТРИВАНЕ НА КОМЕНТАР

export async function deleteComment(request, env) {
  const body = await request.json();

  if (!body || !validCommentId(body.id)) {
    return error("Невалиден коментар.");
  }

  const item = await readComment(env, body.id);

  if (!item) {
    return error("Коментарът не е намерен.", 404);
  }

  await env.IMAGES.delete(
    `${PREFIX}${body.id}.json`
  );

  return json({ ok: true });
}
/* INTER DECOR – TURNSTILE VERIFICATION */

async function verifyCommentTurnstile(token, request, env) {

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

  form.set("secret", env.TURNSTILE_SECRET_KEY);
  form.set("response", token);

  const ip = request.headers.get("CF-Connecting-IP");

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

    return (
      result.success === true &&
      result.hostname === "inter-decor.pages.dev" &&
      result.action === "blog_comment"
    );

  } catch (error) {

    return false;

  }

}

/* END – TURNSTILE VERIFICATION */
