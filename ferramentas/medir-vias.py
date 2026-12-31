"""Mede a largura de cada via do Open GTA 6 Map e grava ferramentas/larguras.json.

As linhas de roads.json não trazem largura. Aqui ela é medida (mediana, em unidades do mapa) nos tiles
diurnos do clone. Só o número é guardado: nenhuma imagem entra no app.
Uso: python3 -I ferramentas/medir-vias.py <pasta do clone>   (precisa de numpy e Pillow)
"""
import hashlib, json, sys
from pathlib import Path
import numpy as np
from PIL import Image

clone = Path(sys.argv[1]) / "public"
LADO, N, POR_UNIDADE, PASSO = 1024, 16, 16, 0.03
via = np.zeros((N * LADO, N * LADO), bool)
for y in range(N):
    for x in range(N):
        arq = clone / f"tiles/day/2/2,{y},{x}.webp"
        if not arq.exists():
            continue
        r, g, b = np.moveaxis(np.asarray(Image.open(arq).convert("RGB")).astype(np.int16), 2, 0)
        branca = (r > 243) & (g > 241) & (b > 240) & (abs(r - b) < 9)
        dourada = (r > 225) & (g > 170) & (b < 170) & (r - b > 75)
        via[y * LADO:(y + 1) * LADO, x * LADO:(x + 1) * LADO] = branca | dourada

bruto = (clone / "data/roads.json").read_bytes()
passos = np.arange(0, 3.0, PASSO)
larguras = []
for f in json.loads(bruto)["features"]:
    p = np.array(f["geometry"]["coordinates"], float)
    d = np.diff(p, axis=0)
    n = np.hypot(*d.T)
    ok = n > 0
    meio, t = ((p[:-1] + p[1:]) / 2)[ok], d[ok] / n[ok, None]
    w = np.zeros(len(meio))
    for lado in (1, -1):
        q = meio[:, None] + passos[None, :, None] * lado * np.stack([-t[:, 1], t[:, 0]], 1)[:, None]
        i = np.clip((q * POR_UNIDADE).astype(int), 0, N * LADO - 1)
        dentro = via[i[..., 1], i[..., 0]]
        w += np.where(dentro.all(1), len(passos), (~dentro).argmax(1)) * PASSO
    w = w[w > 0]
    larguras.append(round(float(np.median(w)), 2) if len(w) else 0)
saida = {"roads_sha256": hashlib.sha256(bruto).hexdigest(), "larguras": larguras}
Path(__file__).with_name("larguras.json").write_text(json.dumps(saida, separators=(",", ":")) + "\n")
print(len(larguras), "vias")
