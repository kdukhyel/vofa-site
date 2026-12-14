# CLAUDE.md — Vofa Sweets (ڤوفا للحلويات)

Read this whole file before any work in this repo. It holds every brand rule and every decision the owner has made. Fuller history is in `docs/` (see the end of this file).

**Which source wins:** this file, then `docs/vofa-project-instructions.md`, then `docs/vofa-blueprint.md`, then the other docs, and last `docs/vofa-brand-guide.md` (oldest; its known out-of-date points are listed at its top). If two sources disagree and it isn't settled here, ask Khalid.

---

## 1. Who and what

- **Brand:** Vofa Sweets / ڤوفا للحلويات. A Saudi home-bakery sweets brand in Riyadh. Story: made at home with love, from a mother's bakery, premium enough for an occasion.
- **Owner:** Khalid Al-Dukhayel (خالد الدخيل). He decides; you propose.
- **This repo:** the customer website (https://vofasweets.com) and, from Dec 2026, the team app (https://app.vofasweets.com). Plan for the app: `docs/vofa-app-spec.md`.

## 2. How to work with Khalid

- He works mostly from an **iPad or iPhone, in Safari**. Everything must work and look right in iOS Safari. Safari has caused font, clipping and centring bugs before; check those every time.
- **Reply in the language of his latest message** (Saudi Arabic or English). Short, clear, phone-readable.
- **Never change words, prices or brand rules on your own.** If something looks wrong, ask.
- **Never send a message, email or WhatsApp to anyone** (customers included) without showing Khalid the exact text and getting his yes. In the app, any customer-message template's wording is approved by Khalid first.
- **Don't push changes to the live customer site** (`public/`, deployed on every push to `main`) until Khalid has seen and approved them. Build on a branch or behind a flag and show him first.
- Keep a running list of open items; remind him when he brings the information they need.
- For new visual designs, ask a few sharp questions first (feel, colours, materials, references) instead of guessing many options.
- Show visuals when the work is visual (screenshots of the result on a phone-size viewport).

## 3. Name

- English: **Vofa** or **Vofa Sweets**. Capital V, then lowercase. Never VOFA, vofa or Vofaa in running text. The descriptor **SWEETS** is in capitals with open letter spacing, under "Vofa" in the logo.
- Arabic: **ڤوفا**, always with **ڤ** (the three-dot letter, U+06A4). Never فوفا or قوفا. If a font lacks ڤ, use the logo file instead of typing it.
- Arabic leads: on bilingual pieces Arabic comes first or larger.
- **Site name online** (Khalid, 14 Dec 2026): «حلويات ڤوفا — Vofa Sweets» in the tab title, link previews (og:title, og:site_name), JSON-LD and the manifest `name`; the footer line is «حلويات ڤوفا · Vofa Sweets» (a dot, because Arsenica's dash is nearly invisible). The home-screen label stays «ڤوفا»; the team app stays «فريق ڤوفا».

## 4. Colours (only these four)

| Name | Arabic | HEX | RGB | CMYK (print) | Role |
|---|---|---|---|---|---|
| Date Brown | بني | `#33211A` | 51,33,26 | C0 M35 Y48 K80 | Main dark: text, logo, dark grounds |
| Cardamom Olive | أخضر | `#6B6B3A` | 107,107,58 | C0 M0 Y46 K58 | Second dark: grounds, pattern, accents |
| Cream | بيج | `#FFF5E1` | 255,245,225 | C0 M4 Y12 K0 | Main light: page ground, light text on dark |
| Sand Gold | أصفر | `#FFE1A6` | 255,225,166 | C0 M12 Y35 K0 | Highlight: accents, headlines on dark, badges |

- Logo cream is `#FFF5E2` (the logo file's own cream). Treat it as Cream.
- **Foil/gold is shown as Sand Gold `#FFE1A6`.** No other golds or tones. (An older note used #D8B46A; that is superseded.)
- Meaning: brown and olive come from cardamom (الهال) and dates, the Arab authenticity of the products; cream and sand gold come from serenity (الصفاء), the luxury of the occasion.
- Rough balance (recommendation): ~60% cream, 25% brown, 10% olive, 5% sand gold.
- **Good pairs:** brown on cream (default) · olive on cream · cream or sand gold on brown · cream on olive · sand gold on olive (large headlines only) · brown on sand gold (badges, price tags, highlight panels).
- **Never:** brown text on olive or olive on brown; cream on sand gold or sand gold on cream (too little contrast). No gradients, neon or outside colours. Product photos keep their natural colours.
- In code these exist as CSS variables in `public/index.html`: `--cream`, `--brown`, `--olive`, `--gold`, and `--line` (brown at 14% for hairlines). The site uses one darker olive only as a button hover (`#5a5a30`). Reuse these; don't invent new tokens.

## 5. Fonts

- **Arsenica Arabic (Demibold)** for Arabic letters and Arabic/ASCII punctuation. **Regina** for Latin letters and **all digits**.
- Files: `public/fonts/Arsenica-sub.woff2` (subset, ~30 KB), `public/fonts/Arsenica-Demibold.ttf` (fallback), `public/fonts/Regina.woff2`, `public/fonts/Regina.otf`. Preload the two woff2 files.
- **The Arsenica file is a TRIAL.** Its digits print a "TRIAL FONT" stamp. So Arsenica's `unicode-range` must **never include digits (U+0030–0039)**. Copy the exact `@font-face` rules from `public/index.html`:
  - Arsenica: `U+0020-002C, U+002E-002F, U+003A-0040, U+005B-0060, U+007B-007E, U+00A0, U+00A9, U+00AB, U+00B7, U+2212, U+00BB, U+00D7, U+2010-2027, U+0600-065F, U+066A-06EF, U+06FA-06FF, U+0750-077F, U+FB50-FDFF, U+FE70-FEFF, U+200C-200F`. It also skips U+002D (hyphen) and U+0660–0669 (Arabic-Indic digits).
  - Regina: `U+0030-0039, U+0041-005A, U+0061-007A, U+002D, U+0040, U+002E, U+0026, U+005F, U+002C, U+0027`.
- **Arsenica's hyphen and dashes are nearly invisible**, which is why the hyphen goes to Regina. Don't use en/em dashes in Arsenica text where they must be seen.
- Show prices, times, order numbers and phone numbers with **Western digits (0–9)** so Regina renders them. Never use Arabic-Indic digits in brand UI.
- Body stack: `Arsenica, Regina, "Geeza Pro", Tahoma, sans-serif`; English pages: `Regina, Arsenica, ...`.
- A licensed Arsenica (with web licence) is still needed before commercial print and should be swapped in on the web when Khalid provides it.
- Supporting fonts in the designer's files (Adobe Arabic, Apple Chancery) are **not** used on the web.

## 6. Logo

- **Primary logo:** the combined lockup — ڤوفا on top, Vofa in the middle, SWEETS underneath. Use the vector, never retype it.
- Source: the `<symbol id="vlogo">` in `public/index.html`; standalone copies in `docs/brand/logo-brown.svg`, `logo-cream.svg`, `logo-sand.svg`.
- **viewBox rule (learned the hard way):** the symbol uses `viewBox="-8 -8 271.12 259.14"` (this already includes a small safety margin). Every `<svg>` that `<use>`s it must have `viewBox="0 0 271.12 259.14"`. Repeating the negative offset shifts the logo off-centre. Don't add a second margin. Give the svg `overflow:visible`.
- Centre it by its frame. In the designer's artwork SWEETS sits ~3.5% right of centre; leave it as is (don't "fix" it).
- Colours: brown on cream or sand gold; cream (#FFF5E2) or sand gold on brown or olive; olive on cream. **Never brown on olive or olive on brown.**
- Never stretch, squash, rotate, outline, shadow, recolour outside the palette, or add effects. Never put it on a busy photo without a solid area behind it.
- Small spaces (icons, stickers, watermark): wordmark only, no tagline.

## 7. Motif: the fan (المروحة)

- A symmetrical fan-shaped emblem: flat top bar, three stepped tiers, sides tapering to a point at the bottom, seven blades converging on that point. Shape: `docs/brand/fan.svg` (the `<path id="m">` in `public/index.html`).
- **Use sparingly**, the way the gift card does: **one small fan, or one short row of five small fans.** Never rows all around, never big patterns.
- **Or as a faint tone-on-tone pattern** behind content: the site hero uses an olive fan pattern on brown at **opacity .45**, tile 120 × 132, fans at scale .3. Keep patterns at low visual weight and never behind small text.
- Never stretch it out of proportion.

## 8. The door (الباب)

- A full half-circle top with straight sides, **always standing on an edge** (bottom of a post, a band, a box edge), open at the bottom, like a home's doorway (it says تفضّل).
- Olive door on brown or cream, or brown door on cream. Optional thin inner line in sand gold or cream, set in from the edge, open at the bottom.
- Holds the product photo or the logo. **One door per design, no text inside it.**
- An arch floating mid-surface is "the window" (a different shape). The site hero's tall rounded card (`border-radius: 999px 999px 28px 28px`, 1.5px sand-gold border) is the site's arch.

## 9. Words

- **Slogan:** «ڤوفا يواجـــه» — exactly so, with the stretched letters, **no exclamation mark**, never add words.
- **Tagline:** «من دفء مخبز أمي». English: "From mother's oven, still warm".
- Other approved lines: «صُنع بحب ليُقدّم لكم بكل فخر» (Made with love, presented to you with pride) · «شكراً لثقتكم بـ ڤوفا» (Thank you for trusting Vofa).
- **Tone:** warm, Arab, authentic, quietly luxurious. A warm Saudi host: personal, grateful, proud of the craft, never loud, salesy, pushy or boastful. Speak as "we" to "you" in the respectful plural (لكم، ثقتكم). Headlines 2–6 words.
- **No emoji in brand materials** (UI, images, print). Instagram captions follow Khalid's caption template (in `docs/vofa-blueprint.md` §5), which uses a few of his own emoji and key phrases.
- Close buttons say **«العودة»** (English: "Back") in the brand font, **never ×**.
- Write «المكرمل» only in the descriptions (Ajwa, figs), never in a product name.

## 10. Contact and ordering facts

- WhatsApp / phone: **0535724622** (+966 53 572 4622; in links `966535724622`). The brand board's 535 734 622 is a typo.
- Email: **hello@vofasweets.com** (public, sender name «Vofa Sweets»). **khaled@vofasweets.com** (Khalid; suppliers, printers, partners). Reply from the address that received the message.
- Social: **@vofa_sa** on Instagram, TikTok (tiktok.com/@vofa_sa), Snapchat (snapchat.com/add/vofa_sa).
- Pickup: Al Malqa, Riyadh. Map: https://www.google.com/maps?q=24.8096608,46.6127744. **Never name the shop at that location.**
- Delivery inside Riyadh: **40 SAR**, shown in the basket only.
- Gift wrap with gift card: **15 SAR**. Writing a card message is **switched off** until Khalid says (today `MSG_ON` in the site script; from the team app launch, the «كتابة عبارة بطاقة الهدية» switch in the app's store page).
- Tray filling (تعبئة الصواني): price agreed per tray size on WhatsApp, **never shown as a number**.
- Orders at least **one day ahead**. Time slots **12:00 PM – 10:00 PM**.
- Order number format (Khalid, 14 Dec 2026): **V- and a counting number, V-101, V-102, V-103 …** (the bare 101 … of earlier the same day becomes V-101; order 101 was renamed V-101), shared by site and WhatsApp orders (settings `order_seq`, migration 0007). The site asks the app for one when the order form opens (`POST /api/ref`) and keeps it until «طلب جديد». The earlier `V-MMDD-123` is still accepted from old pages.

## 11. Menu (SAR) — never change without Khalid

| Item (AR) | English | Price |
|---|---|---|
| تمر العجوة المحشي بالبيكان — **best seller (الأكثر طلبًا)** | Ajwa dates stuffed with pecans | half kilo **99**; by the kilo, priced on the **total kilos of Ajwa in the basket**: 1 kg **179**, 2 kg **169/kg**, 3 kg+ **159/kg** (159 is the floor). The half kilo is fixed and doesn't count toward the kilo total. |
| التين المجفف المحشي بالبيكان (id `fig`; Khalid, 14 Dec 2026; «المكرمل» in the description only) | Dried figs stuffed with caramelized pecans | same as Ajwa: half kilo **99**, by the kilo 179 / 169 / 159. **The kilo discount counts each product's own kilos only** (Khalid, 14 Dec 2026: 1 kg figs + 1 kg Ajwa is two 1-kilo prices, not the 2-kilo price). Photo: `img/tray.jpg`. Live on the site since 14 Dec 2026. |
| البسبوسة | Basbousa | 80 |
| ميني جلاش بالجوز والكاسترد | Mini galash with walnuts & custard | 140 |
| بقلاوة بالفستق والبرتقال | Pistachio & orange baklava | 140 |
| ليالي لبنان | Layali Lubnan | 160 |
| تشيز كيك التمر | Date cheesecake | 100 |

- Menu data lives today in the `items` array inside `public/index.html` (Arabic `ar`/`d`, English `ne`/`de`, `sizes`, gallery `g`, `best:true` on Ajwa, `tiers:true` for the kilo pricing). The basket stores lines by **item index : size index** (`"5:1"`) in localStorage (`vofa-v` = 3).
- **Live since 14 Dec 2026 (site linked to the team app):** the menu comes from the app's database (D1), injected by the worker into `#menu-data`; the built-in list (`BUILTIN`, with fixed ids `basbousa, galash, baklava, layali, cheesecake, ajwa`; sizes `s`, `h`, `k`) is the fallback. Basket keys become **item id : size id** (`"ajwa:k"`), migrated once (`vofa-v` = 4). Never reuse or rename an item id.
- localStorage keys in use: `vofa-cart`, `vofa-cust`, `vofa-draft`, `vofa-lang`, `vofa-last`, `vofa-v`. Wrap every read/write in try/catch.

## 12. Site decisions (don't undo)

- Front: the logo inside the tall arch only, with **two stacked buttons of equal width**: «تصفّح القائمة» (sand gold) and an Instagram icon with «تابعنا» (cream outline). **No slogan, no QR code, no written WhatsApp number line, no prices in the header.**
- Instagram buttons: icon + «تابعنا», no username.
- Best-seller badge: the **olive hanging tab with the gold fan**, on the **right in Arabic, left in English**. Best seller listed first.
- Keep the hover zoom on product photos, **only on devices that really hover** (`@media (hover:hover) and (pointer:fine)`).
- Swipe photo tracks: each image in its own clipped slide.
- Customer reviews («من رسائل عملائنا»): copy the message text, name the product, tap to open the screenshot. **Blur every name, face, phone number and private home interior; show only the sweets.**
- Arabic default; English via the top button (remembered) or `?lang=en`. The WhatsApp order message goes in the customer's language.
- Speed: WebP with JPG fallback, 600 px card images, only the first two cards load eagerly, fonts preloaded.
- Respect `prefers-reduced-motion`. Focus rings: 3px olive outline.
- **Loading screen** (Khalid, 14 Dec 2026, «الأولى»): cream screen with the brown fan that draws itself, fills, rests and fades (3.2 s loop; `#vload`, `.vload` CSS). It leaves as soon as the page is ready, without waiting for the fan to finish (Khalid, 14 Dec 2026: don't slow the site; site: page parsed and fonts ready, at most 3 s; failsafe 6 s in CSS); on the site once per visit (sessionStorage `vofa-ld`), in the team app on every open. Reduced motion: a still fan.

## 13. Social media rules (for the app's posting page)

- **Feed grid (posting-page blueprint, 14 Dec 2026): a checkerboard.** Every feed post (photo, carousel, reel) alternates brown and cream: the next one is the opposite tone of the last published one. Stories and reviews don't count. The app warns before breaking it («المنشور الجاي لازم يكون …»). **Special posts** (e.g. the scheduled Ramadan rows) have no tone and are skipped by the checkerboard; the editor's «منشور مميز، خارج ترتيب الألوان» checkbox was removed (Khalid, 14 Dec 2026), so new posts always take a tone. (This replaces the 4 Dec three-column rule: cream · brown arch · cream.)
- Post 1080 × 1350. Openings 853 × 960, top 120 px. Middle-column template: brown with faint olive fan pattern (.45), arch with thin sand-gold line, cream logo 150 px wide centred at y = 1215. Reel 1080 × 1920 with the layout scaled into the centre 3:4 band. Details: `docs/vofa-post-templates.md`.
- Khalid's standing rule: photos/videos go into the middle-column template first, he adjusts zoom, rotation and position himself, then approves; **nothing is posted without his yes**. **Scheduling counts as that yes** (Khalid, 14 Dec 2026): a scheduled post goes out at its time with no further approval. Rhythm: **one feed post every 3 days**.
- Stories 1080 × 1920: keep text and logo out of the top 250 px and bottom 250 px.
- **No text on post images**; words go in the caption (Khalid's template).
- Product must nearly fill the opening; use HD originals, never the compressed site photos.
- Multi-post banners: one continuous sentence across posts, kashida only at seams. See `docs/vofa-multi-post-banners.md`.
- TikTok: posting from an unaudited API client is private-only; needs TikTok's audit or a third-party poster. Instagram: professional account, Standard Access is enough for Vofa's own account.

## 14. Technical setup

- Team app (live at app.vofasweets.com since 14 Dec 2026; linked to the live site on 14 Dec 2026 at Khalid's request): `app/` is a second Worker **"vofa-app"** (D1 `vofa-db`, R2 `vofa-media`, email sending). The site worker reaches it only through the `APP` service binding (`Site` entrypoint): menu, `POST /api/order`, photos at `/m/...`. Deploy `app/` before the site. Test copies: `vofa-app-test` (`cd app && npx wrangler deploy --env test`) and `vofa-test` (`cp public/vendor/leaflet/leaflet.js public/vendor/leaflet/leaflet.js.txt && npx wrangler deploy -c wrangler.test.jsonc`; this branch's page and new files bundled in, other files from the live site) on workers.dev, with `vofa-db-test`. The app's own files are bundled into its Worker (`app/src/static.js`), because file uploads can't be made from Claude's cloud sessions. The redirect is driven by the `CANON` var (empty in the test copy).
- Cloudflare Worker **"vofa"** (`wrangler.jsonc`, `src/index.js`) serves `./public` on vofasweets.com and www (www and vofa.vofasweets.workers.dev redirect to vofasweets.com, **except `/ig/`**, which scheduled Instagram posts fetch from the workers.dev address — keep `/ig/` files and that exception).
- Cloudflare Workers Builds deploys **every push to `main`** automatically. `public/version.txt` shows the last deploy.
- Security headers and 30-day image/font caching are set in the worker; keep them.
- SEO: canonical, og tags, JSON-LD (Bakery, no shop name), hreflang, `robots.txt`, `sitemap.xml` all use https://vofasweets.com.
- `netlify.toml` (publish = public) is a backup host.
- Scheduled Ramadan 2027 posts depend on `public/ig/ramadan/*`. Don't move or rename anything in `public/ig/`.

## 15. Team app (app.vofasweets.com) — summary

Full plan: `docs/vofa-app-spec.md`. Key decisions:
- Installable PWA on iPhone/iPad (Arabic RTL, brand fonts and colours, home-screen icon from Khalid's image of 14 Dec 2026: cream ground, brown arch, cream logo; files `app/public/apple-touch-icon.png`, `icon-64/192/512.png`).
- **Exactly three users, all with full access** (store editor, orders, posting, stock and accounts). Nobody else.
- Login (Khalid, 14 Dec 2026): **there is no WhatsApp Business API.** First login with a 6-digit **code sent by email** (only the three team emails, which must be verified destination addresses in Cloudflare Email Routing), then **Face ID (passkey)**. Code email approved by Khalid (14 Dec 2026): from «Vofa Sweets» <app@vofasweets.com>, subject «رمز الدخول لتطبيق ڤوفا: 123456», body «رمز الدخول: … / صالح لمدة 10 دقائق. / إذا لم تطلب هذا الرمز فتجاهل هذه الرسالة. / Vofa Sweets». Users (all three, 14 Dec 2026): Khalid, **الجوري** and **وفاء**; each address must be a verified destination in Cloudflare Email Routing before code emails arrive.
- **Home page** (first tab; Khalid, 14 Dec 2026, "very, very simple"): the greeting «الله حيّ، (first name)!» in the header (replaced the date, Khalid 14 Dec 2026), three counts (new · preparing · ready), then «الخطوة التالية»: each live order with one next-step button. **A new site order first shows «تأكيد الطلب», then «الطلب مدفوع؟» («مدفوع» / «غير مدفوع», answered once; `pay_checked`), then the usual steps** (Khalid, 14 Dec 2026). Each home order card shows the order's **progress** (Khalid, 14 Dec 2026, option 2): numbered circles joined by a line with each status name under them; finished steps olive with ✓, the current one brown with a sand-gold number and a soft ring, the coming ones faint (pickup 4 steps, delivery 5). Buttons with a customer message open WhatsApp with the approved text and move the order on (pickup: new → «أرسل رسالة التأكيد», preparing → «صار جاهز، أرسل للعميل», ready → «استلمه المندوب، أرسل للعميل»; delivery: new → «أرسل رسالة التأكيد», preparing → «صار جاهز», ready → «استلمه المندوب، أرسل للعميل», picked up → «تم التوصيل، أرسل للعميل»; delivery ready/picked up also show the driver-copy button). **«طلب واتساب»** also sits on the home page under the counts (Khalid, 14 Dec 2026). Tabs, right to left (Khalid, 14 Dec 2026): الرئيسية · الطلبات · أنشر · الحسابات · المتجر. **Settings «الإعدادات»** (was «الحساب»; Khalid, 14 Dec 2026) is not a tab: a small gear in the home header's corner opens it, with «العودة».
- **Accounting page «الحسابات»** (Khalid, 14 Dec 2026; all suggestions approved): one month at a time (arrows), net card (brown) with a comparison to the previous month, income and expense boxes, «إضافة مصروف» / «إضافة دخل», bars «أين ذهبت المصروفات» and «من أين جاء الدخل» (by product), the month's entries, and a warning for finished orders not marked paid. **An order counts as income when finished** (delivery: «تم التسليم»; pickup: «استلمه المندوب»), dated by its order day, **without the 40 SAR delivery fee**; gift wrap (15) counts. Tray filling is priced on its order (see below); manual income types stay: تعبئة صواني · طلب خارج الموقع · أخرى. Expense types: مواد خام · تغليف وعلب · توصيل · تسويق · أدوات ومعدات · رسوم واشتراكات · أخرى. **No receipt photos.** Any past date can be entered; quick repeat of recent entries; entries can be edited or deleted (logged). **No payment-method option** (Khalid, 14 Dec 2026: everything is by transfer). Money stored in halalas (`entries` table, migration 0004; `orders.pay`). Code: `app/src/accounts.js`.
- **WhatsApp orders, total by hand, tray price** (Khalid, 14 Dec 2026): «طلب واتساب» in the orders page header opens a form (mobile, which fills the name of a past customer; name; pickup or delivery with the pasted location link or national address; day and time; items from the menu with + and −, priced like the site incl. Ajwa kilo tiers; gift wrap; tray filling with an optional agreed price; note; optional total by hand). **By voice** (Khalid, 14 Dec 2026): a microphone button at the top («قل تفاصيل الطلب بصوتك») records up to 2 minutes; the phone turns it into 16 kHz WAV, `POST /api/ai/order` writes it down with Workers AI Whisper (`@cf/openai/whisper-large-v3-turbo`, Arabic, prompted with Saudi phrases so it follows the Saudi dialect) and the text model fills the fields (phone, name, method, national address, day, time, items, gift, tray and its price, note); the transcript is shown under «سمعت:»; nothing is saved until the team checks and presses «حفظ الطلب». Free daily allowance; the worker's Permissions-Policy allows `microphone=(self)`. It gets the next order number (101, 102 …), `source = 'wa'`, is confirmed at once, and then works like a site order (next steps, messages, accounting). Any order's **total can be set by hand** («تعديل المجموع», with an optional reason; the worked-out total stays shown, crossed out; `total_adj`, `adj_note`). **Tray filling price** («سجّل سعر الصواني»): one price, or itemised lines (what, how many, price each; `tray_price`, `tray_lines`). Final total = the total by hand, or the worked-out total plus the tray price; income = final total − 40 for delivery. A tray order with no price shows a reminder on the home page (with «سجّل السعر») and on the order page, and a warning in «الحسابات» («طلب باسم … فيه تعبئة صواني لم يُسجَّل سعرها»); pricing is done from the home page or the order, not from accounting. Migration 0005.
- **Google Sheet «حسابات ڤوفا»** in Khalid's Drive (tabs الملخص · الدخل · المصروفات · المنتجات): one way, app → sheet, about every minute, through an Apps Script the app generates («الإعدادات» → «Google Sheet للحسابات» → «ربط Google Sheet»; four steps; the script pulls `/feed/accounts?key=…`; only the key's hash is stored, `sheet_key`; «ربط من جديد» replaces the key). The sheet shows customer name and order number only, **no phone numbers**. The sheet's link is saved as `sheet_url`.
- **Posting page «أنشر»** (Khalid's blueprint, 14 Dec 2026; code `app/public/post.js.txt`, server `app/src/posting.js`, migration 0006). Main page: «أنشر» (hamza above the alif everywhere: tab, title, «أنشر الآن»; Khalid, 14 Dec 2026) and «نشر رأي», «وش أنزّل» (product ranking by days since last post, Ajwa +7, the tone due shown as a brown or cream pill in its own colour, the last recorded post), «المجدول» (nearest first, Khalid 14 Dec 2026; thumb, Riyadh time, «أنشر الآن», an olive «تعديل» that opens the full editor: photo or video, framing, caption, date (Khalid, 14 Dec 2026; ready-made Ramadan rows change their time only), «حذف», warning when two neighbours share a tone), «المواسم» (hashtags, two-word ones with an underscore such as #اليوم_الوطني; Hijri dates approximate). Editor: صورة / فيديو / ستوري, templates (reel: الأساسي · الصواني; story: الأساسي · القائمة · المناسبات), tone with «التالي», drag/pinch, long-press «الأصل», «توسيط», «تراجع», light and warmth, grid crop preview, carousel (up to 10), video trimming by start and end only (Khalid, 14 Dec 2026: no part selection, speed or cut), with the clip's frames along the trim bar, sound (clip + added track; the clip is silent by default and its volume is raised only with the «المقطع» slider under «الصوت», no separate mute button; Khalid, 14 Dec 2026), cover, caption, labelled «التعليق» in the app (Khalid, 14 Dec 2026), from Khalid's template, «معاينة الشبكة», «جدولة» (Riyadh date and time; default the first free day 3 days after the last feed post or scheduled one, at 8:00 PM or the best hour from reach), «جدولة عدة صور» on the main page (up to 20 photos at once: each one framed, named by the AI, alternating tones, 3 days apart), «أنشر الآن», «حفظ». Video is rendered on the phone (WebCodecs H.264 + AAC, `app/public/vendor/mp4-muxer.js.txt`, MIT). Files go to R2 (`p-….jpg/mp4`), served at `/pub/…`. **AI** (Workers AI, free allowance): `@cf/qwen/qwen3.8-27b` (fallback Llama 4 Scout) names the product, centres it, and in «نشر رأي» blurs names, numbers and faces in the screenshot and copies the text; it can miss a name inside a bubble, so the team checks and blurs by finger. Review image = the published story template (Khalid, 14 Dec 2026): brown, gold fan, «من رسائل عملائنا», cream card with the trimmed screenshot, product pill, cream logo; blur by finger on the card. A published review goes to the website's «من رسائل عملائنا» at once, in the same design (table `reviews`, through `Site.menu()`; deleting the post removes it). **Instagram:** automatic publishing needs a Meta app and one secret, `IG_TOKEN` (a System User token that never expires; the account id is found from it, `IG_USER_ID` optional). Not set yet. Recommended over Windsor.ai, whose posting runs only inside Claude sessions. Until then «أنشر الآن» opens the share sheet in one tap (due posts' files are fetched ahead; caption copied; then «نزل المنشور؟» records it), with «شارك إلى إنستغرام» and «شارك إلى تيك توك» buttons (TikTok: share sheet only, no auto-publishing until TikTok audits the app); tapping a scheduled post's thumbnail shows it full size; finished photos keep Display P3 colour at JPEG 97%, video 20 Mbit/s and «نزل، سجّله» records it; at the scheduled time a push «حان وقت المنشور» opens the page. Cron: every 5 minutes (due posts) and 11:34 AM Riyadh (if a feed post is due today and none is scheduled: push «ما فيه منشور اليوم» / «اليوم موعد منشور جديد وما فيه شي مجدول. أضف منشور.»). Other pushes: «نزل منشور جديد» after each automatic post, «ما انشر» on failure. **No daily posting reminder** (Khalid, 14 Dec 2026; the Claude reminder task was deleted). **Ramadan 2027** rows are in the app's schedule (campaign 1 Feb 2027 8:17 PM, greeting 7 Feb 2027 9:13 PM Riyadh, each three posts + a story, files copied to R2 from `public/ig/ramadan/`); the first post of a row (template `row-start`) is held with a push «صف الصور ما نزل» if the account's post count isn't a multiple of 3. The two Claude Ramadan tasks are switched off. The greeting assumes Ramadan starts Mon 8 Feb 2027: move it in the app if the moon sighting says otherwise. The checkerboard starts from zero (Khalid, 14 Dec 2026): no «آخر منشور في الحساب كان؟» question; the first post may be either tone.
- **Claude bar** (voice, photos, actions after «نفّذ», cost shown in «الإعدادات»): built, then **parked by Khalid** until the posting and accounting pages exist. Code kept in branch history (commit 824496c). Needs an Anthropic API key as a Cloudflare secret and prepaid credit; estimate with Claude Opus 5.5 about 0.10–0.15 SAR per command.
- **Approved 14 Dec 2026 (second round), live in the app:** settings «المندوب» saves one fixed driver number (`driver_phone`); delivery orders then show «أرسل للمندوب» (opens the driver's chat with the driver-copy text) above «نسخ معلومات التوصيل للمندوب», which stays. «عميل مميز» tag for a customer with 2 or more orders, grouped by mobile number (`cust` in `/api/orders`), with «طلباته السابقة» on the order page. Store page lists items most ordered first (best seller first on a tie; «ترتيب القائمة» still sets the site order). Monthly report: push «تقرير شهر …» on the 1st at 11:34 AM Riyadh for the month before (`report_sent`), opens «تقرير …» (net, income, expenses, orders, average order, customers, returning customers, best sellers, income sources, top expenses, warnings); «تقرير الشهر» button in «الحسابات». Every push opens its own order (thanks push → the order, which shows «أرسل رسالة الشكر» while due). Live 14 Dec 2026 (third round): **order search** (top of «الطلبات»: name, mobile or order number, across every order including old ones, `GET /api/orders/search`; «مسح» clears it, no ×); **offline mode** (the service worker keeps the app's files, the page keeps the last data in localStorage `vofa-c:*`; order changes and account entries made offline wait in `vofa-q` and are sent in order when the connection returns; a sand-gold strip above the tabs says «بدون اتصال · … بانتظار الإرسال»; a new WhatsApp order still needs the connection; signing out clears the kept data); **outage alerts** (every 5 minutes the app opens the site; after two failures in a row one push «الموقع ما يفتح», or «الموقع ما يقرأ القائمة» when the site opens without the app's menu, and «الموقع رجع» when it is back; settings `health`). Approved, to build: large-orders form, inventory + profit per product (an on/off switch in settings; profit only when inventory is on), loyalty card. No internal note on orders (Khalid: not needed). **Social publishing goes through Windsor.ai for now** (Instagram and TikTok are both connected there; Khalid, 14 Dec 2026: don't rely on the Meta app until it is set up).
- Site, live since 14 Dec 2026 (Khalid approved): the stuffed figs; «أضف معه» box inside the Ajwa card (the figs) and the fig card (the Ajwa) with **small boxes for every size: نصف كيلو · 1 كيلو · 2 كيلو · 3 كيلو** with their prices (tap to add, tap again to remove); under each product, below the add button, **all** of that product's customer messages in a row you swipe («من رسائل عملائنا», **no count**; each opens its screenshot; tag → product map `RITEM`); filter chip «التمر والتين المحشي» / "Stuffed dates & figs"; a **share button** by each product name: link `https://vofasweets.com/?p=<item id>` (with `&lang=en` in English) opens the page at that product, and the site worker puts the product's name, description and card photo into the link preview (og tags).
- Store photos (Khalid, 14 Dec 2026): «ضبط الصورة» moves a photo in its frame with one finger and zooms with two; a newly added photo opens there at once. Orders list filter «المكتملة» (was «المسلّمة»).
- Stages: 1 store editor (pencil → edit → ✓ → live in seconds), 2 orders (live, statuses جديد / قيد التحضير / جاهز / استلمه المندوب / تم التسليم, paid flag, message to customer), 3 posting, 4 stock and accounts.
- Order messages to customers (later, needs a WhatsApp Business API): from Vofa's number using **Meta-approved templates whose wording Khalid approves**. Until then (approved 14 Dec 2026): the order page (top to bottom: details, items, payment, status, «رسالة للعميل»; no «واتساب العميل»/«اتصال» buttons, Khalid 14 Dec 2026; **pickup orders end at «استلمه المندوب»**, only delivery orders have «تم التسليم») has **one customer-message button that follows the status** (new and «قيد التحضير» share the «received» message; delivery «جاهز» has none) and opens the customer's chat with a ready message, Khalid presses send. Pickup: new (received, being prepared; also moves the order to «قيد التحضير») · ready (ready, waiting for your driver, with the pickup map link) · picked up (handed to your driver). Delivery: new · picked up (on the way) · delivered. The Arabic and English texts, the driver-info text, the map wording and the gift line «وحدد موقعه في عنوان التوصيل» are approved (14 Dec 2026); the team edits them in the app («الإعدادات» → «رسائل العملاء», stored as `tpl:<key>` in settings, defaults in `app/src/templates.js`; the live texts are Khalid's own edits in the singular «طلبك، ثقتك», and on 14 Dec 2026 at his request Claude added a few emoji to them in the app: ✅ 🗓️ 🎁 📍 🚗 ✨ 🏡 🤎, and 📦 👤 📞 📍 🏠 🗓️ on the driver copy; Khalid approved them, and the English texts were rewritten to match his Arabic edits, approved in advance, 14 Dec 2026). **Thank-you and review request** (Khalid, 14 Dec 2026; his wording, emoji included): 24 hours after an order is finished (`done_at`, set when it reaches «تم التسليم» / pickup «استلمه المندوب»), for 7 days, the home page shows it under «رسالة شكر وطلب رأي» (with one push to the team when it appears: «رسالة شكر» / «طلب (name) اكتمل من يوم. رسالة الشكر جاهزة في الرئيسية.»; `thanks_push`, migration 0010) with «أرسل رسالة الشكر» (opens the customer's chat with template `thanks`) and «تخطّي» (`thanks` 1 sent, 2 skipped; migration 0008). Arabic: «أهلاً [الاسم]، / أتمنى الطلب راق لذائقتك الكريمة.🤎 / يسعدني أسمع رأيك، فرأيك يهمني ويساعدني أقدّم لك الأفضل.🙏🏻 / شكراً لثقتك بـ ڤوفا.🌴»; English (approved by Khalid, 14 Dec 2026): «Hello [name], / I hope the order was to your liking.🤎 / I would love to hear what you think; your opinion matters to me and helps me serve you better.🙏🏻 / Thank you for trusting Vofa.🌴». Delivery orders also have «نسخ معلومات التوصيل للمندوب» (copy, paste into the driver's chat; later: the driver's number to open the chat directly). **Bank details** (Khalid, 14 Dec 2026; template `bank`, «معلومات البنك للتحويل (قبل الدفع)», editable like the others): under the home page's «الطلب مدفوع؟» and on the order page under «الدفع» while unpaid, «أرسل معلومات البنك» opens the customer's chat with the message (singular, amount from the order's total, Alinma, beneficiary «وفاء عبدالرحمن» / "Wafa Abdulrahman", IBAN SA8505000068201009063000 written as one unbroken string so WhatsApp offers to copy it; no second message) and marks the order «أُرسلت معلومات البنك» (`bank_sent`, migration 0009); «نسخ معلومات البنك» copies it as a spare. A tray order with no price shows an optional box «القيمة النهائية مع الصواني (اختياري)» under the send button: filled, the message carries that amount and it is saved as the order's total by hand (note «القيمة النهائية في رسالة البنك»); empty, the message goes without an amount. **WhatsApp Business only** (Khalid, 14 Dec 2026): «الإعدادات» → «واتساب للأعمال» has a per-device switch (localStorage `vofa-wab`) that opens the message buttons through `whatsapp-business://send?phone=…&text=…` instead of wa.me, so the personal WhatsApp never opens, and a «تجربة» button; that link isn't documented by WhatsApp, so it is tested on each phone before switching on.
- Delivery address on the site (approved 14 Dec 2026): «حدد موقعك على الخريطة» (Google Maps when the site worker has the Cloudflare secret `GOOGLE_MAPS_KEY`, a browser key restricted to the site in Google Cloud, injected into `<meta name="gmaps-key">`; Khalid chose Google, 14 Dec 2026. Without the key, or if Google fails, the free OpenStreetMap map via Leaflet in `public/vendor/leaflet/`; loaded only when opened; centre pin, «موقعي الحالي», «اعتمد الموقع») **or** «أو اكتب العنوان الوطني المختصر» (4 letters + 4 digits, e.g. RRRD2929); one is required; no extra details field. The WhatsApp order message gets «الموقع: (Google Maps link)» and «العنوان الوطني: …»; orders store `loc` and `naddr`.
- Customer mobile field in the order form: approved by Khalid (14 Dec 2026); required, «رقم الجوال» / "Mobile number", error «اكتب رقم جوالك بهذا الشكل: 05xxxxxxxx», and the line «الجوال: 05…» in the WhatsApp order message (wording approved 14 Dec 2026). App name on the home screen: «فريق ڤوفا» (approved).
- Proposed stack: Worker + D1 (data) + R2 (photos). Secrets (API tokens) go in Cloudflare secrets, never in the repo or chat.

## 16. Open items to remind Khalid about

Loyalty card: the gift, the number of orders, and the exact WhatsApp line · large-orders form: the «3 days ahead» rule and wording · publishing through Windsor.ai (Instagram and TikTok connected; Khalid, 14 Dec 2026: use Windsor now, Meta later): TikTok videos only, waiting on Windsor support (reference 72830945) about verifying https://app.vofasweets.com/pub/ as a video_url prefix · Google Business Profile (service-area business, no address shown) · WhatsApp Business quick replies (wording to approve) · hello@ mail landing in junk (SPF/DKIM/DMARC) · Instagram auto-publishing via Meta app + IG_TOKEN (later) · Google Maps key (GOOGLE_MAPS_KEY on vofa and vofa-test; Saudi billing goes through CNTXT or a Maps reseller; Khalid emails maps@cntxt.com with the freelance certificate) · Ramadan greeting date after the moon sighting (7 Feb 2027) · Claude bar (parked) · WhatsApp API (none yet) · servings per item · stuffed-fig add-on price · payment provider then Apple Pay · seasonal banner · FAQ · days off · allergen line (most items contain nuts) · last order time · occasion boxes · box choice · licensed Arsenica · gift-card pocket choice · gift-card message switch.

## 17. Docs in this repo

- `docs/vofa-app-spec.md` — the team app plan.
- `docs/vofa-project-instructions.md` — Khalid's working rules (claude.ai project).
- `docs/vofa-blueprint.md` — full history: site, gift card, box, social, payments, open items.
- `docs/vofa-post-templates.md` — middle-column post/reel template and render script.
- `docs/vofa-multi-post-banners.md` — panoramas across posts, seam rules, Ramadan looks.
- `docs/vofa-order-follow-up.md` — order follow-up plan, WhatsApp API costs, tool options.
- `docs/vofa-ideas-for-later.md` — the original control-panel idea.
- `docs/vofa-brand-guide.md` — the original brand guide (oldest; newer rules above win).
- `docs/brand/` — logo SVGs (brown, cream, sand) and the fan SVG.

These are copies of the claude.ai project docs as of 14 Dec 2026. When a decision changes, update this file and the doc together.
