# Vofa order follow-up and tools (decided 5 December 2026)

Update 14 Dec 2026: Khalid now has WhatsApp Business API access (provider and number to be confirmed). The team app uses it for login codes and order messages; see vofa-app-spec.md.

## Order follow-up plan (approved in principle)
Fully automatic WhatsApp sending is not possible without the official WhatsApp Business API, and automating WhatsApp Web breaks WhatsApp's rules (the number could be banned).

1. **Orders:** when a customer taps «إرسال الطلب عبر واتساب», the site saves the order (date, items, order number, and name and mobile if fields are added).
2. **Follow-up:** each day yesterday's orders get a thank-you and review-request message. Every customer message is shown to Khalid before it is sent.
3. **Reviews:** Khalid forwards the customer's reply. Names, faces, numbers and home interiors are blurred, then it is added to «من رسائل عملائنا» after Khalid approves.
4. **Instagram:** a review story in the approved style. Open question: Khalid posts it himself, or it is posted after his approval.
- Status: approved in principle, not built yet.

## Connector suggestions (for later, only if Khalid asks)
- Already connected in claude.ai: Windsor.ai for Social Media (Instagram vofa_sa linked; can post feed posts and stories), Canva, Google Sheets, Google Drive, Gmail.
- WhatsApp automatic messages: **Sent** or **Bird**. Customers and orders: **Bigin by Zoho CRM**. Delivery schedule: **Google Calendar**. Accounting: **Zoho Books**. Online store: **Shopify** (bigger change). Snapchat: no connector found.

## WhatsApp Business API (5 December 2026)
**What Vofa needs:**
- A Meta business account, usually verified with the commercial registration or freelance document.
- A phone number for the API. Ideally separate; some providers let the normal WhatsApp app keep working on the same number. Check before moving 0535724622.
- Message templates approved by Meta.

**Cost (figures given on 5 December 2026; check again):**
- Meta's charge for Saudi numbers: utility, authentication or service message USD 0.0107 (about 4 halalas). Marketing message USD 0.0576 from 1 October 2026 (about 22 halalas).
- A message tied to an order should count as utility; if Meta classes it as marketing, about 22 halalas.
- **Sent:** no monthly or platform fee; incoming messages and 24-hour service windows free; carrier fees at cost. Free start: 6 pre-built templates, 500 real sends a day, full API access, no credit card.
- **Bird:** no monthly fee, prepaid, plus a processing fee from USD 0.005 per message on top of Meta's charge.

## Zoho: Bigin and Zoho Books (5 December 2026; check again)
- **Bigin:** customer list with past orders and notes. Free plan for one user; paid from about USD 7 per user per month.
- **Zoho Books:** invoices, income and expenses, VAT; Saudi edition built for ZATCA e-invoicing. Free while yearly revenue is under 200,000 SAR; ZATCA Phase 2 and VAT returns need a paid plan from SAR 60 per month.

## Shopify in Riyadh (5 December 2026)
- Works, but payments are the weak point (third-party gateways; a reported mada-on-Apple-Pay problem in 2026). About USD 50–70/month all in vs about USD 26 on Zid. Arabic RTL needs theme work and Vofa's custom design would need rebuilding.
- Local alternatives: **Salla** (free tier) and **Zid**.
- View: not worth it now. The current site plus a payment-link provider covers the need.
