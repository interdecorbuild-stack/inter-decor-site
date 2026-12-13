
export const CMS_VERSION = 2;

export const SECTION_TYPES = [
  "hero",
  "text",
  "image",
  "image-left",
  "image-right",
  "gallery",
  "categories",
  "banner",
  "slider",
  "video",
  "reviews",
  "prices",
  "contact",
  "projects",
  "blog",
  "divider",
  "spacer"
];

export const DEFAULT_CMS = {
  version: CMS_VERSION,
  revision: 0,

  settings: {
    brand: "INTER DECOR",
    subtitle: "ИНТЕРИОРЕН ТЕКСТИЛ",
    logo: "",
    phone: "0877833602",
    email: "interdecorbuild@gmail.com",
    region: "Варна и региона",
    facebook: "",
    instagram: "",
    googleBusiness: "",
    analyticsId: "",
    searchConsole: "",
    siteTitle: "INTER DECOR | Интериорен текстил",
    siteDescription:
      "Пердета, завеси, щори и корнизи по индивидуален проект."
  },

  design: {
    background: "#FBFAF7",
    surface: "#F7F4ED",
    sand: "#E7DED0",
    accent: "#A99579",
    text: "#292923",
    muted: "#777064",
    buttonText: "#FFFFFF",
    headingFont: "Playfair Display",
    bodyFont: "DM Sans",
    buttonRadius: 28,
    imageRadius: 8,
    contentWidth: 1320,
    animations: true,
    stickyHeader: true
  },

  navigation: [
    {id:"home",title:"Начало",url:"/",visible:true,children:[]},
    {id:"curtains",title:"Пердета и завеси",url:"/curtains/",visible:true,children:[]},
    {id:"fabrics",title:"Материи",url:"/fabrics/",visible:true,children:[]},
    {id:"blinds",title:"Щори",url:"/blinds/",visible:true,children:[]},
    {id:"cornices",title:"Корнизи",url:"/cornices/",visible:true,children:[]},
    {id:"projects",title:"Проекти",url:"/projects/",visible:true,children:[]},
    {id:"services",title:"Услуги",url:"/services/",visible:true,children:[]},
    {id:"prices",title:"Ценоразпис",url:"/prices/",visible:true,children:[]},
    {id:"blog",title:"Блог",url:"/blog/",visible:true,children:[]},
    {id:"about",title:"За нас",url:"/about/",visible:true,children:[]},
    {id:"contacts",title:"Контакти",url:"/contacts/",visible:true,children:[]}
  ],

  homepageSections: [],
  pageSections: {},
  banners: [],
  projects: [],
  articles: [],
  media: [],
  categories: [],

  updatedAt: 0
};

const STORAGE_KEY = "cms.json";

const FONTS = [
  "Playfair Display",
  "DM Sans",
  "Cormorant Garamond",
  "Montserrat",
  "Lora",
  "Inter",
  "Arial",
  "Georgia"
];

function fail(message) {
  throw new Error(message);
}

function object(value) {
  if(!value || typeof value !== "object" || Array.isArray(value)) {
    fail("Невалидни данни.");
  }
  return value;
}

function array(value, max = 100) {
  if(!Array.isArray(value) || value.length > max) {
    fail("Невалиден списък или прекалено много записи.");
  }
  return value;
}

function text(value, max = 500) {
  if(value == null) return "";
  if(typeof value !== "string") {
    fail("Очаква се текстова стойност.");
  }
  const result = value.trim();
  if(result.length > max) {
    fail("Текстът е прекалено дълъг.");
  }
  return result;
}

function identifier(value) {
  const id = text(value,100);
  if(!id) return crypto.randomUUID();

  if(!/^[a-zA-Z0-9_-]+$/.test(id)) {
    fail("Невалиден идентификатор.");
  }

  return id;
}

function color(value, fallback) {
  if(value == null || value === "") return fallback;

  if(typeof value !== "string" ||
     !/^#[0-9a-f]{6}$/i.test(value)) {
    fail("Невалиден цвят.");
  }

  return value;
}

function number(value, min, max, fallback) {
  if(value == null || value === "") return fallback;

  const n = Number(value);

  if(!Number.isFinite(n) || n < min || n > max) {
    fail("Невалидна числова стойност.");
  }

  return n;
}

function flag(value, fallback = true) {
  if(value == null) return fallback;
  if(typeof value !== "boolean") {
    fail("Невалидна логическа стойност.");
  }
  return value;
}

