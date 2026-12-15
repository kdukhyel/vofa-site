# Vofa ideas for later

Ideas Khalid wants to come back to. When he asks «وش الاقتراحات اللي عندنا؟» or similar, read this list to him and ask which one to start. Remind him of them when the time fits.

## 1. Owner control panel (لوحة التحكم) — added 9 December 2026
(Now being built as the team app: see vofa-app-spec.md.)

A private, login-only page on vofasweets.com, added to the iPhone/iPad home screen so it opens like an app. Feasible: the site already runs on Cloudflare (Worker "vofa") with GitHub (kdukhyel/vofa-site).

**Stage 1 — edit the site live**
- Change prices, names and descriptions; add, delete, reorder, enlarge or shrink photos.
- On/off switches, e.g. the gift card option (today MSG_ON in the site script).
- Changes show on the site within seconds.
- How: menu data in Cloudflare storage (KV or D1), photos in R2, the page reads them instead of fixed code. Login via Cloudflare Access (Khalid's email only) or a password. Free tier likely enough.
- Note: the claude.ai menu artifact would not follow these edits; vofasweets.com becomes the main site.

**Stage 2 — orders tab**
- When a customer taps «إرسال الطلب عبر واتساب», the site also saves the order (with its V-MMDD-123 number).
- A tab at the bottom of the panel lists orders; Khalid changes the status: جديد، مؤكد، يتجهز، جاهز، تم التسليم.
- Push notification on new orders (works on iPhone when the panel is on the home screen).
- Limits: an order is saved even if the customer never actually sends the WhatsApp message; status changes don't reach the customer by themselves (a ready WhatsApp message button, or WhatsApp Business API later at a cost).
- Later: mark orders paid automatically once a payment provider (Moyasar etc.) is connected.

**Status:** idea approved as worth doing; not started. Suggested order: stage 1, then stage 2.

---

## Inventory: easier first entry (suggested 15 Dec 2026; Khalid: keep as suggestions, the inventory is still under study)

- **«أضف الوصفة كاملة»**: paste a message like Khalid's Ajwa cost list (or say it by voice); the app adds the missing materials with their price per unit and fills the kilo recipe in one go. Nothing saved until «حفظ».
- **«جرد سريع»**: one page with every material and one box for the amount there now, to fill the whole stock at once.
- Khalid's Ajwa kilo cost (15 Dec 2026), for when the materials are entered: dates 50 SAR (kilos of dates per kilo and price per kilo still to give); pecans 300 g at 90/kg; butter one stick 6; date syrup 200 ml = 5; honey 50 g (500 g = 50); brown sugar 100 g (kg = 18); liquid vanilla 1 spoon (30 ml = 8, spoon = 4); ground cinnamon 10 g (70 g = 20). His total 104; worked out exactly 101.66 (pecans 27 not 30, sugar 1.8, cinnamon 2.86). Packaging not yet included.
