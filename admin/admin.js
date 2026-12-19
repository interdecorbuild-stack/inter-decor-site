"use strict";

const $ = id => document.getElementById(id);

const state = {
  cms: null,
  pages: [],
  photos: [],
  media: [],
  inquiries: [],
  backups: [],
  homepage: {},
  active: "dashboard",
  pageId: "",
  busy: false
};

const MODULES = {
  dashboard: "Административно табло",
  homepage: "Начална страница",
  pages: "Страници",
  media: "Медия библиотека",
  banners: "Банери и слайдери",
  projects: "Проекти",
  blog: "Блог",
  navigation: "Навигация",
  design: "Дизайн",
  seo: "SEO оптимизация",
  inquiries: "Запитвания",
  settings: "Настройки",
  backups: "Резервни копия"
};

const SECTION_TYPES = {
  hero: "Водеща секция",
  text: "Текст",
  image: "Снимка",
  "image-left": "Снимка вляво и текст",
  "image-right": "Снимка вдясно и текст",
  gallery: "Галерия",
  categories: "Категории",
  banner: "Банер",
  slider: "Слайдер",
  video: "Видео",
  reviews: "Отзиви",
  prices: "Ценоразпис",
  contact: "Контактна форма",
  projects: "Проекти",
  blog: "Статии",
  divider: "Разделител",
  spacer: "Празно пространство"
};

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

