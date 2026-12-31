import { CAMADAS } from "./camadas.js";
import * as est from "./estado.js";
import { Mapa } from "./mapa.js";
import * as inst from "./instalar.js";
import { carimbo, espaco, carregarDesenhos } from "./carimbos.js";
import { montarRota, direcao } from "./rota.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const num = (n) => n.toLocaleString("pt-BR");
const plano = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const camada = Object.fromEntries(CAMADAS.map((c) => [c.id, c]));
const PREF = "mapa-vice-city:pref";

// Preferências deste aparelho: filtros, rota e posição. O progresso fica em estado.js.
let pref = { ativas: ["flamingos", "waink", "saltos"], feitos: false, rota: [], aqui: null, trofeus: "faltam" };
try { pref = { ...pref, ...JSON.parse(localStorage.getItem(PREF)) }; } catch { /* usa o padrão */ }
const guardarPref = () => { try { localStorage.setItem(PREF, JSON.stringify(pref)); } catch { /* segue sem lembrar */ } };

let pontos = [], porId = new Map(), trofeus = [], metas = [], icones = {};
let foco = null;      // { nome, ids:Set } mostra só esses pontos
let escolhido = null; // ponto aberto no cartão
let marcandoAqui = false;
let mapa;

/* ---------- progresso ---------- */
const feito = (p) => est.valor("p-" + p.c, p.id) === 1;
const temTrofeu = (id) => est.valor("trofeus", id) === 1;
// "bancos:cofre" conta só os pontos da camada que têm a marca `cofre`.
const doFiltro = (f) => { const [c, marca] = f.split(":"); return pontos.filter((p) => p.c === c && (!marca || p[marca])); };
const noMapa = (o) => (o.auto ?? []).reduce((s, f) => s + doFiltro(f).filter(feito).length, 0);
const contar = (o) => Math.max(0, noMapa(o) + est.valor("contadores", o.id));
const pontosDe = (o) => o.pontos ? o.pontos.map((id) => porId.get(id)).filter(Boolean) : [...(o.auto ?? []), ...(o.camadas ?? [])].flatMap(doFiltro);

/* ---------- avisos ---------- */
let relogio;
function avisar(texto, desfazer) {
  const a = $("aviso");
  a.textContent = texto;
  if (desfazer) {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = "Desfazer";
    b.onclick = () => { desfazer(); a.hidden = true; };
    a.append(b);
  }
  a.hidden = false;
  clearTimeout(relogio);
  relogio = setTimeout(() => (a.hidden = true), 5000);
}
function marcar(p, v = !feito(p)) {
  const novo = v ? 1 : 0;
  est.definir("p-" + p.c, p.id, novo);
  avisar(v ? `Feito: ${p.n}` : `Desmarcado: ${p.n}`, () => est.definir("p-" + p.c, p.id, 1 - novo));
}

