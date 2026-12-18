// La valle vista da sopra Temù verso il Tonale. Il rilievo è vero (modello altimetrico, vedi strumenti/):
// valle.webp contiene per ogni punto quota, luce, distanza, alberi, grana e pendenza.
// Qui si colora al momento: neve sopra la sua quota, cielo secondo l'ora, fiocchi o gocce secondo il tipo.
const Valle = (() => {
  const cv = document.getElementById("valle"), cad = document.getElementById("cadono"), box = document.getElementById("scena");
  const calma = matchMedia("(prefers-reduced-motion: reduce)");
  let W = 0, H = 0, A = null, B = null, info = null, sporca = null, st = null, anim = 0, visibile = true;
  const pronto = (async () => {
    const im = new Image(); im.src = "valle.webp";
    const [j] = await Promise.all([fetch("valle.json").then((r) => r.json()), im.decode()]);
    info = j; W = j.W; H = j.H;
    const c = document.createElement("canvas"); c.width = W; c.height = 2 * H;
    const x = c.getContext("2d", {willReadFrequently: true}); x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, W, 2 * H).data;
    A = d.subarray(0, W * H * 4); B = d.subarray(W * H * 4);
    cv.width = W; cv.height = H;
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
  function dipingi() {
    sporca = null; if (!A || !st) return;
    const el = sole(st.quando), L = luce(el, st.nubi), notte = Math.min(1, Math.max(0, (2 - el) / 8));
    const x = cv.getContext("2d"), out = x.createImageData(W, H), o = out.data, q = st.neve, piove = st.tipo !== "-";
    const velo = piove ? Math.min(.42, .12 + st.mm * .12) : 0;
    for (let i = 0, n = W * H * 4; i < n; i += 4) {
      const a = A[i]; if (!a) continue;
      const alt = 600 + a * 12, l = A[i + 1] / 235, t = B[i] / 255, g = (B[i + 1] - 128) / 150, p = B[i + 2] / 4;
      let s = (alt - q + g * 260 - (p > 38 ? Math.min(30, p - 38) * 12 : 0)) / 45; s = s < -1 ? 0 : s > 1 ? 1 : .5 + s * (.75 - .25 * s * s);
      const k = alt < 1900 ? 0 : alt > 2400 ? 1 : (alt - 1900) / 500;
      let r = 104 + 14 * k, v = 106 + 4 * k, b = 80 + 26 * k;
      r += (238 - r) * s; v += (243 - v) * s; b += (251 - b) * s;
      if (t > 0) {
        const f = t * 3.2 > 1 ? 1 : t * 3.2, ns = s * (t > .44 ? .62 : .16), l2 = .62 + .5 * l;
        const fr = (22 + t * 74) * (1 - ns) + 214 * ns, fv = (36 + t * 80) * (1 - ns) + 224 * ns, fb = (30 + t * 50) * (1 - ns) + 236 * ns;
        r += (fr * l2 - r) * f; v += (fv * l2 - v) * f; b += (fb * l2 - b) * f;
      }
      r *= L.amb[0] + l * L.sol[0]; v *= L.amb[1] + l * L.sol[1]; b *= L.amb[2] + l * L.sol[2];
      const h = A[i + 2] / 255, hz = Math.min(.93, h + velo * (.25 + h * 2.2));
      o[i] = r + (L.neb[0] - r) * hz; o[i + 1] = v + (L.neb[1] - v) * hz; o[i + 2] = b + (L.neb[2] - b) * hz; o[i + 3] = 255;
    }
    x.putImageData(out, 0, 0);
    // case: tetti bianchi se c'e' neve a quella quota, finestre accese quando fa buio
    for (const [cx, cy, s, z] of info.case) {
      const w = Math.max(2.4, s * 1.05), hh = w * .62, lu = (a) => "rgb(" + a.map((c, i) => Math.round(Math.min(255, c * (L.amb[i] + .72 * L.sol[i]) * 1.12))) + ")";
      x.fillStyle = lu([176, 162, 144]); x.fillRect(cx - w / 2, cy - hh, w, hh);
      x.fillStyle = lu(z >= q ? [240, 244, 250] : [98, 74, 64]);
      x.beginPath(); x.moveTo(cx - w * .62, cy - hh); x.lineTo(cx, cy - hh - w * .46); x.lineTo(cx + w * .62, cy - hh); x.fill();
      if (notte > .15 && (cx * 7 + cy * 13) % 5 < 3.6) {
        x.fillStyle = "rgba(255,205,120," + .95 * notte + ")"; x.fillRect(cx - .8, cy - hh * .8, 1.7, 1.7);
        const gr = x.createRadialGradient(cx, cy - 1, 0, cx, cy - 1, 9); gr.addColorStop(0, "rgba(255,190,95," + .30 * notte + ")"); gr.addColorStop(1, "rgba(255,190,95,0)");
        x.fillStyle = gr; x.fillRect(cx - 9, cy - 10, 18, 18);
      }
    }
    const hero = document.querySelector(".hero").style, css = (c) => "rgb(" + c.map(Math.round) + ")";
    hero.setProperty("--c1", css(L.c1)); hero.setProperty("--c2", css(L.c2)); hero.setProperty("--stelle", notte * (1 - st.nubi));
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
    const w = box.clientWidth, h = box.clientHeight, k = Math.max(w / W, h / H), px = w < 700 ? .46 : .5;
    return {k, dx: (w - W * k) * px, dy: Math.max(h - H * k, Math.min(0, h - 44 - info.punti.pdl[1] * k))};
  }
  function sistema() {
    if (!info) return; const {k, dx, dy} = taglio();
    cv.style.cssText = "width:" + W * k + "px;height:" + H * k + "px;left:" + dx + "px;top:" + dy + "px";
    const w = box.clientWidth, h = box.clientHeight;
    box.querySelectorAll("[data-punto]").forEach((e) => {
      const [px, py] = info.punti[e.dataset.punto], X = px * k + dx, Y = py * k + dy;
      e.style.left = X + "px"; e.style.top = Y + "px"; e.hidden = X < 10 || X > w - 30 || Y < 20 || Y > h;
    });
  }
  function quotaIn(clientX, clientY) {
    if (!A) return null; const r = box.getBoundingClientRect(), {k, dx, dy} = taglio();
    const x = Math.round((clientX - r.left - dx) / k), y = Math.round((clientY - r.top - dy) / k);
    if (x < 0 || y < 0 || x >= W || y >= H) return null; const a = A[(y * W + x) * 4]; return a ? 600 + a * 12 : null;
  }
  new ResizeObserver(() => { sistema(); cadono(); }).observe(box);
  new IntersectionObserver((e) => { visibile = e[0].isIntersecting; cadono(); }).observe(box);
  document.addEventListener("visibilitychange", cadono); calma.addEventListener("change", cadono);
  return {sole, quotaIn, pronto,
    async mostra(nuovo) {
      const prima = st; st = nuovo; await pronto.catch(() => {});
      if (!A) { box.hidden = true; return; }
      sistema(); if (!sporca) sporca = requestAnimationFrame(dipingi);
      if (!prima || prima.tipo !== nuovo.tipo || Math.abs(prima.mm - nuovo.mm) > .15) cadono();
    }};
})();