function uid() {
  return crypto.randomUUID();
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function node(tag, className = "", text = "") {
  const el = document.createElement(tag);

  if(className) el.className = className;
  if(text !== "") el.textContent = text;

  return el;
}

function button(text, action, style = "") {
  const el = node(
    "button",
    "btn " + style,
    text
  );

  el.type = "button";
  el.onclick = action;

  return el;
}

function panel(title) {
  const el = node("section","panel");

  if(title) {
    el.append(node("h2","",title));
  }

  return el;
}

function empty(text) {
  return node("div","empty-state",text);
}

function actions(...items) {
  const el = node("div","actions");
  el.append(...items);
  return el;
}

function heading(title, description = "") {
  const el = node("div","module-heading");

  el.append(node("h1","",title));

  if(description) {
    el.append(node("p","",description));
  }

  return el;
}

function field(label, value, change, options = {}) {
  const wrap = node("label","field");

  wrap.append(node("span","",label));

  let input;

  if(options.type === "textarea") {

    input = document.createElement("textarea");

  } else if(options.choices) {

    input = document.createElement("select");

    Object.entries(options.choices).forEach(
      ([key,title]) => {
        input.add(new Option(title,key));
      }
    );

  } else {

    input = document.createElement("input");
    input.type = options.type || "text";

  }

  if(options.maxLength) {
    input.maxLength = options.maxLength;
  }

  if(options.min !== undefined) {
    input.min = options.min;
  }

  if(options.max !== undefined) {
    input.max = options.max;
  }

  if(options.placeholder) {
    input.placeholder = options.placeholder;
  }

  input.value = value ?? "";

  input.addEventListener("input",() => {

    const next = options.type === "number"
      ? Number(input.value)
      : input.value;

    change(next);
  });

  wrap.append(input);

  if(options.note) {
    wrap.append(node("small","",options.note));
  }

  return wrap;
}

function checkbox(label,value,change) {
  const wrap = node("label","checkbox-row");

  const input = document.createElement("input");
  input.type = "checkbox";
  input.checked = Boolean(value);

  input.onchange = () => change(input.checked);

  wrap.append(input,node("span","",label));

  return wrap;
}

function toast(message,error = false) {
  document.querySelectorAll(".toast")
    .forEach(el => el.remove());

  const el = node(
    "div",
    "toast " + (error ? "error" : "success"),
    message
  );

  el.setAttribute("role","status");

  document.body.append(el);

  setTimeout(() => el.remove(),4500);
}

async function api(url,options = {}) {

  const response = await fetch(url,{
    credentials:"same-origin",
    cache:"no-store",
    ...options
  });

  const data = await response.json().catch(
    () => null
  );

  if(!response.ok) {

    if(response.status === 401 &&
       url !== "/api/login") {
      showLogin();
    }

    throw new Error(
      data?.error ||
      "Грешка при комуникацията със сървъра."
    );
  }

  if(data === null) {
    throw new Error("Невалиден отговор.");
  }

  return data;
}

function post(url,data = {}) {
  return api(url,{
    method:"POST",
    headers:{
      "content-type":"application/json"
    },
    body:JSON.stringify(data)
  });
}

async function run(action) {

  if(state.busy) return;

  state.busy = true;

  try {
    await action();
  } catch(error) {
    toast(error.message,true);
  } finally {
    state.busy = false;
  }
}

function showLogin() {
  $("loginScreen").classList.remove("hidden");
  $("adminShell").classList.add("hidden");
}

function showAdmin() {
  $("loginScreen").classList.add("hidden");
  $("adminShell").classList.remove("hidden");
}

async function loadData() {

  const [
    cms,
    pages,
    photos,
    media,
    homepage
  ] = await Promise.all([
    api("/api/cms"),
    api("/api/pages"),
    api("/api/photos"),
    api("/api/media"),
    api("/api/homepage")
  ]);

  state.cms = cms;
  state.pages = pages.pages || [];
  state.photos = photos.photos || [];
  state.media = media.media || [];
  state.homepage = homepage;
}

async function saveCMS(refresh = false) {

  const result = await post(
    "/api/cms/save",
    state.cms
  );

  state.cms = result.cms;

  toast("Промените са запазени.");

  if(refresh) render();
}

async function refreshCMS() {
  state.cms = await api("/api/cms");
}

async function refreshMedia() {

  const [media,photos] = await Promise.all([
    api("/api/media"),
    api("/api/photos")
  ]);

  state.media = media.media || [];
  state.photos = photos.photos || [];
}

function mediaUrl(key) {

  if(!/^(projects|media)\/[a-f0-9-]+\.(jpg|png|webp|avif|mp4|webm)$/i.test(key || "")) {
    return "";
  }

  return "/media/" + key;
}

function mediaPreview(key) {

  const url = mediaUrl(key);

  if(!url) {
    return empty("Няма избрана медия.");
  }

  if(/\.(mp4|webm)$/i.test(key)) {

    const video = node("video","media-preview");

    video.src = url;
    video.controls = true;
    video.preload = "metadata";

    return video;
  }

  const image = node("img","media-preview");

  image.src = url;
  image.alt = "Преглед на изображението";
  image.loading = "lazy";

  return image;
}

function mediaField(label,value,change,video = false) {

  const wrap = node("div");

  const choices = {
    "":"Без избран файл"
  };

  state.media.forEach(item => {

    const isVideo = /\.(mp4|webm)$/i.test(
      item.key || ""
    );

    if(isVideo === video) {
      choices[item.key] = item.title || item.key;
    }
  });

  if(value && !choices[value]) {
    choices[value] = "Запазен файл";
  }

  const preview = node("div");

  preview.append(mediaPreview(value));

  wrap.append(
    field(label,value,next => {
      change(next);
      preview.replaceChildren(
        mediaPreview(next)
      );
    },{choices}),
    preview
  );

  return wrap;
}

function moveItem(list,index,direction) {

  const next = index + direction;

  if(next < 0 || next >= list.length) {
    return;
  }

  [list[index],list[next]] =
    [list[next],list[index]];
}

function saveButton() {
  return button(
    "Запази промените",
    () => run(() => saveCMS(true))
  );
}

function moduleRoot() {
  return $("moduleContent");
}

async function openModule(name) {

  if(!MODULES[name]) return;

  state.active = name;

  $("topbarTitle").textContent = MODULES[name];

  document.querySelectorAll("[data-module]")
    .forEach(el => {

      el.classList.toggle(
        "active",
        el.dataset.module === name
      );
    });

  $("sidebar").classList.remove("open");

  try {

    if(name === "inquiries") {
      const result = await api("/api/inquiries");
      state.inquiries = result.inquiries || [];
    }

    if(name === "backups") {
      const result = await api("/api/backups");
      state.backups = result.backups || [];
    }

    render();

    window.scrollTo({
      top:0,
      behavior:"smooth"
    });

  } catch(error) {
    toast(error.message,true);
  }
}

function render() {

  const root = moduleRoot();

  root.replaceChildren();

  const renderers = {
    dashboard:renderDashboard,
    homepage:renderHomepage,
    pages:renderPages,
    media:renderMedia,
    banners:renderBanners,
    projects:() => renderEntries("projects"),
    blog:() => renderEntries("articles"),
    navigation:renderNavigation,
    design:renderDesign,
    seo:renderSEO,
    inquiries:renderInquiries,
    settings:renderSettings,
    backups:renderBackups
  };

  renderers[state.active]?.(root);
}

/* АДМИНИСТРАТИВНО ТАБЛО */

function renderDashboard(root) {

  root.append(
    heading(
      "Управление на сайта",
      "INTER DECOR — система за управление на съдържанието."
    )
  );

  const stats = node("div","stats-grid");

  [
    ["Страници",state.pages.length,"pages"],
    ["Медийни файлове",state.media.length,"media"],
    ["Проекти",state.cms.projects.length,"projects"],
    ["Статии",state.cms.articles.length,"blog"]
  ].forEach(([title,value,module]) => {

    const card = node("div","stat-card");

    card.append(
      node("div","stat-label",title),
      node("strong","stat-value",String(value)),
      button(
        "Управление →",
        () => openModule(module),
        "secondary small"
      )
    );

    stats.append(card);
  });

  root.append(stats);

  const grid = node("div","grid-2");
  const quick = panel("Бързи действия");

  [
    ["Редактирай началната страница","homepage"],
    ["Качи снимка или видео","media"],
    ["Създай страница","pages"],
    ["Добави проект","projects"],
    ["Напиши статия","blog"],
    ["Промени дизайна","design"]
  ].forEach(([title,module]) => {

    const el = node(
      "button",
      "quick-action",
      title + " →"
    );

    el.onclick = () => openModule(module);

    quick.append(el);
  });

  const system = panel("Система");

  system.append(
    node("p","success","● CMS версия 2.0"),
    node("p","","Cloudflare R2"),
    node(
      "p",
      "muted",
      "Ревизия: " + state.cms.revision
    ),
    button(
      "Създай резервно копие",
      () => run(createBackup)
    )
  );

  grid.append(quick,system);
  root.append(grid);
}

/* НАЧАЛНА СТРАНИЦА */

function renderHomepage(root) {

  root.append(
    heading(
      "Начална страница",
      "Управление на текстове, банери и визуални секции."
    )
  );

  const legacy = panel("Основни текстове");

  const labels = {
    title:"Основно заглавие",
    subtitle:"Подзаглавие",
    buttonText:"Текст на бутона",
    buttonUrl:"Адрес на бутона",
    bannerTitle:"Заглавие на банера",
    bannerText:"Текст на банера",
    bannerButtonText:"Бутон на банера",
    bannerButtonUrl:"Адрес на бутона"
  };

  Object.entries(labels).forEach(([key,label]) => {

    legacy.append(
      field(
        label,
        state.homepage[key],
        value => state.homepage[key] = value,
        {
          type:key === "subtitle" ||
            key === "bannerText"
              ? "textarea"
              : "text"
        }
      )
    );
  });

  legacy.append(
    button(
      "Запази основните текстове",
      () => run(async () => {

        const result = await post(
          "/api/homepage",
          state.homepage
        );

        state.homepage =
          result.homepage || state.homepage;

        toast("Текстовете са запазени.");
      })
    )
  );

  root.append(legacy);
  
  /* ПРОДУКТОВИ КАТЕГОРИИ */

  const categoryPanel = panel("Продуктови категории");

  categoryPanel.append(
    node(
      "p",
      "section-note",
      "Избери снимки и редактирай съдържанието на четирите продуктови категории."
    )
  );

  const categoryDefaults = [
    {
      slug:"curtains",
      title:"Пердета и завеси",
      description:"Индивидуална изработка и завършена визия за прозореца."
    },
    {
      slug:"fabrics",
      title:"Платове и десени",
      description:"Разнообразие от материи, цветове и текстури."
    },
    {
      slug:"blinds",
      title:"Щори",
      description:"Функционални решения за светлина и уединение."
    },
    {
      slug:"cornices",
      title:"Корнизи и аксесоари",
      description:"Системи за окачване и внимателно подбрани детайли."
    }
  ];

  const categoryDrafts = categoryDefaults.map(defaults => {

    const existing = state.cms.categories.find(
      item => item.slug === defaults.slug
    );

    return existing ? clone(existing) : {
      id:uid(),
      slug:defaults.slug,
      title:defaults.title,
      description:defaults.description,
      image:""
    };

  });

  const categoryGrid = node("div","grid-2");

  categoryDrafts.forEach((category,index) => {

    const card = panel(categoryDefaults[index].title);

    card.append(
      field(
        "Заглавие",
        category.title,
        value => category.title = value
      ),

      field(
        "Описание",
        category.description,
        value => category.description = value,
        {type:"textarea"}
      ),

      mediaField(
        "Снимка на категорията",
        category.image,
        value => category.image = value
      )
    );

    categoryGrid.append(card);

  });

  categoryPanel.append(
    categoryGrid,

    button(
      "Запази продуктовите категории",
      () => run(async () => {

        const slugs = categoryDrafts.map(
          item => item.slug
        );

        state.cms.categories = [
          ...state.cms.categories.filter(
            item => !slugs.includes(item.slug)
          ),
          ...clone(categoryDrafts)
        ];

        await saveCMS(true);

      })
    )
  );

  root.append(categoryPanel);

  /* КРАЙ НА ПРОДУКТОВИТЕ КАТЕГОРИИ */


  const visual = panel("Визуални секции");

  visual.append(
    sectionEditor(state.cms.homepageSections),
    saveButton()
  );

  root.append(visual);
}

/* ВИЗУАЛЕН РЕДАКТОР */

function newSection(type) {

  return {
    id:uid(),
    type,
    visible:true,
    title:"",
    subtitle:"",
    content:"",
    image:"",
    video:"",
    videoUrl:"",
    images:[],
    buttonText:"",
    buttonUrl:"",
    background:"",
    textColor:"",
    alignment:"left",
    columns:3,
    padding:48,
    height:400,
    fullWidth:false,
    autoplay:false,
    interval:5000,
    items:[]
  };
}

function sectionEditor(list) {

  const container = node("div");
  const cards = node("div","section-list");

  function draw() {

    cards.replaceChildren();

    if(!list.length) {
      cards.append(
        empty("Добави първата визуална секция.")
      );
    }

    list.forEach((section,index) => {

      const card = node("article","section-card");

      if(!section.visible) {
        card.classList.add("is-hidden");
      }

      const header = node("div","section-header");

      header.append(
        node(
          "strong",
          "",
          (index + 1) + ". " +
          (SECTION_TYPES[section.type] || section.type)
        )
      );

      const body = node("div","section-body");

      body.hidden = true;

      header.append(
        actions(
          button("Редактирай",() => {
            body.hidden = !body.hidden;
          },"secondary small"),

          button("↑",() => {
            moveItem(list,index,-1);
            draw();
          },"secondary small"),

          button("↓",() => {
            moveItem(list,index,1);
            draw();
          },"secondary small"),

          button("Копирай",() => {

            const copy = clone(section);
            copy.id = uid();

            list.splice(index + 1,0,copy);

            draw();
          },"secondary small"),

          button("Изтрий",() => {

            if(confirm("Да изтрия ли секцията?")) {
              list.splice(index,1);
              draw();
            }
          },"danger small")
        )
      );

      body.append(
        checkbox(
          "Показвай секцията в сайта",
          section.visible,
          value => {
            section.visible = value;
            card.classList.toggle(
              "is-hidden",
              !value
            );
          }
        ),

        field(
          "Тип секция",
          section.type,
          value => section.type = value,
          {choices:SECTION_TYPES}
        ),

        field(
          "Заглавие",
          section.title,
          value => section.title = value
        ),

        field(
          "Подзаглавие",
          section.subtitle,
          value => section.subtitle = value
        ),

        field(
          "Съдържание",
          section.content,
          value => section.content = value,
          {type:"textarea"}
        ),

        mediaField(
          "Основна снимка",
          section.image,
          value => section.image = value
        ),

        mediaField(
          "Видео файл",
          section.video,
          value => section.video = value,
          true
        ),

        field(
          "Външен адрес на видео",
          section.videoUrl,
          value => section.videoUrl = value
        ),

        galleryPicker(section.images),

        field(
          "Текст на бутона",
          section.buttonText,
          value => section.buttonText = value
        ),

        field(
          "Адрес на бутона",
          section.buttonUrl,
          value => section.buttonUrl = value
        )
      );

      const visual = node("div","visual-settings");

      visual.append(
        node("h3","","Визуални настройки"),

        field(
          "Цвят на фона",
          section.background || "#FBFAF7",
          value => section.background = value,
          {type:"color"}
        ),

        field(
          "Цвят на текста",
          section.textColor || "#292923",
          value => section.textColor = value,
          {type:"color"}
        ),

        field(
          "Подравняване",
          section.alignment,
          value => section.alignment = value,
          {
            choices:{
              left:"Вляво",
              center:"Центрирано",
              right:"Вдясно"
            }
          }
        ),

        field(
          "Брой колони",
          section.columns,
          value => section.columns = value,
          {type:"number",min:1,max:4}
        ),

        field(
          "Вътрешно отстояние",
          section.padding,
          value => section.padding = value,
          {type:"number",min:0,max:160}
        ),

        field(
          "Височина",
          section.height,
          value => section.height = value,
          {type:"number",min:100,max:1000}
        ),

        checkbox(
          "Пълна ширина",
          section.fullWidth,
          value => section.fullWidth = value
        ),

        checkbox(
          "Автоматично възпроизвеждане",
          section.autoplay,
          value => section.autoplay = value
        ),

        field(
          "Интервал на слайдера (ms)",
          section.interval,
          value => section.interval = value,
          {type:"number",min:2000,max:15000}
        )
      );

      body.append(
        visual,
        itemEditor(section.items)
      );

      card.append(header,body);
      cards.append(card);
    });
  }

  const select = document.createElement("select");

  Object.entries(SECTION_TYPES).forEach(
    ([key,title]) => {
      select.add(new Option(title,key));
    }
  );

  container.append(
    cards,
    actions(
      select,
      button("+ Добави секция",() => {

        list.push(newSection(select.value));
        draw();
      })
    )
  );

  draw();

  return container;
}

function galleryPicker(images) {

  const wrap = node("div","visual-settings");

  wrap.append(
    node("h3","","Снимки в галерията")
  );

  state.media.filter(item =>
    /\.(jpg|png|webp|avif)$/i.test(item.key || "")
  ).forEach(item => {

    wrap.append(
      checkbox(
        item.title || item.key,
        images.includes(item.key),
        checked => {

          const index = images.indexOf(item.key);

          if(checked && index === -1) {
            images.push(item.key);
          }

          if(!checked && index !== -1) {
            images.splice(index,1);
          }
        }
      )
    );
  });

  return wrap;
}

function itemEditor(items) {

  const wrap = node("div","visual-settings");

  function draw() {

    wrap.replaceChildren(
      node("h3","","Елементи на секцията")
    );

    items.forEach((item,index) => {

      const box = panel("Елемент " + (index + 1));

      [
        ["title","Заглавие"],
        ["subtitle","Подзаглавие"],
        ["content","Описание"],
        ["url","Адрес"],
        ["price","Цена"],
        ["author","Автор"]
      ].forEach(([key,label]) => {

        box.append(
          field(
            label,
            item[key],
            value => item[key] = value,
            {
              type:key === "content"
                ? "textarea"
                : "text"
            }
          )
        );
      });

      box.append(
        mediaField(
          "Снимка",
          item.image,
          value => item.image = value
        ),

        field(
          "Оценка",
          item.rating || 5,
          value => item.rating = value,
          {type:"number",min:1,max:5}
        ),

        button("Изтрий елемента",() => {

          items.splice(index,1);
          draw();

        },"danger small")
      );

      wrap.append(box);
    });

    wrap.append(
      button("+ Добави елемент",() => {

        items.push({
          id:uid(),
          title:"",
          subtitle:"",
          content:"",
          image:"",
          url:"",
          price:"",
          author:"",
          rating:5
        });

        draw();
      },"secondary")
    );
  }

  draw();

  return wrap;
}

/* СТРАНИЦИ */

function renderPages(root) {

  root.append(
    heading(
      "Страници",
      "Създаване, редактиране и публикуване."
    )
  );

  const list = panel("Всички страници");

  list.append(
    button("+ Нова страница",() => {
      state.pageId = "";
      drawPageEditor(null);
    })
  );

  state.pages.forEach(page => {

    const row = node("div","page-item");
    const info = node("div");

    info.append(
      node("strong","",page.title),
      node("small","","/" + page.slug + "/"),
      node(
        "div",
        "page-status",
        page.status === "published"
          ? "Публикувана"
          : "Чернова"
      )
    );

    const controls = actions(
      button("Редактирай",() => {
        state.pageId = page.id;
        drawPageEditor(page);
      },"secondary")
    );

    if(page.status === "published") {

      controls.append(
        button("Преглед",() => {

          window.open(
            "/" + page.slug + "/",
            "_blank",
            "noopener,noreferrer"
          );

        },"outline")
      );
    }

    row.append(info,controls);
    list.append(row);
  });

  const editor = node("div");
  editor.id = "pageEditorArea";

  root.append(list,editor);

  function drawPageEditor(original) {

    const page = original ? clone(original) : {
      id:"",
      title:"",
      slug:"",
      subtitle:"",
      content:"",
      seoTitle:"",
      seoDescription:"",
      status:"draft",
      layout:"standard",
      heroImage:""
    };

    editor.replaceChildren();

    const box = panel(
      page.id ? "Редактиране" : "Нова страница"
    );

    [
      ["title","Заглавие"],
      ["slug","Адрес на страницата"],
      ["subtitle","Подзаглавие"],
      ["content","Основно съдържание"],
      ["seoTitle","SEO заглавие"],
      ["seoDescription","SEO описание"]
    ].forEach(([key,label]) => {

      box.append(
        field(
          label,
          page[key],
          value => page[key] = value,
          {
            type:[
              "subtitle",
              "content",
              "seoDescription"
            ].includes(key)
              ? "textarea"
              : "text"
          }
        )
      );
    });

    box.append(
      field(
        "Оформление",
        page.layout,
        value => page.layout = value,
        {
          choices:{
            standard:"Стандартно",
            product:"Продуктово",
            gallery:"Галерия",
            blog:"Блог",
            contact:"Контакти"
          }
        }
      ),

      mediaField(
        "Водеща снимка",
        page.heroImage,
        value => page.heroImage = value
      ),

      field(
        "Статус",
        page.status,
        value => page.status = value,
        {
          choices:{
            draft:"Чернова",
            published:"Публикувана"
          }
        }
      ),

      button("Запази страницата",() => run(async () => {

        page.slug = page.slug.trim().toLowerCase();

        const result = await post(
          "/api/pages/save",
          page
        );

        state.pages = result.pages;
        state.pageId = result.page.id;

        toast("Страницата е запазена.");

        render();
      }))
    );

    if(page.id) {

      box.append(
        button("Изтрий страницата",() => run(async () => {

          if(!confirm("Да изтрия ли страницата?")) {
            return;
          }

          await post("/api/pages/delete",{
            id:page.id
          });

          const result = await api("/api/pages");

          state.pages = result.pages || [];
          state.pageId = "";

          await refreshCMS();

          toast("Страницата е изтрита.");

          render();

        }),"danger")
      );

      const sections = panel("Визуални секции");

      state.cms.pageSections[page.id] ??= [];

      sections.append(
        sectionEditor(
          state.cms.pageSections[page.id]
        ),
        saveButton()
      );

      editor.append(box,sections);

    } else {

      box.append(
        node(
          "p",
          "notice",
          "Запази страницата, за да добавиш визуални секции."
        )
      );

      editor.append(box);
    }
  }

  drawPageEditor(
    state.pages.find(
      page => page.id === state.pageId
    ) || null
  );
}

/* МЕДИЯ БИБЛИОТЕКА */

function renderMedia(root) {

  root.append(
    heading(
      "Медия библиотека",
      "Снимки, видео, лого и визуални материали."
    )
  );

  const upload = panel("Качи нов файл");
  const form = document.createElement("form");

  const file = document.createElement("input");

  file.type = "file";
  file.name = "file";
  file.required = true;

  file.accept =
    "image/jpeg,image/png,image/webp,image/avif,video/mp4,video/webm";

  form.append(file);

  [
    ["title","Заглавие"],
    ["description","Описание"],
    ["alt","Алтернативен текст"],
    ["category","Категория"]
  ].forEach(([name,label]) => {

    const wrap = node("label","field",label);
    const input = document.createElement("input");

    input.name = name;

    wrap.append(input);
    form.append(wrap);
  });

  const submit = node(
    "button",
    "btn",
    "Качи в медия библиотеката"
  );

  submit.type = "submit";

  form.append(submit);

  form.onsubmit = event => {

    event.preventDefault();

    run(async () => {

      const selected = file.files[0];

      if(!selected) {
        throw new Error("Избери файл.");
      }

      const limit = selected.type.startsWith("video/")
        ? 50 * 1024 * 1024
        : 10 * 1024 * 1024;

      if(selected.size > limit) {
        throw new Error("Файлът е прекалено голям.");
      }

      await api("/api/media/upload",{
        method:"POST",
        body:new FormData(form)
      });

      await refreshCMS();
      await refreshMedia();

      toast("Файлът е качен.");

      render();
    });
  };

  upload.append(
    node(
      "p",
      "section-note",
      "Снимки до 10 MB. Видео до 50 MB."
    ),
    form
  );

  root.append(upload);

  const galleryUpload = panel(
    "Добави снимка към старата галерия"
  );

  const galleryForm = document.createElement("form");

  const galleryFile = document.createElement("input");

  galleryFile.type = "file";
  galleryFile.name = "image";
  galleryFile.accept =
    "image/jpeg,image/png,image/webp,image/avif";
  galleryFile.required = true;

  const galleryTitle = document.createElement("input");

  galleryTitle.name = "title";
  galleryTitle.placeholder = "Заглавие";

  const galleryDescription =
    document.createElement("textarea");

  galleryDescription.name = "description";
  galleryDescription.placeholder = "Описание";

  const gallerySubmit = node(
    "button",
    "btn",
    "Качи в галерията"
  );

  gallerySubmit.type = "submit";

  galleryForm.append(
    galleryFile,
    galleryTitle,
    galleryDescription,
    gallerySubmit
  );

  galleryForm.onsubmit = event => {

    event.preventDefault();

    run(async () => {

      await api("/api/photos",{
        method:"POST",
        body:new FormData(galleryForm)
      });

      await refreshMedia();

      toast("Снимката е качена.");

      render();
    });
  };

  galleryUpload.append(galleryForm);
  root.append(galleryUpload);

  const grid = node("div","media-grid");

  state.media.forEach(item => {

    const card = node("article","media-card");
    const draft = clone(item);

    const legacy = item.source === "gallery" ||
      item.key?.startsWith("projects/");

    card.append(
      mediaPreview(item.key),

      node(
        "p",
        "muted",
        legacy ? "Стара галерия" : "CMS медия"
      ),

      field(
        "Заглавие",
        draft.title,
        value => draft.title = value
      ),

      field(
        "Описание",
        draft.description,
        value => draft.description = value,
        {type:"textarea"}
      ),

      field(
        "Категория",
        draft.category,
        value => draft.category = value
      )
    );

    if(!legacy) {

      card.append(
        field(
          "ALT текст",
          draft.alt,
          value => draft.alt = value
        )
      );
    }

    card.append(
      button("Запази",() => run(async () => {

        await post(
          legacy
            ? "/api/photos/update"
            : "/api/media/update",
          draft
        );

        await refreshCMS();
        await refreshMedia();

        toast("Медията е обновена.");

        render();
      }),"secondary small")
    );

    if(legacy) {

      const index = state.photos.findIndex(
        photo => photo.id === item.id
      );

      if(index !== -1) {

        card.append(
          button(
            state.photos[index].featured
              ? "Водеща снимка"
              : "Избери за начална",
            () => run(async () => {

              await post("/api/photos/featured",{
                id:item.id
              });

              await refreshMedia();
              render();

            }),"secondary small"
          ),

          button("↑",() => run(async () => {

            const list = [...state.photos];

            moveItem(list,index,-1);

            await post("/api/photos/reorder",{
              ids:list.map(photo => photo.id)
            });

            await refreshMedia();
            render();

          }),"secondary small"),

          button("↓",() => run(async () => {

            const list = [...state.photos];

            moveItem(list,index,1);

            await post("/api/photos/reorder",{
              ids:list.map(photo => photo.id)
            });

            await refreshMedia();
            render();

          }),"secondary small")
        );
      }
    }

    card.append(
      button("Изтрий",() => run(async () => {

        if(!confirm("Да премахна ли файла?")) {
          return;
        }

        await post(
          legacy
            ? "/api/photos/delete"
            : "/api/media/delete",
          {id:item.id}
        );

        await refreshCMS();
        await refreshMedia();

        toast("Файлът е премахнат.");

        render();

      }),"danger small")
    );

    grid.append(card);
  });

  root.append(
    state.media.length
      ? grid
      : empty("Няма качени файлове.")
  );
}

/* БАНЕРИ */

function renderBanners(root) {

  root.append(
    heading(
      "Банери и слайдери",
      "Управление на рекламните и имиджовите секции."
    )
  );

  const list = state.cms.banners;

  root.append(
    button("+ Нов банер",() => {

      list.push({
        id:uid(),
        title:"",
        content:"",
        image:"",
        buttonText:"",
        buttonUrl:"",
        background:"#E7DED0",
        textColor:"#292923",
        visible:true,
        status:"draft"
      });

      render();
    })
  );

  list.forEach((item,index) => {

    const box = panel(
      item.title || "Банер " + (index + 1)
    );

    [
      ["title","Заглавие"],
      ["content","Текст"],
      ["buttonText","Текст на бутона"],
      ["buttonUrl","Адрес на бутона"]
    ].forEach(([key,label]) => {

      box.append(
        field(
          label,
          item[key],
          value => item[key] = value,
          {
            type:key === "content"
              ? "textarea"
              : "text"
          }
        )
      );
    });

    box.append(
      mediaField(
        "Снимка",
        item.image,
        value => item.image = value
      ),

      field(
        "Фон",
        item.background || "#E7DED0",
        value => item.background = value,
        {type:"color"}
      ),

      field(
        "Цвят на текста",
        item.textColor || "#292923",
        value => item.textColor = value,
        {type:"color"}
      ),

      checkbox(
        "Видим банер",
        item.visible,
        value => item.visible = value
      ),

      field(
        "Статус",
        item.status,
        value => item.status = value,
        {
          choices:{
            draft:"Чернова",
            published:"Публикуван"
          }
        }
      ),

      actions(
        button("↑",() => {
          moveItem(list,index,-1);
          render();
        },"secondary"),

        button("↓",() => {
          moveItem(list,index,1);
          render();
        },"secondary"),

        button("Изтрий",() => {

          if(confirm("Да изтрия ли банера?")) {
            list.splice(index,1);
            render();
          }

        },"danger")
      )
    );

    root.append(box);
  });

  root.append(saveButton());
}

/* ПРОЕКТИ И БЛОГ */

let selectedProjectId = "";
let projectSearch = "";
let projectFilter = "all";

function renderEntries(type) {

  const root = moduleRoot();
  const isBlog = type === "articles";
  const list = state.cms[type];

  function newEntry() {
    return {
      id:uid(),
      title:"",
      slug:"",
      subtitle:"",
      content:"",
      category:"",
      image:"",
      images:[],
      sections:[],
      seoTitle:"",
      seoDescription:"",
      status:"draft",
      commentsEnabled:false,
      createdAt:Date.now(),
      updatedAt:Date.now()
    };
  }

  function scrollTop() {
    window.scrollTo({
      top:0,
      behavior:"smooth"
    });
  }

  function entryEditor(item,index) {

    const box = panel(
      item.title || (
        isBlog ? "Нова статия" : "Нов проект"
      )
    );

    [
      ["title","Заглавие"],
      ["slug","URL адрес"],
      ["subtitle","Подзаглавие"],
      ["category","Категория"],
      ["content","Съдържание"],
      ["seoTitle","SEO заглавие"],
      ["seoDescription","SEO описание"]
    ].forEach(([key,label]) => {

      box.append(
        field(
          label,
          item[key],
          value => {
            item[key] = value;
            item.updatedAt = Date.now();
          },
          {
            type:[
              "content",
              "subtitle",
              "seoDescription"
            ].includes(key)
              ? "textarea"
              : "text"
          }
        )
      );
    });

    box.append(
      mediaField(
        "Водеща снимка",
        item.image,
        value => {
          item.image = value;
          item.updatedAt = Date.now();
        }
      ),

      galleryPicker(item.images),

      field(
        "Статус",
        item.status,
        value => {
          item.status = value;
          item.updatedAt = Date.now();
        },
        {
          choices:{
            draft:"Чернова",
            published:"Публикувано"
          }
        }
      ),

      ...(isBlog ? [

        checkbox(
          "Разреши коментари към публикацията",
          item.commentsEnabled === true,
          value => {
            item.commentsEnabled = value;
            item.updatedAt = Date.now();
          }
        ),

        blogCommentsPanel(item)

      ] : []),

      sectionEditor(item.sections)
    );

    if(isBlog) {

      box.append(
        button("Изтрий",() => {

          if(confirm("Да изтрия ли съдържанието?")) {
            list.splice(index,1);
            render();
          }

        },"danger")
      );

    }

    return box;
  }

  /* БЛОГ – СПИСЪК И ИНДИВИДУАЛЕН РЕДАКТОР */

  if(isBlog) {
    const selected = list.find(item => item.id === state.selectedArticleId);

    function editArticle(item) {
      state.selectedArticleId = item.id;
      render();
      scrollTop();
    }

    function backToArticles() {
      state.selectedArticleId = "";
      render();
      scrollTop();
    }

    function articleActions() {
      return actions(
        button("← Към всички статии",backToArticles,"secondary"),
        button("Запази статията",() => run(async () => {
          selected.slug = String(selected.slug || "").trim();
          selected.updatedAt = Date.now();
          await saveCMS(true);
        }))
      );
    }

    if(selected) {
      root.append(
        heading(selected.title || "Нова статия","Редактиране на публикация."),
        articleActions(),
        node("p","section-note","Запази промените преди да напуснеш редактора."),
        entryEditor(selected,list.indexOf(selected)),
        articleActions()
      );
      return;
    }

    state.selectedArticleId = "";

    root.append(
      heading("Блог","Статии, идеи и професионални съвети."),
      button("+ Нова статия",() => {
        const item = newEntry();
        list.push(item);
        editArticle(item);
      })
    );

    if(!list.length) {
      root.append(empty("Все още няма статии."));
    }

    list.forEach(item => {
      const card = panel("");
      card.style.padding = "14px 18px";

      const row = node("div");
      Object.assign(row.style,{
        display:"flex",alignItems:"center",gap:"16px",flexWrap:"wrap"
      });

      const thumb = node("div");
      Object.assign(thumb.style,{
        width:"110px",height:"78px",flexShrink:"0",
        borderRadius:"8px",overflow:"hidden",background:"#E7DED0",
        display:"grid",placeItems:"center"
      });

      const url = mediaUrl(item.image);
      if(url) {
        const img = node("img");
        img.src = url;
        img.alt = item.title || "Статия";
        img.loading = "lazy";
        Object.assign(img.style,{
          width:"100%",height:"100%",objectFit:"cover"
        });
        thumb.append(img);
      } else {
        thumb.append(node("small","","Без снимка"));
      }

      const info = node("div");
      Object.assign(info.style,{flex:"1",minWidth:"160px"});
      const title = node("h3","",item.title || "Статия без заглавие");
      title.style.margin = "0 0 6px";
      const status = node("span","",
        item.status === "published" ? "● Публикувана" : "● Чернова"
      );
      status.style.color = item.status === "published" ? "#657461" : "#A07835";
      status.style.fontSize = "13px";
      info.append(title,status);

      const controls = actions(
        button("Редактирай",() => editArticle(item),"secondary small")
      );

      if(item.status === "published" && item.slug) {
        controls.append(button("Преглед",() => {
          window.open("/blog/" + encodeURIComponent(item.slug) + "/",
            "_blank","noopener,noreferrer");
        },"outline small"));
      }

      controls.append(button("Изтрий",() => {
        if(!confirm("Да изтрия ли статията: " + (item.title || "Без заглавие") + "?")) return;
        const index = list.indexOf(item);
        if(index < 0) return;
        list.splice(index,1);
        render();
        toast("Статията е премахната от списъка. Запази промените.");
      },"danger small"));

      row.append(thumb,info,controls);
      card.append(row);
      root.append(card);
    });

    root.append(saveButton());
    return;
  }


  /* ИНДИВИДУАЛЕН РЕДАКТОР НА ПРОЕКТ */

  const selected = list.find(
    item => item.id === selectedProjectId
  );

  if(selected) {

    root.append(
      heading(
        selected.title || "Нов проект",
        "Редактиране на индивидуален проект."
      ),

      actions(
        button("← Обратно към проектите",() => {

          selectedProjectId = "";
          render();
          scrollTop();

        },"secondary"),

        button("Запази проекта",() => run(async () => {

          selected.slug =
            selected.slug.trim().toLowerCase();

          selected.updatedAt = Date.now();

          await saveCMS(true);

        }))
      ),

      node(
        "p",
        "section-note",
        "Преди да се върнеш към списъка, запази направените промени."
      ),

      entryEditor(
        selected,
        list.indexOf(selected)
      ),

      actions(
        button("Запази проекта",() => run(async () => {

          selected.slug =
            selected.slug.trim().toLowerCase();

          selected.updatedAt = Date.now();

          await saveCMS(true);

        })),

        button("← Обратно към проектите",() => {

          selectedProjectId = "";
          render();
          scrollTop();

        },"secondary")
      )
    );

    return;
  }

  selectedProjectId = "";

  /* СПИСЪК С ПРОЕКТИ */

  root.append(
    heading(
      "Реализирани проекти",
      "Управление на портфолиото на INTER DECOR."
    ),

    button("+ Нов проект",() => {

      const item = newEntry();

      list.push(item);

      selectedProjectId = item.id;

      render();
      scrollTop();

    })
  );

  const stats = panel("Обобщение");

  const published = list.filter(
    item => item.status === "published"
  ).length;

  stats.append(
    node(
      "p",
      "",
      "Всички проекти: " + list.length +
      " | Публикувани: " + published +
      " | Чернови: " + (list.length - published)
    )
  );

  root.append(stats);

  const filters = panel("Търсене и филтриране");

  const cards = node("div");

  filters.append(
    field(
      "Търси проект",
      projectSearch,
      value => {
        projectSearch = value;
        drawProjects();
      },
      {
        placeholder:"Заглавие или категория..."
      }
    ),

    field(
      "Статус",
      projectFilter,
      value => {
        projectFilter = value;
        drawProjects();
      },
      {
        choices:{
          all:"Всички проекти",
          published:"Публикувани",
          draft:"Чернови"
        }
      }
    )
  );

  root.append(filters,cards);

  function drawProjects() {

    cards.replaceChildren();

    const query =
      projectSearch.trim().toLowerCase();

    const visible = list.filter(item => {

      const text = [
        item.title,
        item.category,
        item.subtitle,
        item.slug
      ].join(" ").toLowerCase();

      const matchesSearch =
        !query || text.includes(query);

      const matchesStatus =
        projectFilter === "all" ||
        item.status === projectFilter;

      return matchesSearch && matchesStatus;
    });

    if(!visible.length) {

      cards.append(
        empty("Няма намерени проекти.")
      );

      return;
    }

    visible.forEach(item => {

      const index = list.indexOf(item);

      const card = panel("");

      const row = node("div");

      row.style.display = "flex";
      row.style.alignItems = "center";
      row.style.gap = "20px";
      row.style.flexWrap = "wrap";

      const thumbnail = node("div");

      thumbnail.style.width = "130px";
      thumbnail.style.height = "95px";
      thumbnail.style.flexShrink = "0";
      thumbnail.style.background = "#E7DED0";
      thumbnail.style.borderRadius = "8px";
      thumbnail.style.overflow = "hidden";

      const url = mediaUrl(item.image);

      if(url) {

        const image = node("img");

        image.src = url;
        image.alt = item.title || "Проект";
        image.loading = "lazy";

        image.style.width = "100%";
        image.style.height = "100%";
        image.style.objectFit = "cover";

        thumbnail.append(image);

      } else {

        thumbnail.style.display = "grid";
        thumbnail.style.placeItems = "center";

        thumbnail.append(
          node("small","","Без снимка")
        );

      }

      const info = node("div");

      info.style.flex = "1";
      info.style.minWidth = "180px";

      const status = node(
        "span",
        "",
        item.status === "published"
          ? "● Публикуван"
          : "● Чернова"
      );

      status.style.color =
        item.status === "published"
          ? "#657461"
          : "#A07835";

      status.style.fontSize = "13px";

      info.append(
        node(
          "h3",
          "",
          item.title || "Проект без заглавие"
        ),

        node(
          "p",
          "muted",
          item.category || "Без категория"
        ),

        status
      );

      const controls = actions(

        button("Редактирай",() => {

          selectedProjectId = item.id;

          render();
          scrollTop();

        },"secondary small")
      );

      if(
        item.status === "published" &&
        item.slug
      ) {

        controls.append(
          button("Преглед",() => {

            window.open(
              "/projects/" +
              encodeURIComponent(item.slug) +
              "/",
              "_blank",
              "noopener,noreferrer"
            );

          },"outline small")
        );

      }

      controls.append(

        button("↑",() => {

          moveItem(list,index,-1);
          drawProjects();

        },"secondary small"),

        button("↓",() => {

          moveItem(list,index,1);
          drawProjects();

        },"secondary small"),

        button("Изтрий",() => {

          if(!confirm(
            "Да изтрия ли проекта: " +
            (item.title || "Без заглавие") +
            "?"
          )) return;

          list.splice(index,1);

          render();

          toast(
            "Проектът е премахнат от списъка. Запази промените."
          );

        },"danger small")
      );

      row.append(thumbnail,info,controls);

      card.append(row);

      cards.append(card);

    });

  }

  drawProjects();

  root.append(
    node(
      "p",
      "section-note",
      "След изтриване или подреждане на проекти натисни Запази промените."
    ),

    saveButton()
  );

}

/* КРАЙ – ПРОЕКТИ И БЛОГ */

/* НАВИГАЦИЯ */

function renderNavigation(root) {

  root.append(
    heading(
      "Навигация",
      "Главно меню, подменюта и подреждане."
    )
  );

  function menuEditor(list,depth = 0) {

    const wrap = node("div");

    list.forEach((item,index) => {

      const box = panel(
        item.title || "Нов елемент"
      );

      box.append(
        field(
          "Име в менюто",
          item.title,
          value => item.title = value
        ),

        field(
          "Адрес",
          item.url,
          value => item.url = value
        ),

        checkbox(
          "Видим",
          item.visible,
          value => item.visible = value
        ),

        actions(
          button("↑",() => {
            moveItem(list,index,-1);
            render();
          },"secondary"),

          button("↓",() => {
            moveItem(list,index,1);
            render();
          },"secondary"),

          button("Изтрий",() => {

            if(confirm("Да премахна ли елемента?")) {
              list.splice(index,1);
              render();
            }

          },"danger")
        )
      );

      if(depth === 0) {

        item.children ??= [];

        box.append(
          node("h3","","Подменю"),
          menuEditor(item.children,1)
        );
      }

      wrap.append(box);
    });

    wrap.append(
      button(
        depth ? "+ Подменю" : "+ Елемент в менюто",
        () => {

          list.push({
            id:uid(),
            title:"Нов елемент",
            url:"/",
            visible:true,
            children:[]
          });

          render();

        },"secondary"
      )
    );

    return wrap;
  }

  root.append(
    menuEditor(state.cms.navigation),
    saveButton()
  );
}

/* ДИЗАЙН */

function renderDesign(root) {

  root.append(
    heading(
      "Дизайн",
      "Цветове, типография, бутони и оформление."
    )
  );

  const design = state.cms.design;

  const colors = panel("Цветова палитра");
  const grid = node("div","color-grid");

  const labels = {
    background:"Основен фон",
    surface:"Вторичен фон",
    sand:"Пясъчен тон",
    accent:"Акцент",
    text:"Основен текст",
    muted:"Вторичен текст",
    buttonText:"Текст на бутоните"
  };

  Object.entries(labels).forEach(([key,label]) => {

    const card = node("div","color-card");

    card.append(
      field(
        label,
        design[key],
        value => {
          design[key] = value;
          updatePreview();
        },
        {type:"color"}
      )
    );

    grid.append(card);
  });

  colors.append(grid);

  const typography = panel("Типография и оформление");

  const fontChoices = Object.fromEntries(
    FONTS.map(font => [font,font])
  );

  typography.append(
    field(
      "Шрифт на заглавията",
      design.headingFont,
      value => {
        design.headingFont = value;
        updatePreview();
      },
      {choices:fontChoices}
    ),

    field(
      "Основен шрифт",
      design.bodyFont,
      value => {
        design.bodyFont = value;
        updatePreview();
      },
      {choices:fontChoices}
    ),

    field(
      "Заобляне на бутоните",
      design.buttonRadius,
      value => {
        design.buttonRadius = value;
        updatePreview();
      },
      {type:"number",min:0,max:60}
    ),

    field(
      "Заобляне на снимките",
      design.imageRadius,
      value => design.imageRadius = value,
      {type:"number",min:0,max:60}
    ),

    field(
      "Максимална ширина",
      design.contentWidth,
      value => design.contentWidth = value,
      {type:"number",min:800,max:1800}
    ),

    checkbox(
      "Анимации",
      design.animations,
      value => design.animations = value
    ),

    checkbox(
      "Фиксирано горно меню",
      design.stickyHeader,
      value => design.stickyHeader = value
    )
  );

  const preview = node("div","design-preview");

  const title = node(
    "h2",
    "",
    "Красотата е в детайла."
  );

  const description = node(
    "p",
    "",
    "Индивидуални текстилни решения за Вашия дом."
  );

  const sample = button(
    "Разгледайте нашите решения",
    () => {}
  );

  sample.disabled = true;

  preview.append(title,description,sample);

  function updatePreview() {

    preview.style.background = design.background;
    preview.style.color = design.text;
    preview.style.fontFamily = design.bodyFont;

    title.style.fontFamily = design.headingFont;

    description.style.color = design.muted;

    sample.style.background = design.accent;
    sample.style.color = design.buttonText;

    sample.style.borderRadius =
      design.buttonRadius + "px";

    sample.style.opacity = "1";
  }

  updatePreview();

  root.append(
    colors,
    typography,
    preview,
    saveButton()
  );
}

/* SEO */

function renderSEO(root) {

  root.append(
    heading(
      "SEO оптимизация",
      "Настройки за търсачки и анализ на посещенията."
    )
  );

  const settings = state.cms.settings;

  const box = panel("Основни SEO настройки");

  [
    ["siteTitle","Заглавие на сайта"],
    ["siteDescription","Описание на сайта"],
    ["analyticsId","Google Analytics ID"],
    ["searchConsole","Search Console код"]
  ].forEach(([key,label]) => {

    box.append(
      field(
        label,
        settings[key],
        value => settings[key] = value
      )
    );
  });

  box.append(
    node(
      "p",
      "notice",
      "SEO настройките на отделните страници се редактират в модул Страници."
    ),

    saveButton()
  );

  root.append(box);
}

/* НАСТРОЙКИ */

function renderSettings(root) {

  root.append(
    heading(
      "Настройки",
      "Идентичност, контакти и социални мрежи."
    )
  );

  const settings = state.cms.settings;

  const box = panel("Данни за INTER DECOR");

  [
    ["brand","Име на бранда"],
    ["subtitle","Подзаглавие"],
    ["phone","Телефон"],
    ["email","Имейл"],
    ["region","Обслужван регион"],
    ["facebook","Facebook адрес"],
    ["instagram","Instagram адрес"],
    ["googleBusiness","Google Business адрес"]
  ].forEach(([key,label]) => {

    box.append(
      field(
        label,
        settings[key],
        value => settings[key] = value
      )
    );
  });

  box.append(
    mediaField(
      "Лого",
      settings.logo,
      value => settings.logo = value
    ),

    saveButton()
  );

  root.append(box);
}

/* КЛИЕНТСКИ ЗАПИТВАНИЯ */

function renderInquiries(root) {

  root.append(
    heading(
      "Клиентски запитвания",
      "Получени съобщения от контактната форма."
    )
  );

  if(!state.inquiries.length) {

    root.append(
      empty("Все още няма получени запитвания.")
    );

    return;
  }

  state.inquiries.forEach(item => {

    const box = panel(
      item.name || "Клиентско запитване"
    );

    box.append(
      node("p","","Телефон: " + (item.phone || "")),
      node("p","","Имейл: " + (item.email || "")),
      node("p","",item.message || "")
    );

    const status = {
      value:item.status || "new"
    };

    box.append(
      field(
        "Статус",
        status.value,
        value => status.value = value,
        {
          choices:{
            new:"Ново",
            read:"Прочетено",
            answered:"Отговорено",
            archived:"Архивирано"
          }
        }
      ),

      button("Запази статуса",() => run(async () => {

        await post("/api/inquiries/update",{
          id:item.id,
          status:status.value
        });

        toast("Статусът е запазен.");

        await openModule("inquiries");
      }))
    );

    if(item.attachment || item.attachmentKey) {

      const link = node(
        "a",
        "btn secondary",
        "Приложен файл"
      );

      link.href =
        "/api/inquiries/attachment?id=" +
        encodeURIComponent(item.id);

      link.target = "_blank";
      link.rel = "noopener noreferrer";

      box.append(link);
    }

    box.append(
      button("Изтрий",() => run(async () => {

        if(!confirm("Да изтрия ли запитването?")) {
          return;
        }

        await post("/api/inquiries/delete",{
          id:item.id
        });

        await openModule("inquiries");

      }),"danger")
    );

    root.append(box);
  });
}

/* РЕЗЕРВНИ КОПИЯ */

async function createBackup() {

  await post("/api/backups/create");

  toast("Резервното копие е създадено.");

  if(state.active === "backups") {
    await openModule("backups");
  }
}

function renderBackups(root) {

  root.append(
    heading(
      "Резервни копия",
      "Архивиране на съдържанието и настройките."
    ),

    button(
      "+ Създай резервно копие",
      () => run(createBackup)
    ),

    node(
      "p",
      "notice",
      "Архивът съдържа данните и настройките, но не включва самите снимки и видео файлове."
    )
  );

  if(!state.backups.length) {

    root.append(
      empty("Все още няма резервни копия.")
    );
  }

  state.backups.forEach(item => {

    const row = node("div","list-item");

    const date = new Date(item.createdAt);

    row.append(
      node(
        "strong",
        "",
        Number.isNaN(date.getTime())
          ? item.id
          : date.toLocaleString("bg-BG")
      )
    );

    const link = node(
      "a",
      "btn secondary",
      "Изтегли JSON"
    );

    link.href =
      "/api/backups/download?id=" +
      encodeURIComponent(item.id);

    link.download = "";

    row.append(link);

    root.append(row);
  });
}

/* ВХОД И ИНИЦИАЛИЗАЦИЯ */

async function initialize() {

  $("loginForm").onsubmit = event => {

    event.preventDefault();

    run(async () => {

      $("loginStatus").textContent = "Влизане...";

      try {

        await post("/api/login",{
          password:$("password").value
        });

        $("password").value = "";

        await loadData();

        $("loginStatus").textContent = "";

        showAdmin();

        await openModule("dashboard");

      } catch(error) {

        $("loginStatus").textContent = error.message;

        throw error;
      }
    });
  };

  $("logoutBtn").onclick = () => run(async () => {

    await post("/api/logout");

    state.cms = null;
    state.pages = [];
    state.media = [];
    state.photos = [];
    state.inquiries = [];
    state.backups = [];
    state.homepage = {};
    state.pageId = "";

    moduleRoot().replaceChildren();

    showLogin();
  });

  $("mobileToggle").onclick = () => {
    $("sidebar").classList.toggle("open");
  };

  document.querySelectorAll("[data-module]")
    .forEach(el => {

      el.onclick = () => {

        if(!state.busy) {
          openModule(el.dataset.module);
        }
      };
    });

  try {

    await api("/api/session");

    await loadData();

    showAdmin();

    await openModule("dashboard");

  } catch(error) {

    showLogin();
  }
}

document.addEventListener(
  "DOMContentLoaded",
  initialize
);


/* INTER DECOR – COMPACT MEDIA EDITOR */

(function upgradeMediaEditor() {

  const style = document.createElement("style");

  style.textContent = `
    .id-media-field {
      padding:14px;
      margin:12px 0;
      border:1px solid #E5DBCB;
      border-radius:10px;
      background:#FFFFFF;
    }

    .id-media-label {
      display:block;
      font-size:13px;
      font-weight:600;
      margin-bottom:12px;
    }

    .id-media-current {
      display:flex;
      align-items:center;
      gap:14px;
      margin-bottom:10px;
    }

    .id-media-current img,
    .id-media-current video {
      width:110px;
      height:85px;
      object-fit:cover;
      border-radius:6px;
    }

    .id-media-current span {
      font-size:12px;
      color:#776C5E;
      overflow-wrap:anywhere;
    }

    .id-media-dialog {
      width:min(1000px,94vw);
      max-height:90vh;
      padding:22px;
      border:1px solid #E5DBCB;
      border-radius:16px;
      background:#FFFFFF;
      color:#51483D;
      overflow:auto;
      box-shadow:0 20px 80px #00000030;
    }

    .id-media-dialog::backdrop {
      background:rgba(30,25,20,.60);
    }

    .id-media-toolbar {
      display:flex;
      flex-wrap:wrap;
      gap:12px;
      align-items:center;
      margin-bottom:16px;
    }

    .id-media-toolbar input,
    .id-media-toolbar select {
      flex:1;
      min-width:150px;
      padding:12px;
      border:1px solid #E5DBCB;
      border-radius:8px;
      background:#FFFFFF;
    }

    .id-media-grid {
      display:grid;
      grid-template-columns:repeat(
        auto-fill,minmax(145px,1fr)
      );
      gap:12px;
      max-height:55vh;
      overflow:auto;
      padding:5px;
    }

    .id-media-tile {
      display:flex;
      flex-direction:column;
      width:100%;
      padding:7px;
      border:2px solid #E5DBCB;
      border-radius:9px;
      background:#FFFFFF;
      color:#51483D;
      cursor:pointer;
      text-align:left;
      overflow:hidden;
    }

    .id-media-tile:hover {
      border-color:#B39A70;
      background:#F7F4ED;
    }

    .id-media-tile.selected {
      border-color:#657461;
      background:#E2E9DF;
    }

    .id-media-tile img {
      display:block;
      width:100%;
      height:125px;
      object-fit:cover;
      border-radius:5px;
    }

    .id-media-tile span {
      display:block;
      width:100%;
      font-size:11px;
      margin-top:7px;
      overflow:hidden;
      text-overflow:ellipsis;
      white-space:nowrap;
    }

    .id-media-footer {
      display:flex;
      align-items:center;
      justify-content:space-between;
      flex-wrap:wrap;
      gap:12px;
      padding-top:16px;
      margin-top:12px;
      border-top:1px solid #E5DBCB;
    }

    .id-selected-gallery {
      display:flex;
      flex-wrap:wrap;
      gap:8px;
      margin:12px 0;
    }

    .id-selected-gallery img {
      width:76px;
      height:76px;
      object-fit:cover;
      border-radius:6px;
    }

    .section-body[hidden] {
      display:none !important;
    }

    @media(max-width:600px) {
      .id-media-dialog {
        padding:14px;
      }

      .id-media-grid {
        grid-template-columns:repeat(2,minmax(0,1fr));
      }

      .id-media-tile img {
        height:105px;
      }
    }
  `;

  document.head.append(style);

  function mediaName(key) {

    const item = state.media.find(
      file => file.key === key
    );

    return item?.title || key || "";
  }

  function openMediaLibrary({
    selected = [],
    multiple = false,
    video = false,
    onSelect
  }) {

    const dialog = node(
      "dialog",
      "id-media-dialog"
    );

    const chosen = new Set(selected);

    const files = state.media.filter(item => {

      const key = item.key || "";

      if(!mediaUrl(key)) return false;

      return video
        ? /\.(mp4|webm)$/i.test(key)
        : /\.(jpg|png|webp|avif)$/i.test(key);
    });

    const header = actions(
      node(
        "h2",
        "",
        video ? "Избери видео" : "Медийна библиотека"
      ),

      button(
        "Затвори ✕",
        () => dialog.close(),
        "secondary"
      )
    );

    const toolbar = node(
      "div",
      "id-media-toolbar"
    );

    const search = document.createElement("input");

    search.type = "search";
    search.placeholder = "Търси по заглавие или категория...";

    const category = document.createElement("select");

    category.add(
      new Option("Всички категории","")
    );

    const categories = [
      ...new Set(
        files.map(item =>
          String(item.category || "").trim()
        ).filter(Boolean)
      )
    ].sort((a,b) => a.localeCompare(b,"bg"));

    categories.forEach(name => {
      category.add(new Option(name,name));
    });

    toolbar.append(search,category);

    const grid = node("div","id-media-grid");

    const counter = node("span");

    function updateCounter() {
      counter.textContent =
        "Избрани файлове: " + chosen.size;
    }

    function drawLibrary() {

      grid.replaceChildren();

      const query = search.value
        .trim()
        .toLocaleLowerCase("bg");

      const filtered = files.filter(item => {

        const text = [
          item.title,
          item.description,
          item.category,
          item.key
        ].join(" ").toLocaleLowerCase("bg");

        return (
          text.includes(query) &&
          (
            !category.value ||
            String(item.category || "").trim()
              === category.value
          )
        );
      });

      if(!filtered.length) {

        grid.append(
          empty("Няма намерени файлове.")
        );

        return;
      }

      filtered.forEach(item => {

        const tile = node(
          "button",
          "id-media-tile"
        );

        tile.type = "button";

        tile.classList.toggle(
          "selected",
          chosen.has(item.key)
        );

        tile.setAttribute(
          "aria-pressed",
          String(chosen.has(item.key))
        );

        if(video) {

          tile.append(
            node("strong","","▶ Видео")
          );

        } else {

          const img = document.createElement("img");

          img.src = mediaUrl(item.key);
          img.alt = item.title || "Снимка";
          img.loading = "lazy";

          tile.append(img);
        }

        const label = node(
          "span",
          "",
          item.title || item.key
        );

        label.title = item.title || item.key;

        tile.append(label);

        tile.onclick = () => {

          if(!multiple) {

            onSelect(item.key);
            dialog.close();
            return;
          }

          if(chosen.has(item.key)) {

            chosen.delete(item.key);

          } else {

            chosen.add(item.key);
          }

          tile.classList.toggle(
            "selected",
            chosen.has(item.key)
          );

          tile.setAttribute(
            "aria-pressed",
            String(chosen.has(item.key))
          );

          updateCounter();
        };

        grid.append(tile);
      });
    }

    search.oninput = drawLibrary;
    category.onchange = drawLibrary;

    const footer = node(
      "div",
      "id-media-footer"
    );

    footer.append(counter);

    if(multiple) {

      footer.append(

        button(
          "Премахни избора",
          () => {
            chosen.clear();
            drawLibrary();
            updateCounter();
          },
          "secondary"
        ),

        button(
          "Потвърди избраните снимки",
          () => {
            onSelect([...chosen]);
            dialog.close();
          }
        )
      );

    } else {

      footer.append(
        node(
          "span",
          "",
          "Натисни върху желания файл."
        )
      );
    }

    dialog.append(
      header,
      toolbar,
      grid,
      footer
    );

    dialog.addEventListener(
      "close",
      () => dialog.remove(),
      {once:true}
    );

    document.body.append(dialog);

    drawLibrary();
    updateCounter();

    dialog.showModal();
  }

  /* НОВ КОМПАКТЕН ИЗБОР НА СНИМКА */

  mediaField = function(
    label,
    value,
    change,
    video = false
  ) {

    let current = value || "";

    const wrap = node(
      "div",
      "id-media-field"
    );

    const preview = node(
      "div",
      "id-media-current"
    );

    function drawPreview() {

      preview.replaceChildren();

      if(current && mediaUrl(current)) {

        preview.append(
          mediaPreview(current),

          node(
            "span",
            "",
            mediaName(current)
          )
        );

      } else {

        preview.append(
          node(
            "span",
            "",
            video
              ? "Няма избрано видео."
              : "Няма избрана снимка."
          )
        );
      }
    }

    function setValue(next) {

      current = next;
      change(next);
      drawPreview();
    }

    wrap.append(

      node(
        "strong",
        "id-media-label",
        label
      ),

      preview,

      actions(

        button(
          video ? "Избери видео" : "Избери снимка",
          () => openMediaLibrary({
            selected:current ? [current] : [],
            video,
            onSelect:setValue
          }),
          "secondary"
        ),

        button(
          "Премахни избора",
          () => setValue(""),
          "outline small"
        )
      )
    );

    drawPreview();

    return wrap;
  };

  /* НОВ КОМПАКТЕН ИЗБОР НА ГАЛЕРИЯ */

  galleryPicker = function(images) {
    const wrap = node("div","id-media-field");
    const preview = node("div","id-selected-gallery");
    const counter = node("p","muted");

    function drawSelected() {
      preview.replaceChildren();
      counter.textContent = "Избрани снимки: " + images.length;

      images.forEach((key,index) => {
        const card = node("div");
        card.style.cssText =
          "width:108px;padding:8px;box-sizing:border-box;" +
          "background:#F7F4ED;border:1px solid #D8C6A8;" +
          "border-radius:10px;text-align:center;";

        const img = document.createElement("img");
        img.src = mediaUrl(key);
        img.alt = mediaName(key);
        img.title = mediaName(key);
        img.loading = "lazy";
        img.style.cssText =
          "width:90px;max-width:100%;height:85px;" +
          "object-fit:contain;background:#fff;display:block;margin:auto;";

        function move(direction) {
          const target = index + direction;
          if(target < 0 || target >= images.length) return;
          const previous = images[index];
          images[index] = images[target];
          images[target] = previous;
          drawSelected();
        }

        const controls = node("div");
        controls.style.cssText =
          "display:flex;justify-content:center;gap:3px;margin-top:6px;";

        const left = button("←",() => move(-1),"outline");
        const right = button("→",() => move(1),"outline");
        const remove = button("×",() => {
          images.splice(index,1);
          drawSelected();
        },"outline");

        left.disabled = index === 0;
        right.disabled = index === images.length - 1;

        [
          [left,"Премести наляво"],
          [right,"Премести надясно"],
          [remove,"Премахни от галерията"]
        ].forEach(([btn,label]) => {
          btn.title = label;
          btn.setAttribute("aria-label",label + ": " + mediaName(key));
          btn.style.cssText =
            "width:28px;height:30px;padding:0;min-width:0;font-size:16px;";
        });

        remove.style.color = "#A43D3D";
        controls.append(left,right,remove);
        card.append(node("small","",String(index + 1)),img,controls);
        preview.append(card);
      });
    }

    wrap.append(
      node("strong","id-media-label","Снимки в галерията"),
      counter,
      preview,
      actions(
        button("+ Добави снимки",() => {
          openMediaLibrary({
            selected:[],
            multiple:true,
            onSelect:next => {
              next.forEach(key => {
                if(!images.includes(key)) images.push(key);
              });
              drawSelected();
            }
          });
        },"secondary"),
        button("Изчисти всички",() => {
          if(!images.length) return;
          if(confirm("Да премахна ли всички снимки от галерията?")) {
            images.splice(0,images.length);
            drawSelected();
          }
        },"outline small")
      )
    );

    drawSelected();
    return wrap;
  };

})();

/* END – COMPACT MEDIA EDITOR */


/* INTER DECOR – SMART SECTION EDITOR */

(function upgradeSectionEditor() {

  const style = document.createElement("style");

  style.textContent = `
    .id-editor-group {
      margin:14px 0;
      border:1px solid #E5DBCB;
      border-radius:10px;
      background:#FFFFFF;
      overflow:hidden;
    }

    .id-editor-group > summary {
      padding:15px;
      cursor:pointer;
      font-weight:600;
      color:#51483D;
      background:#F1E9DC;
    }

    .id-editor-inner {
      padding:16px;
    }

    .id-editor-inner .panel {
      margin:10px 0;
    }

    .id-section-title {
      flex:1;
      min-width:150px;
    }

    .id-section-title small {
      display:block;
      color:#776C5E;
      font-weight:400;
      margin-top:4px;
    }

    .id-section-status {
      font-size:11px;
      color:#657461;
    }

    .section-card.is-hidden .id-section-status {
      color:#A15F4D;
    }

    .section-body[hidden] {
      display:none !important;
    }

    .id-section-fields {
      padding-top:10px;
    }

    .id-section-fields textarea {
      min-height:100px;
    }

    .id-editor-group[open] > summary {
      background:#E5D6C1;
    }

    .id-section-add {
      padding:16px;
      margin-top:14px;
      border:1px dashed #B39A70;
      border-radius:10px;
    }

    .id-section-add select {
      flex:1;
      min-width:180px;
    }
  `;

  document.head.append(style);

  function group(title,open = false) {

    const details = node(
      "details",
      "id-editor-group"
    );

    details.open = open;

    const summary = node(
      "summary",
      "",
      title
    );

    const content = node(
      "div",
      "id-editor-inner"
    );

    details.append(summary,content);

    return {details,content};
  }

  function smartItems(items,type) {

    const wrap = node("div");

    function draw(openIndex = -1) {

      wrap.replaceChildren();

      items.forEach((item,index) => {

        const card = group(
          (index + 1) + ". " +
          (item.title || item.author || "Нов елемент"),
          index === openIndex
        );

        const fields = card.content;

        function addField(key,label,options = {}) {

          fields.append(
            field(
              label,
              item[key],
              value => {
                item[key] = value;

                if(key === "title" || key === "author") {

                  card.details.firstChild.textContent =
                    (index + 1) + ". " +
                    (
                      item.title ||
                      item.author ||
                      "Нов елемент"
                    );
                }
              },
              options
            )
          );
        }

        if(type === "reviews") {

          addField("author","Име на клиента");

          addField(
            "content",
            "Отзив",
            {type:"textarea"}
          );

          addField(
            "rating",
            "Оценка",
            {type:"number",min:1,max:5}
          );

        } else if(type === "prices") {

          addField("title","Услуга или продукт");
          addField("price","Цена");

          addField(
            "content",
            "Допълнително описание",
            {type:"textarea"}
          );

        } else {

          addField("title","Заглавие");
          addField("subtitle","Подзаглавие");

          addField(
            "content",
            "Описание",
            {type:"textarea"}
          );

          fields.append(
            mediaField(
              "Снимка",
              item.image,
              value => item.image = value
            )
          );

          addField("url","Адрес на страницата");
          addField("price","Цена (по желание)");
        }

        fields.append(

          actions(

            button("↑",() => {

              moveItem(items,index,-1);
              draw(Math.max(0,index - 1));

            },"secondary small"),

            button("↓",() => {

              moveItem(items,index,1);

              draw(
                Math.min(items.length - 1,index + 1)
              );

            },"secondary small"),

            button("Изтрий елемента",() => {

              if(confirm("Да изтрия ли елемента?")) {

                items.splice(index,1);
                draw();
              }

            },"danger small")
          )
        );

        wrap.append(card.details);
      });

      wrap.append(

        button("+ Добави елемент",() => {

          items.push({
            id:uid(),
            title:"",
            subtitle:"",
            content:"",
            image:"",
            url:"",
            price:"",
            author:"",
            rating:5
          });

          draw(items.length - 1);

        },"secondary")
      );
    }

    draw();

    return wrap;
  }

  sectionEditor = function(list) {

    const container = node("div");

    const cards = node(
      "div",
      "section-list"
    );

    let activeId = "";

    function draw() {

      cards.replaceChildren();

      if(!list.length) {

        cards.append(
          empty("Добави първата визуална секция.")
        );
      }

      list.forEach((section,index) => {

        const card = node(
          "article",
          "section-card"
        );

        card.classList.toggle(
          "is-hidden",
          !section.visible
        );

        const header = node(
          "div",
          "section-header"
        );

        const titleBox = node(
          "div",
          "id-section-title"
        );

        const title = node("strong");

        const description = node("small");

        const status = node(
          "span",
          "id-section-status"
        );

        function updateTitle() {

          title.textContent =
            (index + 1) + ". " +
            (
              SECTION_TYPES[section.type] ||
              section.type
            );

          description.textContent =
            section.title || "Без заглавие";

          status.textContent =
            section.visible
              ? "● Видима"
              : "● Скрита";

          card.classList.toggle(
            "is-hidden",
            !section.visible
          );
        }

        updateTitle();

        titleBox.append(
          title,
          description,
          status
        );

        const body = node(
          "div",
          "section-body"
        );

        body.hidden = activeId !== section.id;

        const edit = button(
          body.hidden ? "Редактирай" : "Сгъни",
          () => {

            activeId = body.hidden
              ? section.id
              : "";

            draw();

          },
          "secondary small"
        );

        header.append(

          titleBox,

          actions(

            edit,

            button("↑",() => {

              moveItem(list,index,-1);
              draw();

            },"secondary small"),

            button("↓",() => {

              moveItem(list,index,1);
              draw();

            },"secondary small"),

            button("Копирай",() => {

              const copy = clone(section);

              copy.id = uid();

              copy.items.forEach(item => {
                item.id = uid();
              });

              list.splice(index + 1,0,copy);

              activeId = copy.id;

              draw();

            },"secondary small"),

            button("Изтрий",() => {

              if(confirm("Да изтрия ли секцията?")) {

                list.splice(index,1);

                activeId = "";

                draw();
              }

            },"danger small")
          )
        );

        if(!body.hidden) {

          body.append(

            checkbox(
              "Показвай секцията в сайта",
              section.visible,
              value => {
                section.visible = value;
                updateTitle();
              }
            ),

            field(
              "Тип секция",
              section.type,
              value => {
                section.type = value;
                draw();
              },
              {choices:SECTION_TYPES}
            )
          );

          const type = section.type;

          const main = group(
            "Основно съдържание",
            true
          );

          const content = main.content;

          function addField(key,label,options = {}) {

            content.append(

              field(
                label,
                section[key],
                value => {

                  section[key] = value;

                  if(key === "title") {
                    updateTitle();
                  }
                },
                options
              )
            );
          }

          if(!["divider","spacer"].includes(type)) {

            addField("title","Заглавие");

            addField("subtitle","Подзаглавие");

            addField(
              "content",
              "Съдържание",
              {type:"textarea"}
            );
          }

          if([
            "hero",
            "image",
            "image-left",
            "image-right",
            "banner"
          ].includes(type)) {

            content.append(

              mediaField(
                "Основна снимка",
                section.image,
                value => section.image = value
              )
            );
          }

          if(type === "video") {

            content.append(

              mediaField(
                "Видео файл",
                section.video,
                value => section.video = value,
                true
              )
            );

            addField(
              "videoUrl",
              "Външен адрес на видео"
            );
          }

         
if(["image-left","image-right"].includes(type)) {

  content.append(
    field(
      "Оформление на снимките",
      section.imageLayout || "single",
      value => section.imageLayout = value,
      {
        choices:{
          single:"Единична снимка",
          stack:"Снимки една под друга",
          grid:"Минигалерия",
          slider:"Слайдер с миниатюри"
        }
      }
    ),

    node("h3","","Допълнителни снимки"),

    galleryPicker(section.images)
  );
}

if(["gallery","slider"].includes(type)) {

  content.append(
    galleryPicker(section.images)
  );
}


          if(![
            "divider",
            "spacer",
            "categories"
          ].includes(type)) {

            const buttons = group(
              "Настройки на бутона"
            );

            buttons.content.append(

              field(
                "Текст на бутона",
                section.buttonText,
                value => section.buttonText = value
              ),

              field(
                "Адрес на бутона",
                section.buttonUrl,
                value => section.buttonUrl = value
              )
            );

            content.append(buttons.details);
          }

          if(!["divider","spacer"].includes(type)) {

            body.append(main.details);
          }

          if([
            "categories",
            "reviews",
            "prices",
            "text",
            "projects",
            "blog"
          ].includes(type)) {

            const items = group(
              type === "categories"
                ? "Продуктови карти"
                : type === "prices"
                  ? "Услуги и цени"
                  : type === "reviews"
                    ? "Клиентски отзиви"
                    : "Допълнителни елементи",
              type === "categories"
            );

            items.content.append(
              smartItems(section.items,type)
            );

            body.append(items.details);
          }

          const visual = group(
            "Визуални настройки"
          );

          const settings = visual.content;

          if (["image-left", "image-right"].includes(type)) {

            settings.append(

              field(
                "Оразмеряване на снимката",
                section.imageFit || "cover",
                value => section.imageFit = value,
                {
                  choices: {
                    cover: "Запълване",
                    contain: "Побиране"
                  }
                }
              ),

              field(
                "Мащаб на снимката (%)",
                section.imageScale ?? 100,
                value => section.imageScale = value,
                {type:"number",min:10,max:100}
              ),

              field(
                "Хоризонтална позиция",
                section.imagePositionX || "center",
                value => section.imagePositionX = value,
                {
                  choices: {
                    left: "Вляво",
                    center: "Център",
                    right: "Вдясно"
                  }
                }
              ),

              field(
                "Вертикална позиция",
                section.imagePositionY || "center",
                value => section.imagePositionY = value,
                {
                  choices: {
                    top: "Горе",
                    center: "Център",
                    bottom: "Долу"
                  }
                }
              )

            );

          }

          settings.append(

            field(
              "Цвят на фона",
              section.background || "#FFFFFF",
              value => section.background = value,
              {type:"color"}
            ),

            field(
              "Цвят на текста",
              section.textColor || "#51483D",
              value => section.textColor = value,
              {type:"color"}
            ),

            button(
              "Възстанови стандартните цветове",
              () => {

                section.background = "";
                section.textColor = "";

                draw();

              },
              "secondary small"
            ),

            field(
              "Подравняване",
              section.alignment,
              value => section.alignment = value,
              {
                choices:{
                  left:"Вляво",
                  center:"Центрирано",
                  right:"Вдясно"
                }
              }
            ),

            field(
              "Вътрешно отстояние",
              section.padding,
              value => section.padding = value,
              {type:"number",min:0,max:160}
            ),

            field(
              "Височина",
              section.height,
              value => section.height = value,
              {type:"number",min:100,max:1000}
            ),

            checkbox(
              "Пълна ширина",
              section.fullWidth,
              value => section.fullWidth = value
            )
          );

          if([
            "categories",
            "gallery",
            "slider",
            "text",
            "projects",
            "blog",
            "reviews"
          ].includes(type)) {

            settings.append(

              field(
                "Брой колони",
                section.columns,
                value => section.columns = value,
                {type:"number",min:1,max:4}
              )
            );
          }

          if(type === "slider") {

            settings.append(

              checkbox(
                "Автоматично възпроизвеждане",
                section.autoplay,
                value => section.autoplay = value
              ),

              field(
                "Интервал на слайдера (ms)",
                section.interval,
                value => section.interval = value,
                {type:"number",min:2000,max:15000}
              )
            );
          }

          body.append(visual.details);
        }

        card.append(header,body);

        cards.append(card);
      });
    }

    const select = document.createElement("select");

    Object.entries(SECTION_TYPES).forEach(
      ([key,label]) => {

        select.add(new Option(label,key));
      }
    );

    const add = node(
      "div",
      "id-section-add"
    );

    add.append(

      actions(

        select,

        button("+ Добави секция",() => {

          const section = newSection(select.value);

          list.push(section);

          activeId = section.id;

          draw();
        })
      )
    );

    container.append(cards,add);

    draw();

    return container;
  };

})();

/* END – SMART SECTION EDITOR */

/* INTER DECOR – AUTO SCROLL TO PAGE EDITOR */

document.addEventListener("click", function(event) {

  const btn = event.target.closest("button");

  if (!btn) return;

  if (!btn.closest(".page-item")) return;

  if (btn.textContent.trim() !== "Редактирай") return;

  requestAnimationFrame(() => {

    const editor = document.getElementById(
      "pageEditorArea"
    );

    if (!editor) return;

    editor.style.scrollMarginTop = "110px";

    editor.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

  });

});

/* END – AUTO SCROLL TO PAGE EDITOR */
/* INTER DECOR – BLOG COMMENTS */

function blogCommentsPanel(article) {

  const wrap = node("div","visual-settings");

  const content = node("div");

  content.hidden = true;

  const statuses = {
    pending:"Чакащ одобрение",
    approved:"Одобрен",
    rejected:"Отхвърлен"
  };

  let filter = "all";

  async function loadComments() {

    const result = await api("/api/comments/admin");

    const items = (result.comments || []).filter(
      item => item.articleId === article.id
    );

    content.replaceChildren();

    const pending = items.filter(
      item => item.status === "pending"
    ).length;

    const approved = items.filter(
      item => item.status === "approved"
    ).length;

    const rejected = items.filter(
      item => item.status === "rejected"
    ).length;

    content.append(

      node(
        "p",
        "section-note",
        "Чакащи: " + pending +
        " | Одобрени: " + approved +
        " | Отхвърлени: " + rejected
      ),

      field(
        "Покажи коментари",
        filter,
        value => {

          filter = value;

          run(loadComments);

        },
        {
          choices:{
            all:"Всички",
            pending:"Чакащи одобрение",
            approved:"Одобрени",
            rejected:"Отхвърлени"
          }
        }
      )

    );

    const visible = items.filter(
      item => filter === "all" ||
        item.status === filter
    );

    if(!visible.length) {

      content.append(
        empty("Няма коментари в тази категория.")
      );

      return;

    }

    visible.forEach(item => {

      const card = panel(
        item.publicName || "Коментар"
      );

      let reply = item.reply || "";

      card.append(

        node(
          "p",
          "",
          "Име: " +
          (item.firstName || "") + " " +
          (item.lastName || "")
        ),

        node(
          "p",
          "",
          "Имейл: " + (item.email || "")
        ),

        node(
          "p",
          "muted",
          "Дата: " +
          new Date(item.createdAt)
            .toLocaleString("bg-BG")
        ),

        node(
          "p",
          "notice",
          "Статус: " +
          (statuses[item.status] || item.status)
        )

      );
const emailStatus = node(
  "p",
  "",
  item.emailVerified === true
    ? "✓ Потвърден имейл"
    : "✕ Непотвърден имейл"
);

emailStatus.style.cssText =
  "font-weight:600;padding:10px 16px;" +
  "border-radius:8px;display:inline-block;" +
  (item.emailVerified === true
    ? "color:#356B43;background:#EAF3E8;"
    : "color:#A34439;background:#F9E9E6;");

card.append(emailStatus);
      const message = node(
        "p",
        "",
        item.comment || ""
      );

      message.style.whiteSpace = "pre-wrap";
      message.style.overflowWrap = "anywhere";

      card.append(message);

      card.append(

        actions(

          button(
            "Одобри",
            () => run(async () => {

              await post(
                "/api/comments/update",
                {
                  id:item.id,
                  status:"approved"
                }
              );

              toast("Коментарът е одобрен.");

              await loadComments();

            }),
            "secondary small"
          ),

          button(
            "Отхвърли",
            () => run(async () => {

              await post(
                "/api/comments/update",
                {
                  id:item.id,
                  status:"rejected"
                }
              );

              toast("Коментарът е отхвърлен.");

              await loadComments();

            }),
            "outline small"
          ),

          button(
            "Изтрий",
            () => run(async () => {

              if(!confirm(
                "Да изтрия ли окончателно коментара?"
              )) return;

              await post(
                "/api/comments/delete",
                {id:item.id}
              );

              toast("Коментарът е изтрит.");

              await loadComments();

            }),
            "danger small"
          )

        ),

        field(
          "Официален отговор от INTER DECOR",
          reply,
          value => reply = value,
          {
            type:"textarea",
            maxLength:5000
          }
        ),

        button(
          "Запази отговора",
          () => run(async () => {

            await post(
              "/api/comments/update",
              {
                id:item.id,
                reply
              }
            );

            toast("Отговорът е запазен.");

            await loadComments();

          }),
          "secondary"
        )

      );

      content.append(card);

    });

  }

  wrap.append(

    node("h3","","Обратна връзка и коментари"),

    node(
      "p",
      "section-note",
      "Коментарите се публикуват само след одобрение."
    ),

    button(
      "Управление на коментарите",
      () => run(async () => {

        if(!content.hidden) {

          content.hidden = true;

          return;

        }

        await loadComments();

        content.hidden = false;

      }),
      "secondary"
    ),

    content

  );

  return wrap;

}

/* END – BLOG COMMENTS */
