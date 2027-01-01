// Sezione Verifica: le previsioni del sito contro le misure e contro altre previsioni (dati preparati da verifica.py)
window.Verifica = (() => {
  const URLS = ["https://raw.githubusercontent.com/Niccocande/neve-ponte-di-legno/refs/heads/claude/dati/verifica.json", "data/verifica.json"];
  const NOMI = {sito: "Questo sito", yr: "Yr (Norvegia)", ecmwf: "ECMWF (europeo)", gfs: "GFS (americano)", fermo: "Se restasse com'è", icon_ch2: "ICON-CH2", icon_2i: "ICON-2I", icon_d2: "ICON-D2", arome: "AROME"};
  const ORE_MINIME = 72, LEGENDA = [["Misurata", "var(--ink)"], ["Questo sito", "var(--accent)"], ["Yr", "var(--neve)"]];
  let V = null, anticipo = "6";
  const perc = (a, b) => b ? Math.round(a / b * 100) : null;
  const quando = (k) => new Date(k + ":00:00Z");

  async function carica() {
    const giu = async (u) => { try { const r = await fetch(u + "?t=" + Math.floor(Date.now() / 6e4), {cache: "no-store"}); return r.ok ? await r.json() : null; } catch (e) { return null; } };
    const T = (await Promise.all(URLS.map(giu))).filter((x) => x && x.aggiornato).sort((a, b) => Date.parse(b.aggiornato) - Date.parse(a.aggiornato));
    if (T.length) V = T[0]; disegna(); if (window.Notte) { Notte.disegna(); if (D) scena(); } if (window.Conferma) Conferma.disegna(); return T.length > 0;
  }
  // somma i voti di tutti i giorni per una località e un anticipo
  function somma(id, h) {
    const S = {};
    Object.values(V.punteggi || {}).forEach((g) => Object.entries(g[id]?.[h] || {}).forEach(([f, v]) => { const s = S[f] = S[f] || {}; Object.entries(v).forEach(([k, x]) => { s[k] = (s[k] || 0) + x; }); }));
    return S;
  }
  const posto = (L, i) => i === 0 ? "è il migliore su " + L.length : `è ${i + 1}° su ${L.length}`;

  // tabella comune: errore di temperatura con barra, ore bagnate previste, falsi allarmi
  function tabella(R, tipo) {
    const mx = Math.max(...R.map((r) => r.T || 0), .1);
    return `<thead><tr><th>Previsione</th><th>Errore medio di temperatura</th><th>${tipo ? "Ore di pioggia o neve previste" : "Ore di pioggia previste"}</th><th>Falsi allarmi</th>${tipo ? "<th>Tipo giusto</th>" : ""}</tr></thead><tbody>` + R.map((r) =>
      `<tr${r.f === "sito" ? ' class="noi"' : ""}><td class="m">${NOMI[r.f]}</td><td><span class="barra"><i style="--w:${r.T == null ? 0 : r.T / mx * 100}%"></i></span><b>${r.T == null ? "—" : n(r.T, 1) + "°"}</b></td><td>${r.presa == null ? "—" : r.presa + "%"}</td><td>${r.falsi == null ? "—" : r.falsi + "%"}</td>${tipo ? `<td>${r.tipo == null ? "—" : r.tipo + "%"}</td>` : ""}</tr>`).join("") + "</tbody>";
  }

  function storia() {
    const p = V.passato; if (!p) { $("verPassato").hidden = true; return; } $("verPassato").hidden = false;
    const R = Object.entries(p.fonti).map(([f, v]) => ({f, T: v.T, presa: perc(v.presa, v.presa + v.persa), falsi: perc(v.falsa, v.presa + v.falsa), ind: v.presa / Math.max(1, v.presa + v.falsa + v.persa)}));
    const T = [...R].sort((a, b) => a.T - b.T), P = [...R].sort((a, b) => b.ind - a.ind), iT = T.findIndex((r) => r.f === "sito"), iP = P.findIndex((r) => r.f === "sito");
    $("verTabPassato").innerHTML = tabella(T);
    const g = (d) => new Date(d + "T12:00").toLocaleDateString("it-IT", {day: "numeric", month: "long"});
    $("verEsito").innerHTML = `<p><b>Temperatura:</b> il metodo del sito ${posto(T, iT)}, con ${n(T[iT].T, 1)}° di errore medio.${iT ? ` Meglio: ${T.slice(0, iT).map((r) => NOMI[r.f]).join(", ")}.` : ""}</p><p><b>Pioggia sì o no:</b> ${posto(P, iP)}.${iP ? ` Meglio: ${P.slice(0, iP).map((r) => NOMI[r.f]).join(", ")}.` : ""}</p>`;
    $("verNotaPassato").textContent = `Dal ${g(p.dal)} al ${g(p.al)}, ${n(p.ore)} ore. Previsioni fatte il giorno prima, confrontate con la stazione ARPA di Case Pirli (1640 m). La pioggia è contata solo sopra 1,5°, perché con la neve i pluviometri misurano troppo poco. Per il sito è il metodo di base, senza le correzioni con le ultime misure: la media di ICON-2I e AROME per la temperatura (quella usata in paese), il valore centrale dei modelli per la pioggia. La media è stata scelta guardando proprio questi 90 giorni: il giudizio imparziale è quello dal vivo, qui sotto. Yr manca: non esiste un archivio delle sue previsioni.`;
  }

  function vivo() {
    const S = somma(luogo, anticipo), s = S.sito || {}, ore = Math.max(s.nT || 0, (s.presa || 0) + (s.persa || 0) + (s.falsa || 0) + (s.secca || 0));
    document.querySelectorAll("#verAnticipo button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.h === anticipo));
    const dove = luogo === "pdl" ? "in paese" : "al Tonale";
    $("verConta").innerHTML = ore >= ORE_MINIME ? `<b>${n(ore)} ore</b> confrontate ${dove}, con previsioni fatte ${anticipo} ore prima.`
      : `<b>${n(ore)} ore su ${ORE_MINIME}</b> confrontate ${dove}. ${ore ? "I numeri sono ancora provvisori." : "Il primo confronto arriva " + anticipo + " ore dopo l'avvio."}`;
    $("verAvanza").style.setProperty("--w", Math.min(100, ore / ORE_MINIME * 100) + "%"); $("verAvanza").parentNode.hidden = ore >= ORE_MINIME;
    const R = Object.entries(S).map(([f, v]) => ({f, T: v.nT ? v.sT / v.nT : null, presa: perc(v.presa || 0, (v.presa || 0) + (v.persa || 0)), falsi: perc(v.falsa || 0, (v.presa || 0) + (v.falsa || 0)), tipo: f === "fermo" ? null : perc(v.okTipo || 0, v.nTipo || 0)})).sort((a, b) => (a.T ?? 99) - (b.T ?? 99));
    $("verTabVivo").hidden = !ore; if (ore) $("verTabVivo").innerHTML = tabella(R, true);
    $("verNotaVivo").textContent = luogo === "pdl" ? "In paese la temperatura si confronta solo quando la stazione trasmette; se piove o nevica lo dicono le conferme date in fondo alla pagina, poi la webcam, guardata da Claude, e il radar." : (V.metodi?.tonale?.dal ? `Il conto del Tonale riparte dal ${new Date(V.metodi.tonale.dal + "T12:00").toLocaleDateString("it-IT", {day: "numeric", month: "long"})}: prima il sito lo dava troppo freddo (2,7° di errore a 6 ore) e il calcolo è stato cambiato. ` : "") + "Temperatura e acqua dalla stazione Meteotrentino del passo; il tipo di precipitazione dalle conferme date in fondo alla pagina e dalla webcam, guardata da Claude.";
  }

  // al Tonale: temperatura misurata e prevista 6 ore prima
  function grafico() {
    const M = V.misure?.tonale || {}, P = V.previsioni?.tonale || {}, K = [...new Set([...Object.keys(M), ...Object.keys(P)])].sort();
    const A = K.filter((k) => M[k]?.T != null).map((k) => [quando(k), M[k].T]), serie = (f) => K.filter((k) => P[k]?.["6"]?.[f]?.[0] != null).map((k) => [quando(k), P[k]["6"][f][0]]);
    const s = serie("sito"), y = serie("yr"), svg = $("verGraf"); $("verGrafBox").hidden = s.length < 3 || A.length < 3; if ($("verGrafBox").hidden) return;
    const da = Math.max(A[0][0], Math.min(s[0][0], A[A.length - 1][0] - 24 * 36e5)), a = Math.max(A[A.length - 1][0], s[s.length - 1][0]), tutti = [A, s, y].map((L) => L.filter((p) => p[0] >= da));
    const W = svg.clientWidth || 600, H = 220, v = tutti.flat().map((p) => p[1]), lo = Math.floor(Math.min(...v)) - 1, hi = Math.ceil(Math.max(...v)) + 1, X = (t) => 40 + (t - da) / (a - da) * (W - 52), Y = (t) => 10 + (hi - t) / (hi - lo) * (H - 40); let g = "";
    const passo = hi - lo > 8 ? 4 : 2; for (let t = Math.ceil(lo / passo) * passo; t <= hi; t += passo) g += `<line x1="40" x2="${W - 12}" y1="${Y(t)}" y2="${Y(t)}" stroke="var(--line)"/><text x="34" y="${Y(t) + 4}" text-anchor="end" font-size="13" fill="var(--muted)">${n(t)}°</text>`;
    const ogni = Math.max(3, Math.ceil((a - da) / 36e5 / (W / 70) / 3) * 3); for (let t = Math.ceil(da / 36e5) * 36e5; t <= a; t += 36e5) { const d = new Date(t); if (d.getHours() % ogni === 0) g += `<text x="${X(t)}" y="${H - 8}" text-anchor="middle" font-size="13" fill="var(--muted)">${String(d.getHours()).padStart(2, "0")}</text>`; }
    tutti.forEach((L, i) => { if (L.length) g += `<polyline points="${L.map((p) => X(p[0]) + "," + Y(p[1])).join(" ")}" fill="none" stroke="${LEGENDA[i][1]}" stroke-width="${i ? 2.2 : 3}" stroke-linejoin="round" stroke-linecap="round"${i === 2 ? ' stroke-dasharray="6 5"' : ""}/>`; });
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.innerHTML = g;
  }

  function neve() {
    const N = Object.entries(V.neve || {}).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 10); $("verNeveBox").hidden = !N.length; if (!N.length) return;
    const f = ["yr", "ecmwf", "gfs"], g = (d) => new Date(d + "T12:00").toLocaleDateString("it-IT", {weekday: "short", day: "numeric", month: "short"});
    $("verTabNeve").innerHTML = `<thead><tr><th>24 ore dal mattino di</th><th>Misurata</th><th>Questo sito</th>${f.map((x) => `<th>${NOMI[x].replace(/ \(.*/, "")}</th>`).join("")}</tr></thead><tbody>` + N.map(([d, v]) => `<tr><td class="m">${g(d)}</td><td>${v.vero == null ? '<span class="muted">in attesa</span>' : "<b>" + n(v.vero) + " cm</b>"}</td><td>${n(v.sito)} cm <span class="muted small">(${n(v.min)}–${n(v.max)})</span></td>${f.map((x) => `<td>${v[x] == null ? "—" : n(v[x]) + " cm"}</td>`).join("")}</tr>`).join("") + "</tbody>";
  }

  function disegna() {
    $("verDati").hidden = !V; $("verVuoto").hidden = !!V; if (!V) { $("verVuoto").textContent = "La verifica non è raggiungibile adesso, riprovo da solo."; return; }
    storia(); vivo(); grafico(); neve();
  }
  $("verAnticipo").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b && V) { anticipo = b.dataset.h; vivo(); } });
  carica(); setInterval(carica, 6e5);
  return {carica, disegna: () => V && disegna(), diario: () => V && V.diario, neve: () => V && V.neve, conferme: () => V && V.conferme};
})();
