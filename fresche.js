// Previsioni fresche dal dispositivo di chi guarda. Nel cloud il limite di Open-Meteo è condiviso con altri e a volte finisce:
// quando le previsioni dell'analisi sono vecchie, il sito le scarica da qui e rifà gli stessi calcoli di nowcast.py e report_data.py.
// Se cambi qualcosa in CALCOLO cambialo anche là (e viceversa), poi lancia: python strumenti/prova_fresche.py
const CALCOLO = (() => {
  const S = {bulbo_umido_neve: .7, bulbo_umido_neve_bagnata: .9, bulbo_umido_mista: 1.6, strato_fusione_neve_m: 200, strato_fusione_neve_bagnata_m: 350, strato_fusione_mista_m: 450,
    intensita_forte_mm_h: 2, bonus_intensita_forte_tw: .3, bonus_intensita_forte_m: 100, quota_neve_sotto_zero_termico_m: 250, peso_zero_misurato: .5, ore_annullamento_correzione: 6, cm_per_mm: [[100, 1.3], [200, .6], [350, .3], [450, .1]]};
  const I2 = "italia_meteo_arpae_icon_2i", AR = "meteofrance_arome_france", ARHD = "meteofrance_arome_france_hd", CH2 = "meteoswiss_icon_ch2", EC = "ecmwf_ifs025";
  const ORE = ["meteoswiss_icon_ch1", CH2, "icon_d2", I2, ARHD, EC], T_PRIMA = {pdl: [I2, AR], tonale: [I2, CH2]}, T_DOPO = [I2, CH2, "icon_eu"], ORE_PREVISIONE = 12;
  const GIORNI = ["meteoswiss_icon_ch1", CH2, I2, "icon_d2", ARHD, EC, "ecmwf_aifs025_single", "meteofrance_arpege_europe", "icon_eu", "ukmo_global_deterministic_10km", "gfs_global"];
  const LIVELLI = {[ARHD]: [AR, [950, 925, 900, 850, 800, 750, 700, 650, 600, 550, 500]], [EC]: [EC, [925, 850, 700, 600, 500]]};
  const TIPI = ["neve", "neve bagnata", "mista", "pioggia"], H = 3600;

  const ci = (L) => L.filter((x) => x != null), media = (L) => { L = ci(L); return L.length ? L.reduce((a, b) => a + b, 0) / L.length : null; };
  const perc = (L, p) => { L = ci(L).sort((a, b) => a - b); if (!L.length) return null; const k = (L.length - 1) * p / 100, i = Math.floor(k); const b = L[i + 1] ?? L[i]; return p === 50 ? (k > i ? (L[i] + b) / 2 : L[i]) : L[i] + (k - i) * (b - L[i]); };   // mediana come in Python, esatta anche sulle soglie
  const r = (x, d = 1) => x == null ? null : Math.round(x * 10 ** d) / 10 ** d;
  const pressione = (z) => 1013.25 * (1 - 2.25577e-5 * z) ** 5.25588, rugiada = (t, u) => { const g = Math.log(Math.max(1, Math.min(100, u)) / 100) + 17.67 * t / (t + 243.5); return 243.5 * g / (17.67 - g); };
  function bulbo(t, td, p) {
    const es = (x) => 6.112 * Math.exp(17.67 * x / (x + 243.5)), e = es(td); let lo = -40, hi = t;
    for (let i = 0; i < 50; i++) { const w = (lo + hi) / 2; if (es(w) - .00066 * (1 + .00115 * w) * p * (t - w) < e) lo = w; else hi = w; }
    return (lo + hi) / 2;
  }
  function tipo(tw, mm, strato) {
    if (mm == null || mm < .1) return "-";
    const forte = mm >= S.intensita_forte_mm_h, s = forte ? S.bonus_intensita_forte_tw : 0, d = strato == null ? null : strato - (forte ? S.bonus_intensita_forte_m : 0);
    const a = tw <= S.bulbo_umido_neve + s ? 0 : tw <= S.bulbo_umido_neve_bagnata + s ? 1 : tw <= S.bulbo_umido_mista + s ? 2 : 3;
    const b = d == null || d <= S.strato_fusione_neve_m ? 0 : d <= S.strato_fusione_neve_bagnata_m ? 1 : d <= S.strato_fusione_mista_m ? 2 : 3;
    return TIPI[Math.max(a, b)];
  }
  const cmPerMm = (strato, t) => Math.min({neve: 9, "neve bagnata": .6, mista: .2}[t] || 0, strato == null ? S.cm_per_mm[0][1] : (S.cm_per_mm.find(([m]) => strato <= m) || [0, 0])[1]);
  const quotaNeve = (zero, mm) => zero == null ? null : zero - S.quota_neve_sotto_zero_termico_m - (mm >= S.intensita_forte_mm_h ? S.bonus_intensita_forte_m : 0);
  const riga = (luogo, t, P, a, b, T, Td, zero) => { const mm = perc(P, 50), tw = bulbo(T, Math.min(T, Td), pressione(luogo.quota)), d = zero == null ? null : zero - luogo.quota, k = tipo(tw, mm, d);
    return {id: luogo.id, ts: new Date(t * 1000).toISOString(), prec_mm: r(mm), prec_min: r(a), prec_max: r(b), T: r(T), Tw: r(tw), zero_termico_m: r(zero, 0), quota_neve_m: r(quotaNeve(zero, mm), 0), tipo: k, neve_cm: r(mm * cmPerMm(d, k))}; };
  const lettore = (h) => (v, m, i) => h[v + "_" + m] ? h[v + "_" + m][i] : null;

  // zero termico dalle temperature in quota, per i modelli che non lo danno: il passaggio sotto zero più alto
  function zeroDaLivelli(h, livelli, m) {
    const out = {}, valore = (v) => h[v] || h[v + "_" + m] || [];
    h.time.forEach((t, i) => {
      const L = livelli.map((p) => [valore(`geopotential_height_${p}hPa`)[i], valore(`temperature_${p}hPa`)[i]]).filter((c) => c[0] != null && c[1] != null).sort((a, b) => a[0] - b[0]); let z = null;
      for (let k = 1; k < L.length; k++) { const [z1, t1] = L[k - 1], [z2, t2] = L[k]; if (t1 > 0 && t2 <= 0) z = z1 + (z2 - z1) * t1 / (t1 - t2); }
      out[t] = z;
    });
    return out;
  }
  // prossime 12 ore; oss = {T, Td} misurate adesso, o null: la correzione si annulla in 6 ore
  function prossimeOre(luogo, h, livelli, oss, adesso) {
    const v = lettore(h), n = h.time.length, zeri = {};
    ORE.forEach((m) => { const suoi = h["freezing_level_height_" + m] || []; zeri[m] = suoi.some((x) => x != null) || !livelli[m] ? suoi : h.time.map((t) => livelli[m][t] ?? null); });
    const mod = (x, i) => media(T_PRIMA[luogo.id].map((m) => v(x, m, i))) ?? perc(ORE.map((m) => v(x, m, i)), 50);
    let i0 = 0; h.time.forEach((t, i) => { if (Math.abs(t - adesso) < Math.abs(h.time[i0] - adesso)) i0 = i; });
    const T0 = mod("temperature_2m", i0), Td0 = mod("dew_point_2m", i0), bT = oss && T0 != null ? oss.T - T0 : 0, bTd = oss && oss.Td != null && Td0 != null ? oss.Td - Td0 : 0, out = [];
    for (let i = i0; i < Math.min(n, i0 + ORE_PREVISIONE + 1); i++) {
      const w = Math.max(0, 1 - (h.time[i] - h.time[i0]) / H / S.ore_annullamento_correzione), P = ci(ORE.map((m) => v("precipitation", m, i))), T = mod("temperature_2m", i), Td = mod("dew_point_2m", i);
      if (T == null || Td == null || !P.length) continue;
      out.push(riga(luogo, h.time[i], P, Math.min(...P), Math.max(...P), T + w * bT, Td + w * bTd, perc(ORE.map((m) => zeri[m][i]), 50)));
    }
    return out;
  }
  // oggi e i 3 giorni dopo, soli modelli; fine = mezzanotte dopo il terzo giorno
  function oreGiorni(luogo, h, adesso, fine) {
    const v = lettore(h), out = []; let ultima = -1; h.time.forEach((t, i) => { if (T_PRIMA[luogo.id].every((m) => v("temperature_2m", m, i) != null)) ultima = i; });
    h.time.forEach((t, i) => {
      if (t <= adesso || t > fine) return;
      const w = Math.max(0, Math.min(1, (ultima - i + 1) / 6)), val = (x) => { const a = w ? media(T_PRIMA[luogo.id].map((m) => v(x, m, i))) : null, b = media(T_DOPO.map((m) => v(x, m, i))); return a == null ? b : b == null ? a : w * a + (1 - w) * b; };
      const P = ci(GIORNI.map((m) => v("precipitation", m, i))), T = val("temperature_2m"), Td = val("dew_point_2m"); if (T == null || Td == null || !P.length) return;
      out.push(riga(luogo, t, P, perc(P, 10), perc(P, 90), T, Td, perc(GIORNI.map((m) => v("freezing_level_height", m, i)), 50)));
    });
    return out;
  }
  return {S, ORE, GIORNI, T_PRIMA, T_DOPO, LIVELLI, ORE_PREVISIONE, bulbo, pressione, rugiada, tipo, quotaNeve, zeroDaLivelli, prossimeOre, oreGiorni};
})();
if (typeof module !== "undefined") module.exports = CALCOLO;

