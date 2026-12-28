// Refresh production Turnstile configuration
import {
  submitComment,
  getPublicComments,
  getAdminComments,
  updateComment,
  deleteComment,
  verifyCommentEmail
} from "./comments-core.js";
import {
  CMS_VERSION,
  readCMS,
  saveCMS,
  publicCMS,
  getPageSections,
  createBackup,
  listBackups,
  readBackup,
  mediaInUse
} from "./cms-core.js";

const COOKIE = "id_session";
const MAX_BYTES = 10 * 1024 * 1024;

const ALLOWED = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif"
]);

const HOMEPAGE_DEFAULTS = {
  title:"Елегантност в естествени тонове",
  subtitle:"Индивидуално изработени пердета и завеси, съобразени с интериора и характера на дома.",
  buttonText:"Разгледайте нашите решения",
  buttonUrl:"/curtains/",
  bannerTitle:"Вашият дом. Вашият стил.",
  bannerText:"Текстилни решения, създадени с внимание към всеки детайл.",
  bannerButtonText:"Свържете се с нас",
  bannerButtonUrl:"/contacts/"
};

const HOMEPAGE_LIMITS = {
  title:120,
  subtitle:500,
  buttonText:80,
  buttonUrl:200,
  bannerTitle:120,
  bannerText:500,
  bannerButtonText:80,
  bannerButtonUrl:200
};

const PAGE_LIMITS = {
  title:160,
  slug:80,
  subtitle:500,
  content:20000,
  seoTitle:160,
  seoDescription:320
};

const PAGE_LAYOUTS = new Set([
  "standard",
  "product",
  "gallery",
  "blog",
  "contact"
]);

const RESERVED_SLUGS = new Set([
  "api","admin","media","assets",
  "images","fonts","style","scripts"
]);

const MEDIA_TYPES = {
  "image/jpeg":"jpg",
  "image/png":"png",
  "image/webp":"webp",
  "image/avif":"avif",
  "video/mp4":"mp4",
  "video/webm":"webm"
};

function json(data,status=200,headers={}) {
  return new Response(JSON.stringify(data),{
    status,
    headers:{
      "content-type":"application/json; charset=utf-8",
      "cache-control":"no-store",
      "x-content-type-options":"nosniff",
      ...headers
    }
  });
}

function error(message,status=400) {
  return json({error:message},status);
}

function safeEqual(a,b) {
  const x = new TextEncoder().encode(String(a));
  const y = new TextEncoder().encode(String(b));

  let diff = x.length ^ y.length;

  for(let i=0;i<Math.max(x.length,y.length);i++) {
    diff |= (x[i]||0) ^ (y[i]||0);
  }

  return diff === 0;
}

function b64u(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g,"-")
    .replace(/\//g,"_")
    .replace(/=+$/,"");
}

async function sign(value,secret) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    {name:"HMAC",hash:"SHA-256"},
    false,
    ["sign"]
  );

  return b64u(await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(value)
  ));
}

async function validSession(request,env) {
  const raw = request.headers.get("Cookie") || "";

  const token = raw.split(";")
    .map(x=>x.trim())
    .find(x=>x.startsWith(COOKIE+"="))
    ?.slice(COOKIE.length+1);

  if(!token || token.length>2048) return false;

  const parts = token.split(".");

  if(parts.length!==2) return false;

  const [payload,mac] = parts;

  try {
    const data = JSON.parse(
      atob(
        payload.replace(/-/g,"+").replace(/_/g,"/") +
        "=".repeat((4-payload.length%4)%4)
      )
    );

    if(!Number.isFinite(data.exp) ||
       data.exp<Date.now()) return false;

    return safeEqual(
      await sign(payload,env.SESSION_SECRET),
      mac
    );

  } catch {
    return false;
  }
}

