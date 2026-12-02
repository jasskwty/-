// يطلع نسخة من الحاسبة باسم وألوان عميل ثاني، بدون ما يلمس موقع حلم الغد
// الاستخدام: node tools/build-brand.mjs <اسم-المجلد-في-brands>
// الناتج: dist/<الاسم>/ (موقع ثابت، تقدر ترفعه أو تفتحه محلياً)
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const id = process.argv[2];
if (!id || !/^[a-z0-9-]+$/.test(id)) {
  console.error('اكتب اسم مجلد العميل: node tools/build-brand.mjs uula');
  process.exit(1);
}
const brandDir = join(ROOT, 'brands', id);
if (!existsSync(join(brandDir, 'brand.json'))) {
  console.error(`ما لقيت brands/${id}/brand.json`);
  process.exit(1);
}
const brand = JSON.parse(readFileSync(join(brandDir, 'brand.json'), 'utf8'));
const out = join(ROOT, 'dist', id);

// ١ ننسخ موقع الطلاب بس (بدون لوحات التحكم)
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(join(ROOT, 'public'), out, {
  recursive: true,
  filter: (src) => !/[\\/]public[\\/](admin-panel|owner)([\\/]|$)/.test(src),
});

// ٢ الصفحة: العنوان والأجزاء اللي بين علامات <!-- brand:x -->
let html = readFileSync(join(out, 'index.html'), 'utf8');
const swap = (re, val, what) => {
  if (!re.test(html)) throw new Error(`ما لقيت ${what} في index.html`);
  html = html.replace(re, () => val);
};
if (brand.title) swap(/<title>[^<]*<\/title>/, `<title>${brand.title}</title>`, 'title');
if (brand.description) swap(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${brand.description}">`, 'description');
if (brand.themeColor) swap(/<meta name="theme-color" content="[^"]*">/, `<meta name="theme-color" content="${brand.themeColor}">`, 'theme-color');
if (brand.favicon) swap(/<link rel="icon" href="[^"]*" type="[^"]*">/, `<link rel="icon" href="${brand.favicon}" type="image/svg+xml">`, 'favicon');
for (const [name, val] of Object.entries(brand.blocks || {})) {
  const re = new RegExp(`<!-- brand:${name} -->[\\s\\S]*?<!-- /brand:${name} -->`);
  swap(re, `<!-- brand:${name} -->${val}<!-- /brand:${name} -->`, `brand:${name}`);
}
for (const [from, to] of brand.replace || []) html = html.split(from).join(to);
writeFileSync(join(out, 'index.html'), html);

// ٣ الإعدادات: نغيّر الروابط والاسم والألوان فوق الإعدادات الأصلية
if (brand.config) {
  const cfgPath = join(out, 'shared', 'config.js');
  const lines = ['', '// ===== إعدادات العميل (من tools/build-brand.mjs) ====='];
  const deep = 'const __merge = (t, s) => { for (const [k, v] of Object.entries(s)) { if (v && typeof v === "object" && !Array.isArray(v) && t[k] && typeof t[k] === "object") __merge(t[k], v); else t[k] = v; } };';
  lines.push(deep);
  for (const [name, val] of Object.entries(brand.config)) {
    if (!['LINKS', 'CONTACT', 'BRAND'].includes(name)) throw new Error(`config.${name} غير مدعوم`);
    lines.push(`__merge(${name}, ${JSON.stringify(val)});`);
  }
  writeFileSync(cfgPath, readFileSync(cfgPath, 'utf8') + lines.join('\n') + '\n');
}

// ٣.٥ بدون إيموجيات إذا العميل طلب (stripEmoji: true)
if (brand.stripEmoji) {
  const EMOJI = /\s?(?:[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{2190}-\u{21FF}\u{1F1E6}-\u{1F1FF}](?:\u{FE0F}|\u{200D}|[\u{1F3FB}-\u{1F3FF}])*)+/gu;
  for (const f of ['index.html', 'app.js', 'card.js']) {
    const fp = join(out, f);
    writeFileSync(fp, readFileSync(fp, 'utf8').replace(EMOJI, ''));
  }
}

// ٤ ملفات العميل (الشعار، الألوان) تروح لمجلد /brand
if (existsSync(join(brandDir, 'assets'))) cpSync(join(brandDir, 'assets'), join(out, 'brand'), { recursive: true });

console.log(`✅ جاهز: dist/${id}/`);
