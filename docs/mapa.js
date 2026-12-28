// Mapa vetorial em canvas. Coordenadas: 0 a 1024 nos dois eixos.
const LADO = 64;
const VIAS = { estrada: [0.22, 3.2], rua: [0.3, 2.4], avenida: [0.55, 0], rodovia: [0.8, 0] };
const limitar = (v, a, b) => Math.max(a, Math.min(b, v));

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
    for (const n of ["mar", "raso", "terra", "urbano", "parque", "areia", "pista", "rua", "rodovia", "ink", "papel", "rosa", "sobre-rosa"]) {
      el.style.color = `var(--${n})`;
      this.cor[n] = getComputedStyle(el).color;
    }
    el.remove();
    this.pedir();
  }
  carregar(formas) {
    for (const { t, r } of formas) {
      const p = new Path2D();
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const anel of r) {
        let x = 0, y = 0;
        for (let i = 0; i < anel.length; i += 2) {
          x += anel[i]; y += anel[i + 1];
          const a = x / 10, b = y / 10;
          i ? p.lineTo(a, b) : p.moveTo(a, b);
          if (a < x0) x0 = a; if (a > x1) x1 = a; if (b < y0) y0 = b; if (b > y1) y1 = b;
        }
        if (!(t in VIAS)) p.closePath();
      }
      const chave = ((x0 + x1) / 2 / LADO | 0) + "," + ((y0 + y1) / 2 / LADO | 0);
      const b = ((this.blocos[t] ??= {})[chave] ??= { p: new Path2D(), x0, y0, x1, y1 });
      b.p.addPath(p);
      b.x0 = Math.min(b.x0, x0); b.y0 = Math.min(b.y0, y0); b.x1 = Math.max(b.x1, x1); b.y1 = Math.max(b.y1, y1);
    }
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
    const d = Math.min(devicePixelRatio || 1, 2);
    this.w = w; this.h = h; this.d = d;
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
  mover(dx, dy) { this.x = limitar(this.x + dx, 180, 660); this.y = limitar(this.y + dy, 180, 820); this.pedir(); }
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
    const { ctx: c, k, d, cor } = this;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = cor.mar;
    c.fillRect(0, 0, this.tela.width, this.tela.height);
    c.setTransform(k * d, 0, 0, k * d, (this.w / 2 - this.x * k) * d, (this.h / 2 - this.y * k) * d);
    const a = this.noMapa(0, 0), b = this.noMapa(this.w, this.h);
    const visiveis = (t) => Object.values(this.blocos[t] ?? {}).filter((o) => o.x1 >= a.x && o.x0 <= b.x && o.y1 >= a.y && o.y0 <= b.y);
    for (const t of ["raso", "terra", "urbano", "parque", "areia", "pista"]) {
      c.fillStyle = cor[t];
      for (const o of visiveis(t)) c.fill(o.p, "evenodd");
    }
    c.lineJoin = c.lineCap = "round";
    for (const [t, [larg, minimo]] of Object.entries(VIAS)) {
      if (k < minimo) continue;
      c.strokeStyle = t === "rodovia" ? cor.rodovia : cor.rua;
      c.lineWidth = Math.max(larg, (t === "rodovia" ? 1.6 : 0.9) / k);
      for (const o of visiveis(t)) c.stroke(o.p);
    }
    this.desenharDobras(a, b);
    c.setTransform(d, 0, 0, d, 0, 0);
    this.desenharRotulos();
    this.desenharRota();
    this.desenharPinos();
  }
  /** Vincos de mapa dobrado, presos ao mapa. Somem quando ficariam juntos demais. */
  desenharDobras(a, b) {
    const { ctx: c, k } = this, passo = k < 2 ? 120 : k < 8 ? 40 : 20;
    if (passo * k < 90) return;
    const risco = (cor, desvio) => {
      c.fillStyle = cor;
      for (let x = Math.ceil(a.x / passo) * passo; x <= b.x; x += passo) c.fillRect(x + desvio / k, a.y, 1.5 / k, b.y - a.y);
      for (let y = Math.ceil(a.y / passo) * passo; y <= b.y; y += passo) c.fillRect(a.x, y + desvio / k, b.x - a.x, 1.5 / k);
    };
    risco("rgba(7,59,68,.13)", 0);
    risco("rgba(255,255,255,.22)", 1.5);
  }
  desenharRotulos() {
    const { ctx: c, cor } = this;
    if (this.k > 14) return;
    c.font = `400 ${this.k < 1.6 ? 13 : 17}px Shrikhand, sans-serif`;
    c.textAlign = "center"; c.textBaseline = "middle"; c.lineJoin = "round";
    c.strokeStyle = cor.papel; c.fillStyle = cor.ink; c.lineWidth = 4;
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
