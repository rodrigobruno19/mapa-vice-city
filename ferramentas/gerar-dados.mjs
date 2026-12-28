// Gera docs/dados/{pontos,mapa,icones}.json a partir de um clone do Open GTA 6 Map (CC BY 4.0).
// Uso: node ferramentas/gerar-dados.mjs <pasta do clone>
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const origem = process.argv[2];
if (!origem) throw new Error("Informe a pasta do clone de https://github.com/fbritoferreira/gta6");
const destino = join(dirname(fileURLToPath(import.meta.url)), "..", "docs", "dados");
const ler = (f) => JSON.parse(readFileSync(join(origem, "public", "data", f), "utf8"));
const gravarLinhas = (f, lista) =>
  writeFileSync(join(destino, f), "[\n" + lista.map((x) => JSON.stringify(x)).join(",\n") + "\n]\n");

// Cada camada do app: quais registros da fonte entram nela.
const tipo = (kind, ...tipos) => (l) => l.kind === kind && (!tipos.length || tipos.includes(l.type));
const camadas = {
  flamingos: tipo("flamingo"),
  waink: tipo("waink"),
  saltos: tipo("stunt"),
  pontes: tipo("bridge"),
  facas: tipo("knife"),
  basejump: tipo("basejump", "BASE jump"),
  cartas: tipo("card"),
  subaquaticas: tipo("underwater"),
  revistas: tipo("magazine"),
  tesouros: tipo("treasure"),
  playlists: tipo("playlist"),
  meditacao: tipo("meditation"),
  cestas: tipo("hoop"),
  corridas: tipo("race"),
  drones: tipo("drone"),
  estandes: tipo("range"),
  fliperamas: tipo("arcade", "Arcade"),
  sinuca: tipo("arcade", "Pool"),
  minigolfe: tipo("arcade", "Mini golf"),
  bret: tipo("bret"),
  pesca: tipo("fishing"),
  gangues: tipo("gang"),
  bancos: tipo("bank"),
  payday: tipo("payday"),
  smash: tipo("smash"),
  lojas: tipo("store"),
  veiculos: tipo("vehicle"),
  armas: tipo("weapon"),
  roupas: tipo("clothing"),
  garagens: (l) => l.type === "Garage" && /^Price: /.test(l.description),
  receptadores: tipo("fence", "Fence"),
  esconderijos: tipo("safehouse", "Safehouse"),
  oficinas: (l) => l.type === "Pay 'n' Spray" || l.type === "Mod shop",
  ammunation: tipo("shop", "Ammu-Nation"),
  academias: (l) => l.type === "Gym",
};
// Lugares citados por um troféu que não estão em nenhuma camada acima.
const especiais = new Set([
  "bar-057", "public-transport-005", "public-transport-047",
  "side-mission-043", "car-dealership-001", "car-dealership-003", "car-dealership-004",
]);

const pt = ler("l10n-pt-BR.json");
const distritos = ler("districts.json");
const dentro = (x, y, aneis) => {
  let d = false;
  for (const r of aneis)
    for (let i = 0, j = r.length - 1; i < r.length; j = i++)
      if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) d = !d;
  return d;
};
const rotulos = {
  Price: "Preço", "Parking spots": "Vagas", "Take value": "Ganho", Security: "Segurança", Gang: "Gangue", Code: "Código",
  Unlocked: "Liberado em", Robbery: "Tipo", Style: "Estilo", Set: "Conjunto", Inventory: "Estoque", Narcotics: "Narcóticos",
  Jewelry: "Joias", "Marked bills": "Notas marcadas", "Key valuables": "Itens de valor", Specialty: "Especialidade", Location: "Local",
};
const valores = {
  High: "alta", Medium: "média", Low: "baixa", "Very low": "muito baixa", "Very high": "muito alta", Vault: "caixa-forte",
  "Chapter 1": "Capítulo 1", "Chapter 2": "Capítulo 2", "Chapter 3": "Capítulo 3", "Chapter 4": "Capítulo 4", "Chapter 5": "Capítulo 5",
  "Final chapter": "capítulo final", Independent: "independente", "Other Criminals": "outros criminosos",
};
const descricao = (l) => {
  let base = (pt.items[l.id]?.d ?? l.description ?? "").trim();
  // A tradução da fonte omite os dados técnicos ("; Security: High"); traz de volta os que faltarem.
  if (pt.items[l.id]?.d)
    for (const [, r, v] of (l.description ?? "").matchAll(/(?:^|; )(Gang|Security|Take value|Code|Price|Parking spots|Unlocked): ([^;]+)/g))
      if (!base.includes(`${r}: `) && !base.includes(`${rotulos[r]}: `)) base = base ? `${base.replace(/[.\s]+$/, "")}; ${r}: ${v}` : `${r}: ${v}`;
  return base.replace(/(^|; |\. )([A-Z][A-Za-z ]+): ([^;]+)/g, (tudo, antes, rot, val) =>
    rotulos[rot] ? `${antes === "; " ? ". " : antes}${rotulos[rot]}: ${valores[val.trim()] ?? val.trim()}` : tudo);
};

