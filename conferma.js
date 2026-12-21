// Tasti "Cosa vedi fuori?": ognuno apre su GitHub una segnalazione già scritta. verifica.py la legge dal titolo, che quindi non va cambiato.
window.Conferma = (() => {
  const REPO = "https://github.com/Niccocande/neve-ponte-di-legno/issues/new", COSE = [["nevica e attacca", "neve"], ["nevica ma non attacca", "bagnata"], ["piove", "pioggia"], ["asciutto", "poco"]];
  const link = (id, cosa) => REPO + "?title=" + encodeURIComponent(`Conferma ${id}: ${cosa}`) + "&body=" + encodeURIComponent("Conferma dal sito. Non cambiare il titolo: vale l'ora di invio.");
  $("confLuoghi").innerHTML = ["pdl", "tonale"].map((id) => `<article class="card"><h3>${esc(POSTI[id].nome)}</h3><div class="conf">${COSE.map(([c, ic]) => `<a href="${esc(link(id, c))}" target="_blank" rel="noopener" aria-label="${esc(POSTI[id].corto)}: ${c}, apre GitHub">${wi(ic)}<span>${maiusc(c)}</span></a>`).join("")}</div></article>`).join("");
  function disegna() {
    const C = Object.values((window.Verifica && Verifica.conferme()) || {}).sort((a, b) => b[1].localeCompare(a[1]))[0]; if (!C || !POSTI[C[0]]) return;
    const t = new Date(C[1]); $("confUltima").textContent = `Ultima conferma letta: ${POSTI[C[0]].corto}, ${C[2]}, ${t.toLocaleDateString("it-IT", {weekday: "long", day: "numeric", month: "long"})} alle ${ora(t)}.`;
  }
  disegna(); return {disegna};
})();
