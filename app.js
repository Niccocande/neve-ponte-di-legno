"use strict";
// ---------- dove stanno i dati
// analisi oraria: prima il ramo dei dati su GitHub, poi la copia pubblicata col sito; vince la piu' recente
const DATI_URL = ["https://raw.githubusercontent.com/Niccocande/neve-ponte-di-legno/refs/heads/claude/dati/bundle.json", "data/bundle.json"];
// pagine ufficiali del comprensorio: foto nitide e navigabili, con la diretta video
const DIRETTA = {pdl: "https://pontedilegnotonale.panomax.com/pontedilegno", tonale: "https://pontedilegnotonale.panomax.com/passodeltonale"};
const CAM = {pdl: "https://live-image.panomax.com/cams/10524/recent_reduced.jpg", tonale: "https://live-image.panomax.com/cams/10583/recent_reduced.jpg"};
const MT = "https://dati.meteotrentino.it/service.asmx/";
const POSTI = {pdl: {nome: "Ponte di Legno", corto: "Ponte di Legno", quota: 1260, la: 46.259, lo: 10.51}, tonale: {nome: "Passo del Tonale", corto: "Tonale", quota: 1880, la: 46.2626, lo: 10.5968}};
const STAZ = [
  ["T0360", "Passo Tonale", 1875, 46.26256, 10.59683], ["T0364", "Capanna Presena", 2715, 46.22882, 10.57871],
  ["T0366", "Peio", 1585, 46.36436, 10.67783], ["T0380", "Pian Palù", 1945, 46.34091, 10.61256],
  ["T0427", "Folgarida Alta", 1368, 46.30186, 10.86522], ["T0071", "Mezzana", 905, 46.31331, 10.7959]];
const CAMPI = {"25TO": ["Passo Tonale", 1880], "30PN": ["Presena", 2735], "46VE": ["Vermiglio", 1280], "1PEI": ["Peio Tarlenta", 1985], "51PJ": ["Peio 3000", 2960]};
const ARPA_NEVE = {"9042": ["Case Pirli, sopra Ponte di Legno", 1640], "8020": ["Pantano d'Avio", 2108]};

// ---------- attrezzi
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
const n = (v, d = 0) => v === null || v === undefined || isNaN(v) ? "—" : (Math.abs(v) < .5 / 10 ** d ? 0 : Number(v)).toLocaleString("it-IT", {minimumFractionDigits: d, maximumFractionDigits: d}).replace("-", "−");
const tondo = (v, p = 10) => n(Math.round(v / p) * p);
const ora = (d) => d.toLocaleTimeString("it-IT", {hour: "2-digit", minute: "2-digit"});
const GG = ["dom", "lun", "mar", "mer", "gio", "ven", "sab"], GGG = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];
const COL = {"neve": "var(--neve)", "neve bagnata": "var(--bagnata)", "mista": "var(--mista)", "pioggia": "var(--pioggia)", "-": "var(--secco)"};
const LAB = {"neve": "neve", "neve bagnata": "neve bagnata", "mista": "acqua e neve", "pioggia": "pioggia", "-": "asciutto"};
// il tipo può arrivare come testo libero ("asciutto", "neve bagnata / mista"): lo riporto alle cinque voci
const tipoDi = (t) => { t = String(t ?? "-"); if (COL[t]) return t; return /bagnata/.test(t) ? "neve bagnata" : /mista|acqua/.test(t) ? "mista" : /^neve/.test(t) ? "neve" : /pioggia/.test(t) ? "pioggia" : "-"; };
const maiusc = (s) => s.replace(/^./, (c) => c.toUpperCase());
const forza = (r) => r < .3 ? "molto debole" : r < 1 ? "debole" : r < 3 ? "moderata" : "forte";
const forzaM = (t, r) => t === "mista" ? forza(r).replace("moderata", "moderate").replace(/e$/, (x) => x).replace("debole", "deboli").replace("forte", "forti") : forza(r);
const wi = (nome, alt) => `<svg class="wi" viewBox="0 0 48 48" ${alt ? `role="img" aria-label="${esc(alt)}"` : 'aria-hidden="true"'}><use href="#w-${nome}"/></svg>`;
const PLAY = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path class="pieno" d="M8 5.5v13l10.5-6.5z"/></svg>', PAUSA = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5v14M15 5v14"/></svg>';
const GIU = '<svg class="ic freccia" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
const calmo = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const ricorda = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };

let D = null, LIVE = {}, CIELO = {}, copertura = null, passoTempo = 0, oraTempo = null, TACCHE = [], oraScelta = null, giornoScelto = null;
let luogo = new URLSearchParams(location.search).get("luogo") || ricorda("luogo"); if (!POSTI[luogo]) luogo = "pdl";

// servizi che non hanno risposto all'ultimo tentativo: il tasto Aggiorna lo dice
const FALLITI = new Set(), esito = (nome, ok) => { if (ok) FALLITI.delete(nome); else FALLITI.add(nome); };

// ---------- cielo (Open-Meteo): serve per le icone dei momenti asciutti
const chiaveOra = (t) => Math.floor(t / 36e5);
async function caricaCielo() {
  try {
    const P = Object.values(POSTI), u = "https://api.open-meteo.com/v1/forecast?latitude=" + P.map((p) => p.la) + "&longitude=" + P.map((p) => p.lo) + "&hourly=cloud_cover,is_day,weather_code&daily=weather_code&timeformat=unixtime&timezone=Europe%2FRome&forecast_days=8";
    const r = await fetch(u); if (!r.ok) throw 0; const j = await r.json();
    Object.keys(POSTI).forEach((id, i) => {
      const o = {}, g = {}; j[i].hourly.time.forEach((t, k) => { o[chiaveOra(t * 1000)] = {nubi: j[i].hourly.cloud_cover[k], giorno: j[i].hourly.is_day[k], cod: j[i].hourly.weather_code[k]}; });
      j[i].daily.time.forEach((t, k) => { g[dataIso(new Date(t * 1000 + 432e5))] = j[i].daily.weather_code[k]; });
      CIELO[id] = {o, g};
    });
    if (D) { testata(); luoghi(); previsioni(); }
    esito("nuvole", true);
  } catch (e) { esito("nuvole", false); }
}
const dataIso = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const cieloA = (id, t) => CIELO[id] && CIELO[id].o[chiaveOra(t)];
// icona e parola per un momento: prima conta quello che cade, poi le nuvole
function tempo(id, tipo, mm, t) {
  tipo = tipoDi(tipo);
  if (tipo !== "-") return {ic: {"neve": "neve", "neve bagnata": "bagnata", "mista": "mista", "pioggia": mm < .4 ? "pioviggine" : "pioggia"}[tipo], txt: LAB[tipo]};
  const c = cieloA(id, t); if (!c) return {ic: "nuvoloso", txt: "asciutto"};
  if (c.cod === 45 || c.cod === 48) return {ic: "nebbia", txt: "nebbia"};
  const nt = c.giorno ? "" : "-n";
  return c.nubi < 20 ? {ic: "sereno" + nt, txt: "sereno"} : c.nubi < 60 ? {ic: "poco" + nt, txt: "poco nuvoloso"} : c.nubi < 88 ? {ic: "nuvoloso", txt: "nuvoloso"} : {ic: "coperto", txt: "coperto"};
}