const pontos = [];
const contagem = {};
for (const l of ler("locations.json")) {
  let c = Object.keys(camadas).find((k) => camadas[k](l));
  if (!c && especiais.has(l.id)) c = "especiais";
  if (!c) continue;
  contagem[c] = (contagem[c] ?? 0) + 1;
  const p = {
    id: l.id, c, x: +l.x.toFixed(2), y: +l.y.toFixed(2),
    n: pt.names[l.name] ?? l.name, d: descricao(l),
    z: distritos.find((d) => dentro(l.x, l.y, d.rings))?.name ?? "",
  };
  if (!p.d) delete p.d;
  if (!p.z) delete p.z;
  if (/Robbery: Vault/.test(l.description)) p.cofre = 1;
  if (l.edition) p.ue = 1;
  pontos.push(p);
}
for (const id of especiais) if (!pontos.some((p) => p.id === id)) throw new Error(`Ponto especial sumiu da fonte: ${id}`);
gravarLinhas("pontos.json", pontos);

// Mapa: simplifica (Douglas-Peucker) e guarda em décimos de unidade, com deltas.
const simplificar = (pts, tol) => {
  if (pts.length < 3) return pts;
  const manter = new Uint8Array(pts.length);
  manter[0] = manter[pts.length - 1] = 1;
  const pilha = [[0, pts.length - 1]];
  while (pilha.length) {
    const [a, b] = pilha.pop();
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, comp = dx * dx + dy * dy;
    let pior = 0, k = -1;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = pts[i];
      const t = comp ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / comp)) : 0;
      const d = Math.hypot(px - ax - t * dx, py - ay - t * dy);
      if (d > pior) (pior = d), (k = i);
    }
    if (pior > tol) (manter[k] = 1), pilha.push([a, k], [k, b]);
  }
  return pts.filter((_, i) => manter[i]);
};
const compactar = (pts, tol, min) => {
  const s = simplificar(pts, tol);
  const r = [];
  let ax = 0, ay = 0;
  for (const [x, y] of s) {
    const qx = Math.round(x * 10), qy = Math.round(y * 10);
    if (r.length && qx === ax && qy === ay) continue;
    r.push(qx - ax, qy - ay);
    ax = qx; ay = qy;
  }
  return r.length >= min * 2 ? r : null;
};
const formas = [];
const poligono = (t, aneis, tol) => {
  const r = aneis.map((a) => compactar(a, tol, 4)).filter(Boolean);
  if (r.length) formas.push({ t, r });
};
for (const p of ler("land.json")) poligono("terra", p, 0.12);
const nomesSup = { shallow: "raso", park: "parque", urban: "urbano", paved: "pista", sand: "areia" };
for (const f of ler("surface.json").features)
  if (nomesSup[f.properties.layer]) poligono(nomesSup[f.properties.layer], f.geometry.coordinates, 0.15);
const nomesVia = { highway: "rodovia", main: "avenida", street: "rua", minor: "estrada" };
for (const f of ler("roads.json").features) {
  const r = compactar(f.geometry.coordinates, 0.08, 2);
  if (r) formas.push({ t: nomesVia[f.properties.kind], r: [r] });
}
gravarLinhas("mapa.json", formas);

// Ícones Lucide (ISC), só o miolo do SVG.
const icones = {
  flamingos: "flamingo", waink: "waink", saltos: "stunt", pontes: "bridge", facas: "knife", basejump: "basejump", cartas: "card",
  subaquaticas: "underwater", revistas: "magazine", tesouros: "treasure", playlists: "playlist", meditacao: "meditation", cestas: "hoop",
  corridas: "race", drones: "drone", estandes: "range", fliperamas: "arcade", sinuca: "arcade", minigolfe: "leisure", bret: "bret",
  pesca: "fishing", gangues: "gang", bancos: "bank", payday: "payday", smash: "smash", lojas: "store", veiculos: "vehicle", armas: "weapon",
  roupas: "clothing", garagens: "safehouse", receptadores: "fence", esconderijos: "hotel", oficinas: "fence", ammunation: "range",
  academias: "leisure", especiais: "easteregg",
};
gravarLinhas("icones.json", Object.entries(icones).map(([c, f]) => {
  const svg = readFileSync(join(origem, "public", "icons", `${f}.svg`), "utf8");
  return { c, s: svg.slice(svg.indexOf(">", svg.indexOf("<svg")) + 1, svg.lastIndexOf("</svg>")).replace(/\s+/g, " ").trim() };
}));
console.log(pontos.length, "pontos", contagem, formas.length, "formas");
