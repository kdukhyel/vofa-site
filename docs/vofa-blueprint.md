# Vofa blueprint

What has been built for Vofa Sweets, how it works, what was decided, and what is still open. Last updated 5 December 2026 in the claude.ai project (copied here 14 December 2026). CLAUDE.md holds any newer decisions.

## 1. Brand basics
- **Brand:** Vofa / Vofa Sweets / ڤوفا للحلويات. A Saudi home-bakery sweets brand in Riyadh.
- **Owner:** Khalid Al-Dukhayel (خالد الدخيل), kdukhyel@gmail.com.
- **Contact:**
  - WhatsApp and phone: 0535724622 (+966535724622). The brand board's 535 734 622 is a typo.
  - Instagram, TikTok and Snapchat: @vofa_sa.
- **Palette:** brown #33211A · olive #6B6B3A · cream #FFF5E1 · sand gold #FFE1A6. Use only these; foil is shown as sand gold.
- **Fonts:**
  - Arsenica Arabic Demibold is used for Arabic and punctuation. The file we have is a trial: its digits print a "TRIAL FONT" stamp, so the licensed version must be bought before commercial printing.
  - Regina is used for Latin letters and all digits.
- **Slogan:** «ڤوفا يواجـــه», with no exclamation mark and no added words.
- **Tagline:** «من دفء مخبز أمي». English: "From mother's oven, still warm" (chosen 4 December 2026; used in the site's English footer).
- **Logo:** the vector logo, with ڤوفا on top, Vofa in the middle and SWEETS underneath.
  - In the original artwork, SWEETS sits about 3.5% to the right of the logo's centre. This is the designer's file and was left as is.
  - Ask the designer before "fixing" it.
- **Motif:** the fan (المروحة), used as small accents, corner details and tone-on-tone patterns.
- **The door (الباب), added 4 December 2026:** a full half-circle arch with straight sides that rises from an edge, like a home's doorway. Olive door on brown or cream, or brown door on cream, with an optional thin sand or cream inner line open at the bottom. It holds the product photo or the logo; one per design, no text inside. A floating arch is the "window" (box option 33), a different shape.

## 2. Menu website
- **Live:** https://vofasweets.com (this repo). Editing copy on claude.ai: https://claude.ai/artifact/D66uFZJe1EuvzGSAqMdkgS (slug 61e404f1-e0c0-47e1-8df8-10640c9a3a9b, public, title «ڤوفا — vofa»).
- **Sections, in page order:**
  1. Sticky top bar with the logo, the English/عربي switch and the WhatsApp order button.
  2. Hero: the tall brown arch with the cream logo and two stacked buttons.
  3. Gold facts strip: pickup from Al Malqa (map link), delivery inside Riyadh, orders one day ahead, and tray filling.
  4. Menu with sticky filter chips (الكل / الحلويات / تمر العجوة المحشي), plus two jump links after a thin divider (تعبئة الصواني, آراء العملاء). The best seller comes first.
     - Each card has a swipeable photo arch with dots, sizes, the price and an add-to-basket stepper.
     - Tapping a photo opens the full-screen gallery at that photo.
     - An «اطلبه مرة ثانية» (order again) box appears after a first order.
  5. Tray filling service section.
  6. «من رسائل عملائنا»: 23 customer messages as text cards with the product named. Tapping opens the blurred, cropped screenshot.
  7. Order and contact section, then the footer with the tagline, social icons and «© 2026 ڤوفا».
  - A «للأعلى» (back to top) pill appears after scrolling down, above the basket bar when it shows.
- **Ajwa pricing (decided 4 December 2026):** two choices: نصف كيلو (99) and بالكيلو, where the stepper counts kilos (any number; 2 kg and 3 kg lines from older baskets were folded into kilos, storage flag vofa-v = 3).
  - The kilo rate depends on the total kilos of Ajwa in the basket: 1 kg = 179, 2 kg = 169 a kilo (338), 3 kg or more = 159 a kilo (477 for 3). 159 is the floor.
  - The half kilo is a fixed 99 and doesn't count toward the kilo total.
  - The card shows the three tiers under the sizes; the basket shows the per-kilo rate and a nudge («أضف كيلو عجوة ثاني/ثالث…»).
  - Old saved baskets with 500 g / 800 g were cleared once (storage flag vofa-v = 2).
- **Basket and checkout:**
  - Lines with steppers, the total, and the name, remembered on the device.
  - Pickup or delivery (40 SAR), with the address remembered.
  - A day (tomorrow or later) and a time (12 PM to 10 PM).
  - Tray filling, with a note that the price is agreed on WhatsApp.
  - Gift wrap with card (15 SAR): a message up to 160 characters, a live card preview that flips, and optional recipient name and mobile for delivery. **Since 5 December 2026 the message part is switched off** (see section 3).
  - Notes, then «إرسال الطلب عبر واتساب», which opens a ready-made WhatsApp message to 0535724622.
  - The message has an order number (V-MMDD-123, kept until «طلب جديد»), bold headings (*الأصناف*, *المجموع*, *التفاصيل*) and one detail per line.
  - The recipient's mobile is checked (05xxxxxxxx; Arabic digits, +966 and spaces are converted).
  - Unfinished details (day, time, gift message, notes…) come back for 24 hours; the basket stays until the order is sent.
  - Adding an item shows «أُضيف للسلة ✓» and the basket bar bounces.
  - After sending, a screen shows the order summary with «افتحه مرة ثانية», «طلب جديد» and «رجوع للتعديل».
- **English version:** the same page, switched with the top button. The choice is remembered, and the default is Arabic. `?lang=en` on the link opens it in English. The WhatsApp message goes out in English when the customer orders in English.
- **Known limits:** Safari is the main test target.
- **Speed (4 December 2026):** photos are served as WebP (with JPG fallback) and a 600 px size for the menu cards; only the first two cards load right away. Fonts are WOFF2: Arsenica subset to 30 KB (from 228 KB), Regina 9 KB, both preloaded.
- **Technical rules learned the hard way:**
  - Arsenica's hyphen and dashes are almost invisible, so the hyphen (U+002D) is given to Regina.
  - Arsenica's unicode-range covers Arabic plus ASCII punctuation and ×, never digits. Regina covers letters and digits.
  - The logo `<symbol>` uses viewBox "-8 -8 271.12 259.14", and every `<svg>` that uses it needs viewBox "0 0 271.12 259.14". Repeating the negative offset shifts the logo off-centre.
  - Swipe tracks need each image in its own clipped slide, and the hover zoom only on devices that really have hover.

## 2a. Hosting
- **Own domain (5 December 2026): https://vofasweets.com**, bought at Cloudflare Registrar, attached to the Worker "vofa" as custom domains (apex and www, in wrangler.jsonc routes). A small worker (src/index.js) serves ./public and sends www.vofasweets.com and vofa.vofasweets.workers.dev to https://vofasweets.com with the same path, except /ig/ (scheduled Instagram posts fetch their images from the old address). It also adds security headers and 30-day caching for fonts and images. Canonical, og:url, og:image, JSON-LD url, hreflang (ar / en via ?lang=en), robots.txt and sitemap.xml all use vofasweets.com. public/version.txt shows the last deploy. Saved baskets on the old address don't carry over (browser storage is per address).
- GitHub: private repository **kdukhyel/vofa-site** (branch main). Cloudflare Workers Builds deploys every push to main automatically.
- Netlify project **vofasweets** (https://vofasweets.netlify.app) is a backup host (netlify.toml, publish = "public").
- Link preview (og.jpg): brown with the olive fan pattern, an olive door rising from the bottom, the cream logo inside. Home-screen icons: brown square, olive door, cream logo.
- Proposed opening (not applied yet): the hero arch becomes an olive door rising from the bottom of the brown patterned band, with or without a thin sand inner line.
- Before going live with print-grade type: swap in the licensed Arsenica (web licence).

## 2b. Printable menu
- «Vofa menu A4.pdf» (QR points to https://vofasweets.com): brown band with the logo and tagline, the Ajwa tiers, the other five items with prices, gift wrap 15, delivery 40, tray filling (price agreed), and an olive footer with WhatsApp, @vofa_sa, pickup, hours and a QR code to the menu site.
- Uses the Arsenica trial; digits are Regina.

## 3. Gift card
- **Design canvas:** claude.ai artifact 33a1b0b5-931c-4c0b-ae19-12520df163eb.
  - Approved front: olive with a gold fan, the cream logo (the print card has no slogan).
  - Message side (updated 4 December 2026): cream, all details in brown: one brown fan at the top (no «إهداء» word), the message, a thin brown line and the brown logo, inside a thin brown frame.
  - **5 December 2026:** the site preview's front matches the no-slogan print card (olive, gold fan, cream logo). Writing a card message is **switched off for now** (MSG_ON = false at the top of the site script): the message box and ready phrases are hidden, the preview opens on the front and the message side is blank, and the WhatsApp order has no card-message line. Set MSG_ON = true to bring it back.
  - **Pocket for the card (options sent 5 December 2026):** 1 نافذة الباب, 2 الجيب المفتوح, 3 الظرف المقوّس, 4 الحزام, 5 الباب الكريمي. Pocket about 146 × 203 mm for the 140 × 197 mm card. Waiting for Khalid's choice.
  - Site (before 5 December): the message size adapts to its length, and ready phrases sit under the message box by occasion (عيد، مباركة، زواج، ولادة، سلامة، شكر), multi-select, each added on its own line.
- **Print file:** trim 140 × 197 mm with 3 mm bleed, double-sided, vector, RGB. Suggested stock 300–350 gsm matte or textured. The logo is centred exactly. The slogan has no «!».

## 4. Box (30 × 25 cm, lid and base)
- **Canvas:** https://claude.ai/artifact/FdGMSumMhv6qoo97SheCPe
- **Brief from Khalid:** quiet luxury; brand colours only; the logo is the most important element (an arch, the motif or the slogan may be added); rigid board wrapped in matte paper.
- Rounds 1–5 explored brown and gold, cream, belly bands, arches and doors. Khalid liked 35 (the cream «door» arch rising from the bottom edge); current focus is the «الخط البني والحافة» page (35 ك١–ك١٤): a brown inner line folding down the lid's front edge, with the slogan or a fan on the edge; ك٩–ك١٤ put the logo (or logo + fan) in the door's middle.
- The designer's existing package: cream lid with the brown logo, and a brown base with a row of cream fans around its sides.
- **Status:** waiting for Khalid's choice. Then final dielines and print files once the box maker gives the depth and dieline.

## 5. Social and video
- **Social templates canvas:** https://claude.ai/artifact/Dq5HX5q5NaW9h1cCYo17De. Pages: روح ڤوفا (logo, fan, door, texture), product post, carousel, story, reel/TikTok cover, customer review story, occasion post. No text on images; words go in the caption. Approved 4 December 2026, used in rotation.
- **Feed grid chosen: three fixed columns, cream · brown arch · cream** (4 December 2026, final; checkerboard rejected). Two templates only: cream gallery card (left and right columns) and brown door/arch with the logo under it (middle column). All openings are the same size and position (853×960 px, top at 120 px on a 1080×1350 post). Posting cycle: cream, arch, cream, then repeat; post 3 at once to keep columns exact. The product must almost fill the opening; use HD originals only.
- Highlight covers: all brown with the faint olive fan pattern and one thin sand line icon (الطلب، القائمة، آراء العملاء، الصواني، الهدايا، المناسبات). One fixed story frame per highlight: الطلب = brown + olive door + link band; القائمة = cream + brown door; الآراء = cream + olive door with the screenshot; الصواني = olive + window frame; الهدايا = brown + five fans + rounded photo; المناسبات = olive + five fans + brown door.
- Customer-review stories: brown, gold fan + «من رسائل عملائنا», cream card holding the blurred original screenshot and the product tag, logo at bottom.
- **Ordering story video:** 25 s, 1080 × 1920, the real Arabic site in a phone frame; end card still shows «!» and needs updating.
- **Reels and TikTok:** links aren't clickable, so use the link in bio. TikTok bio links need a business account or 1,000+ followers.

### Instagram captions (Khalid's template, 4 December 2026)
Keep it simple, no creative rewrites:
```
[key phrase or emojis]
[product name] — للطلب عبر الواتساب أو الموقع الإلكتروني في البايو
```
- Optional: «(تتوفر خدمة تعبئة الصواني)» after the line, and a last line of a few hashtags (#تمر #عجوة #حلى #الرياض).
- Key phrases come from Vofa's own words, repeated or lightly varied: 🌴🤎 / 🤎 · «ڤوفا يواجـــه» · «من دفء مخبز أمي» and close variants (e.g. «من دفء مخبز أمي إلى مجلسك»).
- Khalid's own key phrases (use as written, repeat freely):
  - «مخبوزة عشانكم 🫵🏻🤎»
  - «نرهي على زوارنا من قريعه» (dates only)
  - «في مناسبة ولا هدية، ڤوفا يواجهك»
  - «هني وعافية!»
  - «عجوتكم زاهبة!» (Ajwa)
  - «ضيافتكم زاهبة!»
  - «إطلب تدلل»
  - «رفيق الجمعات»
- Instagram vofa_sa is connected in claude.ai through Windsor.ai for Social Media (can post only after Khalid approves each post). TikTok not connected.
- Last 30 days (to 4 Dec): two carousels reached 43 and 31 accounts; one reel reached 178, so reels travel much further.

### Scheduled (Ramadan 2027 wall, approved 4 December 2026)
- Mon 1 Feb 2027, 8:17 PM Riyadh: campaign row «ڤوفا رفيق الجَمعة». Sun 7 Feb 2027, 9:13 PM Riyadh: greeting row, only after the official Saudi announcement of Ramadan starting 8 Feb. Each also publishes a story. Images: vofa.vofasweets.workers.dev/ig/ramadan/ (keep these files and the /ig/ redirect exception).
- Until then, publish feed posts only in sets of 3.

## 6. Payments
- **Goal:** Apple Pay, mada and card payment links to send on WhatsApp and Instagram.
- Enquiries sent 3 December 2026 to Moyasar, Tap and Paylink.
- **Moyasar reply (5 December 2026):** no monthly or yearly fees; a one-time setup fee (amount not stated); payment links and invoices included; payouts Monday and Thursday over 100 SAR, settlement up to 7 business days; needs a commercial registration or freelance document plus a business bank account; no minimum sales. Registration not submitted yet.
- **Next:** choose a provider, then add Apple Pay to the site; later the app marks orders paid automatically.

## 7. Open items (remind Khalid when he brings the information)
1. How many people each item and size serves.
2. Time slots: hiding past slots needs a same-day cutoff; today the earliest day is tomorrow.
3. The stuffed-fig add-on: its price, and whether it differs by size.
4. The payment provider choice, then Apple Pay on the site.
5. Seasonal banner text and dates.
6. FAQ: shelf life, storage, payment, minimum order.
7. Days off to block in the date picker.
8. Allergen line per item (most items contain nuts).
9. Last order time for next-day orders.
10. Occasion boxes and bundles.
11. A box or packaging preview on the site, after the box is chosen.
12. The licensed Arsenica font file.
13. Bio links on Instagram/TikTok/Snapchat to vofasweets.com; vofa.sa later.
14. The no-«!» slogan in the video end card and the gift card canvas.
15. The Reels/TikTok version of the ordering video.
16. Products for the 8 «حلويات ڤوفا» review cards whose item is unknown.
17. Per-item review links under each menu card.
18. Gift card pocket: Khalid's choice among options 1–5.
19. Gift card message on the site: switched off; turn back on (MSG_ON = true) when Khalid says.

## 8. Where the original brand files live
Google Drive (about 200 MB):
- **The designer's original:** https://drive.google.com/drive/folders/1qJmxVZ1KDEeF4HuLcqnuSN0M3T0JKFD4 (owned by alhanouf.graphic@gmail.com, read-only).
- **Khalid's own copy:** https://drive.google.com/drive/folders/1MhAX4WS1GNq3qd5rN7Mo2iYKY9NclW2A
- Key files: brand board vofa.pdf / vofa.ai; package, bag, card for package, gift card, contact card, stickers, ribbon, wrapping paper (PDF and AI); logo folder (logo شعار) and logo files.pdf; motif folder (زخارف); fonts (Arsenica TRIAL, Regina, Adobe Arabic, Apple Chancery); mood images.
