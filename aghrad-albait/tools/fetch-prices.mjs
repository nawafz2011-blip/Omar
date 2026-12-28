// يجلب أسعار بنده لقائمة أصناف ويحفظها في prices.json بجانب الموقع.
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
  const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'ar' } });
  if (!r.ok) throw new Error(term + ': HTTP ' + r.status);
  return products(await r.text());
}

const terms = {};
let ok = 0;
for (const t of TERMS) {
  try { terms[t] = await search(t); if (terms[t].length) ok++; }
  catch (e) { console.error(String(e)); terms[t] = []; }
  await new Promise(r => setTimeout(r, 700));
}
if (ok < TERMS.length / 2) { console.error('عدد النتائج قليل، لم يتم الحفظ'); process.exit(1); }
const file = join(dirname(fileURLToPath(import.meta.url)), '..', 'prices.json');
await writeFile(file, JSON.stringify({ updated: new Date().toISOString(), source: 'panda.sa', terms }, null, 0) + '\n');
console.log('تم: ' + ok + ' من ' + TERMS.length + ' صنف');
