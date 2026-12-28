// Desenha o carimbo de cada troféu. A forma e a cor dizem o grupo; a borda e o fundo dizem bronze, prata, ouro ou platina.
const C = 60, f1 = (n) => n.toFixed(1);
const linha = (pts) => "M" + pts.map(([x, y]) => `${f1(x)} ${f1(y)}`).join("L") + "Z";
const volta = (n, raio, giro = 0) => linha(Array.from({ length: n }, (_, i) => {
  const a = giro + (2 * Math.PI * i) / n, r = typeof raio === "function" ? raio(a) : raio;
  return [C + r * Math.cos(a), C + r * Math.sin(a)];
}));
const onda = (n, r, alt) => volta(n * 8, (a) => r + alt * Math.cos(n * a));
const elipse = (a, b) => `M${C - a} 60a${a} ${b} 0 1 0 ${2 * a} 0a${a} ${b} 0 1 0 ${-2 * a} 0z`;
// lado 1: cantos redondos; lado 0: cantos picotados
const cartela = (w, h, r, lado) => {
  const c = (x, y) => `a${r} ${r} 0 0 ${lado} ${x * r} ${y * r}`;
  return `M${C - w / 2 + r} ${C - h / 2}h${w - 2 * r}${c(1, 1)}v${h - 2 * r}${c(-1, 1)}h${2 * r - w}${c(-1, -1)}v${2 * r - h}${c(1, -1)}z`;
};
// nome do grupo: [classe da cor, borda, borda interna, formato]
const GRUPOS = {
  "Platina": ["platina", onda(18, 54, 2.6), elipse(46, 46)],
  "Progresso geral": ["geral", elipse(54, 54), elipse(48, 48)],
  "Explorar o mapa": ["explorar", volta(6, 58, Math.PI / 2), volta(6, 51, Math.PI / 2)],
  "Atividades": ["atividades", elipse(58, 45), elipse(52, 39), "baixo"],
  "Missões secundárias": ["secundarias", cartela(106, 86, 14, 1), cartela(95, 75, 9, 1), "baixo"],
  "Crime": ["crime", volta(8, 59, Math.PI / 8), volta(8, 52, Math.PI / 8)],
  "Dinheiro e propriedades": ["dinheiro", onda(12, 53, 3.6), elipse(45, 45)],
  "História": ["historia", cartela(110, 84, 11, 0), cartela(98, 72, 9, 0), "baixo"],
  "Segredos": ["segredos", volta(4, 60), volta(4, 51), "losango"],
};
const FORMATO = { baixo: [36, 93, 1.55, 11], losango: [0, 87, 1.45, 9.5] };
const INTERROGA = `<path d="M9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1.2-1.5 2.4"/><path d="M12 18h.01"/>`;

let desenhos = {};
export const carregarDesenhos = (lista) => { desenhos = Object.fromEntries(lista.map(({ id, s }) => [id, s])); };

/** Sorteio que dá sempre o mesmo resultado para o mesmo troféu: o carimbo não muda entre aberturas. */
function sorteio(texto) {
  let a = 7;
  for (const c of texto) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
  return (de, ate) => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return de + (((t ^ (t >>> 14)) >>> 0) / 4294967296) * (ate - de);
  };
}
const svg = (classe, miolo) => `<svg class="carimbo ${classe}" viewBox="-2 -2 124 124" aria-hidden="true">${miolo}</svg>`;

/** Espaço ainda sem carimbo. Troféu oculto mostra só um ponto de interrogação. */
export const espaco = (t) => svg("vazio", `<path class="borda" d="${GRUPOS[t.grupo][1]}"/><g transform="translate(42 42) scale(1.5)">${t.oculto ? INTERROGA : desenhos[t.id] ?? ""}</g>`);

export function carimbo(t) {
  const [cor, borda, interna, formato] = GRUPOS[t.grupo];
  const [topo, pe, escala, letra] = FORMATO[formato] ?? [31, 97, 1.85, 11];
  const s = sorteio(t.id), id = "falhas-" + t.id, cheio = t.g === "ouro" || t.g === "platina";
  const giro = f1(s(-11, 11));
  let falhas = "";
  for (let i = 0; i < 26; i++) falhas += `<circle cx="${f1(s(6, 114))}" cy="${f1(s(6, 114))}" r="${f1(s(0.6, 1.9))}"/>`;
  for (let i = 0; i < 5; i++) falhas += `<path d="M${f1(s(8, 104))} ${f1(s(8, 104))}l${f1(s(5, 14))} ${f1(s(-4, 4))}" stroke="#000"/>`;
  const texto = (y, v) => `<text x="60" y="${y}" font-size="${letra}">${v}</text>`;
  const canto = 60 - 12 * escala;
  return svg(`c-${cor}${cheio ? " cheio" : ""}`, `<mask id="${id}" maskUnits="userSpaceOnUse" x="-6" y="-6" width="132" height="132"><path fill="#fff" d="M-6-6h132v132H-6z"/>${falhas}</mask>
    <g mask="url(#${id})" transform="rotate(${giro} 60 60)"><path class="borda" d="${borda}"/>${t.g === "bronze" ? "" : `<path class="interna" d="${interna}"/>`}
    ${topo ? texto(topo, "LEONIDA") : ""}<g class="desenho" transform="translate(${f1(canto)} ${f1(canto - (formato === "losango" ? 4 : 0))}) scale(${escala})">${desenhos[t.id] ?? ""}</g>${texto(pe, t.g.toUpperCase())}</g>`);
}