/* ---------- mapa ---------- */
const visiveis = () => foco ? pontos.filter((p) => foco.ids.has(p.id)) : pontos.filter((p) => pref.ativas.includes(p.c));
function atualizarMapa() {
  const rota = pref.rota.map((id) => porId.get(id)).filter(Boolean);
  for (const p of pontos) p.feito = feito(p);
  mapa.pinos = visiveis().filter((p) => pref.feitos || !p.feito);
  if (escolhido && !mapa.pinos.includes(escolhido)) mapa.pinos.push(escolhido);
  for (const p of rota) if (!mapa.pinos.includes(p)) mapa.pinos.push(p);
  mapa.rota = rota; mapa.partida = rota.length ? pref.partida : null; mapa.aqui = pref.aqui; mapa.escolhido = escolhido;
  mapa.pedir();
  $("foco").hidden = !foco;
  if (foco) $("foco-nome").textContent = foco.nome;
}
function focar(nome, lista) {
  foco = { nome, ids: new Set(lista.map((p) => p.id)) };
  escolhido = null;
  abrir("mapa");
  desenhar();
  requestAnimationFrame(() => {
    const faltam = lista.filter((p) => !feito(p));
    if (lista.length === 1) { escolher(lista[0]); mapa.irPara(lista[0]); } else mapa.enquadrar(faltam.length ? faltam : lista);
  });
  if (!lista.some((p) => !feito(p)) && !pref.feitos) avisar("Todos esses pontos já estão feitos. Ative “Mostrar feitos” nos filtros para ver.");
}
function escolher(p) { escolhido = p; desenharCartao(); atualizarMapa(); }
function proximo(p) {
  const perto = visiveis().filter((o) => o !== p && !feito(o) && (foco || o.c === p.c))
    .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0]
    ?? pontos.filter((o) => o !== p && o.c === p.c && !feito(o)).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
  if (!perto) return avisar("Não falta nenhum ponto deste tipo.");
  escolher(perto); mapa.irPara(perto);
}
function desenharCartao() {
  const c = $("cartao"), p = escolhido;
  c.hidden = !p;
  if (!p) return;
  const f = feito(p);
  c.innerHTML = `<div class="tarja" style="background:${camada[p.c].cor}"><svg viewBox="0 0 24 24" aria-hidden="true">${icones[p.c] ?? ""}</svg>${esc(camada[p.c].n)}</div>
    <h2>${esc(p.n)}</h2><small>${[p.z, p.ue && "Ultimate Edition"].filter(Boolean).map(esc).join(" · ")}</small>
    ${p.d ? `<p>${esc(p.d)}</p>` : ""}
    <div class="acoes"><button type="button" class="forte" data-a="marcar">${f ? "Desmarcar" : "Marcar como feito"}</button>
    <button type="button" data-a="proximo">Próximo mais perto</button><button type="button" data-a="fechar">Fechar</button></div>`;
}
$("cartao").onclick = (e) => {
  const a = e.target.closest("[data-a]")?.dataset.a;
  if (a === "marcar") marcar(escolhido);
  if (a === "proximo") proximo(escolhido);
  if (a === "fechar") escolher(null);
};

/* ---------- busca ---------- */
let achados = [];
$("q").oninput = () => {
  const termos = plano($("q").value).split(/\s+/).filter(Boolean), r = $("resultados");
  if (!termos.length || termos.join("").length < 2) return (r.hidden = true);
  achados = pontos.filter((p) => termos.every((t) => p.indice.includes(t)))
    .sort((a, b) => plano(b.n).includes(termos[0]) - plano(a.n).includes(termos[0]) || feito(a) - feito(b));
  r.hidden = false;
  r.innerHTML = achados.length
    ? (achados.length > 1 ? `<button type="button" class="so" data-todos>Mostrar ${achados.length === 1 ? "o ponto" : `os ${num(achados.length)} pontos`} no mapa</button>` : "") +
      achados.slice(0, 30).map((p) => `<button type="button" data-id="${esc(p.id)}">${feito(p) ? "✓ " : ""}${esc(p.n)}<small>${esc(camada[p.c].n)}${p.z ? " · " + esc(p.z) : ""}</small></button>`).join("")
    : `<p style="margin:10px 12px">Nada encontrado. Tente o nome do jogo em inglês ou parte da palavra.</p>`;
};
$("q").onkeydown = (e) => { if (e.key === "Escape") { $("q").value = ""; $("resultados").hidden = true; } };
$("resultados").onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  $("resultados").hidden = true;
  if ("todos" in b.dataset) return focar($("q").value.trim(), achados);
  const p = porId.get(b.dataset.id);
  escolher(p); mapa.irPara(p);
};
$("foco-sair").onclick = () => { foco = null; $("q").value = ""; desenhar(); };

/* ---------- abas ---------- */
const larga = matchMedia("(min-width:900px)");
function abrir(aba) {
  if (aba === "mapa" && larga.matches) return;
  document.body.dataset.aba = aba;
  recentes.clear();
  for (const b of document.querySelectorAll("nav button")) b.dataset.aba === aba ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current");
  for (const n of ["filtros", "trofeus", "metas", "rota"]) $("p-" + n).hidden = n !== aba;
  $("painel").scrollTop = 0;
  desenhar();
}
document.querySelector("nav").onclick = (e) => { const b = e.target.closest("[data-aba]"); if (b) abrir(b.dataset.aba); };
$("abrir-filtros").onclick = () => abrir("filtros");
$("placar").onclick = () => abrir("trofeus");
larga.addEventListener("change", () => { if (larga.matches && document.body.dataset.aba === "mapa") abrir("trofeus"); });

