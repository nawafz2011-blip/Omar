// يجلب أسعار بنده ونينجا لقائمة أصناف ويحفظها في prices.json بجانب الموقع.
// التشغيل: node aghrad-albait/tools/fetch-prices.mjs
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const TERMS = [
  // مشتريات الشهر
  'رز بسمتي 10 كيلو', 'سكر 5 كيلو', 'طحين 5 كيلو', 'زيت طبخ 1.5 لتر', 'معكرونة', 'عدس 1 كيلو',
  'معجون طماطم', 'فول مدمس', 'حمص معلب', 'تونة', 'ملح', 'بهارات مشكلة', 'شاي', 'قهوة عربية', 'تمر',
  'عسل', 'مربى', 'دجاج مجمد 10', 'لحم غنم', 'لحم مفروم', 'سمك فيليه', 'خضار مجمدة', 'مياه 330 مل 40',
  'عصير', 'بسكويت', 'شيبس', 'مسحوق غسيل', 'منعم ملابس', 'سائل غسيل صحون', 'منظف أرضيات', 'كلوركس',
  'منظف حمامات', 'أكياس قمامة', 'مناديل وجه', 'مناديل حمام', 'مناديل مطبخ', 'شامبو', 'صابون سائل',
  'معجون أسنان',
  // الأسبوعية
  'خبز توست', 'لبن المراعي 2 لتر', 'حليب المراعي طازج 2 لتر', 'بيض 30', 'جبنة كريمية برطمان 500',
  'لبنة المراعي', 'زبادي',
  // أصناف شائعة إضافية للبحث عند إضافة صنف جديد
  'جبنة كيري', 'جبنة بوك', 'جبنة شرائح', 'جبنة موزاريلا', 'جبنة شيدر', 'حليب طويل الأجل', 'قشطة', 'زبدة',
  'خبز عربي', 'صامولي', 'كرواسون', 'نودلز', 'كاتشب', 'مايونيز', 'زيت زيتون', 'خميرة', 'نسكافيه',
  'بطاطس مجمدة', 'ناجتس', 'برجر مجمد', 'نقانق', 'عصير برتقال', 'مشروب غازي', 'شوكولاتة', 'آيس كريم',
  'حفاضات', 'مناديل مبللة', 'ورق قصدير', 'نايلون تغليف', 'معطر جو', 'فرشاة أسنان', 'مزيل عرق', 'جل استحمام', 'طماطم', 'خيار', 'بطاطس', 'بصل', 'خس', 'ليمون', 'موز', 'تفاح', 'برتقال',
];

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';

function products(html) {
  const s = html.replace(/\\"/g, '"');
  const out = [];
  const re = /"id":(\d+),"brand_id":[^]*?"name":"([^"]+)"[^]*?"varieties":\[\{([^]*?)\}\]\}/g;
  let m;
  while ((m = re.exec(s))) {
    const v = m[3];
    const g = k => (v.match(new RegExp('"' + k + '":"?([^",]*)"?')) || [])[1];
    const price = parseFloat(g('price'));
    if (!(price > 0)) continue;
    out.push({
      id: +m[1], name: m[2], price,
      was: parseFloat(g('undiscounted_price')) || null,
      avail: g('availability_desc') || '',
      sku: g('sku'),
      unit: g('unit') || '', size: g('size') || '',
    });
    if (out.length >= 12) break;
  }
  return out;
}

async function search(term) {
  const url = 'https://panda.sa/ar/plp?search_key=' + encodeURIComponent(term);
  const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'ar' }, signal: AbortSignal.timeout(25000) });
  if (!r.ok) throw new Error(term + ': HTTP ' + r.status);
  return products(await r.text());
}

// ---- نينجا: صفحة البحث فيها أسماء المنتجات، وصفحة المنتج فيها السعر ----
const AR = t => String(t || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).toLowerCase()
  .replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
  .replace(/كجم|كغ|كلغ|كيلوجرام/g, 'كيلو').replace(/جرام|غرام|جم/g, 'جم');
