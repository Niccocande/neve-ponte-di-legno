// La valle vista da sopra Temù verso il Tonale. Rilievo, boschi, strade e case sono veri (vedi strumenti/LEGGIMI.md):
// valle-a.webp contiene quota, distanza e sagoma; valle-b.webp luce, alberi e tenuta della neve; valle.json le case.
// Qui si colora al momento: neve sopra la sua quota, cielo secondo l'ora, luci del paese, fiocchi o gocce secondo il tipo.
const Valle = (() => {
  const cv = document.getElementById("valle"), cad = document.getElementById("cadono"), box = document.getElementById("scena");
  const calma = matchMedia("(prefers-reduced-motion: reduce)");
  let W = 0, H = 0, A = null, B = null, info = null, sporca = null, st = null, anim = 0, visibile = true, bagliore = null, ultima = "", fascia = [0, 0];
  const leggi = async (src) => {
    const im = new Image(); im.src = src; await im.decode();
    const c = document.createElement("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight;
    const x = c.getContext("2d", {willReadFrequently: true}); x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data, o = new Uint8Array(d.length / 4);
    for (let i = 0; i < o.length; i++) o[i] = d[i * 4]; return o;
  };
  const pronto = (async () => {
    const [j, a, b] = await Promise.all([fetch("valle.json").then((r) => r.json()), leggi("valle-a.webp"), leggi("valle-b.webp")]);
    info = j; W = j.W; H = j.H; cv.width = W; cv.height = H; B = b; A = a;
  })();
  // altezza del sole sull'orizzonte, in gradi
  function sole(d) {
    const r = Math.PI / 180, g = (d - new Date(d.getFullYear(), 0, 0)) / 864e5, dec = -23.44 * Math.cos(r * 360 / 365 * (g + 10));
    const h = d.getUTCHours() + d.getUTCMinutes() / 60 + 10.51 / 15 - 12;
    return Math.asin(Math.sin(r * 46.26) * Math.sin(r * dec) + Math.cos(r * 46.26) * Math.cos(r * dec) * Math.cos(r * 15 * h)) / r;
  }
  const mix = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f);
  // amb = luce diffusa, sol = luce diretta, neb = foschia, c1/c2 = cielo alto e basso
  const LUCI = {
    notte: {amb: [.13, .17, .25], sol: [.40, .45, .55], neb: [30, 45, 73], c1: [9, 24, 50], c2: [38, 60, 98]},
    alba: {amb: [.34, .36, .50], sol: [.60, .46, .42], neb: [150, 138, 160], c1: [29, 50, 92], c2: [196, 152, 140]},
    sereno: {amb: [.30, .36, .46], sol: [.82, .76, .64], neb: [168, 190, 216], c1: [24, 78, 142], c2: [150, 188, 224]},
    coperto: {amb: [.46, .49, .54], sol: [.40, .40, .40], neb: [168, 178, 190], c1: [47, 64, 88], c2: [146, 160, 177]}};
  const luce = (el, nubi) => {
    const t = (a, b, f) => Object.fromEntries(Object.keys(a).map((k) => [k, mix(a[k], b[k], f)]));
    const g = t(LUCI.sereno, LUCI.coperto, nubi), al = t(LUCI.alba, LUCI.coperto, nubi * .6);
    if (el <= -8) return LUCI.notte; if (el < 0) return t(LUCI.notte, al, (el + 8) / 8);
    if (el < 10) return t(al, g, el / 10); return g;
  };
  const TINTE = [[196, 182, 164], [170, 146, 120], [210, 202, 190], [140, 112, 88], [186, 160, 134], [166, 160, 154]], LEGNO = [116, 84, 60];
  // alone delle luci del paese: si prepara una volta sola, a un quarto della grandezza
  function alone() {
    const c = document.createElement("canvas"); c.width = W / 4; c.height = H / 4; const x = c.getContext("2d"); x.globalCompositeOperation = "lighter";
    const punto = (px, py, r, f) => { const g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, "rgba(255,176,88," + f + ")"); g.addColorStop(.35, "rgba(255,160,72," + f * .35 + ")"); g.addColorStop(1, "rgba(255,150,60,0)"); x.fillStyle = g; x.fillRect(px - r, py - r, 2 * r, 2 * r); };
    for (const [px, py, s] of info.lampioni) punto(px / 4, py / 4 - .5, 2 + s * .75, .36 - s * .022);
    for (const c_ of info.case) punto(c_[3] / 40, c_[4] / 40, 4, .07);
    return c;
  }
  function dipingi() {
    sporca = null; if (!A || !st) return;
    const el = sole(st.quando), L = luce(el, st.nubi), notte = Math.min(1, Math.max(0, (2 - el) / 8));
    const x = cv.getContext("2d"), n = W * H;
    // si colora solo la fascia che si vede: sul telefono e' poco piu' di meta'
    const {k: zoom, dx} = taglio(), da = Math.max(0, Math.floor(-dx / zoom) - 4), w = Math.min(W, Math.ceil((box.clientWidth - dx) / zoom) + 4) - da; if (w < 1) return; fascia = [da, da + w];
    const out = x.createImageData(w, H), o = out.data, q = st.neve, piove = st.tipo !== "-";
    const velo = piove ? Math.min(.42, .12 + st.mm * .12) : 0, [a0, a1, a2] = L.amb, [s0, s1, s2] = L.sol, [n0, n1, n2] = L.neb;
        // per ogni livello di quota quanto e' roccioso, per ogni livello di distanza quanta foschia
    const KA = new Float32Array(256), HZ = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const alt = 600 + i * 12, h = i / 255; KA[i] = Math.min(1, Math.max(0, (alt - 1900) / 500));
      HZ[i] = Math.min(.93, h + velo * (.2 + h * 2.2));
    }
    for (let y = 0, j = 0; y < H; y++) for (let i = y * W + da, fine = i + w; i < fine; i++, j += 4) {
      const cop = A[i + 2 * n]; if (cop < 8) continue;
      const a = A[i], am = y + 2 < H ? (a + A[i + 2] + A[i + 2 * W] + A[i + 2 * W + 2]) / 4 : a, l = B[i] / 235, t = B[i + n], ti = B[i + 2 * n] / 200, k = KA[a];
      // il limite della neve non e' una riga: scende in ombra e nelle conche, sale al sole e sul ripido
      let ne = (600 + (am + (.42 - l) * 16 + (ti - .95) * 16) * 12 - q) / 190 + .5; ne = ne < 0 ? 0 : ne > 1 ? 1 : ne;
      let s = (ti - .18) * 2; s = ne * (s < 0 ? 0 : s > 1 ? 1 : s);
      let ro = (.75 - ti) * 2; ro = ro < 0 ? 0 : ro > 1 ? 1 : ro;
      let r = 104 + 14 * k, v = 106 + 4 * k, b = 80 + 24 * k;
      r += (112 - r) * ro; v += (108 - v) * ro; b += (106 - b) * ro;
      r = (r + (240 - r) * s) * (a0 + l * s0); v = (v + (244 - v) * s) * (a1 + l * s1); b = (b + (251 - b) * s) * (a2 + l * s2);
      if (t > 3) {
        const f = t > 60 ? 1 : t / 60, lu = t < 60 ? .36 : (t - 60) / 188; let ns = (lu - .3) / .32; ns = ns < 0 ? 0 : ns > 1 ? .9 * ne : ns * .9 * ne;
        const fr = 16 + lu * 88, fv = 30 + lu * 96, fb = 26 + lu * 58, so = .3 + .75 * l, b0 = a0 + so * s0, b1 = a1 + so * s1, b2 = a2 + so * s2;
        r += ((fr + (226 - fr) * ns) * b0 - r) * f; v += ((fv + (234 - fv) * ns) * b1 - v) * f; b += ((fb + (244 - fb) * ns) * b2 - b) * f;
      }
      const hz = HZ[A[i + n]];
      o[j] = r + (n0 - r) * hz; o[j + 1] = v + (n1 - v) * hz; o[j + 2] = b + (n2 - b) * hz; o[j + 3] = cop > 247 ? 255 : cop;
    }
    x.putImageData(out, da, 0);
    if (notte > .05) { bagliore = bagliore || alone(); x.globalCompositeOperation = "lighter"; x.globalAlpha = notte * .8; x.drawImage(bagliore, 0, 0, W, H); x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; }
    case_(x, L, notte, q, velo);
    const hero = document.querySelector(".hero").style, css = (c) => "rgb(" + c.map(Math.round) + ")";
    hero.setProperty("--c1", css(L.c1)); hero.setProperty("--c2", css(L.c2)); hero.setProperty("--stelle", notte * (1 - st.nubi));
  }
  // case vere: pareti e falde gia' in prospettiva. Tetti bianchi sopra la quota neve, finestre accese col buio
  function case_(x, L, notte, q, velo) {
    const [da, a_] = fascia;
    const buio = "rgba(38,44,58," + (.62 - .3 * notte) + ")";
    info.case.forEach(([z, foschia, tinta, x0, y0, facce], n) => {
      if (x0 < da * 10 - 400 || x0 > a_ * 10 + 400) return;
      const h = foschia / 99, hz = Math.min(.93, h + velo * (.2 + h * 2.2));
      const col = (c, l) => "rgb(" + c.map((v, i) => { const w = v * (L.amb[i] + L.sol[i] * (.15 + l * .095)); return Math.round(Math.min(255, w + (L.neb[i] - w) * hz)); }) + ")";
      const poli = (p) => { x.beginPath(); x.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) x.lineTo(p[i][0], p[i][1]); x.closePath(); x.fill(); };
      for (const f of facce) {
        const p = []; for (let i = 2; i < f.length; i += 2) p.push([(x0 + f[i]) / 10, (y0 + f[i + 1]) / 10]);
        if (f[0]) { x.fillStyle = col(z >= q ? [243, 246, 252] : [104, 76, 62], f[1]); poli(p); continue; }
        x.fillStyle = col(TINTE[tinta], f[1]); poli(p);
        const [a, b, c] = p, d = p[p.length - 1], alt = b[1] - c[1], larg = Math.abs(b[0] - a[0]);
        if (p.length === 5 && larg > 4) { x.fillStyle = col(LEGNO, f[1]); poli([c, p[3], d]); }
        const file = Math.min(4, Math.floor(alt / 4.2)), col_ = Math.min(9, Math.floor(larg / 4.6));
        if (file && col_) {
          const gw = Math.min(1.9, larg / col_ * .42), gh = Math.min(2.2, alt / file * .48);
          for (let i = 0; i < col_; i++) for (let j = 0; j < file; j++) {
            const u = (i + .5) / col_, v = (j + .62) / (file + .1), bx = a[0] + (b[0] - a[0]) * u, by = a[1] + (b[1] - a[1]) * u, tx = d[0] + (c[0] - d[0]) * u, ty = d[1] + (c[1] - d[1]) * u;
            const accesa = notte > .1 && (n * 31 + i * 17 + j * 47 + p.length * 5) % 11 < 5; x.fillStyle = accesa ? "rgba(255," + (196 + (n + i) % 4 * 10) + ",112," + (.35 + .65 * notte) + ")" : buio;
            x.fillRect(bx + (tx - bx) * v - gw / 2, by + (ty - by) * v - gh / 2, gw, gh);
          }
        } else if (notte > .1 && (n * 7 + p.length) % 5 < 3) { x.fillStyle = "rgba(255,205,120," + .9 * notte * (1 - hz * .6) + ")"; x.fillRect((a[0] + b[0]) / 2 - .7, (a[1] + d[1]) / 2 - .7, 1.4, 1.4); }
      }
    });
    if (notte > .05) for (const [px, py, s] of info.lampioni) { const r = .5 + s * .09; x.fillStyle = "rgba(255,224,160," + .95 * notte + ")"; x.beginPath(); x.arc(px, py - 1 - s * .25, r, 0, 7); x.fill(); }
  }
  // ---- fiocchi e gocce
  let P = [];
  function cadono() {
    cancelAnimationFrame(anim); anim = 0;
    const w = box.clientWidth, h = box.clientHeight, dpr = Math.min(2, devicePixelRatio || 1), x = cad.getContext("2d");
    cad.width = w * dpr; cad.height = h * dpr; x.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!st || st.tipo === "-" || calma.matches || !visibile || document.hidden) return;
    const N = Math.round(Math.min(420, 60 + st.mm * 150) * Math.min(1.2, w / 900 + .25));
    const quota = {neve: 1, "neve bagnata": .8, mista: .5, pioggia: 0}[st.tipo] ?? .5;
    P = Array.from({length: N}, (_, i) => { const z = .35 + Math.random() * .65; return {x: Math.random() * w, y: Math.random() * h, z, o: Math.random() * 7, n: i / N < quota}; });
    let prima = 0;
    const passo = (t) => {
      anim = requestAnimationFrame(passo); const dt = Math.min(50, t - (prima || t)) / 16.7; prima = t;
      x.clearRect(0, 0, w, h);
      for (const p of P) {
        if (p.n) { p.y += p.z * 1.15 * dt; p.x += (Math.sin(t / 900 + p.o) * .35 + .22) * p.z * dt; x.fillStyle = "rgba(255,255,255," + (.35 + .55 * p.z) + ")"; x.beginPath(); x.arc(p.x, p.y, .6 + p.z * 1.7, 0, 7); x.fill(); }
        else { p.y += p.z * 9 * dt; p.x -= p.z * 1.1 * dt; x.strokeStyle = "rgba(200,222,245," + (.2 + .4 * p.z) + ")"; x.lineWidth = .7 + p.z * .6; x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(p.x + 1.6, p.y - 5 - 9 * p.z); x.stroke(); }
        if (p.y > h + 8) { p.y = -8; p.x = Math.random() * (w + 20); } if (p.x > w + 8) p.x = -6; if (p.x < -8) p.x = w + 6;
      }
    };
    anim = requestAnimationFrame(passo);
  }
  // posizione nel riquadro: l'immagine riempie la scena come object-fit: cover
  function taglio() {
    const w = box.clientWidth, h = box.clientHeight, tel = w < 700, k = Math.max(w / W, h / H * (tel ? 1.28 : 1)), px = tel ? .58 : .5;
    return {k, dx: (w - W * k) * px, dy: Math.max(h - H * k, Math.min(0, h - 16 - info.fondo * k))};
  }
  function sistema() {
    if (!info) return; const {k, dx, dy} = taglio();
    cv.style.cssText = "width:" + W * k + "px;height:" + H * k + "px;left:" + dx + "px;top:" + dy + "px";
    const w = box.clientWidth, h = box.clientHeight;
    if (st && !sporca && ((-dx / k) < fascia[0] - 1 && fascia[0] > 0 || (w - dx) / k > fascia[1] + 1 && fascia[1] < W)) sporca = requestAnimationFrame(dipingi);
    box.querySelectorAll("[data-punto]").forEach((e) => {
      const [px, py] = info.punti[e.dataset.punto], X = px * k + dx, Y = py * k + dy;
      e.style.left = X + "px"; e.style.top = Y + "px"; e.hidden = X < 10 || X > w - 30 || Y < 20 || Y > h;
    });
  }
  function quotaIn(clientX, clientY) {
    if (!A) return null; const r = box.getBoundingClientRect(), {k, dx, dy} = taglio();
    const x = Math.round((clientX - r.left - dx) / k), y = Math.round((clientY - r.top - dy) / k);
    if (x < 0 || y < 0 || x >= W || y >= H) return null; const i = y * W + x; return A[i + 2 * W * H] > 128 ? 600 + A[i] * 12 : null;
  }
  new ResizeObserver(() => { sistema(); cadono(); }).observe(box);
  new IntersectionObserver((e) => { visibile = e[0].isIntersecting; cadono(); }).observe(box);
  document.addEventListener("visibilitychange", cadono); calma.addEventListener("change", cadono);
  return {sole, quotaIn, pronto,
    async mostra(nuovo) {
      const prima = st; st = nuovo; await pronto.catch(() => {});
      if (!A) { box.hidden = true; return; }
      sistema(); const ora = [st.tipo, Math.round(st.mm * 20), Math.round(st.neve / 10), Math.round(st.nubi * 50), Math.round(st.quando / 3e5)].join();
      if (ora !== ultima) { ultima = ora; if (!sporca) sporca = requestAnimationFrame(dipingi); }
      if (!prima || prima.tipo !== nuovo.tipo || Math.abs(prima.mm - nuovo.mm) > .15) cadono();
    }};
})();
