// Mapa vetorial em canvas. Coordenadas: 0 a 1024 nos dois eixos.
const LADO = 64;
// Ordem de desenho das vias: [tipo, zoom mínimo, largura mínima na tela em px]. A largura real vem dos dados.
const VIAS = [["trilho", 3, 0.6], ["estrada", 2.6, 0.5], ["rua", 2, 0.45], ["avenida", 0, 0.7], ["rodovia", 0, 0.8]];
const ABERTAS = new Set(VIAS.map(([t]) => t));
const ESCALA = 40;       // mapa.json guarda 1/40 de unidade
const MARGEM = 0.25;     // sobra em volta da tela na imagem de fundo
const PAUSA = 130;       // ms parado até redesenhar o fundo com nitidez total
const PERTO = 6;         // a partir deste zoom, contornos com cantos arredondados
const CANTO = 0.35;      // quanto do canto é arredondado, em unidades do mapa
const limitar = (v, a, b) => Math.max(a, Math.min(b, v));

/** Traça um anel ou linha arredondando os cantos, sem mexer nos trechos retos. */
function arredondar(p, pts, fechado) {
  const n = pts.length;
  const rumo = (a, b) => {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, f = Math.min(0.5, CANTO / d);
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  };
  if (!fechado) p.moveTo(...pts[0]);
  for (let i = fechado ? 0 : 1; i < (fechado ? n : n - 1); i++) {
    const v = pts[i], e = rumo(v, pts[(i - 1 + n) % n]), s = rumo(v, pts[(i + 1) % n]);
    i || !fechado ? p.lineTo(...e) : p.moveTo(...e);
    p.quadraticCurveTo(...v, ...s);
  }
  fechado ? p.closePath() : p.lineTo(...pts[n - 1]);
}

export class Mapa {
  constructor(tela, { aoTocar, bairros }) {
    this.tela = tela;
    this.ctx = tela.getContext("2d");
    this.aoTocar = aoTocar;
    this.bairros = bairros;
    this.x = 505; this.y = 500; this.k = 4;
    this.blocos = {};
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
    for (const n of ["mar", "raso", "terra", "urbano", "parque", "areia", "pista", "predio", "trilho", "margem", "rua", "rodovia", "nome", "halo", "papel", "rosa"]) {
      el.style.color = `var(--${n})`;
      this.cor[n] = getComputedStyle(el).color;
    }
    el.remove();
    this.fundo = null;
    this.pedir();
  }
  carregar(formas) {
    for (const { t, w, r } of formas) {
      const p = new Path2D(), linhas = [];
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const anel of r) {
        let x = 0, y = 0;
        const pts = [];
        for (let i = 0; i < anel.length; i += 2) {
          x += anel[i]; y += anel[i + 1];
          const a = x / ESCALA, b = y / ESCALA;
          i ? p.lineTo(a, b) : p.moveTo(a, b);
          pts.push([a, b]);
          if (a < x0) x0 = a; if (a > x1) x1 = a; if (b < y0) y0 = b; if (b > y1) y1 = b;
        }
        if (!ABERTAS.has(t)) p.closePath();
        linhas.push(pts);
      }
      const chave = (w ?? 0) + ":" + ((x0 + x1) / 2 / LADO | 0) + "," + ((y0 + y1) / 2 / LADO | 0);
      const b = ((this.blocos[t] ??= {})[chave] ??= { p: new Path2D(), linhas: [], w, x0, y0, x1, y1 });
      b.p.addPath(p);
      b.linhas.push(...linhas);
      b.x0 = Math.min(b.x0, x0); b.y0 = Math.min(b.y0, y0); b.x1 = Math.max(b.x1, x1); b.y1 = Math.max(b.y1, y1);
    }
    this.fundo = null;
    this.pedir();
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
    this.k = limitar(this.k * f, 0.55, 60);
    const b = this.noMapa(px, py);
    this.mover(a.x - b.x, a.y - b.y);
  }
  mover(dx, dy) { this.mexeu = performance.now(); this.x = limitar(this.x + dx, 180, 660); this.y = limitar(this.y + dy, 180, 820); this.pedir(); }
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
    if (!igual && (parado || !this.fundoServe())) this.pintarFundo();
    else if (!igual) {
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
    this.desenharRotulos();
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
    const mw = L / d / 2 / k, mh = A / d / 2 / k;
    const x0 = this.x - mw, x1 = this.x + mw, y0 = this.y - mh, y1 = this.y + mh;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = cor.mar;
    c.fillRect(0, 0, L, A);
    c.setTransform(k * d, 0, 0, k * d, L / 2 - this.x * k * d, A / 2 - this.y * k * d);
    const visiveis = (t) => Object.values(this.blocos[t] ?? {}).filter((o) => o.x1 >= x0 && o.x0 <= x1 && o.y1 >= y0 && o.y0 <= y1);
    const perto = k >= PERTO;
    const forma = (o, t) => {
      if (!perto || t === "predio" || t === "pista") return o.p;
      if (!o.suave) { o.suave = new Path2D(); for (const l of o.linhas) arredondar(o.suave, l, !ABERTAS.has(t)); }
      return o.suave;
    };
    const encher = (t) => { c.fillStyle = cor[t]; for (const o of visiveis(t)) c.fill(forma(o, t), "evenodd"); };
    c.lineJoin = c.lineCap = "round";
    encher("raso");
    // Água clara encostada na praia.
    c.strokeStyle = cor.margem;
    c.lineWidth = Math.max(0.5, 1.5 / k);
    for (const o of visiveis("terra")) c.stroke(forma(o, "terra"));
    for (const t of ["terra", "urbano", "parque", "areia", "pista"]) encher(t);
    if (k >= 3.5) encher("predio");
    const tracar = (t, corDaVia, minimo, extra) => {
      c.strokeStyle = corDaVia;
      for (const o of visiveis(t)) { c.lineWidth = Math.max(o.w + extra, minimo / k); c.stroke(forma(o, t)); }
    };
    for (const [t, zoom, minimo] of VIAS) if (k >= zoom && t !== "rodovia") tracar(t, cor[t] ?? cor.rua, minimo, 0);
    // De longe a rodovia é um fio dourado, como no jogo. De perto é uma via como as outras, sem linha por cima.
    if (k < 3) tracar("rodovia", cor.rodovia, 0.8, 0);
    else tracar("rodovia", cor.rua, 0.9, 0.12);
    this.fundo = { tela, x: this.x, y: this.y, k };
  }
  desenharRotulos() {
    const { ctx: c, cor } = this;
    if (this.k > 14) return;
    c.font = `600 ${this.k < 1.6 ? 13 : 16}px Outfit, sans-serif`;
    c.textAlign = "center"; c.textBaseline = "middle"; c.lineJoin = "round";
    c.strokeStyle = cor.halo; c.fillStyle = cor.nome; c.lineWidth = 3.5;
    const usados = [];
    for (const b of this.bairros) {
      const [x, y] = this.naTela(b), m = c.measureText(b.n).width / 2 + 6;
      if (usados.some(([ux, uy, um]) => Math.abs(ux - x) < um + m && Math.abs(uy - y) < 20)) continue;
      usados.push([x, y, m]);
      c.strokeText(b.n, x, y); c.fillText(b.n, x, y);
    }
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
