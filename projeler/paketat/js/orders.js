// PAKETAT - siparişler, puanlama ve profil
'use strict';

const Profile = (() => {
  const KEY = 'paketat_profile_v1';
  let p = null;
  function load() { try { p = JSON.parse(localStorage.getItem(KEY)); } catch (e) { p = null; } return p; }
  function create(name, company) {
    p = { name, company, money: 0, deliveries: 0, ratingSum: 0, ratingCount: 0, distance: 0, history: [], created: Date.now(), best: 0 };
    save(); return p;
  }
  function save() { if (p) try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { } }
  function clear() { localStorage.removeItem(KEY); p = null; }
  return { load, create, save, clear, get data() { return p; }, rating: () => p && p.ratingCount ? p.ratingSum / p.ratingCount : 0 };
})();

const Orders = (() => {
  const st = { online: false, offer: null, offerT: 0, nextIn: 3, active: null, progress: 0, session: { count: 0, money: 0 } };
  let cb = {};
  const man = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z);

  function district(x, z) {
    const i = (x > 0 ? 1 : 0) + (z > 0 ? 2 : 0) + (Math.abs(x) + Math.abs(z) > 380 ? 4 : 0);
    return DISTRICTS[i % DISTRICTS.length];
  }

  function makeOffer(player) {
    const rs = City.restaurants.slice().sort((a, b) => man(a, player) - man(b, player));
    const r = rs[Math.floor(Math.random() * Math.min(7, rs.length))];
    const cands = City.pois.filter(p => !p.restaurant && !p.underBridge);
    let cust = null;
    for (let a = 0; a < 60; a++) {
      const c = pick(cands);
      const d = man(c, r);
      if (d > 160 && d < 700) { cust = c; break; }
    }
    if (!cust) cust = pick(cands);
    const food = pick(FOODS);
    const d1 = man(player, r), d2 = man(r, cust);
    const co = Profile.data.company;
    // sıkı süre: kurallara uyarak yetişmek zor, kestirme ve kural ihlali zaman kazandırır
    const urgent = Math.random() < 0.3;
    const timeLimit = Math.round(urgent ? (d1 + d2) / 12.5 + 14 : (d1 + d2) / 10.5 + 20);
    let pay = 42 + d2 / 1000 * 34 + d1 / 1000 * 10;
    if (urgent) pay *= 1.6;
    if (co === 'azik') pay += 4;
    if (co === 'gotur') pay *= 1.0;
    pay = Math.round(pay * 2) / 2;
    return {
      restaurant: r, customer: cust, food, d1, d2, timeLimit, pay, urgent,
      name: pick(FIRST_NAMES) + ' ' + LAST_INITIALS[Math.floor(Math.random() * LAST_INITIALS.length)] + '.',
      address: `${pick(STREETS)} No:${randInt(1, 140)} D:${randInt(1, 22)} · ${district(cust.x, cust.z)}`,
      note: urgent ? '⚡ ACİL! Müşteri çok aç, geç kalma!' : pick(NOTES), prep: rand(0, urgent ? 4 : 9),
    };
  }

  function setCallbacks(c) { cb = c; }
  function setOnline(v) {
    st.online = v;
    if (!v) { st.offer = null; }
    st.nextIn = rand(2, 4);
    cb.onChange && cb.onChange();
  }
  function accept() {
    if (!st.offer || st.active) return;
    const o = st.offer;
    st.active = Object.assign({}, o, { phase: 'pickup', timeLeft: o.timeLimit, temp: 100, integrity: 100, incidents: 0, startOdo: Player.state.odometer });
    st.offer = null; st.progress = 0;
    cb.onAccept && cb.onAccept(st.active);
    cb.onChange && cb.onChange();
  }
  function reject() {
    if (!st.offer) return;
    st.offer = null; st.nextIn = rand(3, 7);
    cb.onChange && cb.onChange();
  }
  function cancel() {
    if (!st.active) return;
    const p = Profile.data;
    p.ratingSum += 1; p.ratingCount += 1;
    p.history.unshift({ food: st.active.food.name, icon: st.active.food.icon, stars: 1, pay: 0, cancelled: true, t: Date.now() });
    p.history.length = Math.min(p.history.length, 20);
    Profile.save();
    st.active = null; st.nextIn = rand(4, 8); st.streak = 0;
    cb.onCancel && cb.onCancel();
    cb.onChange && cb.onChange();
  }

  function shake(amount, reason) {
    const a = st.active;
    if (!a || a.phase !== 'deliver') return;
    a.integrity = Math.max(0, a.integrity - amount * a.food.sens * 0.32);
  }
  function incident() { if (st.active && st.active.phase === 'deliver') st.active.incidents++; else if (st.active) st.active.incidents += 0.5; }

  function target() {
    const a = st.active;
    if (!a) return null;
    return a.phase === 'pickup' ? a.restaurant : a.customer;
  }

  function finish() {
    const a = st.active;
    const late = a.timeLeft < 0;
    const tScore = late ? Math.max(0, 0.45 + a.timeLeft / 80) : clamp(0.6 + a.timeLeft / a.timeLimit, 0, 1);
    let total = 0.4 * tScore + 0.3 * a.temp / 100 + 0.3 * a.integrity / 100 - 0.12 * a.incidents;
    total = clamp(total, 0, 1);
    const stars = clamp(Math.round(total * 5 + 0.25), 1, 5);
    const co = Profile.data.company;
    let base = a.pay * (0.7 + 0.45 * total) * (late ? 0.6 : 1);
    let tip = 0;
    if (stars === 5) tip = rand(10, 35); else if (stars === 4) tip = rand(0, 12);
    if (co === 'modayol') tip *= 1.5;
    if (co === 'gotur' && !late && a.timeLeft > a.timeLimit * 0.3) base += 8; // hız primi
    // seri: üst üste zamanında teslimat kazancı artırır (+%10, en fazla +%50)
    st.streak = late ? 0 : (st.streak || 0) + 1;
    const streakMul = 1 + Math.min(5, Math.max(0, st.streak - 1)) * 0.1;
    // kıl payı: son 10 saniyede yetiştirince ekstra
    const close = !late && a.timeLeft < 10 ? 15 : 0;
    base = base * streakMul + close;
    base = Math.round(base * 2) / 2; tip = Math.round(tip);
    const res = {
      food: a.food, stars, base, tip, total: base + tip, late, tScore, temp: a.temp, integrity: a.integrity, incidents: a.incidents,
      review: pick(REVIEWS[stars]), name: a.name, timeLeft: a.timeLeft,
      streak: st.streak, streakMul, close, urgent: a.urgent,
    };
    const p = Profile.data;
    p.money += res.total; p.deliveries++; p.ratingSum += stars; p.ratingCount++;
    p.distance += Player.state.odometer - a.startOdo;
    p.best = Math.max(p.best || 0, res.total);
    p.history.unshift({ food: a.food.name, icon: a.food.icon, stars, pay: res.total, t: Date.now() });
    p.history.length = Math.min(p.history.length, 20);
    Profile.save();
    st.session.count++; st.session.money += res.total;
    st.active = null; st.nextIn = rand(4, 8);
    cb.onDelivered && cb.onDelivered(res);
    cb.onChange && cb.onChange();
  }

  function update(dt, player) {
    if (st.online && !st.active && !st.offer) {
      st.nextIn -= dt;
      if (st.nextIn <= 0) {
        st.offer = makeOffer(player); st.offerT = 18;
        cb.onOffer && cb.onOffer(st.offer);
        cb.onChange && cb.onChange();
      }
    }
    if (st.offer) {
      st.offerT -= dt;
      if (st.offerT <= 0) { st.offer = null; st.nextIn = rand(3, 6); cb.onChange && cb.onChange(); }
    }
    const a = st.active;
    if (!a) return;
    a.timeLeft -= dt;
    a.prep -= dt;
    if (a.phase === 'deliver') {
      a.temp = Math.max(0, a.temp - a.food.decay * dt * (a.timeLeft < 0 ? 1.4 : 1));
    }
    const t = target();
    const d = Math.hypot(player.x - t.x, player.z - t.z);
    a.dist = d;
    a.inZone = d < 6 && player.y < 1;
    if (a.inZone && Math.abs(player.speed) < 1.6) {
      if (a.phase === 'pickup' && a.prep > 0) { a.waiting = true; return; }
      a.waiting = false;
      st.progress += dt;
      if (st.progress >= 1.4) {
        st.progress = 0;
        if (a.phase === 'pickup') {
          a.phase = 'deliver';
          a.temp = 100;
          cb.onPickup && cb.onPickup(a);
          cb.onChange && cb.onChange();
        } else finish();
      }
    } else { st.progress = Math.max(0, st.progress - dt * 2); a.waiting = false; }
  }

  return { update, accept, reject, cancel, shake, incident, setOnline, setCallbacks, target, state: st, man };
})();
