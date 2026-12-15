// Ready-made WhatsApp messages the team opens from an order (wording approved by Khalid, 14 Dec 2026).
// The team can edit them in the app («الإعدادات» → «رسائل العملاء»); saved copies live in settings as tpl:<key>.
// Words in [brackets] are filled in from the order; a line whose bracket word has no value is left out.
export const TEMPLATES = [
  { key: 'pickup_new', method: 'pickup', status: 'new', label: 'استلام: تم تأكيد الطلب وهو قيد التحضير',
    ar: 'أهلاً [الاسم]،\nوصلنا طلبكم رقم [رقم الطلب]، وهو الآن قيد التحضير.\nموعد الاستلام: [الموعد]\nشكراً لثقتكم بـ ڤوفا.',
    en: 'Hello [name],\nWe have received your order no. [order], and it is now being prepared.\nPickup time: [time]\nThank you for trusting Vofa.' },
  { key: 'pickup_ready', method: 'pickup', status: 'ready', label: 'استلام: الطلب جاهز وبانتظار الاستلام',
    ar: 'أهلاً [الاسم]،\nطلبكم رقم [رقم الطلب] جاهز، وبانتظار المندوب.\nموقع الاستلام: [موقع الاستلام]',
    en: 'Hello [name],\nYour order no. [order] is ready and waiting for you to pick it up.\nPickup location: [pickup location]' },
  { key: 'pickup_picked', method: 'pickup', status: 'picked_up', label: 'استلام: تم استلام الطلب',
    ar: 'أهلاً [الاسم]،\nتم تسليم طلبكم رقم [رقم الطلب] للمندوب.\nتشرفنا بخدمتكم، ونتمنى أن ينال إعجابكم.\nشكراً لثقتكم بـ ڤوفا.',
    en: 'Hello [name],\nYou have picked up your order no. [order].\nIt was our honour to serve you, and we hope you enjoy it.\nThank you for trusting Vofa.' },
  { key: 'delivery_new', method: 'delivery', status: 'new', label: 'توصيل: تم تأكيد الطلب وهو قيد التحضير',
    ar: 'أهلاً [الاسم]،\nوصلنا طلبكم رقم [رقم الطلب]، وهو الآن قيد التحضير.\nموعد التوصيل: [الموعد]\nشكراً لثقتكم بـ ڤوفا.',
    en: 'Hello [name],\nWe have received your order no. [order], and it is now being prepared.\nDelivery time: [time]\nThank you for trusting Vofa.' },
  { key: 'delivery_picked', method: 'delivery', status: 'picked_up', label: 'توصيل: مع المندوب في الطريق',
    ar: 'أهلاً [الاسم]،\nطلبكم رقم [رقم الطلب] مع المندوب، وهو الآن في الطريق إليكم.',
    en: 'Hello [name],\nYour order no. [order] is with our driver and on its way to you.' },
  { key: 'delivery_done', method: 'delivery', status: 'delivered', label: 'توصيل: تم التوصيل',
    ar: 'أهلاً [الاسم]،\nتم توصيل طلبكم رقم [رقم الطلب].\nتشرفنا بخدمتكم، ونتمنى أن ينال إعجابكم.\nشكراً لثقتكم بـ ڤوفا.',
    en: 'Hello [name],\nYour order no. [order] has been delivered.\nIt was our honour to serve you, and we hope you enjoy it.\nThank you for trusting Vofa.' },
  { key: 'thanks', method: null, status: null, label: 'شكر وطلب رأي (بعد 24 ساعة من اكتمال الطلب)',
    ar: 'أهلاً [الاسم]،\nأتمنى الطلب راق لذائقتك الكريمة.🤎\nيسعدني أسمع رأيك، فرأيك يهمني ويساعدني أقدّم لك الأفضل.🙏🏻\nشكراً لثقتك بـ ڤوفا.🌴',
    en: 'Hello [name],\nI hope the order was to your liking.🤎\nI would love to hear what you think; your opinion matters to me and helps me serve you better.🙏🏻\nThank you for trusting Vofa.🌴' },
  { key: 'bank', method: null, status: null, label: 'معلومات البنك للتحويل (قبل الدفع)',
    ar: 'أهلاً [الاسم]،\nوصلنا طلبك رقم [رقم الطلب]، وشكراً لاختيارك ڤوفا.🤎\n\nلتأكيد الطلب، نأمل تحويل قيمته إلى الحساب التالي:\n\n💳 بيانات التحويل\nالمبلغ: [المجموع] ريال\nالبنك: الإنماء\nاسم المستفيد: وفاء عبدالرحمن\nالآيبان: SA8505000068201009063000\n\n📎 بعد التحويل، نرجو إرسال صورة الإيصال في هذه المحادثة.\n⏳ نبدأ بتجهيز طلبك فور تأكيد الدفع.\n\nشكراً لثقتك بـ ڤوفا، ونتمنى لك تجربة لذيذة.🌴',
    en: 'Hello [name],\nWe have received your order no. [order], thank you for choosing Vofa.🤎\n\nTo confirm it, please transfer the order amount to this account:\n\n💳 Transfer details\nAmount: [total] SAR\nBank: Alinma Bank\nBeneficiary: Wafa Abdulrahman\nIBAN: SA8505000068201009063000\n\n📎 Once done, please send a photo of the transfer receipt in this chat.\n⏳ We will start preparing your order as soon as the payment is confirmed.\n\nThank you for trusting Vofa, we hope you enjoy every bite.🌴' },
  // Drafted 15 Dec 2026 from Khalid's list; waits for his approval of the wording (the home-page reminder stays off until then)
  { key: 'pickup_remind', method: 'pickup', status: null, label: 'تذكير بموعد الاستلام (قبلها بيوم)',
    ar: 'أهلاً [الاسم]،\nنذكّرك بموعد استلام طلبك رقم [رقم الطلب]: [الموعد].🗓️\n📍 موقع الاستلام: [موقع الاستلام]\nشكراً لثقتك بـ ڤوفا.🤎',
    en: 'Hello [name],\nA reminder that your order no. [order] is ready for pickup: [time].🗓️\n📍 Pickup location: [pickup location]\nThank you for trusting Vofa.🤎' },
  { key: 'driver', method: 'delivery', status: null, label: 'معلومات التوصيل للمندوب (نسخ)',
    ar: 'طلب ڤوفا رقم [رقم الطلب]\nالمستلم: [اسم المستلم]\nالجوال: [جوال المستلم]\nالموقع: [رابط الموقع]\nالعنوان الوطني: [العنوان الوطني]\nموعد التوصيل: [الموعد]', en: null }
];

export async function loadTemplates(db) {
  const rows = (await db.prepare("SELECT key, value FROM settings WHERE key LIKE 'tpl:%'").all()).results;
  const saved = Object.fromEntries(rows.map(r => { try { return [r.key.slice(4), JSON.parse(r.value)]; } catch (e) { return [r.key.slice(4), {}]; } }));
  return TEMPLATES.map(t => ({ ...t, ar: (saved[t.key] && saved[t.key].ar) || t.ar, en: t.en == null ? null : (saved[t.key] && saved[t.key].en) || t.en,
    edited: !!saved[t.key], def_ar: t.ar, def_en: t.en }));
}
