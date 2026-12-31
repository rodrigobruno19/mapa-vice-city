#!/usr/bin/env python3
"""Corta o pôster oficial do mapa de Leonida em blocos WebP, em docs/mapa/<redução>/<coluna>-<linha>.webp.

Origem: https://media-rockstargames-com.akamaized.net/VI/downloads/artwork_wallpapers/Leonida_Map_Poster_Printable.zip
Uso: python3 ferramentas/gerar-mapa.py Leonida_Map_Poster_Printable.jpg   (precisa do Pillow)
"""
import io, shutil, sys
from pathlib import Path
from PIL import Image, ImageCms

LADO = 1024
QUADRO = (200, 200, 5568, 7696)  # só a parte de dentro da moldura; docs/mapa.js usa os mesmos números
QUALIDADE = {8: 90, 4: 90, 2: 88, 1: 86}

Image.MAX_IMAGE_PIXELS = None
im = Image.open(sys.argv[1])
if im.mode == "CMYK":
    perfil = ImageCms.ImageCmsProfile(io.BytesIO(im.info["icc_profile"]))
    im = ImageCms.profileToProfile(im, perfil, ImageCms.createProfile("sRGB"), outputMode="RGB")
im = im.convert("RGB").crop(QUADRO)
destino = Path(__file__).resolve().parent.parent / "docs" / "mapa"
shutil.rmtree(destino, ignore_errors=True)
for n, q in QUALIDADE.items():
    pasta = destino / str(n)
    pasta.mkdir(parents=True)
    # O recorte é múltiplo de 8, então cada redução tem escala exata.
    w, h = im.width // n, im.height // n
    m = im if n == 1 else im.resize((w, h), Image.LANCZOS)
    for y in range(0, h, LADO):
        for x in range(0, w, LADO):
            m.crop((x, y, min(x + LADO, w), min(y + LADO, h))).save(pasta / f"{x // LADO}-{y // LADO}.webp", quality=q, method=6)
    arqs = list(pasta.iterdir())
    print(n, (w, h), len(arqs), "blocos", round(sum(a.stat().st_size for a in arqs) / 1e6, 2), "MB")
