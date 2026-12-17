// Menu: read from D1 in the shape the customer site uses, and price an order.

export async function loadMenu(db, { includeHidden = false, includeDrafts = false } = {}) {
  const [items, sizes, tiers, photos, settings] = await db.batch([
    db.prepare('SELECT * FROM items ORDER BY pos, id'),
    db.prepare('SELECT * FROM sizes ORDER BY item_id, pos'),
    db.prepare('SELECT * FROM tiers ORDER BY item_id, kg'),
    db.prepare(`SELECT * FROM photos ${includeDrafts ? '' : 'WHERE draft = 0'} ORDER BY item_id, pos, id`),
    db.prepare('SELECT key, value FROM settings')
  ]);
  const by = (rows, k) => rows.results.reduce((m, r) => ((m[r[k]] = m[r[k]] || []).push(r), m), {});
  const S = by(sizes, 'item_id'), T = by(tiers, 'item_id'), P = by(photos, 'item_id');
  const set = Object.fromEntries(settings.results.map(r => [r.key, r.value]));
  return {
    items: items.results.filter(it => includeHidden || !it.hidden).map(it => ({ ...it, sizes: S[it.id] || [], tiers: T[it.id] || [], photos: P[it.id] || [] })),
    settings: set
  };
}

// The customer site's `items` shape (see public/index.html).
export function siteShape(menu) {
  return {
    v: 1,
    msgOn: menu.settings.msg_on === '1',
    items: menu.items.filter(it => it.photos.length && it.sizes.length).map(it => {
      const p0 = it.photos[0];
      const o = {
        id: it.id, cat: it.cat, ar: it.name_ar, en: it.short_en, ne: it.name_en, d: it.desc_ar, de: it.desc_en,
        img: p0.card || cardOf(p0.full), g: it.photos.map(p => p.full),
        f: it.photos.map(p => (p.zoom !== 1 || p.fx !== 50 || p.fy !== 50) ? [p.zoom, p.fx, p.fy] : 0),
        sizes: it.sizes.map(z => z.kg ? { id: z.id, l: z.label_ar, le: z.label_en, kg: z.kg } : { id: z.id, l: z.label_ar, le: z.label_en, p: z.price })
      };
      if (it.best) o.best = true;
      if (it.soldout) o.out = true; // «غير متوفر حالياً»: shown, but can't be added
      if (it.soldout && it.back_on) o.back = it.back_on; // A11: the day it comes back (YYYY-MM-DD), when the team set one
      if (it.tiers.length) o.tiers = it.tiers.map(t => [t.kg, t.price]);
      return o;
    })
  };
}

// uploaded photos: m/<key>.jpg is the large one, m/<key>-600.jpg the card size
export const cardOf = full => /^m\/[\w-]+\.(jpg|webp)$/.test(full) ? full.replace(/\.(jpg|webp)$/, '-600.$1') : full;

export const GIFT = 15, DEL = 40;
export const rateFor = (tiers, k) => { let p = tiers.length ? tiers[0].price : 0; for (const t of tiers) if (k >= t.kg) p = t.price; return p; };

// Prices basket lines against the current menu, the same way the site does.
export function priceLines(menu, lines, lang) {
  const items = Object.fromEntries(menu.items.map(it => [it.id, it]));
  const ok = [];
  for (const l of lines) {
    const it = items[l.item], z = it && it.sizes.find(s => s.id === l.size);
    if (!it || !z) continue;
    ok.push({ it, z, qty: l.qty });
  }
  // kilo prices go by the kilos of that same product in the basket (Ajwa and the stuffed figs each count their own)
  const kilos = id => ok.reduce((a, l) => a + (l.it.id === id && l.z.kg ? l.z.kg * l.qty : 0), 0);
  return ok.map((l, pos) => {
    const unit = l.z.kg ? l.z.kg * rateFor(l.it.tiers, kilos(l.it.id)) : l.z.price;
    const nm = lang === 'en' ? l.it.name_en : l.it.name_ar, lbl = lang === 'en' ? l.z.label_en : l.z.label_ar;
    return { pos, item_id: l.it.id, size_id: l.z.id, name: nm + (lbl && !l.z.kg ? ' (' + lbl + ')' : ''), qty: l.qty, unit, sum: unit * l.qty, kg: !!l.z.kg };
  });
}