// ---------- lo stato di adesso, uno solo per testata, disegno, schede e mappa
const analisi = () => new Date(D.stato[0].aggiornato);
function retta() {
  const viva = Object.values(LIVE).filter((s) => isFinite(s.T) && Date.now() - s.t < 2 * 36e5).map((s) => [s.quota, s.T]);
  const p = viva.length >= 3 ? viva : (D.osservazioni || []).filter((s) => s.T != null && s.rete !== "CML").map((s) => [s.quota_m, s.T]);
  if (p.length < 3) return null;
  const mx = p.reduce((a, s) => a + s[0], 0) / p.length, my = p.reduce((a, s) => a + s[1], 0) / p.length;
  const b = p.reduce((a, s) => a + (s[0] - mx) * (s[1] - my), 0) / p.reduce((a, s) => a + (s[0] - mx) ** 2, 0);
  return (z) => my + b * (z - mx);
}
const bulbo = (T, U) => T * Math.atan(.151977 * Math.sqrt(U + 8.313659)) + Math.atan(T + U) - Math.atan(U - 1.676331) + .00391838 * U ** 1.5 * Math.atan(.023101 * U) - 4.686035;
function adessoDi(id) {
  const a = D.adesso.find((x) => x.id === id); if (!a) return null;
  const s = {id, ...POSTI[id], tipo: tipoDi(a.tipo), I: a.intensita_mm_h || 0, T: a.T, Tw: a.Tw, UR: a.UR, oggi: a.prec_oggi_mm, quando: a.ora_obs, live: false, stimata: false, pausa: false, neve1h: a.neve_1h_cm, cmh: a.neve_cm_h};
  const [h, m] = String(a.ora_obs || "").split(":").map(Number), oss = analisi(); oss.setHours(h || 0, m || 0, 0, 0); if (oss - analisi() > 36e5) oss.setDate(oss.getDate() - 1);
  s.istante = +oss;
  const v = LIVE.T0360; if (id === "tonale" && v && v.neve1h != null) s.neve1h = v.neve1h;
  if (id === "tonale" && v && isFinite(v.T) && v.t > oss) {
    Object.assign(s, {T: v.T, UR: v.UR, Tw: v.UR != null ? bulbo(v.T, v.UR) : null, oggi: v.oggi, p1h: v.p1h, quando: ora(v.t), istante: +v.t, live: true});
    s.I = Math.max(s.I, v.p1h || 0);
    if (s.tipo === "-" && v.p1h >= .2) s.tipo = v.T <= .5 ? "neve" : v.T <= 2 ? "mista" : "pioggia";
    if (s.tipo !== "-" && v.p1h < .1) s.pausa = true;
  }
  if (id === "pdl" && (analisi() - oss > 75 * 6e4 || /stimat/.test(a.nota || ""))) {
    const f = a.stimata && a.T != null ? null : retta();
    if (a.stimata && a.T != null) { s.UR = null; s.stimata = true; } else if (f) { s.T = f(1260); s.Tw = null; s.UR = null; s.stimata = true; }
  }
  const w = tempo(id, s.pausa ? "-" : s.tipo, s.I, Date.now()); s.ic = w.ic;
  s.testo = s.pausa ? maiusc(LAB[s.tipo]) + " in pausa" : s.tipo === "-" ? (w.txt === "asciutto" ? "Asciutto" : maiusc(w.txt) + ", asciutto") : maiusc(LAB[s.tipo]) + " " + forzaM(s.tipo, s.I);
  return s;
}
const quotaNeveOra = () => (D.adesso.find((x) => x.id === "pdl") || {}).quota_neve_m ?? (future("pdl")[0] || {}).quota_neve_m ?? null;
// ore non ancora finite (ts è la fine dell'ora)
const future = (id) => D.prossime_ore.filter((h) => h.id === id && new Date(h.ts) > Date.now() + 6e4).map((h) => ({...h, tipo: tipoDi(h.tipo), t: new Date(h.ts) - 36e5}));

// tutte le ore da adesso a fine terzo giorno, una fila sola: le prime 12 sono corrette con le misure, le altre vengono dai soli modelli
function serie(id) {
  const M = new Map(); (D.ore_giorni || []).filter((h) => h.id === id && new Date(h.ts) > Date.now() + 6e4).forEach((h) => { const t = new Date(h.ts) - 36e5; M.set(t, {...h, tipo: tipoDi(h.tipo), t}); });
  future(id).forEach((f) => M.set(f.t, f)); return [...M.values()].sort((a, b) => a.t - b.t);
}
const ORE_VALLE = 24, oreValle = (id) => serie(id).slice(0, ORE_VALLE);

// cosa cambia nelle prossime ore, in una frase
function prossimoCambio(s) {
  const F = future("pdl").slice(1); if (!F.length) return "";
  const cade = s.tipo !== "-" && !s.pausa, hh = (f) => { const h = new Date(f.t).getHours(); return h === 1 ? "verso l'1" : h === 0 ? "verso mezzanotte" : "verso le " + h; };
  for (let i = 0; i < F.length; i++) {
    const f = F[i], dopo = F[i + 1];
    if (cade && f.tipo === "-" && (!dopo || dopo.tipo === "-")) return `<strong>Smette ${hh(f)}</strong>.`;
    if (!cade && f.tipo !== "-") return `<strong>${maiusc(LAB[f.tipo])} ${hh(f)}</strong>.`;
    if (cade && f.tipo !== "-" && f.tipo !== s.tipo && dopo && dopo.tipo === f.tipo) return `<strong>${maiusc(hh(f))} diventa ${LAB[f.tipo]}</strong>.`;
  }
  return cade ? "Continua così per tutte le prossime ore." : "Nelle prossime ore resta asciutto.";
}

// ---------- testata e valle
function chip() {
  if (!D) return; const a = analisi(), m = Math.max(0, Math.round((Date.now() - a) / 6e4));
  const fa = m < 1 ? "adesso" : m < 60 ? m + " min fa" : m < 1440 ? Math.floor(m / 60) + " h " + (m % 60 ? (m % 60) + " min " : "") + "fa" : "del " + a.toLocaleDateString("it-IT", {day: "numeric", month: "long"});
  const vecchi = /modelli delle (\d\d:\d\d)/.exec(D.stato[0].avvisi || "");   // Open-Meteo fermo: previsioni dalla riserva
  $("agg").innerHTML = `<span class="dot${m > 80 ? " old" : ""}"></span><span>Analisi delle ${ora(a)}, ${fa}${D.fresche ? ", previsioni delle " + ora(new Date(D.fresche.preso)) : vecchi ? ", previsioni delle " + vecchi[1] : ""}</span>`;
}
function testata() {
  chip(); const s = adessoDi("pdl"); if (!s) return;
  const terra = (D.pdl_rapido.find((r) => /adesso/i.test(r.fase)) || {}).neve;
  $("heroIcona").innerHTML = wi(s.ic, s.testo);
  $("heroDove").textContent = "Ponte di Legno adesso";
  $("verdetto").innerHTML = `${esc(s.testo)}, <b>${s.stimata ? "circa " : ""}${n(s.T, s.stimata ? 0 : 1)}°</b>`;
  $("poi").innerHTML = prossimoCambio(s) + (terra && /[a-z0-9]/i.test(terra) ? ` A terra: ${esc(terra)}.` : "");
  // le ore finite escono dalla lista: si ritrova quella scelta dal suo orario, non dalla posizione sulla barra
  const F = oreValle("pdl"); TACCHE = F.map((f) => f.t); passoTempo = oraTempo ? TACCHE.indexOf(oraTempo) + 1 : 0; if (!passoTempo) oraTempo = null;
  $("scorri").disabled = !F.length;
  const html = [`<button data-i="0"><span>Adesso</span>${wi((adessoDi("pdl") || {}).ic || "nuvoloso")}</button>`, ...F.map((f, i) => { const d = new Date(f.t), w = tempo("pdl", f.tipo, f.prec_mm, f.t + 18e5), h = String(d.getHours()).padStart(2, "0");
    return `<button data-i="${i + 1}"${d.getHours() === 0 ? ' class="capo"' : ""} aria-label="${d.getHours() === 0 ? GGG[d.getDay()] + ", " : ""}ore ${h}, ${esc(w.txt)}"><span>${d.getHours() === 0 ? GG[d.getDay()] + " " : ""}${h}</span>${wi(w.ic)}</button>`; })].join("");
  if ($("nastro").dataset.h !== html) { $("nastro").innerHTML = html; $("nastro").dataset.h = html; }
  scena();
}
// neve a terra lungo il tempo: scende dove nevica, risale dove piove
function coperturaA(i) {
  const F = oreValle("pdl"), qn = quotaNeveOra(); let c = copertura ?? 1650; if (window.Notte && Notte.rimasta() > .15) c = Math.min(c, 1180);
  if (qn != null && (adessoDi("pdl") || {}).tipo !== "-") c = Math.min(c, qn + 250);
  for (let k = 0; k < i; k++) { const f = F[k]; if (f.tipo === "-" || f.prec_mm < .2 || f.quota_neve_m == null) continue; if (f.quota_neve_m + 200 < c) c = f.quota_neve_m + 200; else if (f.quota_neve_m - 100 > c) c += Math.min(120, f.quota_neve_m - 100 - c); }
  return c;
}
let momento = null;
const vaiA = (i) => { passoTempo = i; oraTempo = TACCHE[i - 1] || null; scena(); };
function scena() {
  if (!D) return; const F = oreValle("pdl"); if (F.length !== TACCHE.length || (F[0] && F[0].t !== TACCHE[0])) { testata(); return; }
  const i = passoTempo, f = F[i - 1], g = f && serie("tonale").find((x) => x.t === f.t);
  const a = adessoDi("pdl"), b = adessoDi("tonale"); if (!a || !b) return;
  const t = f ? f.t + 18e5 : Date.now(), v = {};
  v.pdl = f ? {T: f.T, ...tempo("pdl", f.tipo, f.prec_mm, t)} : {T: a.T, ic: a.ic, txt: a.pausa ? "in pausa" : a.tipo === "-" ? "asciutto" : LAB[a.tipo]};
  v.tonale = g ? {T: g.T, ...tempo("tonale", g.tipo, g.prec_mm, t)} : {T: b.T, ic: b.ic, txt: b.pausa ? "neve in pausa" : b.tipo === "-" ? "asciutto" : LAB[b.tipo]};
  document.querySelectorAll(".luogo").forEach((e) => { const id = e.dataset.punto, p = v[id]; e.innerHTML = wi(p.ic) + `<span>${POSTI[id].corto}<b>${n(p.T, 0)}° ${esc(p.txt)}</b></span>`; });
  const tipo = f ? (f.tipo !== "-" ? f.tipo : g ? g.tipo : "-") : !a.pausa && a.tipo !== "-" ? a.tipo : b.pausa ? "-" : b.tipo;
  const mm = f ? Math.max(f.prec_mm, g ? g.prec_mm : 0) : Math.max(a.I, b.pausa ? 0 : b.I), c = cieloA("pdl", t);
  const qn = f ? f.quota_neve_m : quotaNeveOra();
  momento = {qn, tipo, T: f && g ? (z) => f.T + (g.T - f.T) * (z - 1260) / 620 : retta()};
  segnaOra(i);
  $("quando").innerHTML = (f ? "Ore " + String(new Date(f.t).getHours()).padStart(2, "0") : "Adesso") + `<small>${f && dataIso(new Date(f.t)) !== dataIso(new Date()) ? "domani, " : ""}${qn == null ? "" : "neve da " + tondo(qn, 50) + " m"}&nbsp;</small>`;
  Valle.mostra({quando: new Date(t), tipo, mm, nubi: tipo !== "-" ? 1 : c ? c.nubi / 100 : .6, neve: coperturaA(i)});
}
// i tasti delle ore: quello scelto resta sempre in vista, senza muovere la pagina
function inVista(box, b, liscio = true) {
  if (!b) return; const x = b.getBoundingClientRect().left - box.getBoundingClientRect().left + box.scrollLeft, lato = b.offsetWidth; if (x >= box.scrollLeft + 4 && x + lato <= box.scrollLeft + box.clientWidth - 30) return;
  box.scrollTo({left: x - (box.clientWidth - lato) / 2, behavior: liscio && !calmo() ? "smooth" : "auto"});
}
function segnaOra(i) { const B = $("nastro").children; if (B[i] && B[i].getAttribute("aria-pressed") === "true") return; [...B].forEach((b, k) => b.setAttribute("aria-pressed", k === i)); inVista($("nastro"), B[i]); }
let giro = null;
function scorri(v) {
  clearInterval(giro); giro = null;
  if (v) { if (passoTempo >= TACCHE.length) vaiA(0); giro = setInterval(() => { if (passoTempo >= TACCHE.length) { scorri(false); return; } vaiA(passoTempo + 1); }, 900); }
  $("scorri").innerHTML = v ? PAUSA : PLAY; $("scorri").setAttribute("aria-label", v ? "Ferma" : "Fai scorrere le prossime ore");
}
$("scorri").addEventListener("click", () => scorri(!giro)); scorri(false);
$("nastro").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { scorri(false); vaiA(+b.dataset.i); } });
// frecce della tastiera fra i tasti di una fila
const frecce = (box) => $(box).addEventListener("keydown", (e) => { const d = {ArrowRight: 1, ArrowLeft: -1}[e.key], b = d && e.target.closest("button"); if (!b) return; e.preventDefault(); const L = [...$(box).children], k = Math.min(L.length - 1, Math.max(0, L.indexOf(b) + d)); L[k].click(); $(box).children[k].focus({preventScroll: true}); });
["nastro", "oreGriglia", "listaGiorni"].forEach(frecce);
// lettura della quota sotto il dito
const sc = $("scena");
function leggi(e) {
  if (e.target.closest(".luogo") || !momento) return via();
  const z = Valle.quotaIn(e.clientX, e.clientY); if (z == null) return via();
  const r = sc.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, {qn, tipo, T} = momento, L = $("lettura");
  const cosa = tipo === "-" ? "asciutto" : qn == null ? "" : z > qn + 150 ? "neve" : z > qn - 150 ? "al limite tra pioggia e neve" : "pioggia";
  L.innerHTML = `<b>${tondo(z, 20)} m${T ? ", " + n(T(z), 0) + "°" : ""}</b>${cosa}`; L.hidden = false; $("mira").hidden = false;
  $("mira").style.left = x + "px"; $("mira").style.top = y + "px";
  L.style.left = Math.min(r.width - L.offsetWidth - 8, Math.max(8, x - L.offsetWidth / 2)) + "px"; L.style.top = (y > 80 ? y - L.offsetHeight - 14 : y + 18) + "px";
}
const via = () => { $("lettura").hidden = $("mira").hidden = true; };
sc.addEventListener("pointermove", leggi); sc.addEventListener("pointerdown", leggi); sc.addEventListener("pointerleave", via);
sc.addEventListener("click", (e) => { const b = e.target.closest(".luogo"); if (!b) return; scegli(b.dataset.punto); const c = $("c-" + b.dataset.punto); if (c) c.scrollIntoView({block: "start"}); });