function cookie(value,maxAge) {
  return `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}

function checkOrigin(request) {
  const origin = request.headers.get("Origin");

  if(!origin) return false;

  try {
    return new URL(origin).origin ===
      new URL(request.url).origin;
  } catch {
    return false;
  }
}

function safeInternalUrl(value) {
  const url = String(value||"").trim();

  return url.startsWith("/") &&
    !url.startsWith("//") &&
    !/[<>"'\\\s]/.test(url);
}

function validSlug(value) {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) &&
    !RESERVED_SLUGS.has(value);
}

function validId(value) {
  return typeof value==="string" &&
    /^[a-f0-9-]{36}$/i.test(value);
}

function clean(value,max=500) {
  return String(value??"").trim().slice(0,max);
}

async function bodyJSON(request,max=5000000) {
  const raw = await request.text();

  if(new TextEncoder().encode(raw).length>max) {
    throw new Error("Заявката е прекалено голяма.");
  }

  const data = JSON.parse(raw);

  if(!data || typeof data!=="object" ||
     Array.isArray(data)) {
    throw new Error("Невалидни данни.");
  }

  return data;
}

async function readJSON(env,key,fallback) {
  const obj = await env.IMAGES.get(key);

  if(!obj) return structuredClone(fallback);

  return await obj.json();
}

async function writeJSON(env,key,data) {
  await env.IMAGES.put(
    key,
    JSON.stringify(data),
    {
      httpMetadata:{
        contentType:"application/json"
      }
    }
  );
}

async function readGallery(env) {
  const data = await readJSON(
    env,"gallery.json",{photos:[]}
  );

  if(!Array.isArray(data.photos)) {
    throw new Error("Невалидни данни на галерията.");
  }

  return data;
}

async function saveGallery(env,data) {
  await writeJSON(env,"gallery.json",data);
}

async function readHomepage(env) {
  const data = await readJSON(
    env,"homepage.json",{}
  );

  return {...HOMEPAGE_DEFAULTS,...data};
}

async function saveHomepage(env,data) {
  await writeJSON(env,"homepage.json",data);
}

async function readPages(env) {
  const data = await readJSON(
    env,"pages.json",{pages:[]}
  );

  if(!Array.isArray(data.pages)) {
    throw new Error("Невалидни данни на страниците.");
  }

  return {
    ...data,
    pages:data.pages.map(page=>({
      ...page,
      layout:PAGE_LAYOUTS.has(page.layout)
        ? page.layout
        : "standard",
      heroImage:typeof page.heroImage==="string"
        ? page.heroImage
        : ""
    }))
  };
}

async function savePages(env,data) {
  await writeJSON(env,"pages.json",data);
}

async function mediaExists(env,key) {
  if(!key) return true;

  if(!/^(projects|media)\/[a-f0-9-]+\.(jpg|png|webp|avif|mp4|webm)$/i.test(key)) {
    return false;
  }

  return Boolean(await env.IMAGES.head(key));
}

async function imageInUse(env,key) {
  const pages = await readPages(env);

  if(pages.pages.some(p=>p.heroImage===key)) {
    return true;
  }

  return await mediaInUse(env,key);
}

// МЕДИЯ БИБЛИОТЕКА

async function getMediaLibrary(env) {
  const gallery = await readGallery(env);
  const cms = await readCMS(env);

  const items = gallery.photos.map(p=>({
    ...p,
    type:"image",
    source:"gallery",
    alt:p.title||"",
    category:p.category||""
  }));

  const keys = new Set(items.map(p=>p.key));

  for(const item of cms.media) {
    if(!keys.has(item.key)) {
      items.push({
        ...item,
        source:"cms"
      });

      keys.add(item.key);
    }
  }

  return items;
}

async function uploadMedia(request,env) {
  const form = await request.formData();

  const file = form.get("file") ||
    form.get("image");

  if(!(file instanceof File) ||
     !MEDIA_TYPES[file.type] ||
     file.size===0) {
    return error("Неподдържан медиен файл.");
  }

  const isVideo = file.type.startsWith("video/");

  const limit = isVideo
    ? 50*1024*1024
    : MAX_BYTES;

  if(file.size>limit) {
    return error(
      isVideo
        ? "Видеото трябва да бъде до 50 MB."
        : "Снимката трябва да бъде до 10 MB."
    );
  }

  const id = crypto.randomUUID();

  const key = `media/${id}.${MEDIA_TYPES[file.type]}`;

  const item = {
    id,
    key,
    title:clean(form.get("title"),200),
    description:clean(form.get("description"),1000),
    alt:clean(form.get("alt"),300),
    category:clean(form.get("category"),100),
    type:isVideo?"video":"image",
    createdAt:Date.now()
  };

  const cms = await readCMS(env);

  await env.IMAGES.put(
    key,
    file.stream(),
    {
      httpMetadata:{
        contentType:file.type,
        cacheControl:"public, max-age=31536000, immutable"
      }
    }
  );

  try {
    cms.media.push(item);
    const saved = await saveCMS(env,cms);

    return json({
      ok:true,
      media:item,
      revision:saved.revision
    });

  } catch(e) {
    // Не изтриваме автоматично файла при
    // неопределен резултат от записването.
    throw e;
  }
}

// КЛИЕНТСКИ ЗАПИТВАНИЯ

// Turnstile: проверка преди записване и изпращане на известия.
// Диагностика: не записваме ключ, токен, IP адрес или клиентски данни.
async function verifyInquiryTurnstile(request,env,token) {
  const secret = env.TURNSTILE_INQUIRIES_SECRET;
  const unavailable = () => error(
    "Проверката за сигурност временно не е достъпна. Опитайте отново.",503
  );
  const invalid = () => error(
    "Проверката за сигурност не е успешна. Опитайте отново.",403
  );

  if(typeof secret !== "string" || !secret.trim()) {
    console.error("INTER DECOR Turnstile: missing inquiry secret");
    return unavailable();
  }

  if(typeof token !== "string" || !token.trim() || token.length > 2048) {
    console.warn("INTER DECOR Turnstile: missing or malformed token");
    return invalid();
  }

  const payload = new URLSearchParams();
  payload.set("secret",secret.trim());
  payload.set("response",token);

  try {
    const response = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method:"POST",
        headers:{"Content-Type":"application/x-www-form-urlencoded"},
        body:payload.toString(),
        signal:AbortSignal.timeout(10000)
      }
    );

    let result;
    try {
      result = await response.json();
    } catch (_) {
      console.error("INTER DECOR Turnstile: non-JSON upstream response",response.status);
      return unavailable();
    }

    const knownCodes = new Set([
      "missing-input-secret","invalid-input-secret","missing-input-response",
      "invalid-input-response","bad-request","timeout-or-duplicate","internal-error"
    ]);
    const codes = Array.isArray(result?.["error-codes"]) ?
      result["error-codes"].filter(c => knownCodes.has(c)) : [];

    if(!response.ok || result?.success !== true) {
      console.warn("INTER DECOR Turnstile: verification rejected",response.status,codes);
      if(!response.ok || codes.some(c => [
        "missing-input-secret","invalid-input-secret","internal-error","bad-request"
      ].includes(c))) return unavailable();
      return invalid();
    }

    if(!["interdecor.bg","www.interdecor.bg"].includes(result.hostname) ||
       result.action !== "inquiry") {
      console.warn("INTER DECOR Turnstile: unexpected hostname or action");
      return invalid();
    }

    console.log("INTER DECOR Turnstile: inquiry token verified");
    return null;
  } catch (_) {
    console.error("INTER DECOR Turnstile: verification request failed");
    return unavailable();
  }
}

async function submitInquiry(request,env) {
  const form = await request.formData();

  // Скрито поле срещу автоматични заявки.
  if(clean(form.get("website"))) {
    return json({ok:true});
  }

  const name = clean(form.get("name"),150);
  const phone = clean(form.get("phone"),60);
  const email = clean(form.get("email"),200);
  const message = clean(form.get("message"),5000);

  if(!name || !message || (!phone && !email)) {
    return error(
      "Въведете име, телефон или имейл и съобщение."
    );
  }

  if(email &&
     !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return error("Невалиден имейл адрес.");
  }

  if(form.get("consent")!=="yes") {
    return error(
      "Необходимо е съгласие за обработване на запитването."
    );
  }

  const verificationError = await verifyInquiryTurnstile(
    request,env,form.get("cf-turnstile-response")
  );
  if(verificationError) return verificationError;

  const id = crypto.randomUUID();
  let attachment = "";

  const file = form.get("attachment");

  if(file instanceof File && file.size>0) {
    if(!ALLOWED.has(file.type) ||
       file.size>MAX_BYTES) {
      return error(
        "Прикачената снимка трябва да бъде до 10 MB."
      );
    }

    attachment =
      `inquiry-files/${id}.${MEDIA_TYPES[file.type]}`;

    await env.IMAGES.put(
      attachment,
      file.stream(),
      {
        httpMetadata:{
          contentType:file.type
        }
      }
    );
  }

  const inquiry = {
    id,
    name,
    phone,
    email,
    message,
    attachment,
    consent:true,
    status:"new",
    createdAt:Date.now()
  };


  await writeJSON(
    env,
    `inquiries/${id}.json`,
    inquiry
  );

  // INTER DECOR – ИМЕЙЛ ИЗВЕСТИЕ

  try {
    if (
      !env.RESEND_API_KEY ||
      !env.RESEND_FROM_EMAIL
    ) {
      throw new Error("Resend is not configured.");
    }

    const response = await fetch(
      "https://api.resend.com/emails",
      {
        method: "POST",
        headers: {
          "Authorization":
            `Bearer ${env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
          "Idempotency-Key":
            `inquiry-notification-${id}`
        },
        body: JSON.stringify({
          from: env.RESEND_FROM_EMAIL,
          to: ["interdecorbuild@gmail.com"],
          subject: "INTER DECOR – Ново клиентско запитване",
          text: [
            "Получихте ново клиентско запитване!",
            "",
            "Дата: " + new Date(
              inquiry.createdAt
            ).toLocaleString("bg-BG", {
              timeZone: "Europe/Sofia"
            }),
            "",
            "За да разгледате данните на клиента,",
            "съобщението и приложените снимки,",
            "отворете административния панел:",
            "",
            "https://interdecor.bg/admin/",
            "",
            "INTER DECOR",
            "Автоматично системно известие"
          ].join("\n")
        }),
        signal: AbortSignal.timeout(10000)
      }
    );

    if (!response.ok) {
      throw new Error(
        `Resend error: ${response.status}`
      );
    }

  } catch (err) {
    console.error(
      "INTER DECOR notification failed:",
      err.message
    );
  }

  return json({
    ok:true,
    message:"Вашето запитване е получено."
  });
}


