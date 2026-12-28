// Progresso: cada marcação é [valor, instante]. Ao juntar dois aparelhos, vence a mais recente.
const CHAVE = "mapa-vice-city:v1";
const ouvintes = new Set();
let baldes = {};
try { baldes = JSON.parse(localStorage.getItem(CHAVE)) ?? {}; } catch { /* sem armazenamento: segue em memória */ }

export let ondeSalva = "neste navegador";
const avisar = () => ouvintes.forEach((f) => f());
export const aoMudar = (f) => ouvintes.add(f);
const guardar = () => { try { localStorage.setItem(CHAVE, JSON.stringify(baldes)); } catch { ondeSalva = "só até fechar a página"; } };

export const valor = (balde, id) => baldes[balde]?.[id]?.[0] ?? 0;
export function definir(balde, id, v) {
  const antes = baldes[balde]?.[id]?.[1] ?? 0;
  (baldes[balde] ??= {})[id] = [v, Math.max(Date.now(), antes + 1)];
  guardar();
  agendar(balde);
  avisar();
}

const valida = (m) => Array.isArray(m) && Number.isFinite(m[0]) && Number.isFinite(m[1]);
const nomeOk = (s) => /^[\w-]{1,80}$/.test(s) && s !== "__proto__";
/** Junta marcações vindas de fora. Diz se algo mudou aqui e se aqui há algo mais novo que lá. */
function juntar(balde, de) {
  const aqui = (baldes[balde] ??= {});
  let mudou = false;
  for (const [id, m] of Object.entries(de ?? {}))
    if (nomeOk(id) && valida(m) && m[1] > (aqui[id]?.[1] ?? 0)) { aqui[id] = [m[0], m[1]]; mudou = true; }
  const novidade = Object.entries(aqui).some(([id, m]) => m[1] > (de?.[id]?.[1] ?? 0));
  return { mudou, novidade };
}

export const exportar = () => JSON.stringify({ app: "mapa-vice-city", v: 1, baldes });
export function importar(texto) {
  const o = JSON.parse(texto);
  if (o?.app !== "mapa-vice-city" || typeof o.baldes !== "object") throw new Error("formato");
  for (const [b, m] of Object.entries(o.baldes)) if (nomeOk(b)) { juntar(b, m); agendar(b); }
  guardar();
  avisar();
}

// Sincronização: só existe quando a página roda como artefato no Claude. No GitHub Pages fica o navegador.
let colecao = null;
let pronta = false;
const esperando = new Map();
const enviando = new Set();
function agendar(b) {
  if (!pronta) return;
  clearTimeout(esperando.get(b));
  esperando.set(b, setTimeout(() => enviar(b), 900));
}
async function enviar(b) {
  if (enviando.has(b)) return agendar(b);
  enviando.add(b);
  try {
    await colecao.doc(b).set({ m: structuredClone(baldes[b]) });
    if (ondeSalva !== "na sua conta") { ondeSalva = "na sua conta"; avisar(); }
  } catch {
    ondeSalva = "neste navegador (a conta não respondeu)";
    avisar();
  } finally { enviando.delete(b); }
}
export async function sincronizar() {
  if (!globalThis.claude?.use) return;
  const [db, user] = await Promise.all([claude.use("db"), claude.use("user")]);
  const id = db && user && (await user.id());
  if (!id) return;
  colecao = db.collection("data/users/" + id);
  colecao.onSnapshot((snap) => {
    if (snap.metadata?.fromCache) return;
    let mudou = false;
    const vistos = new Set();
    for (const d of snap.docs) {
      if (!nomeOk(d.id)) continue;
      vistos.add(d.id);
      const r = juntar(d.id, d.data()?.m);
      mudou ||= r.mudou;
      if (r.novidade) { pronta = true; agendar(d.id); }
    }
    const primeira = ondeSalva !== "na sua conta";
    pronta = true;
    ondeSalva = "na sua conta";
    for (const b of Object.keys(baldes)) if (!vistos.has(b)) agendar(b);
    if (mudou) guardar();
    if (mudou || primeira) avisar();
  }, () => { ondeSalva = "neste navegador (a conta não respondeu)"; avisar(); });
}