// ---------- adesso
const camUrl = (id) => CAM[id] + "?t=" + Math.floor(Date.now() / 3e5);
function luoghi() {
  const box = $("luoghi"), html = ["pdl", "tonale"].map((id) => {
    const s = adessoDi(id); if (!s) return "";
    const fonte = s.stimata ? "La stazione del paese è ferma: temperatura stimata da Case Pirli, a 3 km e 1640 m, e dalle altre vicine." : (s.live ? '<span class="live">In diretta</span>, stazione' : "Stazione") + " delle " + esc(s.quando) + (s.UR != null && !(id === "pdl" && s.UR > 62 && s.UR < 66) ? ", umidità " + n(s.UR) + "%" : "") + ".";
    const t = (D.commento.find((c) => c.sezione === (id === "pdl" ? "nowcast_pdl" : "nowcast_tonale")) || {}).testo || "";
    return `<article class="luogocard" id="c-${id}"><a class="cam" data-cam="${id}" href="${DIRETTA[id]}" target="_blank" rel="noopener" aria-label="Apri la webcam in diretta di ${esc(s.nome)} sul sito Panomax"><img src="${camUrl(id)}" alt="Webcam di ${esc(s.nome)}" onerror="this.closest('.cam').hidden=true"><span><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>Apri la diretta</span></a>
      <div class="corpo"><h3>${esc(s.nome)}, ${n(s.quota)} m</h3><div class="riga">${wi(s.ic)}<p>${esc(s.testo)}</p><span class="T">${n(s.T, s.stimata ? 0 : 1)}°</span></div>
      <dl class="mis"><div><dt>${s.p1h != null ? "acqua nell'ultima ora" : id === "tonale" ? "intensità, radar e stazione" : "intensità, dal radar corretto"}</dt><dd>${s.p1h != null ? n(s.p1h, 1) + " mm" : n(s.I, 1) + " mm/h"}</dd></div>${s.neve1h != null && s.neve1h >= 0 ? `<div><dt>neve nell'ultima ora, al sensore</dt><dd>${s.neve1h > 0 ? "+" : ""}${n(s.neve1h)} cm</dd></div>` : s.cmh > 0 && !s.pausa ? `<div><dt>neve che si accumula, stima</dt><dd>${n(s.cmh, 1)} cm/h</dd></div>` : `<div><dt>acqua oggi</dt><dd>${n(s.oggi, 1)} mm</dd></div>`}<div><dt>bulbo umido, sotto 0° nevica</dt><dd>${s.Tw == null ? "—" : n(s.Tw, 1) + "°"}</dd></div></dl>
      <p class="small muted">${fonte}</p><p>${esc(t)}</p></div></article>`;
  }).join("");
  if (box.dataset.h !== html) { box.innerHTML = html; box.dataset.h = html; }
  $("sintesi").textContent = (D.commento.find((c) => c.sezione === "sintesi") || {}).testo || "";
}

// ---------- previsioni: i giorni in alto, sotto le ore in una fila sola da adesso a fine terzo giorno
const LARGO = 62;   // punti per ogni ora nella fila
function previsioni() {
  const F = serie(luogo), oggi = dataIso(new Date()), G = D.giorni.filter((g) => g.id === luogo && g.data >= oggi);
  if (!F.some((f) => f.t === oraScelta)) oraScelta = F.length ? F[0].t : null;
  if (!G.some((g) => g.data === giornoScelto)) giornoScelto = F.length ? dataIso(new Date(F[0].t)) : G.length ? G[0].data : null;
  const P = F.slice(0, 24), mm = P.reduce((a, f) => a + (f.prec_mm || 0), 0), cm = P.reduce((a, f) => a + (f.neve_cm || 0), 0);
  $("oreLead").textContent = !F.length ? "L'analisi è troppo vecchia per mostrare le ore: arrivano con il prossimo aggiornamento." : `${luogo === "pdl" ? "In paese" : "Al passo"}, nelle prossime ${P.length} ore: ` + (mm < .3 ? "praticamente asciutto." : `${n(mm, 0)} mm d'acqua` + (cm >= .5 ? `, circa ${n(cm, 0)} cm di neve fresca.` : ", neve che non si accumula."));
  $("listaGiorni").innerHTML = G.map((g) => { const [ic, txt] = tipoGiorno(g), cm = testoNeve(g), [lo, hi] = minMax(g);
    return `<button class="gio" data-g="${g.data}" aria-label="${g.data === oggi ? "oggi" : esc(g.giorno)}, ${esc(txt)}, neve ${cm.replace("–", " a ")}, da ${n(lo)} a ${n(hi)} gradi"><span class="g">${g.data === oggi ? "oggi" : esc(g.giorno)}</span>${wi(ic)}<span class="cm${cm === "0 cm" ? " zero" : ""}">${cm}</span><span class="mm">${n(lo)}° / ${n(hi)}°</span></button>`; }).join("");
  const mx = Math.max(2, ...F.map((f) => f.prec_mm || 0));
  $("oreDentro").style.setProperty("--n", F.length); $("oreDentro").style.setProperty("--l", LARGO + "px");
  $("oreGriglia").innerHTML = F.map((f, i) => { const d = new Date(f.t), w = tempo(luogo, f.tipo, f.prec_mm, f.t + 18e5), h = String(d.getHours()).padStart(2, "0"), capo = d.getHours() === 0;
    return `<button class="ora${capo ? " capo" : ""}" data-t="${f.t}" aria-pressed="${f.t === oraScelta}" aria-label="${GGG[d.getDay()]}, ore ${h}, ${esc(w.txt)}, ${n(f.T, 0)} gradi, ${n(f.prec_mm, 1)} millimetri"><span class="dd">${capo || !i ? (dataIso(d) === oggi ? "oggi" : GG[d.getDay()] + " " + d.getDate()) : ""}</span><span class="h">${h}</span>${wi(w.ic)}<span class="t">${n(f.T, 0)}°</span><span class="b" style="--c:${COL[f.tipo]}">${f.prec_mm >= .1 ? `<span>${n(f.prec_mm, 1)}</span><i style="height:${Math.max(3, f.prec_mm / mx * 34)}px"></i>` : ""}</span></button>`; }).join("");
  $("oreNota").textContent = `Colonne: millimetri d'acqua in un'ora. Linea arancio: quota neve, sopra nevica e sotto piove; tratteggio: ${luogo === "pdl" ? "il paese" : "il passo"}, ${n(POSTI[luogo].quota)} m.`;
  disegnaQuota(); dettaglio(); segnaGiorno(); arrivo();
}
function dettaglio() {
  const f = serie(luogo).find((x) => x.t === oraScelta); if (!f) { $("oraDett").innerHTML = ""; return; }
  const q = POSTI[luogo].quota, w = tempo(luogo, f.tipo, f.prec_mm, f.t + 18e5), d = new Date(f.t), h = String(d.getHours()).padStart(2, "0"), h2 = String(new Date(f.t + 36e5).getHours()).padStart(2, "0");
  const dq = f.quota_neve_m - q, dove = f.tipo === "-" || f.quota_neve_m == null ? "" : Math.abs(dq) < 75 ? "quota neve proprio all'altezza " + (luogo === "pdl" ? "del paese" : "del passo") : "quota neve " + tondo(Math.abs(dq), 50) + " m " + (dq > 0 ? "più in alto" : "più in basso");
  $("oraDett").innerHTML = `<div class="riga">${wi(w.ic)}<p>${dataIso(d) === dataIso(new Date()) ? "Oggi" : maiusc(GGG[d.getDay()])} ${h}–${h2}, ${esc(w.txt)}<small>${dove || (f.tipo === "-" ? "nessuna precipitazione di rilievo" : "quota neve non disponibile")}</small></p></div>
    <dl class="mis"><div><dt>temperatura</dt><dd>${n(f.T, 1)}°</dd></div><div><dt>acqua (da ${n(f.prec_min, 1)} a ${n(f.prec_max, 1)})</dt><dd>${n(f.prec_mm, 1)} mm</dd></div><div><dt>neve fresca</dt><dd>${n(f.neve_cm, 1)} cm</dd></div><div><dt>quota neve</dt><dd>${f.quota_neve_m == null ? "—" : tondo(f.quota_neve_m) + " m"}</dd></div></dl>`;
}
function disegnaQuota() {
  const F = serie(luogo), q = POSTI[luogo].quota, svg = $("quota"), W = F.length * LARGO, H = 110, P = F.map((f, i) => [(i + .5) * LARGO, f.quota_neve_m]).filter((p) => p[1] != null);
  if (!P.length) { svg.innerHTML = ""; return; } svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const lo = Math.min(q, ...P.map((p) => p[1])) - 220, hi = Math.max(q, ...P.map((p) => p[1])) + 220, Y = (z) => 6 + (hi - z) / (hi - lo) * (H - 12);
  const linea = [[0, P[0][1]], ...P, [W, P[P.length - 1][1]]].map((p) => p[0].toFixed(1) + "," + Y(p[1]).toFixed(1)).join(" L"), k = F.findIndex((f) => f.t === oraScelta), s = F[k];
  svg.setAttribute("aria-label", `Quota neve nelle ore mostrate, da ${tondo(Math.min(...P.map((p) => p[1])))} a ${tondo(Math.max(...P.map((p) => p[1])))} metri; ${luogo === "pdl" ? "il paese" : "il passo"} è a ${q} metri`);
  svg.innerHTML = `<rect width="${W}" height="${H}" rx="10" fill="var(--pioggia)" opacity=".13"/><path d="M${linea} L${W},0 L0,0Z" fill="var(--card)"/><path d="M${linea} L${W},0 L0,0Z" fill="var(--neve)" opacity=".17"/>
    ${F.map((f, i) => i && new Date(f.t).getHours() === 0 ? `<path d="M${i * LARGO} 0V${H}" stroke="var(--line)" stroke-width="1.5"/>` : "").join("")}
    <path d="M0 ${Y(q)}H${W}" stroke="var(--ink)" stroke-width="1.6" stroke-dasharray="5 4"/><path d="M${linea}" fill="none" stroke="var(--accent)" stroke-width="2.6" stroke-linejoin="round"/>
    <g font-size="13" font-weight="600" fill="var(--ink)" text-anchor="middle" paint-order="stroke" stroke="var(--card)" stroke-width="4" stroke-linejoin="round">${F.map((f, i) => i % 3 === 1 && f.quota_neve_m != null ? `<text x="${(i + .5) * LARGO}" y="${Y(f.quota_neve_m) + (Y(f.quota_neve_m) < 26 ? 20 : -9)}">${tondo(f.quota_neve_m, 50)}</text>` : "").join("")}</g>
    ${s && s.quota_neve_m != null ? `<circle cx="${(k + .5) * LARGO}" cy="${Y(s.quota_neve_m)}" r="6" fill="var(--accent)" stroke="var(--card)" stroke-width="2.5"/>` : ""}`;
}
function scegliOra(t) { oraScelta = t; [...$("oreGriglia").children].forEach((b) => b.setAttribute("aria-pressed", +b.dataset.t === t)); giornoScelto = dataIso(new Date(t)); segnaGiorno(); inVista($("strip"), $("oreGriglia").querySelector('[aria-pressed="true"]')); dettaglio(); disegnaQuota(); }
$("oreGriglia").addEventListener("click", (e) => { const b = e.target.closest(".ora"); if (b) scegliOra(+b.dataset.t); });
$("quota").addEventListener("click", (e) => { const F = serie(luogo), r = $("quota").getBoundingClientRect(), f = F[Math.min(F.length - 1, Math.floor((e.clientX - r.left) / r.width * F.length))]; if (f) scegliOra(f.t); });
// il giorno scelto: evidenziato in alto e riassunto in fondo; gli ultimi non hanno le ore
function segnaGiorno() {
  [...$("listaGiorni").children].forEach((b) => b.setAttribute("aria-pressed", b.dataset.g === giornoScelto)); inVista($("listaGiorni"), $("listaGiorni").querySelector('[aria-pressed="true"]'));
  $("oreBox").hidden = !serie(luogo).some((f) => dataIso(new Date(f.t)) === giornoScelto); riassunto();
}
$("listaGiorni").addEventListener("click", (e) => { const b = e.target.closest(".gio"); if (!b) return; giornoScelto = b.dataset.g; segnaGiorno();
  const i = serie(luogo).findIndex((f) => dataIso(new Date(f.t)) === giornoScelto); if (i < 0) return;
  oraScelta = serie(luogo)[i].t; [...$("oreGriglia").children].forEach((x) => x.setAttribute("aria-pressed", +x.dataset.t === oraScelta)); dettaglio(); disegnaQuota(); $("strip").scrollTo({left: i * LARGO, behavior: calmo() ? "auto" : "smooth"}); });
// scorrendo le ore col dito il giorno in alto segue
let attesaGiorno = 0; $("strip").addEventListener("scroll", () => { clearTimeout(attesaGiorno); attesaGiorno = setTimeout(() => {
  const s = $("strip"), F = D ? serie(luogo) : [], m = s.scrollWidth - s.clientWidth; if (!F.length || m <= 0 || $("oreBox").hidden) return;
  const f = F[Math.min(F.length - 1, Math.floor((s.scrollLeft + s.scrollLeft / m * s.clientWidth) / LARGO + .05))], g = dataIso(new Date(f.t));   // il punto guardato va dal bordo sinistro (inizio) al destro (fine)
  if (g !== giornoScelto && !F.some((x) => x.t === oraScelta && dataIso(new Date(x.t)) === giornoScelto && visibile(x.t))) { giornoScelto = g; segnaGiorno(); }
}, 120); }, {passive: true});
const visibile = (t) => { const b = $("oreGriglia").querySelector(`[data-t="${t}"]`), s = $("strip"); return b && b.offsetLeft >= s.scrollLeft - 10 && b.offsetLeft + b.offsetWidth <= s.scrollLeft + s.clientWidth + 10; };

// ---------- giorni
function tipoGiorno(g) {
  const q = POSTI[g.id].quota, r = g.id === "pdl" && D.pdl_rapido.find((x) => x.fase.toLowerCase() === g.giorno.toLowerCase());
  const O = oreGiorno(g.id, g.data), per = {}; if (O.length > 12) O.forEach((f) => { if (f.tipo !== "-") per[f.tipo] = (per[f.tipo] || 0) + f.prec_mm; });
  if (acquaGiorno(g) < 1) { const c = CIELO[g.id] && CIELO[g.id].g[g.data]; return c === 0 ? ["sereno", "Sereno", "-"] : c === 1 || c === 2 ? ["poco", "Poco nuvoloso", "-"] : c === 45 || c === 48 ? ["nebbia", "Nebbia", "-"] : c == null ? ["poco", "Asciutto", "-"] : [c === 3 ? "coperto" : "nuvoloso", c === 3 ? "Coperto" : "Nuvoloso", "-"]; }
  let t = Object.keys(per).sort((a, b) => per[b] - per[a])[0] || (r ? tipoDi(r.tipo) : "-"); if (t === "-") { const qn = (g.zero_termico_mediana_m ?? 1500) - 250; t = q >= qn + 150 ? "neve" : q >= qn - 50 ? "neve bagnata" : q >= qn - 250 ? "mista" : "pioggia"; }
  return [tempo(g.id, t, acquaGiorno(g), 0).ic, maiusc(LAB[t]), t];
}
const oreGiorno = (id, data) => serie(id).filter((f) => dataIso(new Date(f.t)) === data);
// il riassunto del giorno non deve contraddire le sue ore: se dicono più acqua dello scenario centrale, valgono loro
const acquaGiorno = (g) => { const O = oreGiorno(g.id, g.data); return Math.max(g.prec_mediana_mm || 0, O.length > 12 ? O.reduce((a, f) => a + (f.prec_mm || 0), 0) : 0); };
// minima e massima dalle stesse ore mostrate, quando ci sono tutte (oggi: quelle che restano); altrimenti quelle dell'analisi
const minMax = (g) => { const T = oreGiorno(g.id, g.data).map((f) => f.T).filter((x) => x != null); return T.length >= 23 || (T.length && g.data === dataIso(new Date())) ? [Math.min(...T), Math.max(...T)] : [g.tmin_mediana, g.tmax_mediana]; };
const testoNeve = (g) => { const a = Math.round(g.neve_p10_cm), b = Math.round(g.neve_p90_cm); return b < 1 ? "0 cm" : a === b ? b + " cm" : a + "–" + b + " cm"; };
// il commento scritto per quel giorno: nel titolo deve esserci "sabato 2", non un 2 qualsiasi
const commentoDel = (d) => D.commento.find((x) => /sabato|domenica|giorno/.test(x.sezione) && new RegExp(GG[d.getDay()] + "[a-zì]*\\s+" + d.getDate() + "(?!\\d)", "i").test(x.titolo));
function riassunto() {
  const g = D.giorni.find((x) => x.id === luogo && x.data === giornoScelto); if (!g) { $("giornoDett").innerHTML = ""; return; }
  const d = new Date(g.data + "T12:00"), oggi = g.data === dataIso(new Date()), [, txt] = tipoGiorno(g), mm = acquaGiorno(g), [lo, hi] = minMax(g);
  const fini = D.alta_risoluzione.filter((r) => r.id === luogo && r.data === g.data && /^ICON-(CH1|CH2|2I|D2)$|^AROME/.test(r.modello)).map((r) => r.neve_cm).filter((v) => v != null);
  const c = commentoDel(d);
  $("giornoDett").innerHTML = `<h3>${oggi ? "Oggi, da adesso a mezzanotte" : maiusc(GGG[d.getDay()]) + " " + d.getDate()}: ${esc(txt.toLowerCase())}</h3>${c ? `<p>${esc(c.testo)}</p>${D.fresche ? `<p class="small muted">Testo scritto con le previsioni delle ${oraCloud()}: fanno fede le ore qui sopra.</p>` : ""}` : ""}${$("oreBox").hidden ? '<p class="small muted">Così lontano le singole ore non sono affidabili: c\'è solo il riassunto.</p>' : ""}
    <dl class="mis"><div><dt>neve fresca, 8 scenari su 10</dt><dd>${testoNeve(g)}</dd></div><div><dt>neve, modelli a 1–2 km</dt><dd>${fini.length ? (Math.round(Math.min(...fini)) === Math.round(Math.max(...fini)) ? n(Math.max(...fini)) : n(Math.min(...fini)) + "–" + n(Math.max(...fini))) + " cm" : "—"}</dd></div><div><dt>almeno 5 cm di neve</dt><dd>${n(g.prob_neve_5cm_pct)}%</dd></div><div><dt>acqua (caso bagnato ${n(g.prec_p90_mm)})</dt><dd>${n(mm)} mm</dd></div><div><dt>minima e massima</dt><dd>${n(lo)}° / ${n(hi)}°</dd></div><div><dt>zero termico</dt><dd>${g.zero_termico_mediana_m ? n(g.zero_termico_mediana_m) + " m" : "—"}</dd></div></dl>`;
}
function arrivo() {
  const ult = D.cumulata.length ? new Date(D.cumulata[D.cumulata.length - 1].ts) : null;
  $("cumTitolo").textContent = "Neve fresca in arrivo" + (ult ? " fino a " + ult.toLocaleDateString("it-IT", {weekday: "long", day: "numeric"}) : "");
  $("totali").innerHTML = D.sintesi_7gg.map((t) => `<div class="tot"><span>${esc(POSTI[t.id].corto)}<br><span class="small muted">scenario centrale ${n(t.neve_7gg_mediana_cm)} cm</span></span><b>${n(t.neve_7gg_p10_cm)}–${n(t.neve_7gg_p90_cm)} cm</b></div>`).join("");
  cumulata();
}
function cumulata(sopra) {
  const svg = $("cum"), W = svg.clientWidth || 400, H = 210, m = {l: 30, r: 8, t: 12, b: 24}, A = D.cumulata.map((r) => ({...r, t: +new Date(r.ts)})); if (!A.length) return;
  const t0 = Math.min(...A.map((r) => r.t)), t1 = Math.max(...A.map((r) => r.t)), ym = Math.max(5, ...A.map((r) => r.neve_p90_cm)) * 1.08;
  const X = (t) => m.l + (t - t0) / (t1 - t0) * (W - m.l - m.r), Y = (v) => H - m.b - v / ym * (H - m.t - m.b), passo = ym > 40 ? 20 : ym > 15 ? 10 : 5; let g = "";
  for (let v = 0; v <= ym; v += passo) g += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${m.l - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="13" fill="var(--muted)">${v}</text>`;
  const d = new Date(t0); d.setHours(12, 0, 0, 0); const ogni = W < 340 ? 2 : 1; for (let i = 0; +d <= t1; d.setDate(d.getDate() + 1), i++) if (i % ogni === 0 && +d >= t0) g += `<text x="${X(+d)}" y="${H - 5}" text-anchor="middle" font-size="13" fill="var(--muted)">${W < 460 ? GG[d.getDay()] : GG[d.getDay()] + " " + d.getDate()}</text>`;
  const serie = [["tonale", "var(--neve)"], ["pdl", "var(--accent)"]].map(([id, c]) => [id, c, A.filter((x) => x.id === id)]);
  serie.forEach(([, c, r]) => { g += `<path d="M${r.map((x) => X(x.t) + "," + Y(x.neve_p90_cm)).join(" L")} L${r.slice().reverse().map((x) => X(x.t) + "," + Y(x.neve_p10_cm)).join(" L")}Z" fill="${c}" opacity=".17"/><path d="M${r.map((x) => X(x.t) + "," + Y(x.neve_mediana_cm)).join(" L")}" fill="none" stroke="${c}" stroke-width="2.6" stroke-linejoin="round"/>`; });
  if (sopra != null) {
    const t = t0 + (Math.min(W - m.r, Math.max(m.l, sopra)) - m.l) / (W - m.l - m.r) * (t1 - t0), v = serie.map(([id, c, r]) => [id, c, r.reduce((a, b) => Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a)]), x = X(v[0][2].t), q = new Date(v[0][2].t), bw = 166, bx = x > W / 2 ? x - bw - 10 : x + 10;
    g += `<line x1="${x}" x2="${x}" y1="${m.t}" y2="${H - m.b}" stroke="var(--ink)"/>` + v.map(([, c, r]) => `<circle cx="${x}" cy="${Y(r.neve_mediana_cm)}" r="5" fill="${c}" stroke="var(--card)" stroke-width="2"/>`).join("") +
      `<rect x="${bx}" y="${m.t}" width="${bw}" height="64" rx="8" fill="var(--night)"/><g font-size="13" fill="#fff"><text x="${bx + 10}" y="${m.t + 18}" font-weight="600">${GG[q.getDay()]} ${q.getDate()}, ore ${q.getHours()}</text>${v.map(([id, , r], i) => `<text x="${bx + 10}" y="${m.t + 36 + i * 18}">${POSTI[id].corto} ${n(r.neve_mediana_cm)} cm</text>`).join("")}</g>`;
  }
  svg.innerHTML = g;
}
["pointermove", "pointerdown"].forEach((k) => $("cum").addEventListener(k, (e) => D && cumulata(e.clientX - $("cum").getBoundingClientRect().left)));
$("cum").addEventListener("pointerleave", () => D && cumulata());

// ---------- commento
const oraCloud = () => { const d = new Date(D.fresche.cloud); return ora(d) + (dataIso(d) === dataIso(new Date()) ? "" : " di " + d.toLocaleDateString("it-IT", {weekday: "long"})); };
function commento() {
  $("commNota").hidden = !D.fresche; if (D.fresche) $("commNota").textContent = `Il commento è stato scritto con le previsioni delle ${oraCloud()}. Le ore e i giorni ora per ora sono più recenti: se non combaciano, fanno fede quelli.`;
  const oggi = new Date(), mostrati = new Set(D.giorni.filter((g) => g.id === "pdl" && g.data >= dataIso(oggi)).map((g) => commentoDel(new Date(g.data + "T12:00"))));
  const via = (c) => ["sintesi", "nowcast_pdl", "nowcast_tonale"].includes(c.sezione) || mostrati.has(c);
  $("comm").innerHTML = D.commento.filter((c) => !via(c)).sort((a, b) => a.ordine - b.ordine).map((c) => `<article><h3>${esc(c.titolo)}</h3><p>${esc(c.testo)}</p></article>`).join("");
}

// ---------- per esperti (si disegna all'apertura)
const ESPERTI = {
  modelli() {
    const R = D.alta_risoluzione.filter((r) => r.id === luogo), G = [...new Set(R.map((r) => r.data))].sort(), M = [...new Set(R.map((r) => r.modello))], fini = ["ICON-CH1", "ICON-CH2", "ICON-2I", "ICON-D2", "AROME"];
    const riga = (mo) => `<tr><td class="m">${esc(mo)} <span class="muted small">${esc((R.find((r) => r.modello === mo) || {}).risoluzione || "")}</span></td>` + G.map((k) => { const r = R.find((x) => x.modello === mo && x.data === k); return r ? `<td class="c" style="--a:${Math.min(1, (r.neve_cm || 0) / 20) * .3}"><b>${n(r.neve_cm)}</b> cm <span class="small">${n(r.prec_mm)} mm${r.zero_termico_m ? ", zero " + n(r.zero_termico_m) + " m" : ""}</span></td>` : '<td class="muted">—</td>'; }).join("") + "</tr>";
    const gr = (t) => `<tr class="grp"><td colspan="${G.length + 1}">${t}</td></tr>`;
    $("tab-modelli").innerHTML = `<thead><tr><th>Modello</th>${G.map((k) => `<th>${esc(R.find((r) => r.data === k).giorno)}</th>`).join("")}</tr></thead><tbody>${gr("Alta risoluzione (1–2 km)")}${M.filter((x) => fini.includes(x)).map(riga).join("")}${gr("Globali")}${M.filter((x) => !fini.includes(x)).map(riga).join("")}</tbody>`;
  },
  stazioni() {
    const svg = $("prof"), W = svg.clientWidth || 700, H = 360, m = {l: 60, t: 14, b: 30}, st = D.osservazioni.filter((s) => s.T != null).sort((a, b) => a.quota_m - b.quota_m); if (!st.length) return;
    const a = Math.min(-8, ...st.map((s) => s.T)) - 1, b = Math.max(4, ...st.map((s) => s.T)) + 1, xe = W * (W < 600 ? .5 : .58), X = (t) => m.l + (t - a) / (b - a) * (xe - m.l), Y = (z) => H - m.b - (z - 800) / 2300 * (H - m.t - m.b); let g = "";
    [1000, 1500, 2000, 2500, 3000].forEach((z) => { g += `<line x1="${m.l}" x2="${xe}" y1="${Y(z)}" y2="${Y(z)}" stroke="var(--line)"/><text x="${m.l - 6}" y="${Y(z) + 4}" text-anchor="end" font-size="13" fill="var(--muted)">${n(z)} m</text>`; });
    const pg = W < 600 ? 4 : 2; for (let t = Math.ceil(a / pg) * pg; t <= b; t += pg) g += `<text x="${X(t)}" y="${H - 8}" text-anchor="middle" font-size="13" fill="var(--muted)">${n(t)}°</text>`;
    g += `<line x1="${X(0)}" x2="${X(0)}" y1="${m.t}" y2="${H - m.b}" stroke="var(--accent)" stroke-dasharray="4 4" stroke-width="1.6"/>`;
    let prec = Infinity; const tx = xe + 22, p = W < 600;
    st.forEach((s) => { const x = X(s.T), y = Y(s.quota_m), ly = Math.min(y, prec - 19); prec = ly;
      g += `<path d="M${x + 8},${y} L${tx - 6},${ly}" stroke="var(--muted)" stroke-width=".8" opacity=".6"/><circle cx="${x}" cy="${y}" r="6" fill="${s.T <= 0 ? "var(--neve)" : "var(--pioggia)"}"/><text x="${tx}" y="${ly + 4}" font-size="13" fill="var(--ink)">${esc(p ? s.stazione.replace(/ \(CML\)|Capanna /g, "") : s.stazione + ", " + n(s.quota_m) + " m")} <tspan font-weight="600">${n(s.T, 1)}°</tspan></text>`; });
    svg.innerHTML = g;
  },
  intensita() {
    const svg = $("spark"), W = svg.clientWidth || 500, H = 220, m = {l: 32, r: 22, t: 10, b: 24}, T = [...new Set(D.radar.map((r) => r.ora))], ym = Math.max(1, ...D.radar.map((r) => Math.max(r.sopravvento_mm_h, r.sul_posto_mm_h))) * 1.15;
    const X = (i) => m.l + i / Math.max(1, T.length - 1) * (W - m.l - m.r), Y = (v) => H - m.b - v / ym * (H - m.t - m.b); let g = "";
    [0, ym / 2, ym].forEach((v) => { g += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${m.l - 5}" y="${Y(v) + 4}" text-anchor="end" font-size="13" fill="var(--muted)">${n(v, 1)}</text>`; });
    const ev = Math.ceil(T.length * 50 / W); T.forEach((t, i) => { if (i % ev === 0) g += `<text x="${X(i)}" y="${H - 6}" text-anchor="middle" font-size="13" fill="var(--muted)">${esc(t)}</text>`; });
    [["tonale", "sopravvento_mm_h", "var(--mista)"], ["tonale", "sul_posto_mm_h", "var(--neve)"], ["pdl", "sul_posto_mm_h", "var(--accent)"]].forEach(([id, c, col]) => { g += `<path d="M${D.radar.filter((x) => x.id === id).map((x) => X(T.indexOf(x.ora)) + "," + Y(x[c])).join(" L")}" fill="none" stroke="${col}" stroke-width="2.4"/>`; });
    svg.innerHTML = g;
  }};