function link(value, external = true) {
  const url = text(value,2000);

  if(!url) return "";

  if(/[<>"'\\\s]/.test(url)) {
    fail("Невалиден адрес.");
  }

  if(url.startsWith("/") && !url.startsWith("//")) {
    return url;
  }

  if(external) {
    try {
      const parsed = new URL(url);

      if(parsed.protocol === "https:" &&
         !parsed.username &&
         !parsed.password) {
        return parsed.href;
      }
    } catch {}
  }

  fail("Невалиден адрес на връзката.");
}

function mediaKey(value) {
  const key = text(value,250);

  if(!key) return "";

  if(!/^(projects|media)\/[a-f0-9-]+\.(jpg|png|webp|avif|mp4|webm)$/i.test(key)) {
    fail("Невалиден медиен файл.");
  }

  return key;
}

function imageKey(value) {
  const key = mediaKey(value);

  if(key && !/\.(jpg|png|webp|avif)$/i.test(key)) {
    fail("Избраният файл трябва да бъде снимка.");
  }

  return key;
}

function slug(value) {
  const result = text(value,100).toLowerCase();

  if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(result)) {
    fail("Невалиден адрес.");
  }

  return result;
}

function status(value) {
  if(value == null) return "draft";

  if(!["draft","published"].includes(value)) {
    fail("Невалиден статус.");
  }

  return value;
}

function unique(items, field = "id") {
  const values = items.map(item=>item[field]);

  if(new Set(values).size !== values.length) {
    fail("Открити са дублирани записи.");
  }

  return items;
}

function normalizeSettings(input) {
  const s = object(input);

  const result = {};

  for(const key of Object.keys(DEFAULT_CMS.settings)) {
    result[key] = text(
      s[key] ?? DEFAULT_CMS.settings[key],
      500
    );
  }

  result.logo = imageKey(result.logo);

  for(const key of [
    "facebook",
    "instagram",
    "googleBusiness"
  ]) {
    result[key] = link(result[key]);
  }

  if(result.analyticsId &&
     !/^G-[A-Z0-9]+$/i.test(result.analyticsId)) {
    fail("Невалиден Google Analytics идентификатор.");
  }

  return result;
}

function normalizeDesign(input) {
  const d = object(input);
  const defaults = DEFAULT_CMS.design;

  const result = {};

  for(const key of [
    "background",
    "surface",
    "sand",
    "accent",
    "text",
    "muted",
    "buttonText"
  ]) {
    result[key] = color(d[key],defaults[key]);
  }

  result.headingFont = FONTS.includes(d.headingFont)
    ? d.headingFont
    : defaults.headingFont;

  result.bodyFont = FONTS.includes(d.bodyFont)
    ? d.bodyFont
    : defaults.bodyFont;

  result.buttonRadius = number(
    d.buttonRadius,0,50,defaults.buttonRadius
  );

  result.imageRadius = number(
    d.imageRadius,0,40,defaults.imageRadius
  );

  result.contentWidth = number(
    d.contentWidth,900,1800,defaults.contentWidth
  );

  result.animations = flag(d.animations);
  result.stickyHeader = flag(d.stickyHeader);

  return result;
}

function normalizeNavigation(input, depth = 0) {
  return unique(array(input,40).map(item=>{
    const n = object(item);

    return {
      id: identifier(n.id),
      title: text(n.title,100),
      url: link(n.url),
      visible: flag(n.visible),
      children: depth < 1
        ? normalizeNavigation(n.children || [],depth+1)
        : []
    };
  }));
}

function normalizeItem(input) {
  const i = object(input);

  return {
    id: identifier(i.id),
    title: text(i.title,200),
    subtitle: text(i.subtitle,500),
    content: text(i.content,5000),
    image: imageKey(i.image),
    url: link(i.url),
    price: text(i.price,100),
    author: text(i.author,150),
    rating: number(i.rating,1,5,5)
  };
}

