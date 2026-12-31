# Leonida de Bolso

Criado por **Rodrigo Bruno**.

App em português para rodar por Leonida e platinar o GTA VI. Abre no celular, ao lado do jogo, ou no computador.

- **Mapa** com 3.694 pontos em 36 categorias, busca e filtros
- **55 troféus**, cada um com seu carimbo, com o que fazer, contadores e atalho para os pontos no mapa
- **35 metas do 100%**, somadas a partir do que você marca
- **Rota** com até 10 pontos pendentes, em ordem, a partir de onde você está

## Instalar

Abra **https://rodrigobruno19.github.io/mapa-vice-city/**:

- **Android:** no Chrome, toque em **Instalar** no aviso do mapa, ou em ⋮ → **Adicionar à tela inicial**.
- **iPhone:** no Safari, **Compartilhar → Adicionar à Tela de Início**.
- **Computador:** no Chrome ou Edge, use o ícone de instalar na barra de endereço.

Depois da primeira abertura, funciona sem internet. Cada pessoa tem o próprio progresso, guardado só no aparelho dela.

O progresso fica no navegador. Para trocar de aparelho, use **100% → Copiar meu código** e cole no outro.

## Rodar no computador

Não há etapa de build. Sirva a pasta `docs`:

```sh
python3 -m http.server 8000 -d docs
```

Depois abra http://localhost:8000.

## Publicar no GitHub Pages

Em **Settings → Pages**, escolha **Deploy from a branch**, a branch `main` e a pasta `/docs`. No plano gratuito do GitHub, o repositório precisa ser público.

## Depois de mudar qualquer arquivo em `docs`

```sh
node ferramentas/gerar-sw.mjs
node --test testes/*.test.mjs
```

Isso muda a versão do app. Quem já instalou recebe o aviso **Atualizar** na próxima vez que abrir com internet.

## Atualizar os dados do mapa

```sh
git clone --depth 1 https://github.com/fbritoferreira/gta6 /tmp/gta6
python3 -I ferramentas/medir-vias.py /tmp/gta6   # precisa de numpy e Pillow; só se roads.json mudou
node ferramentas/gerar-dados.mjs /tmp/gta6
node ferramentas/gerar-sw.mjs
node --test testes/*.test.mjs
```

O desenho no centro de cada carimbo fica em `docs/dados/carimbos.json`; as formas e cores dos grupos, em `docs/carimbos.js` e `docs/estilo.css`. O ícone do app sai de `ferramentas/icone.svg` e, para o Android recortar, de `ferramentas/icone-recortavel.svg`.

Troféus e metas são editados à mão em `docs/dados/trofeus.json` e `docs/dados/metas.json`. Mantenha os `id`: é por eles que o progresso salvo é encontrado.

## Créditos

- Pontos e traçado do mapa: [Open GTA 6 Map](https://github.com/fbritoferreira/gta6), de fbritoferreira e colaboradores, sob [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Os dados foram filtrados, simplificados e tiveram textos ajustados.
- Nomes dos troféus em português e pesos do 100%: [Vice Trip](https://vicetrip.com.br/guia), de Rafael Salim.
- Requisitos conferidos em [PowerPyx](https://www.powerpyx.com/gta-6-100-completion-checklist-guide/), [Open Leonida](https://openleonida.com/guides/gta-vi-easiest-trophies-platinum/) e [GamesRadar](https://www.gamesradar.com/games/grand-theft-auto/gta-6-trophy-achievement-list/).
- Ícones: [Lucide](https://lucide.dev), licença ISC. Fontes: Outfit e Shrikhand, licença OFL.

Projeto de fã, sem vínculo com a Rockstar Games ou a Take-Two. O app não inclui arte nem capturas do jogo.