const esperti = () => document.querySelectorAll("details[data-disegna][open]").forEach((d) => D && ESPERTI[d.dataset.disegna]());
document.querySelectorAll("details[data-disegna]").forEach((d) => d.addEventListener("toggle", esperti));

// ---------- scelta del posto, una sola per tutta la pagina
document.querySelectorAll("[data-luogo]").forEach((s) => { s.innerHTML = Object.entries(POSTI).map(([id, p]) => `<button data-s="${id}" aria-pressed="${id === luogo}">${p.corto}</button>`).join(""); s.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) scegli(b.dataset.s); }); });
function scegli(id) { luogo = id; ricorda("luogo", id); document.querySelectorAll("[data-luogo] button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.s === id)); if (D) { previsioni(); esperti(); } if (window.Verifica) window.Verifica.disegna(); }

function tutto() { if (!D) return; testata(); luoghi(); previsioni(); commento(); esperti(); pinLocalita(); }

// ---------- dati orari dell'analisi
async function caricaBundle() {
  try {
    const giu = async (u) => { try { const r = await fetch(u + "?t=" + Math.floor(Date.now() / 6e4), {cache: "no-store"}); return r.ok ? await r.json() : null; } catch (e) { return null; } };
    const trovati = (await Promise.all(DATI_URL.map(giu))).filter((x) => x?.stato?.[0]); if (!trovati.length) throw new Error("nessun dato");
    const d = trovati.sort((a, b) => Date.parse(b.stato[0].aggiornato) - Date.parse(a.stato[0].aggiornato))[0], nuovo = !D || d.stato[0].aggiornato !== D.stato[0].aggiornato; if (nuovo) { D = d; tutto(); } if (window.Fresche) await Fresche.controlla(); return nuovo;
  } catch (e) { if (!D) { $("agg").innerHTML = '<span class="dot old"></span><span>Analisi non raggiungibile</span>'; $("verdetto").textContent = "Dati non raggiungibili"; $("poi").textContent = "Controlla la connessione: riprovo da solo tra poco."; } return null; }
}

// ---------- mappa e radar
let mappa = null, livRadar = [], frames = [], fi = 0, gioca = true, timer = null, pinLoc = null, pinStaz = null;
const VISTE = {zona: [[46.28, innerWidth < 600 ? 10.56 : 10.65], 10], alpi: [[46.35, 10.3], 7], nord: [[45.6, 10.2], 6]};
const dito = matchMedia("(pointer: coarse)").matches;
function avviaMappa() {
  if (!window.L || mappa) return; const fermo = calmo();
  mappa = L.map("mappa", {scrollWheelZoom: false, dragging: !dito, zoomAnimation: !fermo, fadeAnimation: !fermo, markerZoomAnimation: !fermo}).setView(...VISTE.zona);
  L.tileLayer("https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", {maxZoom: 13, className: "base", attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA), radar <a href="https://www.rainviewer.com/">RainViewer</a>'}).addTo(mappa);
  mappa.createPane("radar").style.zIndex = 350; pinStaz = L.layerGroup().addTo(mappa); pinLoc = L.layerGroup().addTo(mappa);
  const lontano = () => mappa.getContainer().classList.toggle("lontano", mappa.getZoom() < 9); mappa.on("zoomend", lontano); lontano();
  mappa.on("focus", () => mappa.scrollWheelZoom.enable()); mappa.on("blur", () => mappa.scrollWheelZoom.disable());
  if (dito) { const b = $("sblocca"); b.hidden = false; b.addEventListener("click", () => { mappa.dragging.enable(); b.hidden = true; }); new IntersectionObserver((e) => { if (!e[0].isIntersecting && b.hidden) { mappa.dragging.disable(); b.hidden = false; } }).observe($("mappa")); }
  caricaRadar(); pinStazioni(); pinLocalita();
}
async function caricaRadar() {
  if (!mappa) return;
  try {
    const m = await (await fetch("https://api.rainviewer.com/public/weather-maps.json", {cache: "no-store"})).json(), N = (m.radar && m.radar.past) || [];
    esito("radar", N.length > 0);
    if (!N.length || (frames.length && N[N.length - 1].time === frames[frames.length - 1].time)) return;
    livRadar.forEach((l) => mappa.removeLayer(l)); frames = N;
    livRadar = N.map((f) => L.tileLayer(m.host + f.path + "/256/{z}/{x}/{y}/2/1_0.png", {pane: "radar", opacity: 0, maxNativeZoom: 7, maxZoom: 13}).addTo(mappa));
    $("slider").max = N.length - 1; mostra(N.length - 1); avvia();
  } catch (e) { esito("radar", false);  if (!frames.length) $("targa").innerHTML = "—<small>radar non raggiungibile</small>"; }
}
function mostra(i) {
  if (!frames.length) return; fi = i; livRadar.forEach((l, k) => l.setOpacity(k === i ? .85 : 0));
  const t = new Date(frames[i].time * 1000), fa = Math.round((Date.now() - t) / 6e4), testo = i === frames.length - 1 ? "il più recente" : fa < 60 ? fa + " min fa" : Math.floor(fa / 60) + " h " + (fa % 60 ? fa % 60 + " min " : "") + "fa";
  $("targa").innerHTML = ora(t) + `<small>${testo}</small>`; $("slider").value = i; $("slider").setAttribute("aria-valuetext", ora(t) + ", " + testo);
}
function avvia() { clearTimeout(timer); if (!gioca || !frames.length) return; timer = setTimeout(() => { mostra((fi + 1) % frames.length); avvia(); }, fi === frames.length - 1 ? 2500 : 480); }
function setPlay(v) { gioca = v; $("play").innerHTML = v ? PAUSA : PLAY; $("play").setAttribute("aria-label", v ? "Metti in pausa" : "Fai partire l'animazione"); if (v) avvia(); else clearTimeout(timer); }
setPlay(!calmo()); $("play").addEventListener("click", () => setPlay(!gioca));
$("slider").addEventListener("input", (e) => { setPlay(false); mostra(+e.target.value); });
$("zoomseg").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b || !mappa) return; $("zoomseg").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); calmo() ? mappa.setView(...VISTE[b.dataset.z]) : mappa.flyTo(...VISTE[b.dataset.z], {duration: .8}); });
const pin = (la, lo, testo, cls, nome, popup) => { const m = L.marker([la, lo], {icon: L.divIcon({className: "pin " + cls, html: testo, iconSize: null}), title: nome, alt: nome}).bindPopup(popup); m.on("add", () => m.getElement().setAttribute("aria-label", nome + ", " + testo.replace(/<[^>]+>/g, ""))); m.on("popupopen popupclose", (e) => m.getElement()?.classList.toggle("aperto", e.type === "popupopen")); return m; };
function pinLocalita() {
  if (!mappa || !D) return; pinLoc.clearLayers();
  Object.entries(POSTI).forEach(([id, p]) => { const s = adessoDi(id); if (!s) return; pinLoc.addLayer(pin(p.la, p.lo, `<i></i><span>${esc(p.corto)} ${n(s.T, 0)}°</span>`, "loc " + id, p.nome, `<b>${esc(p.nome)}</b><br>${n(p.quota)} m, ${esc(s.testo.toLowerCase())}<br>${n(s.T, 1)} °C${s.stimata ? " (stimata)" : ", ore " + esc(s.quando)}`)); });
}
function pinStazioni() {
  if (!mappa) return; pinStaz.clearLayers();
  Object.entries(LIVE).forEach(([cod, s]) => { if (cod === "T0360" || !isFinite(s.T)) return;
    pinStaz.addLayer(pin(s.la, s.lo, n(s.T, 1) + "°", s.T <= 0 ? "freddo" : "", s.nome, `<b>${esc(s.nome)}</b><br>${n(s.quota)} m, ${n(s.T, 1)} °C, umidità ${n(s.UR)}%<br>${n(s.p1h, 1)} mm nell'ultima ora, ${n(s.oggi, 1)} mm oggi${s.vento != null ? "<br>vento " + n(s.vento) + " km/h" : ""}<br>Meteotrentino, ore ${ora(s.t)}`)); });
}

