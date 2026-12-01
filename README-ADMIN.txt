INTER DECOR – административна галерия

Съдържание:
- index.html и style.css – обновен сайт с галерия и водеща снимка
- functions/api/[[path]].js – API и защита на администрацията
- functions/media/[[key]].js – доставяне на снимки от частния R2 bucket
- admin/index.html – административен панел

ВАЖНО ПРЕДИ ПУБЛИКУВАНЕ:
1. В Cloudflare Pages проекта inter-decor отворете Settings -> Variables and Secrets.
2. Добавете като Production secrets:
   ADMIN_PASSWORD – силна, уникална парола за /admin/
   SESSION_SECRET – случайна тайна с поне 32 символа.
   Не изпращайте тези стойности в чат и не ги записвайте в GitHub.
3. Проверете, че R2 binding-ът е с име IMAGES и сочи към inter-decor-images.
4. След качване изчакайте автоматичния deployment.
5. Отворете https://inter-decor.pages.dev/admin/

Файловете са подготвени за Cloudflare Pages Functions. R2 bucket-ът трябва да остане Private / Public Access Disabled.
Снимките се ограничават до JPG, PNG, WEBP и AVIF, максимум 10 MB на файл.