/* ---------- filtros ---------- */
function desenharFiltros() {
  const grupos = [...new Set(CAMADAS.map((c) => c.g))];
  $("p-filtros").innerHTML = `<h2>Filtros</h2><p>Escolha o que aparece no mapa. O número mostra feitos e total de pontos.</p>
    <div class="linha"><button type="button" data-f="todas">Tudo</button><button type="button" data-f="nenhuma">Nada</button>
    <button type="button" data-f="feitos" aria-pressed="${pref.feitos}">Mostrar feitos</button></div>` +
    grupos.map((g) => `<h3>${esc(g)}</h3>` + CAMADAS.filter((c) => c.g === g).map((c) => {
      const l = doFiltro(c.id);
      return `<button type="button" class="camada" data-c="${c.id}" aria-pressed="${pref.ativas.includes(c.id)}"><svg viewBox="0 0 24 24" style="background:${c.cor}" aria-hidden="true">${icones[c.id] ?? ""}</svg><span>${esc(c.n)}</span><em>${l.filter(feito).length}/${l.length}</em></button>`;
    }).join("")).join("");
}
$("p-filtros").onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const { c, f } = b.dataset;
  if (c) pref.ativas = pref.ativas.includes(c) ? pref.ativas.filter((x) => x !== c) : [...pref.ativas, c];
  if (f === "todas") pref.ativas = CAMADAS.map((x) => x.id);
  if (f === "nenhuma") pref.ativas = [];
  if (f === "feitos") pref.feitos = !pref.feitos;
  foco = null;
  guardarPref();
  desenhar();
};

/* ---------- contador usado em troféus e metas ---------- */
const contador = (o) => {
  const n = contar(o), m = o.moeda ? "$" : "";
  return `<div class="conta"><button type="button" data-menos="${o.id}" aria-label="Diminuir">−</button><div class="barra"><i style="width:${Math.min(100, (n / o.alvo) * 100)}%"></i></div><b>${m}${num(n)} de ${m}${num(o.alvo)}</b><button type="button" data-mais="${o.id}" aria-label="Aumentar">+</button></div>`;
};
function cliqueContador(e, lista) {
  const b = e.target.closest("[data-mais],[data-menos]");
  if (!b) return false;
  const o = lista.find((x) => x.id === (b.dataset.mais ?? b.dataset.menos));
  const n = Math.max(0, contar(o) + (b.dataset.mais ? 1 : -1) * (o.passo ?? 1));
  est.definir("contadores", o.id, n - noMapa(o));
  return true;
}
const verNoMapa = (o) => {
  const n = pontosDe(o).length;
  return n ? `<button type="button" class="ver" data-ver="${o.id}">Ver ${n === 1 ? "o ponto" : `${num(n)} pontos`} no mapa</button>` : "";
};

