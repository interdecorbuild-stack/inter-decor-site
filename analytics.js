
/* INTER DECOR – Analytics & Cookie Consent */

(async function () {
  "use strict";

  if (location.hostname !== "interdecor.bg") return;
  if (/^\/(admin|api|media)(\/|$)/.test(location.pathname)) return;
  if (window.__idAnalyticsInitialized) return;

  window.__idAnalyticsInitialized = true;

  let analyticsId = "";

  try {
    const response = await fetch("/api/site", {
      cache: "no-store"
    });

    if (!response.ok) return;

    const data = await response.json();

    analyticsId = String(
      data.settings?.analyticsId || ""
    ).trim().toUpperCase();

  } catch {
    return;
  }

  if (!/^G-[A-Z0-9]+$/.test(analyticsId)) return;

  const storageKey = "interdecor_analytics_consent_v1";
  const consentDuration = 180 * 24 * 60 * 60 * 1000;

  let analyticsStarted = false;

  function readConsent() {
    try {
      const saved = JSON.parse(
        localStorage.getItem(storageKey)
      );

      if (!saved || saved.expires < Date.now()) {
        return null;
      }

      return saved.choice;

    } catch {
      return null;
    }
  }

  function saveConsent(choice) {
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          choice,
          expires: Date.now() + consentDuration
        })
      );
    } catch {}
  }

  function startAnalytics() {

    if (analyticsStarted) return;

    analyticsStarted = true;

    window["ga-disable-" + analyticsId] = false;

    window.dataLayer = window.dataLayer || [];

    window.gtag = function () {
      window.dataLayer.push(arguments);
    };

    gtag("consent", "default", {
      analytics_storage: "granted",
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied"
    });

    gtag("js", new Date());

    gtag("config", analyticsId, {
      allow_google_signals: false,
      allow_ad_personalization_signals: false
    });

    const script = document.createElement("script");

    script.async = true;

    script.src =
      "https://www.googletagmanager.com/gtag/js?id=" +
      encodeURIComponent(analyticsId);

    document.head.appendChild(script);
  }

  function stopAnalytics() {

    window["ga-disable-" + analyticsId] = true;

    if (typeof window.gtag === "function") {
      window.gtag("consent", "update", {
        analytics_storage: "denied",
        ad_storage: "denied",
        ad_user_data: "denied",
        ad_personalization: "denied"
      });
    }

    document.cookie.split(";").forEach(function (item) {

      const name = item.split("=")[0].trim();

      if (/^(_ga($|_)|_gid$|_gat)/.test(name)) {

        const expired =
          name + "=; Max-Age=0; Path=/; Secure";

        document.cookie = expired;

        document.cookie =
          expired + "; Domain=interdecor.bg";
      }
    });
  }

  const style = document.createElement("style");

  style.textContent = `
    #id-cookie-banner {
      position:fixed;
      bottom:24px;
      left:24px;
      width:420px;
      max-width:calc(100% - 48px);
      max-height:80vh;
      overflow:auto;
      z-index:99999;
      box-sizing:border-box;
      padding:26px;
      background:#FBFAF7;
      color:#51483D;
      border:1px solid #B39A70;
      border-radius:12px;
      box-shadow:0 12px 40px rgba(81,72,61,.16);
      font-family:Arial,sans-serif;
    }

    #id-cookie-banner[hidden] {
      display:none !important;
    }

    #id-cookie-banner h2 {
      font-family:Georgia,serif;
      font-size:23px;
      font-weight:normal;
      color:#51483D;
      margin:0 0 14px;
    }

    #id-cookie-banner p {
      font-size:13px;
      line-height:1.75;
      color:#51483D;
      margin:0 0 18px;
    }

    .id-cookie-actions {
      display:flex;
      gap:10px;
    }

    .id-cookie-actions button {
      flex:1;
      min-height:44px;
      padding:12px 15px;
      background:#F1E9DC;
      color:#51483D;
      border:1px solid #B39A70;
      border-radius:28px;
      font-size:13px;
      cursor:pointer;
    }

    .id-cookie-actions button:hover {
      background:#E7DECB;
    }

    #id-cookie-settings {
      display:inline-block;
      padding:8px;
      border:0;
      background:transparent;
      color:inherit;
      text-decoration:underline;
      font-size:12px;
      cursor:pointer;
    }

    @media(max-width:600px) {
      #id-cookie-banner {
        bottom:12px;
        left:12px;
        width:calc(100% - 24px);
        max-width:none;
        padding:20px;
      }
    }
  `;

  document.head.appendChild(style);

  const banner = document.createElement("section");

  banner.id = "id-cookie-banner";
  banner.hidden = true;

  banner.setAttribute("role", "region");
  banner.setAttribute("aria-label", "Настройки за бисквитки");

  banner.innerHTML = `
    <h2>Вашата поверителност</h2>

    <p>
      Използваме Google Analytics и аналитични
      бисквитки, за да разбираме как се използва
      нашият сайт и да подобряваме съдържанието му.
      Можете да приемете или откажете измерването.
      Вашият избор не ограничава достъпа до сайта.
    </p>

    <div class="id-cookie-actions">
      <button type="button" id="id-cookie-reject">
        Отказвам
      </button>

      <button type="button" id="id-cookie-accept">
        Приемам
      </button>
    </div>
  `;

  document.body.appendChild(banner);

  const settings = document.createElement("button");

  settings.id = "id-cookie-settings";
  settings.type = "button";
  settings.textContent = "Настройки за бисквитки";

  const footer = document.querySelector("footer");

  (footer || document.body).appendChild(settings);

  settings.addEventListener("click", function () {
    banner.hidden = false;
    banner.querySelector("#id-cookie-reject").focus();
  });

  banner.querySelector("#id-cookie-accept")
    .addEventListener("click", function () {

      saveConsent("accepted");
      banner.hidden = true;

      if (analyticsStarted) {
        location.reload();
      } else {
        startAnalytics();
      }
    });

  banner.querySelector("#id-cookie-reject")
    .addEventListener("click", function () {

      saveConsent("rejected");
      stopAnalytics();
      banner.hidden = true;

      if (analyticsStarted) {
        location.reload();
      }
    });

  const consent = readConsent();

  if (consent === "accepted") {
    startAnalytics();
  } else {
    stopAnalytics();

    if (consent !== "rejected") {
      banner.hidden = false;
    }
  }

})();
