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
  const h = createHash("sha256").update(modelo);
  for (const a of arquivos) h.update(a).update(readFileSync(new URL(a, docs)));
  const lista = ["./", ...arquivos.filter((a) => a !== "index.html")];
  return modelo.replace("__VERSAO__", h.digest("hex").slice(0, 12)).replace("__ARQUIVOS__", JSON.stringify(lista, null, 2));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(new URL("sw.js", docs), gerar());
