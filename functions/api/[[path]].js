
const COOKIE = "id_session";
const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED = new Set(["image/jpeg","image/png","image/webp","image/avif"]);

const HOMEPAGE_DEFAULTS = {
  title: "Елегантност в естествени тонове",
  subtitle: "Индивидуално изработени пердета и завеси, съобразени с интериора и характера на дома.",
  buttonText: "Разгледайте нашите решения",
  buttonUrl: "/curtains/",
  bannerTitle: "Вашият дом. Вашият стил.",
  bannerText: "Текстилни решения, създадени с внимание към всеки детайл.",
  bannerButtonText: "Свържете се с нас",
  bannerButtonUrl: "/contacts/"
};

const HOMEPAGE_LIMITS = {
  title: 120,
  subtitle: 500,
  buttonText: 80,
  buttonUrl: 200,
  bannerTitle: 120,
  bannerText: 500,
  bannerButtonText: 80,
  bannerButtonUrl: 200
};

const PAGE_LIMITS = {
  title: 160,
  slug: 80,
  subtitle: 500,
  content: 20000,
  seoTitle: 160,
  seoDescription: 320
};

const PAGE_LAYOUTS = new Set([
  "standard",
  "product",
  "gallery",
  "blog",
  "contact"
]);

const RESERVED_SLUGS = new Set([
  "api",
  "admin",
  "media",
  "assets",
  "images",
  "fonts",
  "style",
  "scripts"
]);

function json(data, status=200, headers={}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers
    }
  });
}