// ---------- stazioni Meteotrentino in diretta
const testoDi = (g, c) => { const v = g.getElementsByTagName(c)[0]; return v ? v.textContent.trim() : ""; };
const ultimo = (doc, gruppo, campo) => { const g = doc.getElementsByTagName(gruppo); for (let i = g.length - 1; i >= 0; i--) { const v = testoDi(g[i], campo); if (v !== "") return {v: parseFloat(v), t: new Date(testoDi(g[i], "data"))}; } return null; };
const sommaOre = (doc, h) => { const g = doc.getElementsByTagName("precipitazione"); let s = 0, fine = null; for (let i = g.length - 1; i >= 0; i--) { const t = new Date(testoDi(g[i], "data")); fine = fine || t; if (fine - t >= h * 36e5) break; s += parseFloat(testoDi(g[i], "pioggia")) || 0; } return s; };
async function caricaStazioni() {
  let buone = 0;
  await Promise.all(STAZ.map(async ([cod, nome, quota, la, lo]) => { try {
    const doc = new DOMParser().parseFromString(await (await fetch(MT + "ultimiDatiStazione?codice=" + cod)).text(), "text/xml");
    const T = ultimo(doc, "temperatura_aria", "temperatura"), U = ultimo(doc, "umidita_relativa", "rh"), V = ultimo(doc, "vento_al_suolo", "v"), o = doc.getElementsByTagName("rain")[0]; if (!T) return;
    LIVE[cod] = {nome, quota, la, lo, T: T.v, t: T.t, UR: U && U.v, vento: V && V.v * 3.6, p1h: sommaOre(doc, 1), oggi: o ? parseFloat(o.textContent) : null}; buone++;
  } catch (e) {} }));
  esito("stazioni", buone > 0); esito("alcune stazioni", !buone || buone === STAZ.length);
  try { // spessore della neve al passo, ogni 15 minuti
    const doc = new DOMParser().parseFromString(await (await fetch(MT + "getLastDataOfMeteoStation?codice=T0360")).text(), "text/xml"), S = [...doc.getElementsByTagName("snow_depth")].map((g) => [new Date(testoDi(g, "date") + ":00"), parseFloat(testoDi(g, "value"))]).filter((x) => isFinite(x[1]) && isFinite(x[0]));
    if (LIVE.T0360) LIVE.T0360.manto = S; const u = S[S.length - 1], p = u && S.find((x) => Math.abs(u[0] - x[0] - 36e5) < 6e5); if (p && LIVE.T0360 && Date.now() - u[0] < 2 * 36e5) LIVE.T0360.neve1h = u[1] - p[1];
  } catch (e) {}
  pinStazioni(); if (window.Notte) Notte.disegna(); if (D) { testata(); luoghi(); pinLocalita(); }
}