if (typeof window !== "undefined") window.Fresche = (() => {
  const H = 36e5, VECCHIE = 3 * H, VALGONO = H, RIPROVA = H / 2, CHIAVE = "fresche-1"; // riprova: dopo un no non si insiste
  const LUOGHI = [{id: "pdl", quota: 1260, la: 46.259, lo: 10.51}, {id: "tonale", quota: 1880, la: 46.258, lo: 10.585}];   // gli stessi punti di config.json
  let R = null, corso = null, fermo = +ricorda("fresche-fermo") || 0, originale = null;
  try { R = JSON.parse(ricorda(CHIAVE) || "null"); } catch (e) { R = null; }

  // quando sono state scaricate le previsioni dell'analisi: di solito con lei, ma se Open-Meteo era fermo lo dice l'avviso
  function eta() {
    const a = analisi(), m = /modelli delle (\d\d):(\d\d) del (\d+)\/(\d+)/.exec(D.stato[0].avvisi || ""); if (!m) return +a;
    const d = new Date(a); d.setMonth(m[4] - 1, +m[3]); d.setHours(+m[1], +m[2], 0, 0); if (d - a > 24 * H) d.setFullYear(d.getFullYear() - 1); return +d;
  }
  async function chiedi(modelli, variabili, resto) {
    const p = (k) => LUOGHI.map((l) => l[k]).join(","), c = new AbortController(), t = setTimeout(() => c.abort(), 12e3);
    try {
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p("la")}&longitude=${p("lo")}&elevation=${p("quota")}&hourly=${variabili}&models=${modelli}&timezone=Europe%2FRome&timeformat=unixtime&${resto}`, {signal: c.signal});
      if (!r.ok) throw new Error("Open-Meteo " + r.status); return (await r.json()).map((x) => x.hourly);
    } finally { clearTimeout(t); }
  }
  function misura(id) {   // come nel cloud: la misura corregge solo se è vera e recente
    const s = adessoDi(id); if (!s || s.T == null || s.stimata || Date.now() - s.istante > 1.5 * H) return null;
    return {T: s.T, Td: s.UR != null ? CALCOLO.rugiada(s.T, s.UR) : null};
  }
  async function scarica() {
    const C = CALCOLO, breve = "past_hours=2&forecast_hours=" + (C.ORE_PREVISIONE + 2), base = "temperature_2m,dew_point_2m,precipitation,freezing_level_height";
    const liv = Object.entries(C.LIVELLI).map(async ([m, [nome, L]]) => { try { return [m, await chiedi(nome, L.map((p) => `temperature_${p}hPa,geopotential_height_${p}hPa`).join(), breve), L, nome]; } catch (e) { return null; } });   // senza, restano gli zero termici degli altri
    const unisci = (A, B) => [...new Set([...A, ...Object.values(B).flat()])].join(), [ore, giorni, ...Z] = await Promise.all([chiedi(unisci(C.ORE, C.T_PRIMA), base, breve), chiedi(unisci(C.GIORNI, C.T_PRIMA), base, "forecast_days=5"), ...liv]);
    await Promise.race([primeStazioni, new Promise((f) => setTimeout(f, 2e3))]);   // la temperatura si corregge con la misura più recente
    const adesso = Date.now() / 1000, fine = new Date(); fine.setHours(0, 0, 0, 0); fine.setDate(fine.getDate() + 4); const out = {preso: Date.now(), ore: [], giorni: []};
    LUOGHI.forEach((l, i) => { const zeri = {}; Z.forEach((z) => { if (z) zeri[z[0]] = C.zeroDaLivelli(z[1][i], z[2], z[3]); });
      out.ore.push(...C.prossimeOre(l, ore[i], zeri, misura(l.id), adesso)); out.giorni.push(...C.oreGiorni(l, giorni[i], adesso, fine / 1000)); });
    if (LUOGHI.some((l) => !out.ore.some((x) => x.id === l.id) || !out.giorni.some((x) => x.id === l.id))) throw new Error("risposta incompleta");
    return out;
  }
  function applica() {
    if (D.fresche && D.fresche.preso === R.preso) return;
    if (!originale || originale.D !== D) originale = {D, adesso: D.adesso};
    D.prossime_ore = R.ore; D.ore_giorni = R.giorni; D.fresche = {preso: R.preso, cloud: eta()};
    // anche "adesso" usa lo zero termico dei modelli: si rifà come nel cloud
    D.adesso = originale.adesso.map((a) => { const l = LUOGHI.find((x) => x.id === a.id), f = R.ore.find((x) => x.id === a.id); let z = f && f.zero_termico_m; if (!l || z == null) return a;
      const mm = a.intensita_mm_h || 0; if (a.zero_misurato_m != null && mm >= .1) z += CALCOLO.S.peso_zero_misurato * (a.zero_misurato_m - z);
      return {...a, zero_termico_m: z, quota_neve_m: Math.round(CALCOLO.quotaNeve(z, mm)), tipo: a.tipo === "-" || mm < .1 ? a.tipo : CALCOLO.tipo(a.Tw ?? f.Tw, mm, z - l.quota)}; });
    tutto();
  }
  async function controlla() {
    if (!D || corso) return corso;
    const cloud = eta(); if (Date.now() - cloud < VECCHIE) return;
    if (R && !(R.preso > cloud)) R = null;
    if (R && Date.now() - R.preso < VALGONO) return applica();
    if (R && Date.now() - R.preso < 12 * H) applica();     // intanto meglio queste di quelle del cloud
    if (Date.now() - fermo < RIPROVA) return;
    corso = scarica().then((r) => { R = r; ricorda(CHIAVE, JSON.stringify(r)); if (Date.now() - eta() >= VECCHIE) applica(); }).catch(() => { fermo = Date.now(); ricorda("fresche-fermo", fermo); }).finally(() => { corso = null; });
    return corso;
  }
  if (D) controlla(); setInterval(controlla, 3e5);
  return {controlla};
})();
