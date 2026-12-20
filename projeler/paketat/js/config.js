// PAKETAT - genel ayarlar ve oyun verileri
'use strict';

const CFG = {
  N: 8,            // oynanabilir blok sayısı (her yönde)
  cell: 90,        // ortalama yol merkezleri arası mesafe (m)
  sidewalk: 4,     // kaldırım genişliği
  curb: 0.18,      // kaldırım yüksekliği
  seaX: 386,       // deniz başlangıcı (doğu)
};
CFG.half = CFG.N * CFG.cell / 2;               // 360

// ---------- düzensiz şehir planı ----------
// Yol sınıfları: hw = yarı genişlik, lanes = merkezden şerit ofsetleri (her yön için)
const ROAD_CLASSES = {
  bulvar: { hw: 8, lanes: [2.35, 5.85], median: 0.55, name: 'Bulvar' },
  cadde: { hw: 7, lanes: [1.75, 5.25], median: 0, name: 'Cadde' },
  sokak: { hw: 4.5, lanes: [2.25], median: 0, name: 'Sokak' },
};
const LAYOUT = (() => {
  const N = CFG.N, rng = makeRng(1071);
  const base = i => (i - N / 2) * CFG.cell;
  const xs = [], zs = [];
  for (let i = 0; i <= N; i++) xs.push(base(i) + (i === 0 || i === N ? 0 : (rng() - 0.5) * 40));
  for (let j = 0; j <= N; j++) zs.push(base(j) + (j === 0 || j === N ? 0 : (rng() - 0.5) * 40));
  const mkCls = bul => { const a = []; for (let i = 0; i <= N; i++) a.push(i === bul ? 'bulvar' : i === 0 || i === N ? 'cadde' : rng() < 0.45 ? 'sokak' : 'cadde'); return a; };
  const clsX = mkCls(4), clsZ = mkCls(3);   // clsX[i]: x = xs[i] boyunca uzanan (dikey) yol

  // trafiğe kapalı (yaya çarşısı) yol parçaları: 'v:i:s' dikey yol i'nin s. parçası, 'h:j:s' yatay yol j'nin s. parçası
  const closed = new Set();
  const segOpen = (ax, r, s) => !closed.has(ax + ':' + r + ':' + s);
  const exits = (i, j) => [i < N && segOpen('h', j, i), i > 0 && segOpen('h', j, i - 1), j < N && segOpen('v', i, j), j > 0 && segOpen('v', i, j - 1)];
  function connected() {
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) if (exits(i, j).filter(Boolean).length < 2) return false;
    const seen = new Set(['0,0']), q = [[0, 0]];
    while (q.length) {
      const [i, j] = q.pop(), e = exits(i, j);
      const nb = [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]];
      nb.forEach((n, k) => { const key = n[0] + ',' + n[1]; if (e[k] && !seen.has(key)) { seen.add(key); q.push(n); } });
    }
    return seen.size === (N + 1) * (N + 1);
  }
  const cands = [];
  for (let r = 1; r < N; r++) for (let s = 1; s < N - 1; s++) {
    if (clsX[r] !== 'bulvar') cands.push('v:' + r + ':' + s);
    if (clsZ[r] !== 'bulvar') cands.push('h:' + r + ':' + s);
  }
  for (let k = cands.length - 1; k > 0; k--) { const j = Math.floor(rng() * (k + 1)); [cands[k], cands[j]] = [cands[j], cands[k]]; }
  for (const c of cands) {
    if (closed.size >= 5) break;
    closed.add(c);
    if (!connected()) closed.delete(c);
  }

  const X = i => i < 0 ? xs[0] + i * CFG.cell : i > N ? xs[N] + (i - N) * CFG.cell : xs[i];
  const Z = j => j < 0 ? zs[0] + j * CFG.cell : j > N ? zs[N] + (j - N) * CFG.cell : zs[j];
  const hwX = i => i < 0 || i > N ? 7 : ROAD_CLASSES[clsX[i]].hw;
  const hwZ = j => j < 0 || j > N ? 7 : ROAD_CLASSES[clsZ[j]].hw;
  const nearest = (arr, v) => { let b = 0; for (let k = 1; k < arr.length; k++) if (Math.abs(arr[k] - v) < Math.abs(arr[b] - v)) b = k; return b; };
  const segIdx = (arr, v) => { for (let k = 0; k < arr.length - 2; k++) if (v < arr[k + 1]) return k; return arr.length - 2; };
  return {
    xs, zs, clsX, clsZ, closed, segOpen, X, Z, hwX, hwZ,
    nearestI: x => nearest(xs, x), nearestJ: z => nearest(zs, z), segI: x => segIdx(xs, x), segJ: z => segIdx(zs, z),
    lanesV: i => ROAD_CLASSES[clsX[i]].lanes, lanesH: j => ROAD_CLASSES[clsZ[j]].lanes,
    clsV: i => ROAD_CLASSES[clsX[i]], clsH: j => ROAD_CLASSES[clsZ[j]],
  };
})();
CFG.bounds = { minX: LAYOUT.xs[0] - LAYOUT.hwX(0) - 3.5, maxX: CFG.seaX - 1.5, minZ: LAYOUT.zs[0] - LAYOUT.hwZ(0) - 3.5, maxZ: LAYOUT.zs[CFG.N] + LAYOUT.hwZ(CFG.N) + 3.5 };

