// PAKETAT - yayın paketi: sadece oyunun ihtiyaç duyduğu dosyaları dist/ klasörüne kopyalar.
// Kullanım: npm run build  ->  dist/ klasörünü Cloudflare Pages'e (veya herhangi bir statik hostinge) yükle.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const dist = path.join(root, 'dist');
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

const copy = (rel) => fs.cpSync(path.join(root, rel), path.join(dist, rel), { recursive: true });
['js', 'vendor', path.join('assets', 'models')].forEach(copy);

// her derlemede yeni sürüm numarası -> tarayıcı önbelleği otomatik yenilenir
const version = Date.now().toString(36);
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
html = html.replace(/window\.PAKETAT_VERSION = [^;]+;/, `window.PAKETAT_VERSION = '${version}';`);
fs.writeFileSync(path.join(dist, 'index.html'), html);

// Cloudflare Pages / Netlify önbellek kuralları
fs.writeFileSync(path.join(dist, '_headers'), `/
  Cache-Control: no-cache
/index.html
  Cache-Control: no-cache
/js/*
  Cache-Control: public, max-age=31536000, immutable
/vendor/*
  Cache-Control: public, max-age=2592000
/assets/*
  Cache-Control: public, max-age=2592000
/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
`);

let total = 0;
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach(e => { const f = path.join(d, e.name); e.isDirectory() ? walk(f) : total += fs.statSync(f).size; });
walk(dist);
console.log(`dist/ hazır  (sürüm ${version}, toplam ${(total / 1048576).toFixed(2)} MB)`);