/* ---------- troféus ---------- */
const abertos = new Set();
const recentes = new Set(); // carimbados agora: ficam na lista "Faltam" até a pessoa sair dela
let batendo = null;         // carimbo que acabou de ser batido, para animar uma vez
function desenharCarimbos() {
  const ordem = [...trofeus.filter((t) => temTrofeu(t.id)), ...trofeus.filter((t) => !temTrofeu(t.id))];
  return `<div class="carimbos">${ordem.map((t) => `<button type="button" data-abrir="${t.id}" aria-label="${esc(t.n)}, ${temTrofeu(t.id) ? "conquistado" : "falta"}">${temTrofeu(t.id) ? carimbo(t) : espaco(t)}</button>`).join("")}</div>`;
}
function desenharTrofeus() {
  const feitos = trofeus.filter((t) => temTrofeu(t.id)).length;
  const lista = trofeus.filter((t) => pref.trofeus === "todos" || (pref.trofeus === "feitos" ? temTrofeu(t.id) : !temTrofeu(t.id) || recentes.has(t.id)));
  const soCarimbos = pref.trofeus === "carimbos";
  const grupos = [...new Set(lista.map((t) => t.grupo))];
  $("p-trofeus").innerHTML = `<h2>${feitos === 55 ? "Platina conquistada" : `Faltam ${55 - feitos} troféus`}</h2>
    <p>${soCarimbos ? "Toque em um carimbo para ver o troféu." : "Saiu no console? Toque no espaço e carimbe. Os ocultos só mostram o que fazer quando você abre."}</p>
    <div class="linha">${[["faltam", "Faltam"], ["feitos", "Feitos"], ["todos", "Todos"], ["carimbos", "Meus carimbos"]].map(([v, n]) => `<button type="button" data-v="${v}" aria-pressed="${pref.trofeus === v}">${n}</button>`).join("")}</div>` +
    (soCarimbos ? desenharCarimbos() : (lista.length ? "" : `<p>${pref.trofeus === "feitos" ? "Nenhum carimbo ainda." : "Nada por aqui."}</p>`) +
    grupos.map((g) => `<h3>${esc(g)}<small>${trofeus.filter((t) => t.grupo === g && temTrofeu(t.id)).length}/${trofeus.filter((t) => t.grupo === g).length}</small></h3>` +
      lista.filter((t) => t.grupo === g).map((t) => {
        const ok = temTrofeu(t.id);
        const pronto = t.alvo && !ok && contar(t) >= t.alvo;
        return `<div class="item${ok ? " feito" : ""}"><button type="button" class="selo${batendo === t.id ? " bate" : ""}" role="checkbox" aria-checked="${ok}" aria-label="Carimbar: ${esc(t.n)}" data-t="${t.id}">${ok ? carimbo(t) : espaco(t)}</button>
          <details data-d="${t.id}"${abertos.has(t.id) ? " open" : ""}><summary>${esc(t.n)}<small><span class="g g-${t.g}">${t.g[0].toUpperCase() + t.g.slice(1)}</span>${t.oculto ? " · oculto, toque para ver" : " · " + esc(t.req)}</small></summary>
          <div>${t.oculto ? `<p>${esc(t.req)}</p>` : ""}${t.dica ? `<p>${esc(t.dica)}</p>` : ""}<p><small>Em inglês: ${esc(t.en)}</small></p>${verNoMapa(t)}</div></details>
          ${t.alvo && !ok ? contador(t) : ""}${pronto ? `<small class="pronto">Meta atingida. Confira se o troféu saiu no console.</small>` : ""}</div>`;
      }).join("")).join(""));
  batendo = null;
}
$("p-trofeus").addEventListener("toggle", (e) => { const d = e.target.dataset.d; if (d) e.target.open ? abertos.add(d) : abertos.delete(d); }, true);
$("p-trofeus").onclick = (e) => {
  if (cliqueContador(e, trofeus)) return;
  const { t, v, ver, abrir: ficha } = e.target.closest("button")?.dataset ?? {};
  if (v) { pref.trofeus = v; recentes.clear(); guardarPref(); desenharTrofeus(); }
  if (ficha) {
    pref.trofeus = "todos"; guardarPref(); abertos.add(ficha); desenharTrofeus();
    const alvo = $("p-trofeus").querySelector(`[data-t="${ficha}"]`);
    alvo.closest(".item").scrollIntoView({ block: "center" });
    alvo.focus({ preventScroll: true });
  }
  if (ver) { const o = trofeus.find((x) => x.id === ver); focar(o.n, pontosDe(o)); }
  if (t) {
    const novo = temTrofeu(t) ? 0 : 1, nome = trofeus.find((x) => x.id === t).n;
    if (novo) { batendo = t; recentes.add(t); }
    est.definir("trofeus", t, novo);
    avisar(novo ? `Troféu conquistado: ${nome}` : `Desmarcado: ${nome}`, () => est.definir("trofeus", t, 1 - novo));
  }
};