function normalizeSection(input) {
  const s = object(input);

  if(!SECTION_TYPES.includes(s.type)) {
    fail("Непознат тип секция.");
  }

  return {
    id: identifier(s.id),
    type: s.type,
    visible: flag(s.visible),
    title: text(s.title,200),
    subtitle: text(s.subtitle,1000),
    content: text(s.content,20000),
    image: imageKey(s.image),
    video: mediaKey(s.video),
    videoUrl: link(s.videoUrl),
    images: array(s.images || [],100)
      .map(imageKey)
      .filter(Boolean),
    buttonText: text(s.buttonText,100),
    buttonUrl: link(s.buttonUrl),
    background: color(s.background,""),
    textColor: color(s.textColor,""),
    alignment: ["left","center","right"].includes(s.alignment)
      ? s.alignment
      : "left",
    columns: number(s.columns,1,4,3),
    padding: number(s.padding,0,160,60),
    height: number(s.height,100,1000,500),
   
    fullWidth: flag(s.fullWidth,false),
    imageLayout: [
      "single",
      "stack",
      "grid",
      "slider"
    ].includes(s.imageLayout)
      ? s.imageLayout
      : "single",
    imageFit: ["cover","contain"].includes(s.imageFit)
      ? s.imageFit
      : "cover",

    imageScale: number(
      s.imageScale,10,100,100
    ),

    imagePositionX: ["left","center","right"]
      .includes(s.imagePositionX)
      ? s.imagePositionX
      : "center",

    imagePositionY: ["top","center","bottom"]
      .includes(s.imagePositionY)
      ? s.imagePositionY
      : "center",

    autoplay: flag(s.autoplay,false),
    interval: number(s.interval,2000,15000,5000),
    items: unique(
      array(s.items || [],100).map(normalizeItem)
    )
  };
}

function normalizeSections(input) {
  return unique(
    array(input,100).map(normalizeSection)
  );
}

function normalizePageSections(input) {
  const source = object(input);
  const result = Object.create(null);

  if(Object.keys(source).length > 500) {
    fail("Прекалено много страници.");
  }

  for(const [key,value] of Object.entries(source)) {
    if(!/^[a-zA-Z0-9_-]{1,100}$/.test(key) ||
       ["__proto__","constructor","prototype"].includes(key)) {
      fail("Невалиден идентификатор на страница.");
    }

    result[key] = normalizeSections(value);
  }

  return result;
}

function normalizeBanner(input) {
  const b = object(input);

  return {
    id: identifier(b.id),
    title: text(b.title,200),
    content: text(b.content,2000),
    image: imageKey(b.image),
    buttonText: text(b.buttonText,100),
    buttonUrl: link(b.buttonUrl),
    background: color(b.background,""),
    textColor: color(b.textColor,""),
    visible: flag(b.visible),
    status: status(b.status)
  };
}

function normalizeEntry(input) {
  const e = object(input);

  return {
    id: identifier(e.id),
    title: text(e.title,200),
    slug: slug(e.slug),
    subtitle: text(e.subtitle,1000),
    content: text(e.content,50000),
    category: text(e.category,100),
    image: imageKey(e.image),
    images: array(e.images || [],100)
      .map(imageKey)
      .filter(Boolean),
    sections: normalizeSections(e.sections || []),
    seoTitle: text(e.seoTitle,160),
    seoDescription: text(e.seoDescription,320),
    status: status(e.status),
    commentsEnabled:e.commentsEnabled === true,
    createdAt: number(
      e.createdAt,0,8640000000000000,Date.now()
    ),
    updatedAt: number(
      e.updatedAt,0,8640000000000000,Date.now()
    )
  };
}

function normalizeMedia(input) {
  const m = object(input);

  const key = mediaKey(m.key);

  if(!key) fail("Липсва медиен файл.");

  return {
    id: identifier(m.id),
    key,
    title: text(m.title,200),
    description: text(m.description,1000),
    alt: text(m.alt,300),
    category: text(m.category,100),
    type: /\.(mp4|webm)$/i.test(key)
      ? "video"
      : "image",
    createdAt: number(
      m.createdAt,0,8640000000000000,Date.now()
    )
  };
}

export function normalizeCMS(input) {
  const d = object(input);

  const projects = unique(
    array(d.projects || [],500).map(normalizeEntry)
  );

  const articles = unique(
    array(d.articles || [],500).map(normalizeEntry)
  );

  unique(projects,"slug");
  unique(articles,"slug");

  return {
    version: CMS_VERSION,

    revision: number(
      d.revision,0,Number.MAX_SAFE_INTEGER,0
    ),

    settings: normalizeSettings(
      d.settings || DEFAULT_CMS.settings
    ),

    design: normalizeDesign(
      d.design || DEFAULT_CMS.design
    ),

    navigation: normalizeNavigation(
      d.navigation || DEFAULT_CMS.navigation
    ),

    homepageSections: normalizeSections(
      d.homepageSections || []
    ),

    pageSections: normalizePageSections(
      d.pageSections || {}
    ),

    banners: unique(
      array(d.banners || [],200).map(normalizeBanner)
    ),

    projects,
    articles,

    media: unique(
      array(d.media || [],5000).map(normalizeMedia)
    ),

    categories: unique(
      array(d.categories || [],200).map(c=>{
        const item = object(c);

        return {
          id: identifier(item.id),
          title: text(item.title,100),
          slug: slug(item.slug),
          description: text(item.description,1000),
          image: imageKey(item.image)
        };
      })
    ),

    updatedAt: number(
      d.updatedAt,0,8640000000000000,0
    )
  };
}