const UNITW = new Set(['كيلو', 'لتر', 'مل', 'جم', 'حبه', 'حبات', 'قطعه']);
const words = t => AR(t).split(/[^\p{L}\p{N}.]+/u).filter(w => w.length > 1 && !/\d/.test(w) && !UNITW.has(w));
const nums = t => AR(t).split(/[^\p{L}\p{N}.]+/u).filter(w => /^\d+(\.\d+)?$/.test(w));
const has = (n, w) => { const b = w.replace(/^ال/, ''); return n.includes(w) || (b.length > 1 && n.includes(b)); };
const priceCache = new Map();
async function ninjaPrice(path) {
  if (priceCache.has(path)) return priceCache.get(path);
  const r = await fetch('https://ananinja.com' + path, { headers: { 'User-Agent': UA, 'Accept-Language': 'ar' }, signal: AbortSignal.timeout(20000) });
  const s = r.ok ? (await r.text()).replace(/\\+"/g, '"') : '';
  const m = s.match(/"offers":\{"@type":"Offer","priceCurrency":"SAR","price":([0-9.]+)[^}]*?"availability":"[^"]*?(\w+)"/);
  const v = m && !/OutOfStock|SoldOut|Discontinued/.test(m[2]) ? parseFloat(m[1]) : null;
  priceCache.set(path, v);
  return v;
}
async function ninja(term) {
  const r = await fetch('https://ananinja.com/sa/ar/search?q=' + encodeURIComponent(term), { headers: { 'User-Agent': UA, 'Accept-Language': 'ar' }, signal: AbortSignal.timeout(25000) });
  if (!r.ok) throw new Error('ninja ' + term + ': HTTP ' + r.status);
  const s = await r.text();
  const seen = new Set(), all = [];
  for (const m of s.matchAll(/<a href="(\/sa\/ar\/product\/[^"]+)"><div[^>]*><img alt="([^"]+)"/g)) {
    if (seen.has(m[1])) continue; seen.add(m[1]);
    all.push({ path: m[1], name: m[2].replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/&quot;/g, '"') });
  }
  const w = words(term), n = nums(term);
  const okw = all.filter(p => w.every(x => has(AR(p.name), x)));
  const sized = n.length ? okw.filter(p => n.every(x => nums(p.name).includes(x))) : [];
  const pick = [...sized, ...okw.filter(p => !sized.includes(p))].slice(0, 5);
  const out = [];
  const prices = await Promise.all(pick.map(p => ninjaPrice(p.path).catch(() => null)));
  pick.forEach((p, i) => { if (prices[i] > 0) out.push({ name: p.name, price: prices[i], path: p.path }); });
  return out;
}

const terms = {}, nterms = {};
let ok = 0, nok = 0;
for (const t of TERMS) {
  const [pa, nj] = await Promise.allSettled([search(t), ninja(t)]);
  terms[t] = pa.status === 'fulfilled' ? pa.value : (console.error(String(pa.reason)), []);
  nterms[t] = nj.status === 'fulfilled' ? nj.value : (console.error(String(nj.reason)), []);
  if (terms[t].length) ok++; if (nterms[t].length) nok++;
  console.log(t, '| بنده', terms[t].length, '| نينجا', nterms[t].length);
  await new Promise(r => setTimeout(r, 300));
}
console.log('بنده: ' + ok + '، نينجا: ' + nok + ' من ' + TERMS.length);
if (ok < TERMS.length / 2) { console.error('عدد النتائج قليل، لم يتم الحفظ'); process.exit(1); }
const file = join(dirname(fileURLToPath(import.meta.url)), '..', 'prices.json');
await writeFile(file, JSON.stringify({ updated: new Date().toISOString(), source: 'panda.sa, ananinja.com', terms, ninja: nterms }, null, 0) + '\n');
console.log('تم الحفظ');