/* ---------- 100% ---------- */
const PESOS = { "História": "50%", "Tarefas": "27%", "Exploração e atividades": "20%", "Descoberta": "3%" };
function blocoInstalar() {
  if (globalThis.claude) return "";
  const texto = {
    instalado: "O app já está instalado neste aparelho e funciona sem internet.",
    pronto: "Abre pela tela inicial, em tela cheia, e funciona sem internet.",
    iphone: "No Safari, toque em Compartilhar e depois em “Adicionar à Tela de Início”. Faça isso antes de marcar seu progresso, porque o app instalado começa do zero. Se já marcou, copie seu código abaixo e cole no app.",
    manual: "No menu do navegador, escolha “Instalar app” ou “Adicionar à tela inicial”.",
  }[inst.situacao()];
  return `<h3>Instalar o app</h3><p>${texto}</p>` + (inst.situacao() === "pronto" ? `<button type="button" class="forte" data-b="instalar">Instalar</button>` : "");
}
function desenharMetas() {
  const prontas = metas.filter((m) => contar(m) >= m.alvo).length;
  $("p-metas").innerHTML = `<h2>${prontas} de ${metas.length} metas do 100%</h2>
    <p>Pontos marcados no mapa já entram na conta. Use + e − para igualar ao menu do jogo, que é quem manda.</p>` +
    Object.keys(PESOS).map((s) => `<h3>${esc(s)}<small>vale ${PESOS[s]}</small></h3>` + metas.filter((m) => m.s === s).map((m) =>
      `<div class="meta"><div><b>${contar(m) >= m.alvo ? "✓ " : ""}${esc(m.n)}</b>${m.total ? `<small>${m.total === m.alvo ? "todos" : `existem ${m.total}`}</small>` : ""}</div>${contador(m)}${verNoMapa(m)}</div>`).join("")).join("") +
    blocoInstalar() + `<h3>Seu progresso</h3><p>Salvo ${esc(est.ondeSalva)}. Para levar a outro lugar, copie o código e cole lá.</p>
    <textarea id="codigo" aria-label="Código do progresso" placeholder="Cole aqui um código para trazer o progresso"></textarea>
    <div class="linha"><button type="button" data-b="copiar">Copiar meu código</button><button type="button" data-b="trazer">Trazer do código</button></div>
    <h3>Sobre</h3><p>Criado por Rodrigo Bruno. Gratuito e sem cadastro.</p><button type="button" data-b="capa">Ver a capa</button><p class="creditos">Imagem do mapa: <a href="https://www.rockstargames.com/VI/media">pôster oficial de Leonida</a>, © Rockstar Games, usada sem fins comerciais. Pontos do mapa: <a href="https://github.com/fbritoferreira/gta6">Open GTA 6 Map</a> (fbritoferreira e colaboradores), <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, com cortes e ajustes de texto. Nomes dos troféus e pesos do 100%: <a href="https://vicetrip.com.br/guia">Vice Trip</a>. Requisitos conferidos em <a href="https://www.powerpyx.com/gta-6-100-completion-checklist-guide/">PowerPyx</a>, <a href="https://openleonida.com/guides/gta-vi-easiest-trophies-platinum/">Open Leonida</a> e <a href="https://www.gamesradar.com/games/grand-theft-auto/gta-6-trophy-achievement-list/">GamesRadar</a>. Ícones do mapa e dos carimbos: Lucide (ISC). Fontes: Outfit e Shrikhand (OFL). Projeto de fã, sem vínculo com a Rockstar Games ou a Take-Two.</p>`;
}
$("p-metas").onclick = async (e) => {
  if (cliqueContador(e, metas)) return;
  const { ver, b } = e.target.closest("button")?.dataset ?? {};
  if (ver) { const o = metas.find((x) => x.id === ver); focar(o.n, pontosDe(o)); }
  if (b === "instalar") inst.instalar();
  if (b === "capa") $("capa").showModal();
  if (b === "copiar") {
    $("codigo").value = est.exportar();
    try { await navigator.clipboard.writeText($("codigo").value); avisar("Código copiado."); }
    catch { $("codigo").select(); avisar("Selecione e copie o código do campo."); }
  }
  if (b === "trazer") {
    try { est.importar($("codigo").value); avisar("Progresso trazido. Onde os dois tinham marcação, ficou a mais recente."); }
    catch { avisar("Esse código não é válido. Copie de novo, inteiro."); }
  }
};