export async function readCMS(env) {
  const stored = await env.IMAGES.get(STORAGE_KEY);

  if(!stored) {
    return normalizeCMS(
      structuredClone(DEFAULT_CMS)
    );
  }

  return normalizeCMS(await stored.json());
}

export async function saveCMS(env,input) {
  const current = await readCMS(env);

  if(input.revision !== current.revision) {
    fail(
      "Съдържанието е променено. Зареди отново администрацията."
    );
  }

  const next = normalizeCMS(input);

  next.revision = current.revision + 1;
  next.updatedAt = Date.now();

  const content = JSON.stringify(next);

  if(new TextEncoder().encode(content).length > 5000000) {
    fail("Достигнат е максималният размер на CMS данните.");
  }

  await env.IMAGES.put(
    STORAGE_KEY,
    content,
    {
      httpMetadata: {
        contentType: "application/json"
      }
    }
  );

  return next;
}

function publicSections(sections) {
  return sections.filter(s=>s.visible);
}

export async function publicCMS(env) {
  const d = await readCMS(env);

  return {
    version: d.version,
    settings: d.settings,
    design: d.design,

    navigation: d.navigation
      .filter(n=>n.visible)
      .map(n=>({
        ...n,
        children:n.children.filter(c=>c.visible)
      })),

    homepageSections: publicSections(
      d.homepageSections
    ),

    banners: d.banners.filter(
      b=>b.visible && b.status === "published"
    ),

    projects: d.projects
      .filter(p=>p.status === "published")
      .map(p=>({
        ...p,
        sections:publicSections(p.sections)
      })),

    articles: d.articles
      .filter(a=>a.status === "published")
      .map(a=>({
        ...a,
        sections:publicSections(a.sections)
      })),

    categories: d.categories,
    updatedAt: d.updatedAt
  };
}

export async function getPageSections(env,pageId) {
  const d = await readCMS(env);

  return publicSections(
    d.pageSections[pageId] || []
  );
}

export async function createBackup(env) {
  const keys = [
    "cms.json",
    "gallery.json",
    "homepage.json",
    "pages.json"
  ];

  const data = {};

  for(const key of keys) {
    const stored = await env.IMAGES.get(key);

    if(stored) {
      data[key] = await stored.json();
    }
  }

  const id = crypto.randomUUID();

  const backup = {
    id,
    version:CMS_VERSION,
    createdAt:Date.now(),
    data
  };

  await env.IMAGES.put(
    "backups/" + id + ".json",
    JSON.stringify(backup),
    {
      httpMetadata:{
        contentType:"application/json"
      }
    }
  );

  return {
    id,
    createdAt:backup.createdAt
  };
}

export async function listBackups(env) {
  const result = await env.IMAGES.list({
    prefix:"backups/",
    limit:100
  });

  return {
    backups:result.objects.map(item=>({
      id:item.key
        .replace("backups/","")
        .replace(".json",""),
      createdAt:item.uploaded,
      size:item.size
    })),
    truncated:result.truncated
  };
}

export async function readBackup(env,id) {
  if(!/^[a-f0-9-]{36}$/i.test(id)) {
    fail("Невалиден архив.");
  }

  const stored = await env.IMAGES.get(
    "backups/" + id + ".json"
  );

  if(!stored) {
    fail("Архивът не е намерен.");
  }

  return await stored.json();
}

export async function mediaInUse(env,key) {
  const d = await readCMS(env);

  const references = {
    settings:d.settings,
    homepageSections:d.homepageSections,
    pageSections:d.pageSections,
    banners:d.banners,
    projects:d.projects,
    articles:d.articles,
    categories:d.categories
  };

  function contains(value) {
    if(typeof value === "string") {
      return value === key ||
        value === "/media/" + key;
    }

    if(Array.isArray(value)) {
      return value.some(contains);
    }

    if(value && typeof value === "object") {
      return Object.values(value).some(contains);
    }

    return false;
  }

  return contains(references);
}
