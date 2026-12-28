const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const total = (origem, rota) => rota.reduce((s, p, i) => s + dist(rota[i - 1] ?? origem, p), 0);

/** Rota aberta a partir de `origem`: vizinho mais próximo, depois inverte trechos e desloca paradas enquanto encurtar. */
export function montarRota(origem, candidatos, quantas = 10) {
  const resto = [...candidatos];
  let rota = [];
  let atual = origem;
  while (resto.length && rota.length < quantas) {
    let k = 0;
    for (let i = 1; i < resto.length; i++) if (dist(atual, resto[i]) < dist(atual, resto[k])) k = i;
    atual = resto.splice(k, 1)[0];
    rota.push(atual);
  }
  let melhor = total(origem, rota);
  for (let mudou = true; mudou; ) {
    mudou = false;
    for (let i = 0; i < rota.length; i++)
      for (let j = 0; j < rota.length; j++) {
        if (i === j) continue;
        const deslocada = rota.toSpliced(i, 1).toSpliced(j, 0, rota[i]);
        const invertida = i < j ? [...rota.slice(0, i), ...rota.slice(i, j + 1).reverse(), ...rota.slice(j + 1)] : deslocada;
        for (const nova of [invertida, deslocada]) {
          const t = total(origem, nova);
          if (t < melhor - 1e-9) { rota = nova; melhor = t; mudou = true; }
        }
      }
  }
  return rota;
}

export function direcao(a, b) {
  const nomes = ["a leste", "a sudeste", "ao sul", "a sudoeste", "a oeste", "a noroeste", "ao norte", "a nordeste"];
  return nomes[(Math.round(Math.atan2(b.y - a.y, b.x - a.x) / (Math.PI / 4)) + 8) % 8];
}