/* ---------- rota ---------- */
const pendente = () => pref.rota.map((id) => porId.get(id)).find((p) => p && !feito(p));
function novaRota() {
  const lista = visiveis().filter((p) => !feito(p));
  if (!lista.length) return avisar("Nenhum ponto pendente no mapa. Ligue algum filtro primeiro.");
  const origem = pref.aqui ?? { x: mapa.x, y: mapa.y };
  const r = montarRota(origem, lista);
  pref.rota = r.map((p) => p.id);
  pref.partida = { x: origem.x, y: origem.y };
  guardarPref();
  escolhido = null;
  abrir("mapa");
  desenhar();
  requestAnimationFrame(() => mapa.enquadrar([origem, ...r]));
}
function desenharRota() {
  const r = pref.rota.map((id) => porId.get(id)).filter(Boolean);
  const fonte = foco ? `“${foco.nome}”` : pref.ativas.map((id) => camada[id]?.n).filter(Boolean).join(", ") || "nenhum filtro ligado";
  $("p-rota").innerHTML = `<h2>${r.length ? `Rota de ${r.length} paradas` : "Monte uma rota"}</h2>
    <p>Junta até 10 pontos pendentes perto de ${pref.aqui ? "onde você marcou “Estou aqui”" : "onde o mapa está centralizado"}. Agora entram: ${esc(fonte)}.</p>
    <p><small>A ordem usa distância em linha reta, não as ruas.</small></p>
    <div class="linha"><button type="button" class="forte" data-r="nova">${r.length ? "Montar outra" : "Montar rota"}</button><button type="button" data-r="aqui">Marcar onde estou</button>${r.length ? `<button type="button" data-r="apagar">Apagar rota</button>` : ""}</div>
    <ol>${r.map((p) => `<li class="${feito(p) ? "feito" : ""}"><button type="button" class="ir" data-ir="${esc(p.id)}">${esc(p.n)}<small>${esc(camada[p.c].n)}${p.z ? " · " + esc(p.z) : ""}</small></button><button type="button" class="marca" role="checkbox" aria-checked="${feito(p)}" aria-label="Feito: ${esc(p.n)}" data-ok="${esc(p.id)}"></button></li>`).join("")}</ol>`;
}
const apagarRota = () => { pref.rota = []; pref.partida = null; guardarPref(); desenhar(); };
function pedirPosicao() { marcandoAqui = true; $("dica-mapa").hidden = false; abrir("mapa"); }
$("p-rota").onclick = (e) => {
  const { r, ir, ok } = e.target.closest("button")?.dataset ?? {};
  if (r === "nova") novaRota();
  if (r === "aqui") pedirPosicao();
  if (r === "apagar") apagarRota();
  if (ok) marcar(porId.get(ok));
  if (ir) { abrir("mapa"); escolher(porId.get(ir)); requestAnimationFrame(() => mapa.irPara(porId.get(ir))); }
};
function desenharParada() {
  const el = $("parada");
  el.hidden = !pref.rota.length || !!escolhido;
  if (el.hidden) return;
  const p = pendente(), i = p ? pref.rota.indexOf(p.id) : -1;
  const antes = i > 0 ? porId.get(pref.rota[i - 1]) : pref.partida;
  el.innerHTML = p
    ? `<small>Parada ${i + 1} de ${pref.rota.length}${antes ? ", " + direcao(antes, p) : ""}</small><h2>${esc(p.n)}</h2><small>${esc(camada[p.c].n)}${p.z ? " · " + esc(p.z) : ""}</small>
       <div class="acoes"><button type="button" class="forte" data-p="ok">Feito, próxima</button><button type="button" data-p="ver">Detalhes</button></div>`
    : `<h2>Rota concluída</h2><div class="acoes"><button type="button" class="forte" data-p="nova">Montar outra daqui</button><button type="button" data-p="fim">Fechar</button></div>`;
}
$("parada").onclick = (e) => {
  const a = e.target.closest("button")?.dataset.p, p = pendente();
  if (a === "ver") { escolher(p); mapa.irPara(p); desenharParada(); }
  if (a === "ok") {
    pref.aqui = { x: p.x, y: p.y };
    guardarPref();
    marcar(p);
    const q = pendente();
    if (q) mapa.enquadrar([p, q]);
  }
  if (a === "nova") novaRota();
  if (a === "fim") apagarRota();
};