function safeEqual(a,b) {
  const x = new TextEncoder().encode(String(a));
  const y = new TextEncoder().encode(String(b));
  let diff = x.length ^ y.length;
  const n = Math.max(x.length,y.length);

  for(let i=0;i<n;i++) {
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

async function sign(value, secret) {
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

async function validSession(request, env) {
  const raw = request.headers.get("Cookie") || "";
  const token = raw.split(";")
    .map(x=>x.trim())
    .find(x=>x.startsWith(COOKIE+"="))
    ?.slice(COOKIE.length+1);

  if(!token) return false;

  const [payload,mac] = token.split(".");
  if(!payload || !mac) return false;

  let data;

  try {
    data = JSON.parse(
      atob(payload.replace(/-/g,"+").replace(/_/g,"/") +
      "=".repeat((4-payload.length%4)%4))
    );
  } catch {
    return false;
  }

  if(!data.exp || data.exp < Date.now()) return false;

  return safeEqual(await sign(payload,env.SESSION_SECRET),mac);
}

function cookie(value, maxAge) {
  return `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}

async function readGallery(env) {
  const obj = await env.IMAGES.get("gallery.json");

  if(!obj) return {photos:[]};

  try {
    return await obj.json();
  } catch {
    return {photos:[]};
  }
}

async function saveGallery(env,data) {
  await env.IMAGES.put(
    "gallery.json",
    JSON.stringify(data),
    {httpMetadata:{contentType:"application/json"}}
  );
}

async function readHomepage(env) {
  const obj = await env.IMAGES.get("homepage.json");

  if(!obj) return {...HOMEPAGE_DEFAULTS};

  try {
    const data = await obj.json();
    return {...HOMEPAGE_DEFAULTS,...data};
  } catch {
    return {...HOMEPAGE_DEFAULTS};
  }
}

async function saveHomepage(env,data) {
  await env.IMAGES.put(
    "homepage.json",
    JSON.stringify(data),
    {httpMetadata:{contentType:"application/json"}}
  );
}

async function readPages(env) {
  const obj = await env.IMAGES.get("pages.json");

  if(!obj) return {pages:[]};

  try {
    const data = await obj.json();

    if(!data || !Array.isArray(data.pages)) {
      return {pages:[]};
    }

    return {
      ...data,
      pages: data.pages.map(page => ({
        ...page,
        layout: PAGE_LAYOUTS.has(page.layout)
          ? page.layout
          : "standard",
        heroImage: typeof page.heroImage === "string"
          ? page.heroImage
          : ""
      }))
    };

  } catch {
    return {pages:[]};
  }
}

async function savePages(env,data) {
  await env.IMAGES.put(
    "pages.json",
    JSON.stringify(data),
    {httpMetadata:{contentType:"application/json"}}
  );
}

function safeInternalUrl(value) {
  const url = String(value || "").trim();

  if(!url.startsWith("/") || url.startsWith("//")) {
    return false;
  }

  if(/[<>"'\\\s]/.test(url)) {
    return false;
  }

  return true;
}

function validSlug(value) {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) &&
    !RESERVED_SLUGS.has(value);
}

function checkOrigin(request) {
  const origin = request.headers.get("Origin");

  if(!origin) return false;

  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

export async function onRequest({request,env}) {
  if(!env.IMAGES || !env.ADMIN_PASSWORD || !env.SESSION_SECRET) {
    return json({error:"Сайтът не е конфигуриран."},503);
  }

  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/,"") || "/";

  if(request.method === "POST" && !checkOrigin(request)) {
    return json({error:"Невалидна заявка."},403);
  }

  // ВХОД
  if(path === "/api/login" && request.method === "POST") {
    const body = await request.json().catch(()=>({}));

    if(!safeEqual(body.password || "",env.ADMIN_PASSWORD)) {
      return json({error:"Грешна парола."},401);
    }

    const payload = b64u(new TextEncoder().encode(
      JSON.stringify({exp:Date.now()+8*60*60*1000})
    ));

    const token = payload + "." + await sign(payload,env.SESSION_SECRET);

    return json({ok:true},200,{
      "set-cookie":cookie(token,8*60*60)
    });
  }

  // ИЗХОД
  if(path === "/api/logout" && request.method === "POST") {
    if(!await validSession(request,env)) {
      return json({error:"Неоторизиран достъп."},401);
    }

    return json({ok:true},200,{"set-cookie":cookie("",0)});
  }

  // ПУБЛИЧНИ НАСТРОЙКИ НА НАЧАЛНАТА СТРАНИЦА
  if(path === "/api/homepage" && request.method === "GET") {
    return json(await readHomepage(env));
  }

  // ПУБЛИЧНА ГАЛЕРИЯ
  if(path === "/api/photos" && request.method === "GET") {
    return json(await readGallery(env),200,{"cache-control":"no-store"});
  }

  // ПУБЛИЧНО ЗАРЕЖДАНЕ НА ЕДНА ПУБЛИКУВАНА СТРАНИЦА
  if(path === "/api/page" && request.method === "GET") {
    const slug = String(url.searchParams.get("slug") || "").trim();
    const data = await readPages(env);

    const page = data.pages.find(p =>
      p.slug === slug && p.status === "published"
    );

    if(!page) {
      return json({error:"Страницата не е намерена."},404);
    }

    return json(page);
  }

  // ОТТУК НАДОЛУ СЕ ИЗИСКВА АДМИНИСТРАТОРСКА СЕСИЯ
  if(!await validSession(request,env)) {
    return json({error:"Неоторизиран достъп."},401);
  }

  // ЗАПАЗВАНЕ НА НАСТРОЙКИТЕ НА НАЧАЛНАТА СТРАНИЦА
  if(path === "/api/homepage" && request.method === "POST") {
    const body = await request.json().catch(()=>null);

    if(!body || typeof body !== "object" || Array.isArray(body)) {
      return json({error:"Невалидни настройки."},400);
    }

    const data = await readHomepage(env);

    for(const [field,limit] of Object.entries(HOMEPAGE_LIMITS)) {
      if(!Object.prototype.hasOwnProperty.call(body,field)) continue;

      if(typeof body[field] !== "string") {
        return json({error:"Невалидна стойност за поле: "+field},400);
      }

      const value = body[field].trim();

      if(value.length > limit) {
        return json({error:"Текстът е прекалено дълъг: "+field},400);
      }

      if(
        (field === "buttonUrl" || field === "bannerButtonUrl") &&
        !safeInternalUrl(value)
      ) {
        return json({
          error:"Бутоните трябва да водят към вътрешна страница на сайта."
        },400);
      }

      data[field] = value;
    }

    await saveHomepage(env,data);
    return json({ok:true,homepage:data});
  }

  // СПИСЪК НА ВСИЧКИ СТРАНИЦИ
  if(path === "/api/pages" && request.method === "GET") {
    const data = await readPages(env);
    return json(data);
  }

  // СЪЗДАВАНЕ И РЕДАКТИРАНЕ НА СТРАНИЦА
  if(path === "/api/pages/save" && request.method === "POST") {
    const body = await request.json().catch(()=>null);

    if(!body || typeof body !== "object" || Array.isArray(body)) {
      return json({error:"Невалидни данни за страницата."},400);
    }

    const page = {};

    for(const [field,limit] of Object.entries(PAGE_LIMITS)) {
      const value = body[field] == null ? "" : body[field];

      if(typeof value !== "string") {
        return json({error:"Невалидна стойност за поле: "+field},400);
      }

      page[field] = value.trim();

      if(page[field].length > limit) {
        return json({error:"Полето е прекалено дълго: "+field},400);
      }
    }

    if(!page.title) {
      return json({error:"Въведи заглавие на страницата."},400);
    }

    if(!validSlug(page.slug)) {
      return json({
        error:"Адресът трябва да съдържа малки латински букви, цифри и тирета. Не използвай запазени адреси."
      },400);
    }

    if(!["draft","published"].includes(body.status)) {
      return json({error:"Избери валиден статус."},400);
    }

    const data = await readPages(env);
    const id = typeof body.id === "string" ? body.id : "";
    const existingIndex = id
      ? data.pages.findIndex(p=>p.id===id)
      : -1;

    const duplicate = data.pages.find(p =>
      p.slug === page.slug && p.id !== id
    );

    if(duplicate) {
      return json({error:"Вече има страница с този адрес."},409);
    }

    // НОВИ ВИЗУАЛНИ НАСТРОЙКИ
    const previous = existingIndex >= 0
      ? data.pages[existingIndex]
      : {};

    const layout = body.layout ?? previous.layout ?? "standard";

    let heroImage = body.heroImage ?? previous.heroImage ?? "";

    if(!PAGE_LAYOUTS.has(layout)) {
      return json({error:"Невалидно оформление."},400);
    }

    if(typeof heroImage !== "string") {
      return json({error:"Невалидна водеща снимка."},400);
    }

    if(heroImage) {
      const gallery = await readGallery(env);

      const imageExists = gallery.photos.some(
        p => p.key === heroImage
      );

      if(!imageExists) {
        if(body.heroImage === undefined) {
          heroImage = "";
        } else {
          return json({
            error:"Избраната снимка не съществува."
          },400);
        }
      }
    }

    page.layout = layout;
    page.heroImage = heroImage;

    const now = Date.now();

    const savedPage = {
      ...previous,
      id: existingIndex >= 0 ? id : crypto.randomUUID(),
      ...page,
      status:body.status,
      createdAt:existingIndex >= 0
        ? data.pages[existingIndex].createdAt || now
        : now,
      updatedAt:now
    };

    if(existingIndex >= 0) {
      data.pages[existingIndex] = savedPage;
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
  if(path === "/api/pages/delete" && request.method === "POST") {
    const body = await request.json().catch(()=>({}));

    if(typeof body.id !== "string" || !body.id) {
      return json({error:"Липсва идентификатор на страницата."},400);
    }

    const data = await readPages(env);
    const index = data.pages.findIndex(p=>p.id===body.id);

    if(index < 0) {
      return json({error:"Страницата не е намерена."},404);
    }

    data.pages.splice(index,1);
    await savePages(env,data);

    return json({ok:true,pages:data.pages});
  }

  // КАЧВАНЕ НА СНИМКИ
  if(path === "/api/photos" && request.method === "POST") {
    const form = await request.formData();
    const file = form.get("image");
    const title = String(form.get("title") || "").slice(0,120);
    const description = String(form.get("description") || "").slice(0,500);

    if(!(file instanceof File) || !ALLOWED.has(file.type) ||
       file.size > MAX_BYTES || file.size === 0) {
      return json({
        error:"Използвай JPG, PNG, WEBP или AVIF до 10 MB."
      },400);
    }

    const id = crypto.randomUUID();

    const ext = ({
      "image/jpeg":"jpg",
      "image/png":"png",
      "image/webp":"webp",
      "image/avif":"avif"
    })[file.type];

    const key = `projects/${id}.${ext}`;

    await env.IMAGES.put(key,file.stream(),{
      httpMetadata:{
        contentType:file.type,
        cacheControl:"public, max-age=31536000, immutable"
      }
    });

    const data = await readGallery(env);

    data.photos.push({
      id,
      key,
      title,
      description,
      featured:data.photos.length===0,
      createdAt:Date.now()
    });

    await saveGallery(env,data);
    return json({ok:true,photos:data.photos});
  }

  // РЕДАКТИРАНЕ НА ТЕКСТА КЪМ СНИМКА
  if(path === "/api/photos/update" && request.method === "POST") {
    const body = await request.json().catch(()=>({}));
    const data = await readGallery(env);
    const p = data.photos.find(x=>x.id===body.id);

    if(!p) return json({error:"Снимката не е намерена."},404);

    p.title = String(body.title || "").slice(0,120);
    p.description = String(body.description || "").slice(0,500);

    await saveGallery(env,data);
    return json({ok:true,photos:data.photos});
  }

  // ПРЕНАРЕЖДАНЕ НА СНИМКИТЕ
  if(path === "/api/photos/reorder" && request.method === "POST") {
    const body = await request.json().catch(()=>({}));
    const data = await readGallery(env);

    if(!Array.isArray(body.ids) || body.ids.length !== data.photos.length) {
      return json({error:"Невалиден ред."},400);
    }

    const map = new Map(data.photos.map(p=>[p.id,p]));

    if(body.ids.some(id=>!map.has(id)) ||
       new Set(body.ids).size !== data.photos.length) {
      return json({error:"Невалиден ред."},400);
    }

    data.photos = body.ids.map(id=>map.get(id));
    await saveGallery(env,data);

    return json({ok:true});
  }

  // ИЗБОР НА ВОДЕЩА СНИМКА ЗА НАЧАЛНАТА СТРАНИЦА
  if(path === "/api/photos/featured" && request.method === "POST") {
    const body = await request.json().catch(()=>({}));
    const data = await readGallery(env);

    if(!data.photos.some(p=>p.id===body.id)) {
      return json({error:"Снимката не е намерена."},404);
    }

    data.photos.forEach(p=>p.featured = p.id === body.id);

    await saveGallery(env,data);
    return json({ok:true});
  }

  // ИЗТРИВАНЕ НА СНИМКА
  if(path === "/api/photos/delete" && request.method === "POST") {
    const body = await request.json().catch(()=>({}));
    const data = await readGallery(env);
    const i = data.photos.findIndex(p=>p.id===body.id);

    if(i < 0) return json({error:"Снимката не е намерена."},404);

    const photo = data.photos[i];

    // ПРОВЕРКА ДАЛИ СНИМКАТА СЕ ИЗПОЛЗВА В СТРАНИЦА
    const pagesData = await readPages(env);

    const usedInPages = pagesData.pages.filter(
      page => page.heroImage === photo.key
    );

    if(usedInPages.length > 0) {
      return json({
        error:"Снимката се използва като водеща в следните страници: " +
          usedInPages.map(page => page.title).join(", ") +
          ". Първо премахни снимката от съответните страници."
      },409);
    }

    const [p] = data.photos.splice(i,1);
    await env.IMAGES.delete(p.key);

    if(p.featured && data.photos.length) {
      data.photos[0].featured = true;
    }

    await saveGallery(env,data);
    return json({ok:true,photos:data.photos});
  }

  return json({error:"Няма такава операция."},404);
}
