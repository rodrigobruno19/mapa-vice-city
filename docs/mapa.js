// Mapa em canvas: imagem oficial de Leonida, cortada em blocos, com os pontos por cima. Coordenadas: 0 a 1024 nos dois eixos.
const LADO = 512;                         // lado de cada bloco, em pixels
const NIVEIS = [1, 2, 4, 8];              // redução de cada nível; 8 é a base, sempre guardada
const IMAGEM = { w: 5368, h: 7496 };      // tamanho do nível 1 (QUADRO em ferramentas/gerar-mapa.py)
// Pixels da imagem por unidade do mapa e posição do canto: ajuste medido pelo Open GTA 6 Map no traçado das ruas.
const PX = 11.963325, PY = 11.978175;
const X0 = (200 + 1885.74045) / PX, Y0 = (200 + 1885.01775) / PY;
const GUARDAR = 140;     // blocos mantidos na memória
const MARGEM = 0.25;     // sobra em volta da tela na imagem de fundo
const PAUSA = 130;       // ms parado até redesenhar o fundo com nitidez total
const ZOOM_MAX = 32;     // além disso a imagem só borra
const limitar = (v, a, b) => Math.max(a, Math.min(b, v));

export class Mapa {
  constructor(tela, { aoTocar }) {
    this.tela = tela;
    this.ctx = tela.getContext("2d");
    this.aoTocar = aoTocar;
    this.x = 505; this.y = 500; this.k = 4;
    this.blocos = new Map();
    this.pinos = []; this.rota = []; this.aqui = null; this.escolhido = null;
    this.figuras = {};
    this.cor = {};
    this.lerCores();
    new ResizeObserver(() => this.ajustar()).observe(tela);
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => this.lerCores());
    new MutationObserver(() => this.lerCores()).observe(document.documentElement, { attributeFilter: ["data-theme"] });
    this.gestos();
  }
  lerCores() {
    const el = document.createElement("i");
    document.body.append(el);
    for (const n of ["mar", "papel", "rosa"]) {
      el.style.color = `var(--${n})`;
      this.cor[n] = getComputedStyle(el).color;
    }
    el.remove();
    this.fundo = null;
    this.pedir();
  }
  /** Devolve o bloco se já estiver pronto; se não, começa a baixar e redesenha quando chegar. */
  bloco(n, i, j) {
    const url = `mapa/${n}/${i}-${j}.webp`;
    let b = this.blocos.get(url);
    if (b) { this.blocos.delete(url); this.blocos.set(url, b); }
    else {
      const img = new Image();
      b = { img, pronto: false };
      this.blocos.set(url, b);
      img.src = url;
      b.espera = img.decode().then(() => { b.pronto = true; this.fundoVelho = true; this.pedir(); return true; }, () => {
        // Sem rede: tenta de novo mais tarde, e o nível mais leve aparece no lugar.
        setTimeout(() => this.blocos.delete(url), 5000);
        return false;
      });
    }
    return b;
  }
  /** Baixa a base do mapa; falha se ela não vier. */
  async carregar() {
    const base = NIVEIS.at(-1), esperas = [];
    for (let j = 0; j * LADO * base < IMAGEM.h; j++) for (let i = 0; i * LADO * base < IMAGEM.w; i++) esperas.push(this.bloco(base, i, j).espera);
    if ((await Promise.all(esperas)).includes(false)) throw new Error("mapa");
  }
  figura(c, miolo) {
    const img = new Image();
    img.onload = () => { this.figuras[c] = img; this.pedir(); };
    img.src = "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${miolo}</svg>`);
  }
  ajustar() {
    const { clientWidth: w, clientHeight: h } = this.tela;
    if (!w || !h) return;
    const d = Math.min(devicePixelRatio || 1, 3);
    this.w = w; this.h = h; this.d = d; this.fundo = null;
    this.tela.width = w * d; this.tela.height = h * d;
    this.desenhar();
  }
  pedir() {
    if (this.pedido) return;
    this.pedido = requestAnimationFrame(() => { this.pedido = 0; this.desenhar(); });
  }
  naTela(p) { return [(p.x - this.x) * this.k + this.w / 2, (p.y - this.y) * this.k + this.h / 2]; }
  noMapa(px, py) { return { x: (px - this.w / 2) / this.k + this.x, y: (py - this.h / 2) / this.k + this.y }; }
  zoom(f, px = this.w / 2, py = this.h / 2) {
    const a = this.noMapa(px, py);
    this.k = limitar(this.k * f, 0.55, ZOOM_MAX);
    const b = this.noMapa(px, py);
    this.mover(a.x - b.x, a.y - b.y);
  }
  mover(dx, dy) { this.mexeu = performance.now(); this.x = limitar(this.x + dx, 175, 635); this.y = limitar(this.y + dy, 180, 800); this.pedir(); }
  irPara(p, k = Math.max(this.k, 9)) { this.k = k; this.x = p.x; this.y = p.y; this.mover(0, 0); }
  enquadrar(pts) {
    if (!pts.length) return;
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    this.k = limitar(Math.min((this.w - 90) / (x1 - x0 || 1), (this.h - 260) / (y1 - y0 || 1)), 0.7, 14);
    this.x = (x0 + x1) / 2; this.y = (y0 + y1) / 2;
    this.mover(0, 0);
  }
  gestos() {
    const t = this.tela, dedos = new Map();
    let andou = 0, inicio = 0;
    const local = (e) => { const r = t.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    t.addEventListener("pointerdown", (e) => {
      try { t.setPointerCapture(e.pointerId); } catch { /* ponteiro já solto */ }
      if (!dedos.size) { andou = 0; inicio = e.timeStamp; }
      dedos.set(e.pointerId, local(e));
    });
    t.addEventListener("pointermove", (e) => {
      const antes = dedos.get(e.pointerId);
      if (!antes) return;
      const agora = local(e);
      const dx = agora[0] - antes[0], dy = agora[1] - antes[1];
      andou += Math.abs(dx) + Math.abs(dy);
      if (dedos.size === 2) {
        const outro = [...dedos].find(([id]) => id !== e.pointerId)[1];
        const d0 = Math.hypot(antes[0] - outro[0], antes[1] - outro[1]), d1 = Math.hypot(agora[0] - outro[0], agora[1] - outro[1]);
        this.mover(-dx / 2 / this.k, -dy / 2 / this.k);
        if (d0 > 5) this.zoom(d1 / d0, (agora[0] + outro[0]) / 2, (agora[1] + outro[1]) / 2);
        andou += 20;
      } else this.mover(-dx / this.k, -dy / this.k);
      dedos.set(e.pointerId, agora);
    });
    const soltar = (e) => {
      if (!dedos.delete(e.pointerId) || dedos.size) return;
      if (e.type === "pointerup" && andou < 10 && e.timeStamp - inicio < 700) this.tocar(...local(e));
    };
    t.addEventListener("pointerup", soltar);
    t.addEventListener("pointercancel", soltar);
    t.addEventListener("wheel", (e) => { e.preventDefault(); this.zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), ...local(e)); }, { passive: false });
    t.addEventListener("keydown", (e) => {
      const p = 60 / this.k;
      const acao = { ArrowLeft: () => this.mover(-p, 0), ArrowRight: () => this.mover(p, 0), ArrowUp: () => this.mover(0, -p), ArrowDown: () => this.mover(0, p), "+": () => this.zoom(1.4), "=": () => this.zoom(1.4), "-": () => this.zoom(1 / 1.4) }[e.key];
      if (acao) { e.preventDefault(); acao(); }
    });
  }
  tocar(px, py) {
    let melhor = null, dist = 24;
    for (const p of this.pinos) {
      const [x, y] = this.naTela(p);
      const d = Math.hypot(x - px, y - py);
      if (d < dist) (dist = d), (melhor = p);
    }
    this.aoTocar(melhor, this.noMapa(px, py));
  }
  desenhar() {
    if (!this.w) return;
    const { ctx: c, d } = this;
    const f = this.fundo, parado = performance.now() - (this.mexeu ?? 0) > PAUSA;
    const igual = f && f.x === this.x && f.y === this.y && f.k === this.k;
    if ((!igual || this.fundoVelho) && (parado || !this.fundoServe())) this.pintarFundo();
    else if (!igual || this.fundoVelho) {
      clearTimeout(this.depois);
      this.depois = setTimeout(() => this.pedir(), PAUSA + 10);
    }
    const g = this.fundo, z = this.k / g.k;
    const larg = g.tela.width * z, alt = g.tela.height * z;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = this.cor.mar;
    c.fillRect(0, 0, this.tela.width, this.tela.height);
    c.drawImage(g.tela, (this.w / 2 + (g.x - this.x) * this.k) * d - larg / 2, (this.h / 2 + (g.y - this.y) * this.k) * d - alt / 2, larg, alt);
    c.setTransform(d, 0, 0, d, 0, 0);
    this.desenharRota();
    this.desenharPinos();
  }
  /** Durante o gesto, o fundo pronto é só deslocado e esticado, enquanto cobrir a tela sem borrar demais. */
  fundoServe() {
    const f = this.fundo;
    if (!f) return false;
    const z = this.k / f.k, sobra = 1 + 2 * MARGEM;
    if (z < 0.7 || z > 2) return false;
    return Math.abs(f.x - this.x) * this.k <= (this.w * sobra * z - this.w) / 2 && Math.abs(f.y - this.y) * this.k <= (this.h * sobra * z - this.h) / 2;
  }
  pintarFundo() {
    const { k, d, cor } = this;
    const tela = this.telaFundo ??= document.createElement("canvas");
    // Mesma paridade da tela, para o centro cair no mesmo pixel e nada borrar parado.
    const lado = (v) => { const s = Math.round(v * MARGEM) * 2 + v; return s; };
    const L = lado(this.tela.width), A = lado(this.tela.height);
    if (tela.width !== L || tela.height !== A) { tela.width = L; tela.height = A; }
    const c = tela.getContext("2d", { alpha: false });
    const e = k * d; // pixels da tela por unidade do mapa
    c.fillStyle = cor.mar;
    c.fillRect(0, 0, L, A);
    c.imageSmoothingQuality = "high";
    // O nível mais leve que ainda fica nítido nesta aproximação.
    const nivel = NIVEIS.findLast((n) => PX / n >= e / 1.4) ?? 1;
    const px = (X0 - this.x) * e + L / 2, py = (Y0 - this.y) * e + A / 2;
    const pintar = (n) => {
      const w = LADO * n / PX * e, h = LADO * n / PY * e;
      const fimX = px + IMAGEM.w / PX * e, fimY = py + IMAGEM.h / PY * e;
      let completo = true;
      for (let j = Math.max(0, Math.floor(-py / h)); j * LADO * n < IMAGEM.h && py + j * h < A; j++)
        for (let i = Math.max(0, Math.floor(-px / w)); i * LADO * n < IMAGEM.w && px + i * w < L; i++) {
          const b = this.bloco(n, i, j);
          if (!b.pronto) { completo = false; continue; }
          // Bordas em pixels inteiros, para não aparecer emenda entre blocos.
          const x0 = Math.round(px + i * w), y0 = Math.round(py + j * h);
          c.drawImage(b.img, x0, y0, Math.round(Math.min(px + (i + 1) * w, fimX)) - x0, Math.round(Math.min(py + (j + 1) * h, fimY)) - y0);
        }
      return completo;
    };
    this.fundoVelho = false;
    // Enquanto o nível certo não chega, a base aparece por baixo.
    if (!pintar(nivel) && nivel !== NIVEIS.at(-1)) { pintar(NIVEIS.at(-1)); pintar(nivel); }
    for (const url of this.blocos.keys()) {
      if (this.blocos.size <= GUARDAR) break;
      if (!url.startsWith(`mapa/${NIVEIS.at(-1)}/`)) this.blocos.delete(url);
    }
    this.fundo = { tela, x: this.x, y: this.y, k };
  }
  desenharRota() {
    const { ctx: c, cor } = this;
    if (this.rota.length) {
      const pts = (this.partida ? [this.partida, ...this.rota] : this.rota).map((p) => this.naTela(p));
      c.beginPath();
      pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.strokeStyle = cor.papel; c.lineWidth = 7; c.stroke();
      c.strokeStyle = cor.rosa; c.lineWidth = 3.5; c.setLineDash([9, 7]); c.stroke(); c.setLineDash([]);
    }
    if (this.aqui) {
      const [x, y] = this.naTela(this.aqui);
      c.beginPath(); c.arc(x, y, 18, 0, 7); c.fillStyle = cor.rosa; c.globalAlpha = 0.25; c.fill(); c.globalAlpha = 1;
      c.beginPath(); c.arc(x, y, 8, 0, 7); c.fill(); c.strokeStyle = "#fff"; c.lineWidth = 3; c.stroke();
    }
  }
  desenharPinos() {
    const { ctx: c, cor } = this;
    const grande = this.k >= 7 || this.pinos.length < 40;
    const r = grande ? 13 : this.k < 1.6 ? 3.5 : 5;
    const ordem = new Map(this.rota.map((p, i) => [p.id, i + 1]));
    const pino = (p, raio) => {
      const [x, y] = this.naTela(p);
      if (x < -20 || y < -20 || x > this.w + 20 || y > this.h + 20) return;
      c.globalAlpha = p.feito && !ordem.has(p.id) ? 0.4 : 1;
      c.beginPath(); c.arc(x, y, raio, 0, 7);
      c.fillStyle = p.cor; c.fill();
      c.strokeStyle = "#fff"; c.lineWidth = raio > 10 ? 2.5 : 1.2; c.stroke();
      if (raio > 10) {
        const n = ordem.get(p.id), img = this.figuras[p.c];
        if (n || p.feito) {
          c.fillStyle = "#fff"; c.font = "700 15px Outfit, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
          c.fillText(p.feito ? "✓" : n, x, y + 1);
        } else if (img) c.drawImage(img, x - raio * 0.62, y - raio * 0.62, raio * 1.24, raio * 1.24);
      }
      c.globalAlpha = 1;
    };
    for (const p of this.pinos) if (!ordem.has(p.id) && p !== this.escolhido) pino(p, r);
    for (const p of this.rota) pino(p, 14);
    if (this.escolhido) {
      const [x, y] = this.naTela(this.escolhido);
      c.beginPath(); c.arc(x, y, 23, 0, 7); c.fillStyle = cor.rosa; c.fill();
      pino(this.escolhido, 17);
    }
  }
}
