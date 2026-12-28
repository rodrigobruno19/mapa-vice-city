import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { montarRota, direcao } from "../docs/rota.js";
const ler = (f) => JSON.parse(readFileSync(new URL(`../docs/dados/${f}`, import.meta.url)));

test("rota limita a 10, não repete e começa perto", () => {
  const pts = Array.from({ length: 30 }, (_, i) => ({ id: i, x: (i * 37) % 101, y: (i * 53) % 97 }));
  const r = montarRota({ x: 0, y: 0 }, pts);
  assert.equal(r.length, 10);
  assert.equal(new Set(r).size, 10);
});
test("a otimização desfaz o vai e volta", () => {
  const r = montarRota({ x: 0, y: 0 }, [{ x: 1, y: 0 }, { x: -1.5, y: 0 }, { x: 3, y: 0 }]);
  assert.deepEqual(r.map((p) => p.x), [-1.5, 1, 3]);
});
test("direção considera que y cresce para o sul", () => {
  assert.equal(direcao({ x: 0, y: 0 }, { x: 0, y: -5 }), "ao norte");
  assert.equal(direcao({ x: 0, y: 0 }, { x: 5, y: 5 }), "a sudeste");
});
test("dados: 55 troféus, 35 metas e referências válidas", async () => {
  const { CAMADAS } = await import("../docs/camadas.js");
  const pontos = ler("pontos.json"), trofeus = ler("trofeus.json"), metas = ler("metas.json");
  const ids = new Set(pontos.map((p) => p.id)), cam = new Set(CAMADAS.map((c) => c.id));
  assert.equal(ids.size, pontos.length);
  assert.equal(trofeus.length, 55);
  assert.equal(new Set(trofeus.map((t) => t.id)).size, 55);
  assert.equal(metas.length, 35);
  assert.ok(pontos.every((p) => cam.has(p.c)));
  for (const o of [...trofeus, ...metas]) {
    for (const p of o.pontos ?? []) assert.ok(ids.has(p), p);
    for (const c of [...(o.auto ?? []), ...(o.camadas ?? [])]) assert.ok(cam.has(c.split(":")[0]), c);
  }
  const conta = (c) => pontos.filter((p) => p.c === c).length;
  assert.equal(conta("saltos") + conta("pontes") + conta("facas") + conta("basejump"), 397);
  assert.equal(pontos.filter((p) => p.cofre).length, 8);
  assert.equal(conta("garagens"), 8);
});
test("sw.js está em dia com os arquivos de docs", async () => {
  const { gerar } = await import("../ferramentas/gerar-sw.mjs");
  const atual = readFileSync(new URL("../docs/sw.js", import.meta.url), "utf8");
  assert.equal(atual, gerar(), "rode: node ferramentas/gerar-sw.mjs");
});