/* ---------- controles do mapa ---------- */
$("mais").onclick = () => mapa.zoom(1.6);
$("menos").onclick = () => mapa.zoom(1 / 1.6);
$("aqui").onclick = pedirPosicao;
function aoTocar(p, lugar) {
  $("resultados").hidden = true;
  if (marcandoAqui) {
    marcandoAqui = false;
    $("dica-mapa").hidden = true;
    pref.aqui = { x: lugar.x, y: lugar.y };
    guardarPref();
    desenhar();
    return avisar("Posição marcada. A próxima rota começa daqui.");
  }
  escolher(p);
  desenharParada();
}

/* ---------- capa ---------- */
// Aparece na primeira abertura em cada aparelho. Depois fica em 100% → Sobre.
const CAPA = "mapa-vice-city:capa";
$("capa-abrir").onclick = () => $("capa").close();
$("capa").onclose = () => { try { localStorage.setItem(CAPA, "1"); } catch { /* aparece de novo na próxima vez */ } };
let viuCapa = false;
try { viuCapa = !!localStorage.getItem(CAPA); } catch { /* mostra a capa */ }
if (!viuCapa) $("capa").showModal();

/* ---------- tudo junto ---------- */
function desenhar() {
  if (!pontos.length) return;
  const n = trofeus.filter((t) => temTrofeu(t.id)).length;
  $("placar-n").textContent = `${n}/55`;
  $("placar-b").style.width = (n / 55) * 100 + "%";
  const aba = document.body.dataset.aba, ativo = document.activeElement?.closest?.("#painel button");
  const chave = ativo && Object.entries(ativo.dataset)[0];
  const codigo = $("codigo")?.value;
  ({ filtros: desenharFiltros, trofeus: desenharTrofeus, metas: desenharMetas, rota: desenharRota })[aba]?.();
  if (codigo && $("codigo")) $("codigo").value = codigo;
  if (chave) $("painel").querySelector(`[data-${chave[0]}="${CSS.escape(chave[1])}"]`)?.focus({ preventScroll: true });
  desenharCartao();
  desenharParada();
  atualizarMapa();
}

const ler = async (f) => { const r = await fetch("dados/" + f); if (!r.ok) throw new Error(f); return r.json(); };
inst.preparar(() => desenhar());
mapa = new Mapa($("tela"), { aoTocar });
try {
  let ics, desenhos;
  [pontos, trofeus, metas, ics, desenhos] = await Promise.all(["pontos.json", "trofeus.json", "metas.json", "icones.json", "carimbos.json"].map(ler));
  carregarDesenhos(desenhos);
  for (const p of pontos) { p.cor = camada[p.c].cor; p.indice = plano(`${p.n} ${p.d ?? ""} ${p.z ?? ""} ${camada[p.c].n}`); }
  porId = new Map(pontos.map((p) => [p.id, p]));
  for (const { c, s } of ics) { icones[c] = s; mapa.figura(c, s); }
  abrir(larga.matches ? "trofeus" : "mapa");
  est.aoMudar(desenhar);
  est.sincronizar().catch(() => {});
  await mapa.carregar();
  $("carregando").hidden = true;
  document.fonts?.ready.then(() => mapa.pedir());
} catch (erro) {
  $("carregando").textContent = "Não deu para carregar os dados. Verifique a conexão e recarregue a página.";
  console.error(erro);
}