const QUALITY = {
  low:    { label: 'Düşük',  pixelRatio: 0.85, maxDpr: 1,    shadows: false, fogNear: 50, fogFar: 230, far: 260, cars: 150, peds: 90,  antialias: false },
  medium: { label: 'Orta',   pixelRatio: 1,    maxDpr: 1.25, shadows: false, fogNear: 70, fogFar: 330, far: 380, cars: 220, peds: 130,  antialias: false },
  high:   { label: 'Yüksek', pixelRatio: 1,    maxDpr: 2,    shadows: true,  fogNear: 90, fogFar: 450, far: 600, cars: 280, peds: 170, antialias: true },
};
const MAX_CARS = 290, MAX_PEDS = 180;

const COMPANIES = {
  azik: {
    id: 'azik', name: 'Azıksepeti', short: 'azıksepeti',
    primary: '#e2667f', secondary: '#fff8ef', dark: '#a84358',
    slogan: 'Azığın kapında!', desc: 'Pembe-kırmızı efsane. Restoran siparişlerinin kralı.'
  },
  gotur: {
    id: 'gotur', name: 'Götür', short: 'götür',
    primary: '#7a66bf', secondary: '#f8d86e', dark: '#4f3f8c',
    slogan: 'Dakikalar içinde götürür!', desc: 'Mor-sarı hız ustası. Kısa mesafe, yüksek tempo.'
  },
  modayol: {
    id: 'modayol', name: 'Modayol', short: 'modayol',
    primary: '#e98c4c', secondary: '#fff8ef', dark: '#b0602a',
    slogan: 'Gel de al!', desc: 'Turuncu yükselen yıldız. Bol bahşişli müşteriler.'
  },
};

// sıcak yemekler soğur, soğuklar ısınır; sens = sarsıntıya duyarlılık
const FOODS = [
  { name: 'Adana Dürüm', icon: '🌯', kind: 'hot', decay: 0.22, sens: 0.6 },
  { name: 'İskender', icon: '🍖', kind: 'hot', decay: 0.30, sens: 1.0 },
  { name: 'Lahmacun (3 adet)', icon: '🫓', kind: 'hot', decay: 0.28, sens: 0.5 },
  { name: 'Kaşarlı Pide', icon: '🥖', kind: 'hot', decay: 0.25, sens: 0.7 },
  { name: 'Mercimek Çorbası', icon: '🍲', kind: 'hot', decay: 0.26, sens: 1.8 },
  { name: 'Mantı', icon: '🥟', kind: 'hot', decay: 0.30, sens: 1.2 },
  { name: 'Karışık Pizza', icon: '🍕', kind: 'hot', decay: 0.27, sens: 1.3 },
  { name: 'Hamburger Menü', icon: '🍔', kind: 'hot', decay: 0.24, sens: 0.9 },
  { name: 'Kokoreç Yarım', icon: '🥪', kind: 'hot', decay: 0.30, sens: 0.6 },
  { name: 'Balık Ekmek', icon: '🐟', kind: 'hot', decay: 0.28, sens: 0.7 },
  { name: 'Tantuni', icon: '🌮', kind: 'hot', decay: 0.26, sens: 0.6 },
  { name: 'Kumpir', icon: '🥔', kind: 'hot', decay: 0.20, sens: 1.1 },
  { name: 'Islak Hamburger', icon: '🍔', kind: 'hot', decay: 0.24, sens: 1.0 },
  { name: 'Maraş Dondurma', icon: '🍨', kind: 'cold', decay: 0.34, sens: 0.9 },
  { name: 'Sütlaç & Ayran', icon: '🥛', kind: 'cold', decay: 0.20, sens: 1.6 },
  { name: 'Baklava (1 kg)', icon: '🍯', kind: 'cold', decay: 0.10, sens: 1.4 },
];