// ---------- neve a terra
async function caricaNeve() {
  const S = []; let fonti = 0;
  await Promise.all([(async () => { try {
    const doc = new DOMParser().parseFromString(await (await fetch(MT + "tuttiUltimiRilieviNeve")).text(), "text/xml"), V = {};
    [...doc.getElementsByTagName("rilievo_neve")].forEach((b) => { const cod = testoDi(b, "codStaz"); if (!CAMPI[cod]) return;
      const [g, m, a] = testoDi(b, "dataMis").slice(0, 10).split("/"), o = testoDi(b, "oraDB").padStart(4, "0"), t = new Date(`${a}-${m}-${g}T${o.slice(0, 2)}:${o.slice(2)}:00`), hs = parseInt(testoDi(b, "hs"), 10), hn = parseInt(testoDi(b, "hn"), 10);
      if (isNaN(hs) || (V[cod] && V[cod].t >= t)) return; V[cod] = {nome: CAMPI[cod][0], quota: CAMPI[cod][1], hs, piu: isNaN(hn) ? null : hn, t, fonte: "rilievo a mano"}; });
    S.push(...Object.values(V)); if (Object.keys(V).length) fonti++;
  } catch (e) {} })(), (async () => { try {
    const da = new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 19), q = "$where=" + encodeURIComponent(`idsensore in('9042','8020') AND data > '${da}'`) + "&$order=" + encodeURIComponent("data DESC") + "&$limit=900";
    const R = (await (await fetch("https://www.dati.lombardia.it/resource/647i-nhxk.json?" + q)).json()).filter((x) => x.stato !== "NA" && x.valore !== "-9999");
    Object.keys(ARPA_NEVE).forEach((id) => { const s = R.filter((x) => x.idsensore === id); if (!s.length) return; const t = new Date(s[0].data), p = s.find((x) => t - new Date(x.data) >= 864e5), hs = parseFloat(s[0].valore); S.push({nome: ARPA_NEVE[id][0], quota: ARPA_NEVE[id][1], hs, piu: p ? Math.round(hs - parseFloat(p.valore)) : null, t, fonte: "sensore"}); }); if (R.length) fonti++;
  } catch (e) {} })()]);
  esito("neve a terra", fonti === 2);
  if (!S.length) { if (!$("manto").querySelector(".cm")) $("manto").innerHTML = "<li>Rilievi non raggiungibili adesso, riprovo tra un'ora.</li>"; return; }
  S.sort((a, b) => a.quota - b.quota); const mx = Math.max(60, ...S.map((s) => s.hs)), recente = (s) => Date.now() - s.t < 4 * 864e5;
  $("manto").innerHTML = S.map((s) => `<li><span>${esc(s.nome)}<small>${n(s.quota)} m, ${recente(s) ? s.t.toLocaleDateString("it-IT", {weekday: "short"}) + " " + ora(s.t) : "dato vecchio, " + s.t.toLocaleDateString("it-IT", {day: "numeric", month: "short"})}, ${s.fonte}</small></span><span class="metro"><i style="--w:${s.hs / mx * 100}%"></i></span><span class="cm">${n(s.hs)} cm<small${s.piu > 0 ? ' class="fresca"' : ""}>${s.piu == null ? "" : s.piu > 0 ? "+" + n(s.piu) + " in un giorno" : s.piu < 0 ? n(s.piu) + " in un giorno" : "stabile"}</small></span></li>`).join("");
  const c = S.find((s) => s.hs >= 3 && recente(s)); copertura = c ? c.quota : 2200; if (D) scena();
}