async function listInquiries(env,cursor) {
  const options = {
    prefix:"inquiries/",
    limit:100
  };

  if(cursor) options.cursor=cursor;

  const result = await env.IMAGES.list(options);

  const items = await Promise.all(
    result.objects.map(async item=>{
      const stored = await env.IMAGES.get(item.key);
      return stored ? await stored.json() : null;
    })
  );

  return {
    inquiries:items
      .filter(Boolean)
      .sort((a,b)=>b.createdAt-a.createdAt),
    cursor:result.truncated?result.cursor:null
  };
}

// ОСНОВЕН API

export async function onRequest({request,env}) {
  if(!env.IMAGES ||
     !env.ADMIN_PASSWORD ||
     !env.SESSION_SECRET) {
    return error("Сайтът не е конфигуриран.",503);
  }

  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/,"") || "/";
  const method = request.method;

  if(!["GET","POST"].includes(method)) {
    return error("Неподдържан метод.",405);
  }

  if(method==="POST" && !checkOrigin(request)) {
    return error("Невалидна заявка.",403);
  }

  try {

    // ВЕРСИЯ НА CMS

    if(path==="/api/version" && method==="GET") {
      return json({
        ok:true,
        version:CMS_VERSION,
        name:"INTER DECOR CMS"
      });
    }

    // ВХОД

    if(path==="/api/login" && method==="POST") {
      const body = await bodyJSON(request,10000);

      if(!safeEqual(
        body.password||"",
        env.ADMIN_PASSWORD
      )) {
        return error("Грешна парола.",401);
      }

      const payload = b64u(
        new TextEncoder().encode(
          JSON.stringify({
            exp:Date.now()+8*60*60*1000
          })
        )
      );

      const token = payload+"."+
        await sign(payload,env.SESSION_SECRET);

      return json({ok:true},200,{
        "set-cookie":cookie(token,8*60*60)
      });
    }

    // ПУБЛИЧНА НАЧАЛНА СТРАНИЦА

    if(path==="/api/homepage" && method==="GET") {
      return json(await readHomepage(env));
    }

    // ПУБЛИЧНА ГАЛЕРИЯ

    if(path==="/api/photos" && method==="GET") {
      return json(await readGallery(env));
    }

    // ПУБЛИЧНА СТРАНИЦА

    if(path==="/api/page" && method==="GET") {
      const slug = clean(
        url.searchParams.get("slug"),80
      );

      const data = await readPages(env);

      const page = data.pages.find(p=>
        p.slug===slug &&
        p.status==="published"
      );

      if(!page) {
        return error(
          "Страницата не е намерена.",404
        );
      }

      return json({
        ...page,
        sections:await getPageSections(env,page.id)
      });
    }

    // ПУБЛИЧНИ CMS ДАННИ

    if(path==="/api/site" && method==="GET") {
      return json(await publicCMS(env));
    }

    // ПУБЛИЧЕН СПИСЪК НА СТРАНИЦИТЕ

    if(path==="/api/public-pages" &&
       method==="GET") {
      const data = await readPages(env);

      return json({
        pages:data.pages
          .filter(p=>p.status==="published")
          .map(p=>({
            id:p.id,
            title:p.title,
            slug:p.slug,
            subtitle:p.subtitle,
            heroImage:p.heroImage,
            layout:p.layout,
            updatedAt:p.updatedAt
          }))
        
      });
    }

    // КЛИЕНТСКО ЗАПИТВАНЕ

    if(path==="/api/inquiry" && method==="POST") {
      return await submitInquiry(request,env);
    }   

    if(path==="/api/comments" && method==="GET") {
      return await getPublicComments(request,env);
    }

  if(path==="/api/comments" && method==="POST") {
  return await submitComment(request,env);
}

    // ПОТВЪРЖДАВАНЕ НА ИМЕЙЛ

    if(path==="/api/comments/verify" &&
       ["GET","POST"].includes(method)) {
      return await verifyCommentEmail(request,env);
    }

    // ЗАЩИТЕНА АДМИНИСТРАЦИЯ

    if(!await validSession(request,env)) {
      return error("Неоторизиран достъп.",401);
    }

    // УПРАВЛЕНИЕ НА КОМЕНТАРИТЕ

    if(path==="/api/comments/admin" &&
       method==="GET") {
      return await getAdminComments(request,env);
    }

    if(path==="/api/comments/update" &&
       method==="POST") {
      return await updateComment(request,env);
    }

    if(path==="/api/comments/delete" &&
       method==="POST") {
      return await deleteComment(request,env);
    }



    if(path==="/api/session" && method==="GET") {
      return json({ok:true,authenticated:true});
    }

    if(path==="/api/logout" && method==="POST") {
      return json({ok:true},200,{
        "set-cookie":cookie("",0)
      });
    }

    // CMS НАСТРОЙКИ

    if(path==="/api/cms" && method==="GET") {
      return json(await readCMS(env));
    }

    if(path==="/api/cms/save" && method==="POST") {
      const body = await bodyJSON(request);

      try {
        const saved = await saveCMS(env,body);

        return json({
          ok:true,
          cms:saved
        });

      } catch(e) {
        return error(e.message,400);
      }
    }

    // НАСТРОЙКИ НА НАЧАЛНАТА СТРАНИЦА

    if(path==="/api/homepage" && method==="POST") {
      const body = await bodyJSON(request);
      const data = await readHomepage(env);

      for(const [field,limit] of
        Object.entries(HOMEPAGE_LIMITS)) {

        if(!Object.prototype.hasOwnProperty.call(
          body,field
        )) continue;

        if(typeof body[field]!=="string") {
          return error("Невалидно поле: "+field);
        }

        const value = body[field].trim();

        if(value.length>limit) {
          return error(
            "Текстът е прекалено дълъг: "+field
          );
        }

        if(
          ["buttonUrl","bannerButtonUrl"].includes(field) &&
          !safeInternalUrl(value)
        ) {
          return error(
            "Бутоните трябва да водят към вътрешна страница."
          );
        }

        data[field]=value;
      }

      await saveHomepage(env,data);

      return json({
        ok:true,
        homepage:data
      });
    }

    // СПИСЪК НА СТРАНИЦИТЕ

    if(path==="/api/pages" && method==="GET") {
      return json(await readPages(env));
    }

    // ЗАПАЗВАНЕ НА СТРАНИЦА

    if(path==="/api/pages/save" && method==="POST") {
      const body = await bodyJSON(request);
      const data = await readPages(env);

      const id = typeof body.id==="string"
        ? body.id
        : "";

      const index = id
        ? data.pages.findIndex(p=>p.id===id)
        : -1;

      if(id && index<0) {
        return error(
          "Страницата не е намерена.",404
        );
      }

      const previous = index>=0
        ? data.pages[index]
        : {};

      const page = {};

      for(const [field,limit] of
        Object.entries(PAGE_LIMITS)) {

        const value =
          body[field]??previous[field]??"";

        if(typeof value!=="string") {
          return error("Невалидно поле: "+field);
        }

        page[field]=value.trim();

        if(page[field].length>limit) {
          return error(
            "Полето е прекалено дълго: "+field
          );
        }
      }

      if(!page.title) {
        return error("Въведи заглавие.");
      }

      if(!validSlug(page.slug)) {
        return error("Невалиден адрес на страницата.");
      }

      if(data.pages.some(p=>
        p.slug===page.slug && p.id!==id
      )) {
        return error(
          "Вече има страница с този адрес.",409
        );
      }

      const status =
        body.status??previous.status??"draft";

      if(!["draft","published"].includes(status)) {
        return error("Невалиден статус.");
      }

      const layout =
        body.layout??previous.layout??"standard";

      if(!PAGE_LAYOUTS.has(layout)) {
        return error("Невалидно оформление.");
      }

      let heroImage =
        body.heroImage??previous.heroImage??"";

      if(typeof heroImage!=="string") {
        return error("Невалидна водеща снимка.");
      }

      if(heroImage) {
        if(!/\.(jpg|png|webp|avif)$/i.test(heroImage) ||
           !await mediaExists(env,heroImage)) {

          if(body.heroImage===undefined) {
            heroImage="";
          } else {
            return error(
              "Избраната снимка не съществува."
            );
          }
        }
      }

      const now = Date.now();

      const savedPage = {
        ...previous,
        ...page,
        id:index>=0?id:crypto.randomUUID(),
        status,
        layout,
        heroImage,
        createdAt:previous.createdAt||now,
        updatedAt:now
      };

      if(index>=0) {
        data.pages[index]=savedPage;
      } else {
        data.pages.push(savedPage);
      }

      await savePages(env,data);

      return json({
        ok:true,
        page:savedPage,
        pages:data.pages
      });
    }

    // ИЗТРИВАНЕ НА СТРАНИЦА

    if(path==="/api/pages/delete" &&
       method==="POST") {

      const body = await bodyJSON(request);
      const data = await readPages(env);

      const index = data.pages.findIndex(
        p=>p.id===body.id
      );

      if(index<0) {
        return error(
          "Страницата не е намерена.",404
        );
      }

      data.pages.splice(index,1);

      await savePages(env,data);

      return json({
        ok:true,
        pages:data.pages
      });
    }

    // КАЧВАНЕ НА СНИМКИ В СТАРАТА ГАЛЕРИЯ

    if(path==="/api/photos" && method==="POST") {
      const form = await request.formData();
      const file = form.get("image");

      if(!(file instanceof File) ||
         !ALLOWED.has(file.type) ||
         file.size>MAX_BYTES ||
         file.size===0) {

        return error(
          "Използвай JPG, PNG, WEBP или AVIF до 10 MB."
        );
      }

      const id = crypto.randomUUID();

      const key =
        `projects/${id}.${MEDIA_TYPES[file.type]}`;

      const data = await readGallery(env);

      await env.IMAGES.put(
        key,
        file.stream(),
        {
          httpMetadata:{
            contentType:file.type,
            cacheControl:"public, max-age=31536000, immutable"
          }
        }
      );

      data.photos.push({
        id,
        key,
        title:clean(form.get("title"),120),
        description:clean(form.get("description"),500),
        featured:data.photos.length===0,
        createdAt:Date.now()
      });

      await saveGallery(env,data);

      return json({
        ok:true,
        photos:data.photos
      });
    }

    // РЕДАКТИРАНЕ НА СНИМКА

    if(path==="/api/photos/update" &&
       method==="POST") {

      const body = await bodyJSON(request);
      const data = await readGallery(env);

      const p = data.photos.find(
        x=>x.id===body.id
      );

      if(!p) {
        return error(
          "Снимката не е намерена.",404
        );
      }

      p.title=clean(body.title,120);
      p.description=clean(body.description,500);

      if(body.category!==undefined) {
        p.category=clean(body.category,100);
      }

      await saveGallery(env,data);

      return json({
        ok:true,
        photos:data.photos
      });
    }

    // ПОДРЕЖДАНЕ НА СНИМКИ

    if(path==="/api/photos/reorder" &&
       method==="POST") {

      const body = await bodyJSON(request);
      const data = await readGallery(env);

      const map = new Map(
        data.photos.map(p=>[p.id,p])
      );

      if(!Array.isArray(body.ids) ||
         body.ids.length!==data.photos.length ||
         body.ids.some(id=>!map.has(id)) ||
         new Set(body.ids).size!==data.photos.length) {

        return error("Невалиден ред.");
      }

      data.photos=body.ids.map(id=>map.get(id));

      await saveGallery(env,data);

      return json({ok:true});
    }

    // ВОДЕЩА СНИМКА

    if(path==="/api/photos/featured" &&
       method==="POST") {

      const body = await bodyJSON(request);
      const data = await readGallery(env);

      if(!data.photos.some(p=>p.id===body.id)) {
        return error(
          "Снимката не е намерена.",404
        );
      }

      data.photos.forEach(p=>{
        p.featured=p.id===body.id;
      });

      await saveGallery(env,data);

      return json({ok:true});
    }

    // ПРЕМАХВАНЕ НА СНИМКА

    if(path==="/api/photos/delete" &&
       method==="POST") {

      const body = await bodyJSON(request);
      const data = await readGallery(env);

      const index = data.photos.findIndex(
        p=>p.id===body.id
      );

      if(index<0) {
        return error(
          "Снимката не е намерена.",404
        );
      }

      const photo = data.photos[index];

      if(await imageInUse(env,photo.key)) {
        return error(
          "Снимката се използва в сайта. Първо премахни връзките към нея.",
          409
        );
      }

      data.photos.splice(index,1);

      if(photo.featured && data.photos.length) {
        data.photos[0].featured=true;
      }

      await saveGallery(env,data);

      // Файлът се запазва в R2 за възстановяване.
      return json({
        ok:true,
        photos:data.photos
      });
    }

    // НОВА МЕДИЯ БИБЛИОТЕКА

    if(path==="/api/media" && method==="GET") {
      return json({
        media:await getMediaLibrary(env)
      });
    }

    if(path==="/api/media/upload" &&
       method==="POST") {

      return await uploadMedia(request,env);
    }

    if(path==="/api/media/update" &&
       method==="POST") {

      const body = await bodyJSON(request);
      const cms = await readCMS(env);

      const item = cms.media.find(
        m=>m.id===body.id
      );

      if(!item) {
        return error(
          "Файлът не е намерен.",404
        );
      }

      for(const [field,max] of Object.entries({
        title:200,
        description:1000,
        alt:300,
        category:100
      })) {
        if(body[field]!==undefined) {
          item[field]=clean(body[field],max);
        }
      }

      const saved = await saveCMS(env,cms);

      return json({
        ok:true,
        media:item,
        revision:saved.revision
      });
    }

    if(path==="/api/media/delete" &&
       method==="POST") {

      const body = await bodyJSON(request);
      const cms = await readCMS(env);

      const index = cms.media.findIndex(
        m=>m.id===body.id
      );

      if(index<0) {
        return error(
          "Файлът не е намерен.",404
        );
      }

      const item = cms.media[index];

      if(await imageInUse(env,item.key)) {
        return error(
          "Файлът се използва в сайта.",409
        );
      }

      cms.media.splice(index,1);

      const saved = await saveCMS(env,cms);

      // Запазваме оригинала в R2.
      return json({
        ok:true,
        revision:saved.revision
      });
    }

    // АРХИВИРАНЕ

    if(path==="/api/backups" &&
       method==="GET") {

      return json(await listBackups(env));
    }

    if(path==="/api/backups/create" &&
       method==="POST") {

      return json({
        ok:true,
        backup:await createBackup(env)
      });
    }

    if(path==="/api/backups/download" &&
       method==="GET") {

      const id = url.searchParams.get("id")||"";

      const backup = await readBackup(env,id);

      return json(backup,200,{
        "content-disposition":
          `attachment; filename="inter-decor-${id}.json"`
      });
    }

    // КЛИЕНТСКИ ЗАПИТВАНИЯ

    if(path==="/api/inquiries" &&
       method==="GET") {

      return json(
        await listInquiries(
          env,url.searchParams.get("cursor")
        )
      );
    }

    if(path==="/api/inquiries/update" &&
       method==="POST") {

      const body = await bodyJSON(request);

      if(!validId(body.id)) {
        return error("Невалидно запитване.");
      }

      if(!["new","read","answered","archived"]
        .includes(body.status)) {

        return error("Невалиден статус.");
      }

      const key = `inquiries/${body.id}.json`;

      const stored = await env.IMAGES.get(key);

      if(!stored) {
        return error(
          "Запитването не е намерено.",404
        );
      }

      const item = await stored.json();

      item.status=body.status;
      item.updatedAt=Date.now();

      await writeJSON(env,key,item);

      return json({
        ok:true,
        inquiry:item
      });
    }

    // ЗАЩИТЕНО ИЗТЕГЛЯНЕ НА ПРИКАЧЕНА СНИМКА

    if(path==="/api/inquiries/attachment" &&
       method==="GET") {

      const id = url.searchParams.get("id")||"";

      if(!validId(id)) {
        return error("Невалидно запитване.");
      }

      const stored = await env.IMAGES.get(
        `inquiries/${id}.json`
      );

      if(!stored) {
        return error(
          "Запитването не е намерено.",404
        );
      }

      const inquiry = await stored.json();

      if(!inquiry.attachment ||
         !/^inquiry-files\/[a-f0-9-]+\.(jpg|png|webp|avif)$/i
           .test(inquiry.attachment)) {

        return error("Няма прикачена снимка.",404);
      }

      const file = await env.IMAGES.get(
        inquiry.attachment
      );

      if(!file) {
        return error("Файлът не е намерен.",404);
      }

      const headers = new Headers();

      file.writeHttpMetadata(headers);

      headers.set("cache-control","private, no-store");
      headers.set("x-content-type-options","nosniff");
      headers.set("content-disposition","attachment");

      return new Response(file.body,{headers});
    }

    // ИЗТРИВАНЕ НА ЗАПИТВАНЕ

    if(path==="/api/inquiries/delete" &&
       method==="POST") {

      const body = await bodyJSON(request);

      if(!validId(body.id)) {
        return error("Невалидно запитване.");
      }

      const key = `inquiries/${body.id}.json`;

      const stored = await env.IMAGES.get(key);

      if(!stored) {
        return error(
          "Запитването не е намерено.",404
        );
      }

      const inquiry = await stored.json();

      if(inquiry.attachment &&
         /^inquiry-files\/[a-f0-9-]+\.(jpg|png|webp|avif)$/i
           .test(inquiry.attachment)) {

        await env.IMAGES.delete(inquiry.attachment);
      }

      await env.IMAGES.delete(key);

      return json({ok:true});
    }

    return error("Няма такава операция.",404);

  } catch(e) {

    console.error("INTER DECOR API:",e);

    if(e instanceof SyntaxError) {
      return error("Невалиден формат на данните.");
    }

    return error(
      "Операцията не беше завършена. Опитайте отново.",
      500
    );
  }
}