const RESTAURANT_NAMES = [
  'Dürümcü Halil', 'Pideci Kemal Usta', 'Lahmacun Sarayı', 'Bursa İskender Evi', 'Köfteci Ramiz Bey',
  'Mantıcı Nine', 'Çorbacı Hüsnü', 'Pizza Boğaz', 'Burger Kadıköy', 'Kokoreççi Ahmet',
  'Balıkçı Mehmet', 'Tantuni Mersin', 'Kumpirci Ortaköy', 'Islak Burger Taksim', 'Maraşlı Dondurmacı',
  'Muhallebici Sabri', 'Baklavacı Gülüm', 'Ciğerci Abbas', 'Kebapçı Urfalı', 'Simitçi Sarı',
];

const FIRST_NAMES = ['Ayşe', 'Mehmet', 'Zeynep', 'Mustafa', 'Elif', 'Ahmet', 'Fatma', 'Emre', 'Selin', 'Burak', 'Deniz', 'Can', 'Ece', 'Kerem', 'Merve', 'Oğuz', 'Buse', 'Hakan', 'İrem', 'Serkan', 'Gizem', 'Tolga', 'Nazlı', 'Cem'];
const LAST_INITIALS = 'ABCDEFGHIKLMNOPRSTUVYZ';
const STREETS = ['Moda Cad.', 'Bağdat Cad.', 'Bahariye Cad.', 'Şair Nedim Sk.', 'Ihlamur Yolu', 'Akaretler Sk.', 'Serencebey Yokuşu', 'Galip Dede Cad.', 'İstiklal Cad.', 'Kumbaracı Ykş.', 'Yıldız Posta Cad.', 'Barbaros Blv.', 'Nispetiye Cad.', 'Valikonağı Cad.', 'Abdi İpekçi Cad.', 'Hayriye Sk.', 'Kazasker Sk.', 'Fenerbahçe Cad.', 'Tophane İskele Cad.', 'Kuloğlu Sk.'];
const DISTRICTS = ['Beşiktaş', 'Kadıköy', 'Şişli', 'Beyoğlu', 'Üsküdar', 'Nişantaşı', 'Cihangir', 'Ortaköy'];

const NOTES = [
  'Zile basmayın bebek uyuyor 🙏', 'Kapıya bırakın lütfen', 'Ketçap fazla olsun', 'Acılı olsun!', 'Apartman kapısı bozuk, arayın',
  'Köpek havlar ama ısırmaz', 'Asansör yok, 5. kat, kusura bakmayın', 'Bozuk para yok, kartla ödenecek', '', '', '',
];

const REVIEWS = {
  5: ['Işık hızında geldi! 🚀', 'Sıcacık geldi, eline sağlık kurye abi!', 'Mükemmel servis, bahşiş hak etti.', 'Bu kurye altın değerinde!'],
  4: ['Gayet iyi, teşekkürler.', 'Biraz bekledim ama sorun yok.', 'Güzel geldi 👍'],
  3: ['Eh işte, idare eder.', 'Biraz soğumuştu.', 'Poşet biraz ezilmişti.'],
  2: ['Yemek soğuk geldi 😒', 'Çok geç kaldı!', 'Her şey birbirine karışmış.'],
  1: ['Rezalet! Her şey dökülmüş!', 'Buz gibi geldi, bir daha asla!', 'Bir saat bekledim, şikayet edeceğim!'],
};

// basit tohumlu rastgele sayı üreteci (her açılışta aynı şehir)
function makeRng(seed) {
  let s = seed >>> 0;
  return function () {
    s += 0x6D2B79F5;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const fmtMoney = v => v.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ₺';