// ---------- aggiorna tutto
const webcam = () => Promise.all([...document.querySelectorAll(".cam img")].map((im) => new Promise((r) => { im.onload = () => r(true); im.onerror = () => r(false); im.src = camUrl(im.closest(".cam").dataset.cam); }))).then((v) => esito("webcam", v.every(Boolean)));
const ATTESA = 60, ATTESA_ERRORE = 15; // secondi prima di poter ripremere: evita richieste inutili ai servizi meteo
// un servizio lento non deve tenere fermo il tasto: dopo 15 secondi si va avanti e lo si segnala
const entro = (nome, p) => Promise.race([p, new Promise((r) => setTimeout(() => { r("tardi"); }, 15e3))]).then((r) => { if (r === "tardi") esito(nome, false); return r; });
$("aggiorna").addEventListener("click", async () => {
  const b = $("aggiorna"), s = b.querySelector("span"); if (b.getAttribute("aria-disabled") === "true") return;
  b.setAttribute("aria-disabled", "true"); b.classList.add("gira"); s.textContent = "Aggiorno…"; $("notaAgg").textContent = "";
  const [nuovo] = await Promise.all([entro("analisi", caricaBundle()), entro("radar", caricaRadar()), entro("stazioni", caricaStazioni()), entro("neve a terra", caricaNeve()), entro("nuvole", caricaCielo()), entro("webcam", webcam()),
    entro("verifica", window.Verifica ? window.Verifica.carica().then((ok) => esito("verifica", ok)) : null), new Promise((r) => setTimeout(r, 1000))]);
  if (nuovo !== "tardi") esito("analisi", nuovo !== null);
  b.classList.remove("gira"); const adesso = new Date(), no = [...FALLITI];
  $("notaAgg").textContent = no.length ? `Non ha risposto: ${no.join(", ")}. Il resto è aggiornato alle ${ora(adesso)}.` : `Tutto aggiornato alle ${ora(adesso)}. ` + (nuovo === true ? "C'è una nuova analisi." : "La prossima analisi esce poco dopo le " + String((adesso.getHours() + (adesso.getMinutes() >= 10 ? 1 : 0)) % 24).padStart(2, "0") + ":05.");
  const fine = Date.now() + (no.length ? ATTESA_ERRORE : ATTESA) * 1000;
  const conta = () => { const m = Math.ceil((fine - Date.now()) / 1000); if (m > 0) { s.textContent = `Tra ${m} s`; setTimeout(conta, 500); return; } b.removeAttribute("aria-disabled"); s.textContent = "Aggiorna"; $("notaAgg").textContent = ""; };
  conta();
});

