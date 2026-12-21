// "Neve caduta": quanta neve o pioggia è caduta nel periodo scelto, fino a 24 ore (ultime ore, la notte, o inizio e fine a mano).
// Tonale: centimetri misurati dal sensore (in diretta, ogni 15 minuti). Paese: stima da radar e tipo, dal diario di verifica.py.
window.Notte = (() => {
  const LETTO = [20, 21, 22, 23, 0, 1, 2, 3, 4], SVEGLIA = [5, 6, 7, 8, 9, 10, 11, 12], H = 36e5;
  const due = (h) => String(h).padStart(2, "0"), chiave = (t) => new Date(t).toISOString().slice(0, 13);
  const legge = (k, L, base) => { const v = parseInt(ricorda(k), 10); return L.includes(v) ? v : base; };
  let letto = legge("letto", LETTO, 23), sveglia = legge("sveglia", SVEGLIA, 8);
  $("nLetto").innerHTML = LETTO.map((h) => `<option value="${h}">${h === 0 ? "a mezzanotte" : h === 1 ? "all'1" : "alle " + h}</option>`).join("");
  $("nSveglia").innerHTML = SVEGLIA.map((h) => `<option value="${h}">alle ${h}</option>`).join("");

  // periodo: ultime ore, notte (a letto / sveglia) oppure inizio e fine scelti a mano, al massimo 24 ore
  const PERIODI = ["6", "12", "24", "notte", "scelto"], G24 = 24 * H;
  let periodo = PERIODI.includes(ricorda("periodo")) ? ricorda("periodo") : "24", da0 = null, a0 = null;   // a0 = null: fino ad adesso
  const tonda = (t = Date.now()) => Math.floor(t / H) * H;

  const giorno = (d) => d.toLocaleDateString("it-IT", {weekday: "long"}), dalle = (d) => { const h = d.getHours(); return h === 0 ? "Da mezzanotte" : h === 1 ? "Dall'1" : "Dalle " + h; };
  const alle = (d) => { const h = d.getHours(); return h === 0 ? "a mezzanotte" : h === 1 ? "all'1" : "alle " + h; };
  function finestra(adesso = new Date()) {
    if (periodo === "scelto") {
      const da = Math.max(da0 ?? 0, tonda() - 48 * H), a = a0 == null ? Date.now() : a0;
      return {da: new Date(Math.max(da, tonda(a) - G24)), a: new Date(a), corso: a0 == null};
    }
    if (periodo !== "notte") return {da: new Date(tonda(+adesso) - periodo * H), a: adesso, corso: true};
    // l'ultima notte cominciata da almeno un'ora
    const da = new Date(adesso); da.setHours(letto, 0, 0, 0); while (adesso - da < H) da.setDate(da.getDate() - 1);
    const a = new Date(da); a.setHours(sveglia, 0, 0, 0); if (a <= da) a.setDate(a.getDate() + 1);
    return {da, a: a < adesso ? a : adesso, corso: a > adesso};
  }
  // neve fresca dal sensore: si sommano le salite, perché fra una nevicata e l'altra il manto si assesta. Sotto 2 cm è rumore del sensore
  function salite(S) {
    let tot = 0, lo = S[0], hi = S[0];
    S.forEach((v) => { if (v > hi) hi = v; else if (v <= hi - 2 || (hi - lo < 2 && v < lo)) { if (hi - lo >= 2) tot += hi - lo; lo = hi = v; } });
    return tot + (hi - lo >= 2 || !tot ? hi - lo : 0);
  }
  const ore = (F) => { const L = []; for (let t = +F.da + H; t <= +F.a + 1; t += H) L.push(t); return L; };

  function conto(id, F) {
    const G = (window.Verifica && Verifica.diario() || {})[id] || {}, L = ore(F).map((t) => ({t, ...(G[chiave(t)] || {})}));
    const R = {id, L, buone: L.filter((e) => e.mm != null).length, mm: 0, per: {}, min: 0, max: 0};
    L.forEach((e) => { if (e.mm == null) return; e.tipo = e.mm < .1 ? "-" : tipoDi(e.tipo); R.mm += e.mm; if (e.tipo !== "-") R.per[e.tipo] = (R.per[e.tipo] || 0) + e.mm; if (e.cm) { R.min += e.cm[0]; R.max += e.cm[1]; } });
    if (id === "tonale") { // il sensore in diretta arriva più vicino a "adesso" del diario orario
      const S = (LIVE.T0360 && LIVE.T0360.manto) || [], vicino = (t) => S.reduce((m, x) => Math.abs(x[0] - t) < Math.abs((m ? m[0] : 0) - t) ? x : m, null);
      const a = (t) => { const x = vicino(t); if (x && Math.abs(x[0] - t) <= 45 * 6e4) return x[1]; const d = G[chiave(t)] || G[chiave(t - H)]; return d && d.hs != null ? d.hs : null; };
      R.prima = a(+F.da); R.dopo = a(+F.a);
      if (R.prima != null && R.dopo != null) { R.misurata = true; R.min = R.max = salite([R.prima, ...L.slice(0, -1).map((e) => a(e.t)).filter((v) => v != null), R.dopo]); R.buone = Math.max(R.buone, 1); }
      else L.forEach((e) => { const q = {neve: 1.3, "neve bagnata": .3, mista: .1}[e.tipo]; if (q) { R.min += e.mm * q * .8; R.max += e.mm * q * 1.2; } });
    }
    R.tipo = Object.entries(R.per).sort((x, y) => y[1] - x[1]).map((x) => x[0])[0] || (R.misurata && R.max >= 1 ? "neve" : "-");
    return R;
  }

  const PARAGONE = (c) => c < 1 ? "appena una spolverata" : c < 4 ? "copre appena la suola" : c < 10 ? "copre la punta dello scarpone" : c < 18 ? "arriva ai lacci" : c < 28 ? "copre quasi tutto lo scarpone" : c < 45 ? "sale sopra lo scarpone" : "arriva al ginocchio e oltre";
  const PIOGGIA = (m) => m < 1 ? ": due gocce, strade appena umide" : m < 5 ? ", poca" : m < 15 ? ": strade ben bagnate" : m < 35 ? ", abbondante" : ": tantissima acqua";

  // scarpone e righello, tutto in centimetri veri: 1 cm = k punti
  function disegno(R) {
    const c = R.max, nevica = c >= .5, k = Math.min(3, 84 / Math.max(c, 28)), y0 = 118, L = 300, vecchia = (R.prima || 0) >= 3, bagna = !nevica && R.mm >= .3;
    const passo = c > 45 ? 20 : 10, tacche = []; for (let v = 0; v <= Math.min(100, 98 / k); v += passo / 2) tacche.push(`<path d="M18 ${y0 - v * k}h${v % passo ? 6 : 11}"/>${v % passo ? "" : `<text x="35" y="${y0 - v * k + 4}">${v}</text>`}`);
    const onda = (h, f) => { const y = y0 - h * k; let d = `M56 ${y0}V${y + 1}`; for (let x = 56; x < L; x += 61) d += `q15 ${-2 - f} 30.5 0t30.5 0`; return d + `V${y0}z`; };
    const cade = R.tipo === "-" ? "" : Array.from({length: 15}, (_, i) => { const x = 66 + (i * 67) % 226, y = 8 + (i * 37) % 74; return R.tipo === "pioggia" || bagna ? `<path class="g" d="M${x} ${y}l-2 9"/>` : `<circle class="f" cx="${x}" cy="${y}" r="${1.4 + i % 3 * .5}"/>`; }).join("");
    const alt = nevica ? `Uno scarpone con accanto ${testoCm(R)} di neve fresca` : "Uno scarpone senza neve fresca";
    return `<svg class="scarpone" viewBox="14 0 ${L - 14} 136" role="img" aria-label="${esc(alt)}"><clipPath id="cn-${R.id}"><rect x="56" y="0" width="${L - 56}" height="136" rx="10"/></clipPath>
      <g class="righello">${tacche.join("")}<path d="M18 ${y0}V${y0 - Math.min(100, 98 / k) * k}"/></g><g clip-path="url(#cn-${R.id})"><rect class="aria" x="56" width="${L - 56}" height="136"/>${cade}
      <rect class="${vecchia ? "vecchia" : "prato"}" x="56" y="${y0}" width="${L - 56}" height="20"/>
      <g transform="translate(150 ${y0}) scale(${k})"><path class="gamba" d="M-6-26h15l1-24h-17z"/><path class="pelle" d="M-7-2V-28h16l1 10q1 4 9 6 9 2 9 10z"/><path class="suola" d="M-8-3h37v2q0 1-1 1H-7q-1 0-1-1z"/><path class="lacci" d="M4-23l6 1M4-19l7 1M6-15l8 1M10-12l8 2"/></g>
      ${nevica ? (R.max - R.min >= .5 ? `<path class="forse" d="${onda(R.max, 1)}"/>` : "") + `<path class="fresca" d="${onda(Math.max(R.min, .4), 1)}"/>` : bagna ? `<path class="pozza" d="M96 ${y0 + 6}q50-7 120 0 30 5-40 7-90 2-80-7z"/>` : ""}</g></svg>`;
  }
  const testoCm = (R) => { const a = Math.round(R.min), b = Math.round(R.max); return a === b || R.misurata ? `${n(b)} cm` : `${n(a)}–${n(b)} cm`; };

  function scheda(R, mx) {
    const nome = R.id === "pdl" ? "Ponte di Legno paese" : "Passo del Tonale";
    if (!R.buone) return `<article class="card nott"><h3>${nome}</h3><p class="vuoto">Per queste ore non ho ancora dati.</p></article>`;
    const mezzo = (R.min + R.max) / 2, neve = R.max >= .5, piove = (R.per.pioggia || 0) + (R.per.mista || 0);
    const grande = neve ? (R.misurata ? "+" : "") + testoCm(R) : R.mm >= .3 ? `${n(R.mm, R.mm < 10 ? 1 : 0)} mm` : "Niente";
    const frase = neve ? `di neve${R.misurata ? " fresca" : ", stimati"}: ${PARAGONE(mezzo)}` : R.mm >= .3 ? (R.tipo === "pioggia" || R.tipo === "mista" ? `di ${LAB[R.tipo]}${PIOGGIA(R.mm)}` : `d'acqua caduta come ${LAB[R.tipo]}: troppo poca per fare spessore`) : "di nuovo: è rimasto asciutto";
    const note = [];
    if (R.misurata) note.push(R.dopo >= R.prima ? `Misurata dal sensore: al suolo da ${n(R.prima)} a ${n(R.dopo)} cm.` : R.max >= 1 ? `Misurata dal sensore. Al suolo si è passati da ${n(R.prima)} a ${n(R.dopo)} cm, perché intanto il manto si è assestato.` : `Al suolo da ${n(R.prima)} a ${n(R.dopo)} cm: il manto si è assestato.`);
    const ieri = new Date(); ieri.setDate(ieri.getDate() - 1); const mano = R.id === "tonale" && window.Verifica && (Verifica.neve() || {})[dataIso(ieri)];
    if (mano && mano.vero > 0) note.push(`Il rilievo a mano di stamattina alle 8 dà ${n(mano.vero)} cm di neve fresca in 24 ore: è misurata prima che si schiacci, quindi è più alta.`);
    else if (R.id === "pdl") note.push(neve ? "Vale per prati e tetti, sulle strade meno. In paese non c'è un sensore della neve: è una stima da radar e temperatura." : "Stima dal radar.");
    else note.push("Stima dal radar: il sensore della neve adesso non risponde.");
    if (neve && piove >= .5) note.push(`Caduti anche ${n(piove, 1)} mm di pioggia o acqua-neve.`);
    const manca = R.L.length - R.L.filter((e) => e.mm != null).length; if (manca > 1 && !R.misurata) note.push(`Mancano i dati di ${manca} ore su ${R.L.length}.`);
    const barre = R.L.map((e) => `<li style="--h:${e.mm ? Math.max(6, e.mm / mx * 100) : 0}%;--c:${COL[e.tipo || "-"]}" title="${due(new Date(e.t - H).getHours())}–${due(new Date(e.t).getHours())}: ${e.mm == null ? "nessun dato" : e.tipo === "-" ? "asciutto" : LAB[e.tipo] + ", " + n(e.mm, 1) + " mm"}"><i></i><span>${due(new Date(e.t - H).getHours())}</span></li>`).join("");
    const usati = Object.keys(R.per), leg = usati.map((t) => `<span><i class="sw" style="background:${COL[t]}"></i>${maiusc(LAB[t])}</span>`).join("");
    return `<article class="card nott"><h3>${nome}</h3><div class="corpo">${disegno(R)}<p class="esito"><b>${grande}</b><span>${frase}</span></p></div>
      ${usati.length ? `<ol class="orette${R.L.length > 13 ? " fitte" : ""}" aria-label="Quanto è caduto ora per ora">${barre}</ol><div class="legend">${leg}</div>` : ""}<p class="small muted">${note.join(" ")}</p></article>`;
  }

  // le ore fra cui scegliere, divise per giorno
  const scelte = (L, v, adesso) => { let html = adesso ? `<option value=""${v == null ? " selected" : ""}>adesso</option>` : "", g = ""; L.forEach((t) => { const d = new Date(t), k = giorno(d); if (k !== g) { html += (g ? "</optgroup>" : "") + `<optgroup label="${k}">`; g = k; } html += `<option value="${t}"${t === v ? " selected" : ""}>${k.slice(0, 3)} ${due(d.getHours())}:00</option>`; }); return html + (g ? "</optgroup>" : ""); };
  function menu() {
    const ora0 = tonda(), giu = (a, b) => { const L = []; for (let t = a; t >= b; t -= H) L.push(t); return L; };
    if (da0 == null || da0 < ora0 - 48 * H) da0 = ora0 - 24 * H;
    if (a0 != null && (a0 <= da0 || a0 > da0 + G24 || a0 > ora0)) a0 = Math.min(da0 + G24, ora0);
    if (a0 == null && ora0 - da0 > G24) a0 = da0 + G24;
    $("nDa").innerHTML = scelte(giu(ora0 - H, ora0 - 48 * H), da0);
    $("nA").innerHTML = scelte(giu(Math.min(da0 + G24, ora0), da0 + H), a0, ora0 - da0 <= G24);
  }
  function disegna() {
    if (periodo === "scelto") menu();
    const F = finestra(); $("nLetto").value = letto; $("nSveglia").value = sveglia;
    $("nNotte").hidden = periodo !== "notte"; $("nScelto").hidden = periodo !== "scelto";
    document.querySelectorAll("#nPeriodo button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.p === periodo));
    const oggi = dataIso(new Date()), quale = (d) => dataIso(d) === oggi ? "di oggi" : "di " + giorno(d);
    $("nLead").textContent = `${dalle(F.da)} ${quale(F.da)} ${F.corso ? "ad adesso" : alle(F.a) + (dataIso(F.da) === dataIso(F.a) ? "" : " " + quale(F.a))}.`;
    const C = ["pdl", "tonale"].map((id) => conto(id, F)), mx = Math.max(1, ...C.flatMap((R) => R.L.map((e) => e.mm || 0)));
    $("nSchede").innerHTML = C.map((R) => scheda(R, mx)).join("");
  }
  $("nPeriodo").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; periodo = b.dataset.p; ricorda("periodo", periodo); disegna(); });
  $("nDa").addEventListener("change", (e) => { da0 = +e.target.value; disegna(); });
  $("nA").addEventListener("change", (e) => { a0 = e.target.value ? +e.target.value : null; disegna(); });
  $("nLetto").addEventListener("change", (e) => { letto = +e.target.value; ricorda("letto", letto); disegna(); });
  $("nSveglia").addEventListener("change", (e) => { sveglia = +e.target.value; ricorda("sveglia", sveglia); disegna(); });
  // quanto è rimasto in paese della neve caduta da poco (cm): serve al disegno della valle
  function rimasta() {
    const G = (window.Verifica && Verifica.diario() || {}).pdl; if (!G) return 0; let r = 0;
    Object.keys(G).sort().forEach((k) => { const e = G[k]; r = Math.max(0, r + (e.cm ? (e.cm[0] + e.cm[1]) / 2 : 0) - Math.max(0, (e.T ?? 0) - .5) * .3 - (tipoDi(e.tipo) === "pioggia" ? e.mm * .3 : 0)); });
    return r;
  }
  return {disegna, rimasta, finestra, conto};
})();
