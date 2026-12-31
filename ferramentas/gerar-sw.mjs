// Gera docs/sw.js com a lista de arquivos e uma versão que muda quando qualquer um deles muda.
// Uso: node ferramentas/gerar-sw.mjs   (rode antes de cada commit que altere docs/)
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const docs = new URL("../docs/", import.meta.url);
export function gerar() {
  const arquivos = readdirSync(docs, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && !f.name.startsWith(".") && f.name !== "sw.js" && !f.name.endsWith(".txt"))
    .map((f) => `${f.parentPath}/${f.name}`.replaceAll("\\", "/").replace(/\/+/g, "/").slice(fileURLToPath(docs).replaceAll("\\", "/").length))
    .sort();
  const modelo = readFileSync(new URL("sw-modelo.js", import.meta.url), "utf8");
  const versao = (lista, ...mais) => {
    const h = createHash("sha256");
    for (const m of mais) h.update(m);
    for (const a of lista) h.update(a).update(readFileSync(new URL(a, docs)));
    return h.digest("hex").slice(0, 12);
  };
  const mapa = arquivos.filter((a) => a.startsWith("mapa/")), app = arquivos.filter((a) => !a.startsWith("mapa/"));
  const detalhe = mapa.filter((a) => /^mapa\/[12]\//.test(a)), vMapa = versao(mapa);
  const json = (l) => JSON.stringify(l, null, 2);
  return modelo.replace("__VERSAO__", versao(app, modelo, vMapa)).replace("__ARQUIVOS__", json(["./", ...app.filter((a) => a !== "index.html")]))
    .replace("__VERSAO_MAPA__", vMapa).replace("__MAPA_LEVE__", json(mapa.filter((a) => !detalhe.includes(a)))).replace("__MAPA_DETALHE__", json(detalhe));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(new URL("sw.js", docs), gerar());