// ---------- menu, ridimensionamento, installazione
const voci = [...document.querySelectorAll("nav a")];
const io = new IntersectionObserver((E) => E.forEach((e) => { if (!e.isIntersecting) return; voci.forEach((a) => { const si = a.getAttribute("href") === "#" + e.target.id; a.classList.toggle("on", si); if (si) { a.setAttribute("aria-current", "true"); const w = a.parentNode; w.scrollTo({left: a.offsetLeft - w.clientWidth / 2 + a.offsetWidth / 2}); } else a.removeAttribute("aria-current"); }); }), {rootMargin: "-40% 0px -55% 0px"});
document.querySelectorAll("main section").forEach((s) => io.observe(s));
let largo = innerWidth, rid = 0; addEventListener("resize", () => { if (innerWidth === largo) return; largo = innerWidth; cancelAnimationFrame(rid); rid = requestAnimationFrame(() => { if (D) { disegnaQuota(); cumulata(); esperti(); } if (window.Verifica) window.Verifica.disegna(); }); });
let richiesta = null; addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); richiesta = e; $("installa").hidden = false; });
$("installa").addEventListener("click", async () => { if (!richiesta) return; richiesta.prompt(); await richiesta.userChoice; richiesta = null; $("installa").hidden = true; });
if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => {});

caricaBundle(); caricaCielo(); caricaNeve();
const primeStazioni = caricaStazioni();   // fresche.js le aspetta per correggere la temperatura
setInterval(() => { chip(); if (D && (oreValle("pdl")[0] || {}).t !== TACCHE[0]) { testata(); previsioni(); } }, 3e4);
setInterval(() => { caricaBundle(); caricaRadar(); }, 3e5);
setInterval(() => { caricaStazioni(); webcam(); if (D && !giro) previsioni(); }, 6e5);
setInterval(() => { caricaNeve(); caricaCielo(); }, 36e5);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { caricaBundle(); caricaRadar(); chip(); } });
