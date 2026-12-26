/* Tôm: parte comum às duas versões (conta, envio, cálculo, dinheiro, Minha conta) */
const Tom = (() => {
'use strict';
const URL_ = 'https://hqdwaudmwlzpasihzpix.supabase.co';
const CHAVE = 'sb_publishable_37T7jB8_AOx0t0Sl5gK-KQ_B0gKR1Cj'; // chave pública: a trava por pessoa fica no banco

const $ = s => document.querySelector(s);
const E = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const R = c => (c < 0 ? '− ' : '') + 'R$ ' + (Math.abs(c) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const q = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);
const dois = n => String(n).padStart(2, '0');
const hoje = () => new Date();
const ymDe = d => d.getFullYear() + '-' + dois(d.getMonth() + 1);
const isoDe = d => ymDe(d) + '-' + dois(d.getDate());
const somaMes = (m, n) => { const [a, b] = m.split('-').map(Number); return ymDe(new Date(a, b - 1 + n, 1)); };
const ultimoDia = m => { const [a, b] = m.split('-').map(Number); return new Date(a, b, 0).getDate(); };
const nomeMes = m => { const [a, b] = m.split('-').map(Number), t = new Date(a, b - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }); return t[0].toUpperCase() + t.slice(1); };
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

/* ---------- dinheiro: preenche pelos centavos, guarda número inteiro ---------- */
const centavos = s => Number(String(s).replace(/\D/g, '').slice(0, 11));
function campo(el, valor = 0) {
  el.inputMode = 'numeric'; el.autocomplete = 'off';
  let atual = Math.max(0, valor), todo = false, colado = null;
  const fim = () => el.setSelectionRange(el.value.length, el.value.length);
  const poe = v => { atual = v; el.value = R(v); fim(); };
  el.value = R(atual);
  el.zera = () => { atual = 0; el.value = R(0); };
  el.poe = v => { atual = v; el.value = R(v); };
  // o valor vem do que foi digitado, nunca de onde o cursor está
  el.onbeforeinput = () => { todo = el.value.length > 0 && el.selectionStart === 0 && el.selectionEnd === el.value.length; };
  el.onpaste = e => { colado = e.clipboardData?.getData('text') ?? null; };
  el.oninput = e => {
    const tipo = e.inputType || '', novos = String(e.data ?? '').replace(/\D/g, '');
    let d;
    if (tipo === 'insertText' || tipo === 'insertCompositionText') d = todo ? centavos(novos) : centavos(String(atual) + novos);
    else if (tipo.startsWith('delete')) d = todo || !el.value ? 0 : Math.floor(atual / 10);
    else if (tipo === 'insertFromPaste') d = centavos(colado ?? el.value);
    else d = centavos(el.value);
    todo = false; colado = null; poe(d);
  };
  el.onfocus = el.onclick = () => setTimeout(() => { if (el.selectionStart === el.selectionEnd) fim(); });
}
const campos = raiz => raiz.querySelectorAll('[data-din]').forEach(c => campo(c, Number(c.dataset.din) || 0));

/* ---------- sessão ---------- */
const onde = lembrar => lembrar ? localStorage : sessionStorage;
function lerSessao() { for (const s of [sessionStorage, localStorage]) { try { const x = JSON.parse(s.getItem('tomapp-sessao')); if (x) return x; } catch {} } return null; }
function gravarSessao(x) { onde(!x.lembrar).removeItem('tomapp-sessao'); onde(x.lembrar).setItem('tomapp-sessao', JSON.stringify(x)); }
const sessaoDe = (d, lembrar) => ({ lembrar, token: d.access_token, renova: d.refresh_token, vence: Date.now() + (d.expires_in || 3600) * 1000, id: d.user.id, email: d.user.email, nome: d.user.user_metadata?.nome || '' });

class SemRede extends Error {}
class Caiu extends Error {}
async function pede(caminho, { metodo = 'GET', corpo, token, extra } = {}) {
  let r;
  try {
    r = await fetch(URL_ + caminho, { method: metodo, headers: { apikey: CHAVE, 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }), ...extra }, body: corpo && JSON.stringify(corpo), signal: AbortSignal.timeout(15000) });
  } catch { throw new SemRede('Sem internet.'); }
  const t = await r.text(); let d = null; try { d = t ? JSON.parse(t) : null; } catch {}
  if (!r.ok) {
    const cod = d?.error_code || d?.code || '';
    const msg = { P0001: 'Esse código de convite não existe ou já foi usado.', invalid_credentials: 'E-mail ou senha não conferem.', email_not_confirmed: 'Falta confirmar o e-mail. Abra a mensagem que enviamos e toque no link.', user_already_exists: 'Já existe conta com este e-mail.', weak_password: 'Senha fraca. Use pelo menos 8 caracteres.', same_password: 'A senha nova é igual à antiga.', over_email_send_rate_limit: 'O limite de e-mails por hora acabou. Tente mais tarde.', over_request_rate_limit: 'Muitas tentativas. Espere um pouco.', email_address_invalid: 'Este e-mail não foi aceito.' }[cod] || (r.status >= 500 ? 'O servidor não respondeu. Tente de novo.' : 'Não deu certo. Tente de novo.');
    const e = new Error(msg); e.status = r.status; e.cod = cod; throw e;
  }
  return d;
}
let renovando = null;
async function token() {
  const s = lerSessao(); if (!s) throw new Caiu();
  if (Date.now() < s.vence - 60000) return s.token;
  renovando ||= (async () => {
    const faz = async () => {
      const a = lerSessao(); if (!a) throw new Caiu();
      if (Date.now() < a.vence - 60000) return a.token; // outra aba já renovou
      try { const n = sessaoDe(await pede('/auth/v1/token?grant_type=refresh_token', { metodo: 'POST', corpo: { refresh_token: a.renova } }), a.lembrar); gravarSessao(n); return n.token; }
      catch (e) { if (e.status >= 400 && e.status < 500 && e.status !== 429) throw new Caiu(); throw e; }
    };
    return navigator.locks ? navigator.locks.request('tomapp-renova', faz) : faz();
  })().finally(() => renovando = null);
  return renovando;
}

/* ---------- dados no aparelho e envio ---------- */
let S = null, itens = {}, pendentes = new Set(), mes = sessionStorage.getItem('tomapp-mes') || ymDe(hoje()), desenhaTela = () => {}, semRede = false, enviando = null, baixado = false;
const caixa = () => 'tomapp-dados-' + S.id;
function ler() { try { const x = JSON.parse(localStorage.getItem(caixa()) || sessionStorage.getItem(caixa())); itens = x?.itens || {}; pendentes = new Set(x?.pendentes || []); } catch { itens = {}; pendentes = new Set(); } }
// com algo por enviar, fica no aparelho mesmo sem "continuar conectado"
function guardar() { try { const fica = S.lembrar || pendentes.size > 0; onde(!fica).removeItem(caixa()); onde(fica).setItem(caixa(), JSON.stringify({ itens, pendentes: [...pendentes] })); } catch { avisa('Este navegador não deixou guardar.'); } }
function muda(id, tipo, dados, resto = {}) {
  const v = itens[id];
  itens[id] = { id, tipo, dados, apagado: null, lote: null, ...resto, atualizado: new Date(Math.max(Date.now(), v ? Date.parse(v.atualizado) + 1 : 0)).toISOString() };
  pendentes.add(id); guardar();
  // o gasto que também está num rolê leva junto a correção e o apagar
  if (tipo === 'gasto') vivos('role').filter(x => x.dados.noMes === id).forEach(x => muda(x.id, 'role', { ...x.dados, valor: dados.valor }, resto.apagado ? { apagado: resto.apagado, lote: resto.lote } : {}));
}
function depois() { desenha(); sincronizar(); }

async function baixarTudo(tk) {
  const tudo = [];
  for (let de = 0; ; de += 1000) {
    const p = await pede('/rest/v1/itens?select=id,tipo,dados,atualizado,apagado,lote&order=id&limit=1000&offset=' + de, { token: tk });
    tudo.push(...p); if (p.length < 1000) return tudo;
  }
}
function sincronizar() {
  if (!S) return Promise.resolve(false);
  if (enviando) return enviando.then(() => pendentes.size ? sincronizar() : true);
  const dono = S.id;
  enviando = (async () => {
    try {
      const tk = await token();
      const nuvem = await baixarTudo(tk); if (S?.id !== dono) return false;
      ler(); // pega o que outra aba anotou
      const novo = {};
      for (const n of nuvem) {
        const l = itens[n.id];
        if (l && pendentes.has(n.id) && Date.parse(l.atualizado) > Date.parse(n.atualizado)) novo[n.id] = l;
        else { novo[n.id] = n; pendentes.delete(n.id); }
      }
      for (const i of pendentes) if (itens[i]) novo[i] = itens[i];
      itens = novo; guardar();
      const lista = [...pendentes].filter(i => itens[i]).map(i => ({ ...itens[i], user_id: dono }));
      if (lista.length) {
        const foi = new Map(lista.map(x => [x.id, x.atualizado]));
        // mesmo identificador = mesma linha: reenviar nunca duplica
        await pede('/rest/v1/itens?on_conflict=user_id,id', { metodo: 'POST', corpo: lista, token: tk, extra: { Prefer: 'resolution=merge-duplicates,return=minimal' } });
        if (S?.id !== dono) return false;
        for (const [i, a] of foi) if (itens[i]?.atualizado === a) pendentes.delete(i);
        guardar();
      }
      semRede = false; baixado = true; return true;
    } catch (e) {
      if (e instanceof Caiu) { saiAqui(true); avisa('Entre de novo para continuar.'); }
      else if (e instanceof SemRede) semRede = true;
      else { console.error(e); avisa('Não consegui enviar agora. Vou tentar de novo.'); }
      return false;
    } finally { enviando = null; if (S) desenha(); }
  })();
  return enviando;
}

/* ---------- cálculo único ---------- */
const CORES = ['#f2643d', '#2f9e5b', '#3867d6', '#a34fc4', '#0e8c94', '#8a5a2b'];
const vivos = tipo => Object.values(itens).filter(x => x.tipo === tipo && !x.apagado);
const perfil = () => itens.perfil && !itens.perfil.apagado ? itens.perfil.dados : {};
// o que se repete (e o parcelado) é guardado uma vez só e calculado na hora de mostrar
const difMes = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7));
const curto = m => m.slice(5) + '/' + m.slice(0, 4);
const valorEm = (g, m) => { const k = Object.keys(g.mudas || {}).filter(k => k <= m).sort().pop(); return k ? g.mudas[k] : g.valor; };
const parte = (v, n, i) => Math.floor(v / n) + (i < v % n ? 1 : 0);
function ocorrencias(g, m) {
  const fim = ultimoDia(m), lista = [], mi = g.data.slice(0, 7), dia = +g.data.slice(8);
  if (m < mi) return lista;
  const junta = (d, resto) => { const data = m + '-' + dois(d); if (data >= g.data && (!g.ate || data <= g.ate)) lista.push({ data, ...resto }); };
  if (g.repete === 'parcela') { const i = difMes(mi, m); if (i < g.vezes) junta(Math.min(dia, fim), { valor: parte(g.valor, g.vezes, i), parcela: i + 1, termina: somaMes(mi, g.vezes - 1) }); return lista; }
  const valor = valorEm(g, m);
  if (g.repete === 'mensal') junta(Math.min(dia, fim), { valor });
  else for (let d = 1; d <= fim; d++) if (g.repete === 'diario' || (g.repete === 'semanal' && Math.round((Date.parse(m + '-' + dois(d)) - Date.parse(g.data)) / 864e5) % 7 === 0)) junta(d, { valor });
  return lista;
}
const doMes = m => vivos('gasto').flatMap(x => x.dados.repete ? ocorrencias(x.dados, m).map(o => ({ ...x.dados, ...o, id: x.id + '@' + o.data })) : x.dados.data.startsWith(m) ? [{ id: x.id, ...x.dados }] : []).sort((a, b) => b.data.localeCompare(a.data) || b.id.localeCompare(a.id));
const rendaBase = m => { const p = perfil(); return p.rendas?.[m] ?? valorEm({ valor: p.renda || 0, mudas: p.mudas }, m); };
// tudo o que já foi guardado até o fim do mês m
function guardadoAte(m) {
  return vivos('gasto').filter(x => x.dados.especie === 'economia').reduce((t, x) => {
    const g = x.dados, mi = g.data.slice(0, 7);
    if (!g.repete) return t + (mi <= m ? g.valor : 0);
    for (let k = mi; k <= m; k = somaMes(k, 1)) t += ocorrencias(g, k).reduce((s, o) => s + o.valor, 0);
    return t;
  }, 0);
}
function resumo(m = mes) {
  const base = rendaBase(m), todos = doMes(m);
  const entradas = todos.filter(g => g.especie === 'entrada'), gastos = todos.filter(g => g.especie !== 'entrada');
  const renda = base + entradas.reduce((t, g) => t + g.valor, 0);
  const potes = vivos('pote').map(x => ({ id: x.id, ...x.dados })).sort((a, b) => a.ordem - b.ordem).map(o => {
    const usado = gastos.filter(g => g.pote === o.id && !g.conta).reduce((t, g) => t + g.valor, 0);
    return { ...o, usado, resta: Math.max(0, o.limite - usado), passou: Math.max(0, usado - o.limite) };
  });
  const contas = vivos('conta').map(x => ({ id: x.id, ...x.dados, valor: valorEm(x.dados, m) })).filter(c => c.desde <= m && (!c.ate || m <= c.ate)).sort((a, b) => a.dia - b.dia).map(c => {
    const g = gastos.find(g => g.conta === c.id);
    return { ...c, paga: !!g, valorMes: g ? g.valor : c.valor, dia: Math.min(c.dia, ultimoDia(m)) };
  });
  const gastou = gastos.reduce((t, g) => t + g.valor, 0);
  const aPagar = contas.filter(c => !c.paga).reduce((t, c) => t + c.valor, 0);
  const reservado = potes.reduce((t, o) => t + o.resta, 0);
  const tem = renda - gastou;
  return { mes: m, renda, base, entradas, lancamentos: todos, gastos, potes, contas, gastou, aPagar, reservado, tem, livre: tem - aPagar - reservado };
}
const dataDoMes = m => m === ymDe(hoje()) ? isoDe(hoje()) : m + '-' + dois(m < ymDe(hoje()) ? ultimoDia(m) : 1);

/* ---------- meios de pagamento ---------- */
const MEIOS = { credito: 'Crédito à vista', parcelado: 'Crédito parcelado', debito: 'Débito', pix: 'Pix', boleto: 'Boleto', dinheiro: 'Dinheiro' };
const nomeMeio = m => MEIOS[m] || 'Sem informar';
const opcoes = (sel, sem) => '<option value="">Escolha</option>' + Object.entries(MEIOS).filter(([k]) => k !== sem).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${v}</option>`).join('');
const ultimoMeio = () => localStorage.getItem('tomapp-meio') || '';
const TEM_CARTAO = /^(credito|parcelado|debito)$/;
const cartoes = () => perfil().cartoes || [];
const nomeCartao = id => cartoes().find(c => c.id === id)?.nome || '';
const opCartao = sel => `<option value="">Não informar</option>${cartoes().map(c => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${E(c.nome)}</option>`).join('')}<option value="novo" ${sel === 'novo' ? 'selected' : ''}>+ Outro cartão</option>`;
function atualizaCartoes() {
  document.querySelectorAll('#app select[name=cartao]').forEach(el => { const v = el.value; el.innerHTML = opCartao(v); el.dispatchEvent(new Event('change', { bubbles: true })); });
}
const campoCartao = (sel = '') => `<div data-cartao><label class="k">Qual cartão (se quiser)<select class="in" name="cartao">${opCartao(sel)}</select></label><label class="k" data-apelido hidden>Apelido do cartão<input class="in" name="apelido" maxlength="20" autocomplete="off" placeholder="Nubank"><small class="dm">Só um apelido. Nunca o número do cartão.</small></label></div>`;
function ligaCartao(f, fixo) {
  const c = f.querySelector('[data-cartao]'); if (!c) return;
  const t = () => { c.hidden = !(fixo || TEM_CARTAO.test(f.meio?.value || '')); c.querySelector('[data-apelido]').hidden = f.cartao.value !== 'novo'; };
  f.addEventListener('change', t); f.addEventListener('reset', () => setTimeout(t)); t();
}
function erroApelido(nome) {
  if (/\d{6}/.test(nome.replace(/[\s.-]/g, ''))) return 'Use só um apelido, nunca o número do cartão.';
  return cartoes().length >= 12 && !cartoes().some(c => c.nome.toLowerCase() === nome.toLowerCase()) ? 'Cabem até 12 cartões. Tire um para pôr outro.' : '';
}
function criaCartao(nome) {
  const ja = cartoes().find(c => c.nome.toLowerCase() === nome.toLowerCase()); if (ja) return ja.id;
  const id = novoId(); muda('perfil', 'perfil', { ...perfil(), cartoes: [...cartoes(), { id, nome: nome.slice(0, 20) }] }); return id;
}
const erroCartao = f => f.cartao?.value === 'novo' ? erroApelido(f.apelido.value.trim()) : '';
// só cria o cartão novo na hora de gravar
function pegaCartao(f, fixo) {
  if (!f.cartao || !(fixo || TEM_CARTAO.test(f.meio?.value || ''))) return '';
  if (f.cartao.value !== 'novo') return f.cartao.value;
  const nome = f.apelido.value.trim(); if (!nome || erroApelido(nome)) return '';
  const id = criaCartao(nome); f.cartao.innerHTML = opCartao(id); f.apelido.value = ''; return id;
}
const camposMeio = (rotulo = 'Como pagou') => `<div class="meio"><label class="k">${rotulo}<select class="in" name="meio">${opcoes(ultimoMeio() === 'parcelado' ? '' : ultimoMeio())}</select></label><label class="k vezes" hidden>Em quantas vezes<input class="in" name="vezes" type="number" min="2" inputmode="numeric" placeholder="3"></label></div>${campoCartao()}`;
function ligaMeio(f) { const t = () => f.querySelector('.vezes').hidden = f.meio.value !== 'parcelado'; f.meio.addEventListener('change', t); t(); ligaCartao(f); }
function lerMeio(f) {
  const meio = f.meio.value, vezes = meio === 'parcelado' ? Math.floor(+f.vezes.value) : 1;
  if (!meio) return { erro: 'Escolha como pagou.' };
  if (meio === 'parcelado' && !(vezes >= 2 && vezes <= 1200)) return { erro: 'Diga em quantas vezes, de 2 a 1200.' };
  const e = TEM_CARTAO.test(meio) ? erroCartao(f) : ''; if (e) return { erro: e };
  return { meio, vezes };
}
const parcelas = (valor, n) => Array.from({ length: n }, (_, i) => Math.floor(valor / n) + (i < valor % n ? 1 : 0));
function porMeio(r) {
  return [...Object.keys(MEIOS), ''].map(m => ({
    meio: m, nome: nomeMeio(m),
    gasto: r.gastos.filter(g => g.especie !== 'economia' && (MEIOS[g.meio] ? g.meio : '') === m).reduce((t, g) => t + g.valor, 0),
    aPagar: r.contas.filter(c => !c.paga && (MEIOS[c.meio] ? c.meio : '') === m).reduce((t, c) => t + c.valor, 0)
  })).filter(x => x.gasto || x.aPagar);
}

/* ---------- ações ---------- */
function anotar(desc, valor, pote = null, meio = '', vezes = 1, cartao = '', role = '') {
  if (meio) localStorage.setItem('tomapp-meio', meio);
  const g = novoId();
  muda(g, 'gasto', { desc: desc.slice(0, 60), valor, data: dataDoMes(mes), pote, meio, ...(cartao && { cartao }), ...(vezes > 1 && { repete: 'parcela', vezes }) });
  ligaAoRole(role, g, desc, valor);
  depois();
}
// não dá para guardar mais do que sobra
function podeGuardar(valor, m = mes) {
  const r = resumo(m);
  if (!r.renda) return 'Coloque quanto entra antes de guardar.';
  return valor > r.livre ? (r.livre > 0 ? 'Só dá para guardar até ' + R(r.livre) + ' neste mês.' : 'Neste mês não sobrou o que guardar.') : '';
}
function podeGuardarSerie(g, id) {
  if (!g.repete) return podeGuardar(g.valor, g.data.slice(0, 7));
  const velho = id && itens[id].dados;
  for (let i = 0, m = g.data.slice(0, 7); i < 24; i++, m = somaMes(m, 1)) {
    if (m < ymDe(hoje())) { i--; continue; }
    const soma = x => x ? ocorrencias(x, m).reduce((t, o) => t + o.valor, 0) : 0, quer = soma(g);
    if (!quer) continue;
    const r = resumo(m), cabe = r.livre + soma(velho);
    if (!r.renda) return 'Coloque quanto entra antes de guardar.';
    if (quer > cabe) return 'Em ' + nomeMes(m).toLowerCase() + ' não sobra para guardar ' + R(quer) + (cabe > 0 ? '. Dá para guardar até ' + R(cabe) + '.' : '.');
  }
  return '';
}
function guardar_(valor, desc = 'Guardado') {
  const erro = podeGuardar(valor); if (erro) return erro;
  muda(novoId(), 'gasto', { desc: desc.slice(0, 60), valor, data: dataDoMes(mes), especie: 'economia' }); depois(); return '';
}
function editarMeta() {
  formulario('Meta para guardar', linha('Quanto você quer juntar', `<input class="in" name="valor" data-din="${perfil().meta || 0}"><small class="dm">Deixe R$ 0,00 para ficar sem meta.</small>`), 'Salvar', f => { muda('perfil', 'perfil', { ...perfil(), meta: centavos(f.valor.value) }); fecha(); depois(); });
}
function apagarItem(id) { const x = itens[id]; muda(id, x.tipo, x.dados, { apagado: new Date().toISOString() }); depois(); }
// no mês de hoje vale dele em diante (o passado não muda); em outro mês, muda só aquele
function definirRenda(v) {
  const p = perfil(), rendas = { ...p.rendas };
  if (mes !== ymDe(hoje())) { rendas[mes] = v; muda('perfil', 'perfil', { ...p, rendas }); }
  else { delete rendas[mes]; muda('perfil', 'perfil', { ...p, rendas, ...(p.renda ? { mudas: { ...p.mudas, [mes]: v } } : { renda: v }) }); }
  depois();
}
function salvarPote(id, nome, limite) {
  const x = id && itens[id], ordem = x ? x.dados.ordem : Date.now();
  muda(id || novoId(), 'pote', { nome: nome.slice(0, 24), limite, ordem, cor: x ? x.dados.cor : CORES[vivos('pote').length % CORES.length] }); depois();
}
const campoAte = ate => `<label class="k">Termina<select class="in" name="fimTipo"><option value="">Sem data para acabar</option><option value="ate" ${ate ? 'selected' : ''}>Até um mês</option></select></label><label class="k" data-ate ${ate ? '' : 'hidden'}>Até qual mês${campoMes('ateMes', ate ? ate.slice(0, 7) : '')}</label>`;
const ligaAte = f => f.fimTipo?.addEventListener('change', () => f.querySelector('[data-ate]').hidden = !f.fimTipo.value);
const campoMuda = () => `<fieldset class="mudanca"><legend>Vai mudar de valor? (se quiser)</legend><label class="k">A partir de${campoMes('desdeMes', '', ymDe(hoje()))}</label><label class="k">Passa a ser<input class="in" name="novoValor" data-din></label><p class="dm">Os meses que já passaram não mudam.</p></fieldset>`;
// devolve {mudas} com a mudança, {} sem mudança, ou {erro}
function lerMuda(f, antigas) {
  const m = f.desdeMes.value, v = centavos(f.novoValor.value);
  if (!m && !v) return {};
  if (!m || !v) return { erro: 'Para mudar o valor, preencha o mês e o novo valor.' };
  if (m < ymDe(hoje())) return { erro: 'Escolha este mês ou um mês à frente.' };
  return { mudas: { ...antigas, [m]: v } };
}
const listaMudas = mudas => Object.keys(mudas || {}).filter(k => k >= ymDe(hoje())).sort().map(k => `<p class="prog">A partir de ${curto(k)}: ${R(mudas[k])} <button type="button" class="ln" data-tirar="${k}">Tirar</button></p>`).join('');
const ligaTirar = (d, mudas, gravar) => d.querySelectorAll('[data-tirar]').forEach(b => b.onclick = () => { const novas = { ...mudas }; delete novas[b.dataset.tirar]; gravar(novas); fecha(); depois(); avisa('Mudança tirada.'); });
// corrigir o valor vale do mês em uso em diante; os meses de antes ficam como estavam
function corrige(x, inicio, v) {
  if (v === valorEm(x, mes)) return {};
  if (mes <= inicio) return { valor: v };
  return { valor: x.valor, mudas: { ...x.mudas, [mes]: v } };
}
function salvarConta(id, nome, valor, dia, meio = '', extra = {}) {
  const x = id && itens[id];
  muda(id || novoId(), 'conta', { nome: nome.slice(0, 40), valor, dia: dia | 0 ? Math.min(31, Math.max(1, dia | 0)) : 0, meio, desde: x ? x.dados.desde : ymDe(hoje()), ...(x?.dados.mudas && { mudas: x.dados.mudas }), ...(x?.dados.ate && { ate: x.dados.ate }), ...(x?.dados.cartao && { cartao: x.dados.cartao }), ...extra }); depois();
}
// um pagamento por conta e por mês: o identificador impede pagar em dobro em dois aparelhos
function pagarConta(id) {
  const c = itens[id].dados;
  const paga = meio => { muda('c-' + id + '-' + mes, 'gasto', { desc: c.nome, valor: valorEm(c, mes), data: dataDoMes(mes), pote: null, conta: id, meio, ...(c.cartao && TEM_CARTAO.test(meio) && { cartao: c.cartao }) }); depois(); };
  if (MEIOS[c.meio]) return paga(c.meio);
  formulario('Como você pagou ' + c.nome + '?', `<label class="k">Forma de pagamento<select class="in" name="meio">${opcoes('', 'parcelado')}</select></label>`, 'Anotar pagamento', f => { if (!f.meio.value) return 'Escolha como pagou.'; muda(id, 'conta', { ...c, meio: f.meio.value }); fecha(); paga(f.meio.value); });
}

/* ---------- caixas de diálogo ---------- */
let toastT;
function avisa(t) { const e = $('#aviso'); if (!e) return; e.textContent = t; e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => e.hidden = true, 6000); }
function janela(html) {
  let d = $('#jan');
  d.innerHTML = '<div class="jtopo"><button type="button" class="logo" data-inicio><span class="mk" aria-label="Tôm" role="img"><span aria-hidden="true">T<svg class="jo" viewBox="-146 -268 292 398" aria-hidden="true"><clipPath id="lgj"><path d="M-62 -108H62C104 -92 128 -52 128 0C128 66 88 112 30 112H-30C-88 112 -128 66 -128 0C-128 -52 -104 -92 -62 -108Z"/></clipPath><g clip-path="url(#lgj)"><g class="ag"><path class="on" d="M-420 -6Q-350 -28 -280 -6T-140 -6T0 -6T140 -6T280 -6T420 -6V300H-420Z" fill="#3868d6"/></g></g><path d="M-62 -108H62C104 -92 128 -52 128 0C128 66 88 112 30 112H-30C-88 112 -128 66 -128 0C-128 -52 -104 -92 -62 -108Z" fill="none" stroke="currentColor" stroke-width="34"/><rect x="-84" y="-160" width="168" height="38" rx="14" fill="currentColor"/><path class="ac" d="M-72 -194L0 -246L72 -194" fill="none" stroke="#ffbe1a" stroke-width="42" stroke-linecap="round" stroke-linejoin="round"/></svg>m.</span></span></button><button type="button" class="fechar" data-fecha>Fechar</button></div>' + html;
  d.dataset.sujo = '';
  d.oninput = d.onchange = e => { if (e.target.closest('form')) d.dataset.sujo = '1'; };
  d.onclick = e => {
    if (e.target.closest('[data-fecha]')) return d.close();
    if (!e.target.closest('[data-inicio]')) return;
    const sai = () => { d.close(); subir(); };
    if (!d.dataset.sujo) return sai();
    if (d.querySelector('.sairsem')) return;
    d.querySelector('.jtopo').insertAdjacentHTML('afterend', '<div class="sairsem" role="alert"><p>Você digitou e ainda não salvou. Sair assim mesmo?</p><button type="button" class="bt" data-sim>Sair sem salvar</button><button type="button" class="ln" data-nao>Continuar aqui</button></div>');
    d.querySelector('[data-sim]').onclick = sai;
    d.querySelector('[data-nao]').onclick = () => d.querySelector('.sairsem').remove();
  };
  campos(d); if (!d.open) d.showModal(); return d;
}
const subir = () => scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });

// a cápsula do topo: some descendo, volta ao começar a subir, parada fica como está
function capsulas() {
  let antes = scrollY, soma = 0;
  const poe = some => document.querySelectorAll('.capsula').forEach(c => c.classList.toggle('some', some));
  addEventListener('scroll', () => {
    const y = scrollY, d = y - antes; antes = y;
    soma = d > 0 === soma > 0 ? soma + d : d;
    if (y < 16 || document.querySelector('dialog[open]') || document.activeElement?.matches?.('input,select,textarea')) return poe(false);
    if (soma > 8) poe(true); else if (soma < -3) poe(false);
  }, { passive: true });
  addEventListener('focusin', e => {
    if (!e.target.matches?.('#app input,#app select,#app textarea') || e.target.closest('dialog')) return;
    poe(false);
    const r = e.target.getBoundingClientRect(); if (r.top < 90) scrollBy(0, r.top - 90);
  });
  addEventListener('click', e => {
    const logo = e.target.closest('.capsula .logo'); if (!logo) return;
    e.preventDefault(); poe(false); soma = 0; subir();
  });
}

const fecha = () => $('#jan').close();
function confirmar(titulo, texto, botao, sim, perigo) {
  const d = janela(`<h2>${E(titulo)}</h2><p>${E(texto)}</p><button class="bt ${perigo ? 'perigo' : ''}" id="ok">${E(botao)}</button>`);
  d.querySelector('#ok').onclick = () => { fecha(); sim(); };
}
function formulario(titulo, corpo, botao, envia) {
  const d = janela(`<h2>${E(titulo)}</h2><form>${corpo}<p class="erro" role="alert"></p><button class="bt">${E(botao)}</button></form>`);
  const f = d.querySelector('form');
  f.onsubmit = async e => {
    e.preventDefault(); const b = f.querySelector('.bt'); b.disabled = true;
    try { const erro = await envia(f, d); if (erro) f.querySelector('.erro').textContent = erro; }
    catch (x) { f.querySelector('.erro').textContent = x.message; }
    b.disabled = false;
  };
  return d;
}
const linha = (rotulo, input) => `<label class="k">${rotulo}${input}</label>`;
function editarGasto(id) {
  const g = itens[id].dados, gasta = !['entrada', 'economia'].includes(g.especie), potes = gasta ? resumo(g.data.slice(0, 7)).potes : [];
  const d = formulario('Corrigir lançamento', linha('O quê', `<input class="in" name="desc" maxlength="60" value="${E(g.desc)}">`) + linha('Quanto', `<input class="in" name="valor" data-din="${g.valor}">`) + linha('Dia', `<input class="in" name="data" type="date" value="${g.data}" required>`) +
    (g.conta || !potes.length ? '' : linha('Pote (se quiser)', `<select class="in" name="pote"><option value="">Nenhum</option>${potes.map(p => `<option value="${p.id}" ${p.id === g.pote ? 'selected' : ''}>${E(p.nome)}</option>`).join('')}</select>`)) +
    (!gasta ? '' : g.grupo ? `<p>Crédito parcelado, parcela ${g.parcela} de ${g.vezes}.</p>` : linha('Como pagou', `<select class="in" name="meio">${opcoes(g.meio, 'parcelado')}</select>`)) + (gasta ? campoCartao(g.cartao) : ''), 'Salvar', f => {
    const ec = erroCartao(f); if (ec) return ec;
    const valor = centavos(f.valor.value); if (!valor) return 'Digite o valor.';
    if (f.meio && !f.meio.value) return 'Escolha como pagou.';
    const outro = f.data && f.data.value && f.data.value.slice(0, 7) !== g.data.slice(0, 7);
    if (g.especie === 'economia' && (outro || valor > g.valor)) { const e = podeGuardar(outro ? valor : valor - g.valor, outro ? f.data.value.slice(0, 7) : g.data.slice(0, 7)); if (e) return e; }
    const data = f.data.value; if (g.conta && data.slice(0, 7) !== g.data.slice(0, 7)) return 'Pagamento de conta fica no mesmo mês.';
    muda(id, 'gasto', { ...g, ...(gasta && { cartao: pegaCartao(f, !!g.grupo) }), desc: f.desc.value.trim() || 'Gasto', valor, data, pote: g.conta ? null : f.pote?.value || null, ...(f.meio && { meio: f.meio.value }) }); fecha(); depois();
  });
  ligaCartao(d.querySelector('form'), !!g.grupo);
  d.querySelector('form').insertAdjacentHTML('beforeend', '<button type="button" class="ln perigo-txt" id="ap">Apagar este lançamento</button>');
  d.querySelector('#ap').onclick = () => confirmar('Apagar este lançamento?', g.desc + ', ' + R(g.valor) + doRoleAviso(id), 'Apagar', () => apagarItem(id), true);
  if (!g.grupo) return;
  d.querySelector('form').insertAdjacentHTML('beforeend', '<button type="button" class="ln perigo-txt" id="apt">Apagar todas as parcelas</button>');
  d.querySelector('#apt').onclick = () => confirmar('Apagar as ' + g.vezes + ' parcelas?', g.desc + ': todos os meses desta compra.' + doRoleAviso(id), 'Apagar todas', () => vivos('gasto').filter(x => x.dados.grupo === g.grupo).forEach(x => apagarItem(x.id)), true);
}
const passam = total => { const r = resumo(); return r.renda && total > r.renda ? 'Os potes somam ' + R(total) + ', mais do que entra (' + R(r.renda) + ').' : ''; };
function avisaPotes(f, soma) {
  f.querySelector('.erro').insertAdjacentHTML('beforebegin', '<p class="falta" data-passam role="status"></p>');
  const ve = () => f.querySelector('[data-passam]').textContent = passam(soma());
  f.addEventListener('input', ve); ve();
}
function editarPote(id) {
  const p = id ? itens[id].dados : { nome: '', limite: 0 };
  const d = formulario(id ? 'Mudar pote' : 'Novo pote', linha('Nome', `<input class="in" name="nome" maxlength="24" value="${E(p.nome)}" required>`) + linha('Quanto separar por mês', `<input class="in" name="valor" data-din="${p.limite}">`), 'Salvar', f => {
    if (!f.nome.value.trim()) return 'Dê um nome ao pote.';
    salvarPote(id, f.nome.value.trim(), centavos(f.valor.value)); fecha();
  });
  const fp = d.querySelector('form'); avisaPotes(fp, () => centavos(fp.valor.value) + vivos('pote').filter(x => x.id !== id).reduce((t, x) => t + x.dados.limite, 0));
  if (!id) return;
  d.querySelector('form').insertAdjacentHTML('beforeend', '<button type="button" class="ln perigo-txt" id="ap">Excluir este pote</button>');
  d.querySelector('#ap').onclick = () => confirmar('Excluir o pote ' + p.nome + '?', 'Os gastos dele continuam anotados e passam a sair da sobra.', 'Excluir pote', () => apagarItem(id), true);
}
function editarConta(id) {
  const c = id ? itens[id].dados : { nome: '', valor: 0, dia: 0, meio: 'boleto' };
  const d = formulario(id ? 'Mudar conta' : 'Nova conta do mês', linha('Nome (se quiser)', `<input class="in" name="nome" maxlength="40" value="${E(c.nome)}" placeholder="Internet">`) + linha(id ? 'Valor a partir de ' + nomeMes(mes).toLowerCase() : 'Valor', `<input class="in" name="valor" data-din="${id ? valorEm(c, mes) : 0}">`) + linha('Vence no dia', `<input class="in" name="dia" type="number" min="1" max="31" inputmode="numeric" value="${c.dia || ''}"><small class="dm">O dia do mês em que ela vence. Sem o dia, ela não aparece como atrasada.</small>`) + linha('Como é paga (se quiser)', `<select class="in" name="meio">${opcoes(c.meio, 'parcelado')}</select>`) + campoCartao(c.cartao) + campoAte(c.ate) + (id ? listaMudas(c.mudas) + campoMuda() : ''), 'Salvar', f => {
    const v = centavos(f.valor.value); if (!v) return 'Digite o valor.';
    const mu = id ? lerMuda(f, c.mudas) : {}; if (mu.erro) return mu.erro;
    const ec = erroCartao(f); if (ec) return ec;
    if (f.fimTipo.value && !f.ateMes.value) return 'Escolha até qual mês.';
    const cor = id ? corrige(c, c.desde, v) : {};
    const mudas = { ...(cor.mudas || c.mudas), ...(mu.mudas && { [f.desdeMes.value]: mu.mudas[f.desdeMes.value] }) };
    salvarConta(id, f.nome.value.trim() || 'Conta', id ? cor.valor ?? c.valor : v, +f.dia.value, f.meio.value, { ate: f.fimTipo.value ? f.ateMes.value : undefined, cartao: pegaCartao(f), ...(Object.keys(mudas).length && { mudas }) }); fecha();
  });
  ligaAte(d.querySelector('form')); ligaCartao(d.querySelector('form'));
  if (!id) return;
  ligaTirar(d, c.mudas, mudas => muda(id, 'conta', { ...c, mudas }));
  d.querySelector('form').insertAdjacentHTML('beforeend', '<button type="button" class="ln perigo-txt" id="ap">Excluir esta conta do mês</button>');
  d.querySelector('#ap').onclick = () => confirmar('Excluir ' + c.nome + '?', 'Ela deixa de aparecer. O que já foi pago continua anotado.', 'Excluir', () => apagarItem(id), true);
}
function editarRenda() {
  const r = resumo();
  const d = formulario(mes === ymDe(hoje()) ? 'Quanto entra por mês' : 'Quanto entra em ' + nomeMes(mes).toLowerCase(), linha('Salário e outras entradas fixas', `<input class="in" name="valor" data-din="${r.base}"><small class="dm">O total que costuma cair por mês. Dá para mudar depois.</small>`) + listaMudas(perfil().mudas) + campoMuda(), 'Salvar', f => {
    const mu = lerMuda(f, perfil().mudas); if (mu.erro) return mu.erro;
    const v = centavos(f.valor.value);
    if (v !== r.base) definirRenda(v);
    if (mu.mudas) { const p = perfil(), m = f.desdeMes.value, rendas = { ...p.rendas }; delete rendas[m]; muda('perfil', 'perfil', { ...p, rendas, mudas: { ...p.mudas, [m]: mu.mudas[m] } }); depois(); }
    fecha();
  });
  ligaTirar(d, perfil().mudas, mudas => muda('perfil', 'perfil', { ...perfil(), mudas }));
}

/* ---------- resumo do mês e o que vem pela frente ---------- */
const especieDe = g => g.conta ? 'saida' : g.especie || (/credito|parcelado/.test(g.meio || '') ? 'cartao' : 'diario');
function resumoDoMes() {
  const r = resumo(), soma = l => l.reduce((t, g) => t + g.valor, 0), mesNome = nomeMes(r.mes).split(' ')[0].toLowerCase();
  const guardado = soma(r.gastos.filter(g => g.especie === 'economia')), saiu = r.gastou - guardado, tags = {};
  const titulo = `<h2>${r.mes < ymDe(hoje()) ? 'Como foi' : 'Como está'} ${mesNome} ${ajuda('resumo')}</h2>` + dica('resumo');
  if (!r.lancamentos.length && !r.contas.length && !r.renda) return janela(titulo + vazio('Aqui o Tôm conta como anda o seu mês. Comece anotando alguma coisa.', 'Entrou R$ 3.000,00<br>Já saiu R$ 1.200,00', botao('data-add', 'Começar')));
  r.gastos.forEach(g => { if (g.tag) tags[g.tag] = (tags[g.tag] || 0) + g.valor; });
  let corpo;
    const partes = [['Sobra', Math.max(0, r.livre), '#e23d80'], ['Nos potes', r.reservado, '#3867d6'], ['Guardado', guardado, '#12a39a'], ['Ainda vai sair', r.aPagar, '#f2643d'], ['Já saiu', saiu, '#14305c']].filter(x => x[1]);
    const total = Math.max(1, partes.reduce((t, x) => t + x[1], 0));
    let y = 50;
    const camadas = partes.map(([, v, c], i) => { const h = v / total * 150, el = `<rect x="0" y="${y}" width="140" height="${i === partes.length - 1 ? h + 14 : h}" fill="${c}"/>`; y += h; return el; }).join('');
    const vidro = 'M30 34H110C126 46 130 56 130 72V178Q130 200 108 200H32Q10 200 10 178V72C10 56 14 46 30 34Z';
  corpo = (r.renda ? `<p>Entraram <b>${R(r.renda)}</b>. Olha onde eles estão:</p>` : semRendaHTML()) + (r.renda && r.livre < 0 ? `<p class="falta">Vai faltar ${R(-r.livre)} para fechar o mês.</p>` : '') + `<div class="mesPote"><svg viewBox="0 0 140 212" aria-hidden="true"><defs><clipPath id="vmes"><path d="${vidro}"/></clipPath></defs><g clip-path="url(#vmes)"><rect width="140" height="212" fill="#fff"/>${camadas}</g><path d="${vidro}" fill="none" stroke="#14305c" stroke-width="5"/><rect x="24" y="10" width="92" height="24" rx="7" fill="#14305c"/></svg><ul>${partes.map(([n, v, c]) => `<li><i style="background:${c}"></i><span>${n}</span><b class="n">${R(v)}</b></li>`).join('')}</ul></div>`;
  janela(titulo + corpo + (Object.keys(tags).length ? '<h3>Nas etiquetas</h3>' + Object.entries(tags).sort((a, b) => b[1] - a[1]).map(([n, v]) => `<div class="linha"><span>${E(n)}</span><b class="n">${R(v)}</b></div>`).join('') : ''));
}

// saldo corrido: começa no mês de hoje e leva a sobra (ou a falta) para o mês seguinte. Calculado só na hora de mostrar.
function previsao(meses, sim) {
  let saldo = 0, guardado = guardadoAte(somaMes(ymDe(hoje()), -1)), antes = null;
  const meta = perfil().meta || 0;
  return Array.from({ length: meses }, (_, i) => {
    const m = somaMes(ymDe(hoje()), i), r = resumo(m), dias = {}, destaques = [];
    const poe = (d, nome, v) => (dias[d] ||= []).push([nome, v]);
    if (r.base) poe(1, 'Salário e entradas fixas', r.base);
    r.lancamentos.forEach(g => poe(+g.data.slice(8), g.desc + (g.parcela ? ' (' + g.parcela + ' de ' + g.vezes + ')' : ''), g.especie === 'entrada' ? g.valor : -g.valor));
    r.contas.filter(c => !c.paga).forEach(c => poe(c.dia || ultimoDia(m), c.nome, -c.valor));
    if (r.reservado) poe(ultimoDia(m), 'O que está separado nos potes', -r.reservado);
    (sim ? sim(i) : []).forEach(([nome, v]) => poe(ultimoDia(m), nome, v));
    const linhas = Object.keys(dias).map(Number).sort((a, b) => a - b).map(d => { saldo += dias[d].reduce((t, x) => t + x[1], 0); return { dia: d, itens: dias[d], saldo }; });
    // o que acabou no mês anterior libera dinheiro neste
    if (antes) {
      antes.lancamentos.forEach(g => { if (g.parcela && g.parcela === g.vezes) destaques.push('Aqui acaba a parcela de ' + g.desc + ': sobram mais ' + R(g.valor) + ' por mês.'); });
      antes.contas.filter(c => c.ate === antes.mes).forEach(c => destaques.push('Aqui acaba a conta ' + c.nome + ': sobram mais ' + R(c.valor) + ' por mês.'));
    }
    const g2 = guardado + r.lancamentos.filter(g => g.especie === 'economia').reduce((t, g) => t + g.valor, 0);
    if (meta && guardado < meta && g2 >= meta) destaques.push('Aqui você alcança a meta de ' + R(meta) + '.');
    guardado = g2;
    if (saldo < 0 && (!antes || antes.saldoFim >= 0)) destaques.push('Aqui o mês fecha no vermelho.');
    antes = { ...r, saldoFim: saldo };
    return { mes: m, saldo, linhas, destaques, menor: Math.min(saldo, ...linhas.map(l => l.saldo)) };
  });
}
const selo = v => `<b class="n">${R(v)}</b>`;
const junto = v => R(v).replace(/ /g, '\u00a0');
const sobras = v => v < 0 ? (periodo.tras ? 'faltou ' : 'vai faltar ') + junto(-v) : 'sobram ' + junto(v);
// no Potes, cada mês é um pote que enche na frente da pessoa; o mais cheio é o mês que mais sobra
let teto = 1, numPote = 0;
function marcaMes(saldo, regua = teto) {
  const y = saldo <= 0 ? 232 : 200 - Math.max(.08, Math.min(1, saldo / regua)) * 150, id = 'f' + numPote++;
  const vidro = 'M30 34H110C126 46 130 56 130 72V178Q130 200 108 200H32Q10 200 10 178V72C10 56 14 46 30 34Z', traco = saldo < 0 ? '#cc1f3f' : '#14305c';
  return `<svg class="jar${saldo < 0 ? ' seco' : ''}" viewBox="0 0 140 212" aria-hidden="true"><defs><clipPath id="${id}"><path d="${vidro}"/></clipPath></defs><g clip-path="url(#${id})"><rect width="140" height="212" fill="#fff"/><path class="liq" data-y="${y}" style="transform:translateY(232px)" d="M0 0Q35 -9 70 0T140 0V260H0Z" fill="#e23d80"/></g><path d="${vidro}" fill="none" stroke="${traco}" stroke-width="5"/><rect x="24" y="10" width="92" height="24" rx="7" fill="${saldo < 0 ? traco : '#e23d80'}" stroke="${traco}" stroke-width="5"/></svg>`;
}
function enche(cx) {
  cx.querySelectorAll('.liq[data-y]').forEach((l, i) => setTimeout(() => { l.style.transform = `translateY(${l.dataset.y}px)`; l.removeAttribute('data-y'); }, 80 + Math.min(i, 12) * 70));
}
let periodo = { tras: false, n: 12 };
function passado(n) {
  return Array.from({ length: n }, (_, i) => {
    const m = somaMes(ymDe(hoje()), -i), r = resumo(m), nada = !r.lancamentos.length && perfil().rendas?.[m] === undefined;
    return { mes: m, nada, suposto: i > 0 && !nada && r.base > 0 && perfil().rendas?.[m] === undefined, renda: nada ? 0 : r.renda, saiu: nada ? 0 : r.gastou, saldo: nada ? 0 : r.renda - r.gastou, lanc: r.lancamentos };
  });
}
// monta o conteúdo só quando a pessoa abre
function dobra(classe, titulo, marca_, conteudo) {
  const d = document.createElement('details'); d.className = 'prev ' + classe;
  d.innerHTML = `<summary>${marca_}<span>${titulo}</span></summary>`;
  d.addEventListener('toggle', () => { if (d.open && d.children.length === 1) { conteudo(d); enche(d); } });
  return d;
}
function mesDobra(x) {
  if (periodo.tras) return dobra('mes', nomeMes(x.mes) + (x.nada ? '<small>nada anotado</small>' : `<small>${sobras(x.saldo)}</small><small>entrou ${R(x.renda)}${x.suposto ? ' (pelo salário cadastrado)' : ''}, saiu ${R(x.saiu)}</small>`), marcaMes(x.saldo), d => d.insertAdjacentHTML('beforeend', x.lanc.map(g => `<div class="linha"><span>${E(g.desc)}<small>dia ${+g.data.slice(8)}</small></span><b class="n">${g.especie === 'entrada' ? '+ ' : ''}${R(g.valor)}</b></div>`).join('') || '<p>Nada anotado.</p>'));
  return dobra('mes', nomeMes(x.mes) + `<small>${sobras(x.saldo)}</small>` + (x.menor < 0 && x.saldo >= 0 ? '<small>fica no vermelho durante o mês</small>' : '') + x.destaques.map(t => `<small class="destaque">${E(t)}</small>`).join(''), marcaMes(x.saldo), d => d.insertAdjacentHTML('beforeend', x.linhas.map(l => `<div class="linha dia"><span><b>No dia ${l.dia}</b>${l.itens.map(([n, v]) => `<small>${v > 0 ? 'entra' : 'sai'} ${E(n)}: ${R(Math.abs(v))}</small>`).join('')}<small class="fica">depois disso ${l.saldo < 0 ? 'faltam ' + R(-l.saldo) : 'ficam ' + R(l.saldo)}</small></span></div>`).join('') || '<p>Nada anotado.</p>'));
}
function listaPeriodo(cx) {
  const lista = periodo.tras ? passado(periodo.n) : previsao(periodo.n);
  cx.innerHTML = '';
  cx.className = 'prateleira';
  teto = Math.max(1, ...lista.map(x => x.saldo));
  setTimeout(() => enche(cx));
  if (periodo.n <= 24) return lista.forEach(x => cx.append(mesDobra(x)));
  const anos = {}; lista.forEach(x => (anos[x.mes.slice(0, 4)] ||= []).push(x));
  const doAno = ms => periodo.tras ? ms.reduce((t, x) => t + x.saldo, 0) : ms[ms.length - 1].saldo, tetoAnos = Math.max(1, ...Object.values(anos).map(doAno));
  Object.entries(anos).sort((a, b) => periodo.tras ? b[0] - a[0] : a[0] - b[0]).forEach(([ano, ms]) => {
    const fim = periodo.tras ? ms.reduce((t, x) => t + x.saldo, 0) : ms[ms.length - 1].saldo, n = ms.reduce((t, x) => t + (x.destaques?.length || 0), 0);
    cx.append(dobra('ano', ano + `<small>${sobras(fim)}</small><small>${q(ms.length, 'mês', 'meses')}${n ? ', ' + q(n, 'destaque', 'destaques') : ''}</small>`, marcaMes(fim, tetoAnos), d => ms.forEach(x => d.append(mesDobra(x)))));
  });
}
function futuro() {
  if (!perfil().renda && !resumo().renda) return janela(`<h2>Daqui pra frente ${ajuda('futuro')}</h2>` + dica('futuro') + semRendaHTML() + vazio('Aqui você vê quanto vai sobrar ou faltar nos próximos meses e anos.', 'Janeiro: R$ 210,00<br>Fevereiro: R$ 480,00'));
  const d = janela(`<h2>${periodo.tras ? 'O que passou' : 'Daqui pra frente'} ${ajuda('futuro')}</h2>` + dica('futuro') +
    `<div class="periodo"><button type="button" data-tras="0" aria-pressed="${!periodo.tras}">Para a frente</button><button type="button" data-tras="1" aria-pressed="${periodo.tras}">Para trás</button></div>` +
    `<label class="k">Até quando<select class="in" id="ate">${[[6, '6 meses'], [12, '1 ano'], [24, '2 anos'], [60, '5 anos']].map(([n, t]) => `<option value="${n}">${t}</option>`).join('')}<option value="outro" hidden></option><option value="escolher">Escolher o mês…</option></select></label>` +
        (periodo.tras ? '' : '<button type="button" class="paguei" data-simular>Simular sem salvar</button>') +
    '<p class="dm">O pote mais cheio é o mês que mais sobra.</p><div id="lista"></div>' + (periodo.tras ? '' : '<p class="dm">É uma previsão com o que está cadastrado hoje. Quanto mais longe, mais pode mudar. Não entra inflação, juros, rendimento nem aumento que você não cadastrou. Também não conta dinheiro que você já tinha.</p>') + '<button type="button" class="ln" data-mais>Ver mais 12 meses</button>');
  const cx = d.querySelector('#lista');
  const lista = d.querySelector('#ate');
  const refaz = () => { const o = lista.querySelector('[value=outro]'); o.textContent = periodo.n + ' meses'; lista.value = [6, 12, 24, 60].includes(periodo.n) ? String(periodo.n) : 'outro'; listaPeriodo(cx); };
  refaz();
  d.querySelectorAll('[data-tras]').forEach(b => b.onclick = () => { periodo.tras = b.dataset.tras === '1'; futuro(); });
  lista.onchange = () => {
    if (lista.value !== 'escolher') { periodo.n = +lista.value; return refaz(); }
    const sinal = periodo.tras ? -1 : 1;
    refaz();
    calMes({ valor: somaMes(ymDe(hoje()), sinal * (periodo.n - 1)), ancora: lista, hojeSempre: true, ...(periodo.tras ? { max: ymDe(hoje()) } : { min: ymDe(hoje()) }), escolhe: x => { periodo.n = Math.max(1, Math.min(1200, sinal * difMes(ymDe(hoje()), x) + 1)); refaz(); } });
  };
  d.querySelector('[data-mais]').onclick = () => { periodo.n += 12; refaz(); };
  const sim = d.querySelector('[data-simular]'); if (sim) sim.onclick = simular;
}
function simular() {
  formulario('Simular sem salvar', linha('E se eu guardar, por mês', '<input class="in" name="guardar" data-din>') + linha('E se eu fizer esta compra', '<input class="in" name="compra" data-din>') + linha('Em quantas vezes', '<input class="in" name="vezes" type="number" min="1" inputmode="numeric" placeholder="10">') + linha('Como vai pagar a compra', `<select class="in" name="meio">${opcoes('')}</select>`) + '<div id="efeito"></div>', 'Ver a diferença', f => {
    const g = centavos(f.guardar.value), c = centavos(f.compra.value), n = Math.min(1200, Math.max(1, Math.floor(+f.vezes.value) || 1));
    if (!g && !c) return 'Preencha quanto guardar ou o valor da compra.';
    const meses = Math.max(periodo.n, 12), antes = previsao(meses), com = previsao(meses, i => [...(g ? [['Guardar (simulação)', -g]] : []), ...(c && i < n ? [['Compra (simulação)', -parte(c, n, i)]] : [])]);
    const a = antes[meses - 1].saldo, b = com[meses - 1].saldo, vermelhos = com.filter(x => x.saldo < 0).length;
    f.querySelector('.erro').textContent = '';
    f.querySelector('#efeito').innerHTML = `<div class="linha"><span>Em ${nomeMes(antes[meses - 1].mes).toLowerCase()}, sem simular</span>${selo(a)}</div><div class="linha"><span>Simulando</span>${selo(b)}</div><p>Diferença: ${R(b - a)}. ${vermelhos ? q(vermelhos, 'mês fecha', 'meses fecham') + ' no vermelho.' : 'Nenhum mês fecha no vermelho.'}</p><p><b>Quer aplicar?</b> Nada foi salvo ainda.</p><button type="button" class="paguei" id="aplica">Aplicar</button>`;
    f.querySelector('#aplica').onclick = () => {
      const erro = t => f.querySelector('.erro').textContent = t, pago = f.meio.value;
      if (c && !pago) return erro('Escolha como vai pagar a compra.');
      if (g) { const e = podeGuardarSerie({ data: dataDoMes(ymDe(hoje())), valor: g, repete: 'mensal' }); if (e) return erro(e); }
      if (g) muda(novoId(), 'gasto', { desc: 'Guardar todo mês', valor: g, data: dataDoMes(ymDe(hoje())), especie: 'economia', repete: 'mensal' });
      if (c) {
        const meio = n > 1 && pago === 'credito' ? 'parcelado' : n === 1 && pago === 'parcelado' ? 'credito' : pago;
        muda(novoId(), 'gasto', { desc: 'Compra', valor: c, data: dataDoMes(ymDe(hoje())), especie: /credito|parcelado/.test(meio) ? 'cartao' : 'diario', meio, ...(n > 1 && { repete: 'parcela', vezes: n }) });
      }
      fecha(); depois(); avisa('Aplicado.');
    };
  });
}

/* ---------- ajuda, dicas e telas vazias ---------- */
const AJUDA = {
  guardado: 'O que você separou para guardar, somando os meses. Sai da sobra e não dá para guardar mais do que sobra.',
  sobra: 'É o que entra menos os gastos, o que você guardou, as contas e o que está separado nos potes. Sem o quanto entra, o Tôm não faz essa conta.',
  potes: 'Cada pote é um dinheiro separado para um assunto. Ao anotar um gasto nele, o pote baixa. Se passar, a diferença sai da sobra.',
  comprar: 'Diga o preço e o Tôm compara com o que sobra no mês. A pergunta não anota nada. Para anotar, toque em "Comprei".',
  mes: 'Mostra o que você tem no mês e o que ainda vai sair. O que resta é o dinheiro livre.',
  contas: 'São as contas que vencem todo mês, como internet e aluguel. Toque em "Paguei" quando pagar.',
  meios: 'Junta os gastos pela forma de pagamento. Assim você vê quanto foi no crédito, no débito, no Pix e no boleto.',
  lancamentos: 'Tudo o que você anotou neste mês. Toque em um item para corrigir ou apagar.',
  resumo: 'Mostra onde está o dinheiro do mês: o que já saiu, o que ainda vai sair, o que você guardou e o que sobra.',
  futuro: 'O saldo dos próximos meses e anos, levando a sobra ou a falta de um para o outro. Usa só o que você anotou.',
  adicionar: 'Escolha o tipo e preencha o valor. Para gastos, diga também como pagou. O resto é opcional.',
  role: 'Para quando tudo passa num cartão só. Anote quem pagou e de quem é, e o Tôm mostra quem cobra quem.',
  cartoes: 'Junta o que foi no crédito e no débito, separado por cartão. O Tôm guarda só o apelido, nunca o número.',
  conta: 'Aqui ficam sua conta, sua senha e seus dados. Sair e recomeçar também ficam aqui.'
};
const DICAS = {
  inicio: 'Comece pelo que quiser. O botão "+ Anotar" serve para anotar qualquer coisa.',
  resumo: 'Aqui o Tôm conta como anda o seu mês.',
  futuro: 'Toque em um mês para ver o dia a dia dele.',
  adicionar: 'Compra em várias vezes? Escolha "Parcelado" e o Tôm divide pelos meses.',
  conta: 'Pode usar a mesma conta em outro aparelho.'
};
const ajuda = k => `<details class="aj"><summary aria-label="Ajuda">?</summary><p>${AJUDA[k]}</p></details>`;
const pronto = () => baixado || !!itens.perfil; // antes disso não se grava perfil, para não passar por cima do que está na conta
const dica = k => { const d = perfil().dicas || {}; return !pronto() || d.off || d.vistas?.includes(k) ? '' : `<div class="dica"><p>${DICAS[k]}</p><button type="button" data-dica-ok="${k}">Entendi</button><button type="button" class="ln" data-dica-off>Não mostrar mais dicas</button></div>`; };
const marca = dados => { muda('perfil', 'perfil', { ...perfil(), ...dados }); depois(); };
const vazio = (texto, exemplo, botao) => `<div class="vazio"><p>${texto}</p>${exemplo ? `<div class="exemplo"><em>Exemplo</em>${exemplo}</div>` : ''}${botao || ''}</div>`;
const botao = (attr, texto) => `<button type="button" class="paguei" ${attr}>${texto}</button>`;
const semRendaHTML = () => `<p><b>Coloque quanto entra para ver quanto sobra.</b></p>${botao('data-renda', 'Colocar quanto entra')}`;
function primeirosPassos(r) {
  const p = perfil();
  if (!pronto() || p.passosOff) return '';
  const l = [['Quanto entra', r.renda > 0, 'data-renda'], ['Uma conta', vivos('conta').length > 0, 'data-nova-conta'], ['Um gasto', vivos('gasto').some(x => !['entrada', 'economia'].includes(x.dados.especie)), 'data-add'], ['Um pote', vivos('pote').length > 0, 'data-novo-pote']];
  if (l.every(x => x[1])) return '';
  return `<div class="bloco passos"><h3>Primeiros passos</h3><p>Se quiser. Nada aqui é obrigatório.</p>${l.map(([n, ok, a]) => ok ? `<span class="feito">✓ ${n}</span>` : `<button type="button" ${a}>${n}</button>`).join('')}<button type="button" class="ln" data-esconde>Esconder</button></div>`;
}

/* ---------- blocos das duas telas ---------- */
const rodape = () => `<div class="rodape"><button type="button" class="ln" data-baixar>Baixar planilha para conferir</button><button type="button" class="ln perigo-txt" data-recomecar>Recomeçar do zero</button></div>`;
const barraMes = () => {
  sessionStorage.setItem('tomapp-mes', mes);
  const dpc = $('#dpc'); if (dpc) dpc.hidden = mes !== ymDe(hoje());
  const mais = $('#dentro .mais'); if (mais) mais.textContent = mes === ymDe(hoje()) ? '+ Anotar' : '+ Anotar em ' + nomeMes(mes).split(' ')[0].toLowerCase();
  const agora = ymDe(hoje()), aviso = mes > agora ? '<p class="quando futuro"><b>Previsão.</b> É o que está cadastrado hoje.</p>' : mes < agora ? '<p class="quando">O que aconteceu neste mês.</p>' : '';
  const topo = $('#topo-mes'); if (topo) topo.innerHTML = `<div class="meses"><button type="button" class="ln" data-mes="-1" aria-label="Mês anterior">‹</button><button type="button" class="mesNome" data-calendario aria-haspopup="dialog"><b><span class="longo_">${nomeMes(mes)}</span><span class="curto">${nomeMes(mes).slice(0, 3)} ${mes.slice(0, 4)}</span></b><span aria-hidden="true">▾</span></button><button type="button" class="ln" data-mes="1" aria-label="Mês seguinte">›</button></div>`;
  return `${aviso}${mes === agora ? '' : '<p class="quando"><button type="button" class="ln" data-hojemes>Voltar para hoje</button></p>'}<div class="atalhos"><button type="button" data-ver="resumo">Como está o mês</button><button type="button" data-ver="futuro">Daqui pra frente</button><button type="button" data-ver="cartoes">Cartões</button><button type="button" data-ver="role">Rolê e viagem</button></div>`;
};
const ESPECIES = {
  entrada: ['Entrou dinheiro', 'salário, comissão, vale', '#08724a', 'Entrada'],
  saida: ['Paguei uma conta', 'luz, aluguel, internet', '#f2643d', 'Conta'],
  diario: ['Gastei', 'Pix, dinheiro ou débito', '#3867d6', 'Gasto'],
  economia: ['Guardei', 'reserva, porquinho', '#12a39a', 'Guardado'],
  cartao: ['Passei no cartão', 'compra no crédito', '#a34fc4', 'Cartão']
};
const REPETE = { mensal: 'todo mês', semanal: 'toda semana', diario: 'todo dia' };
const detalhe = g => [ 'dia ' + +g.data.slice(8),
  g.especie === 'entrada' ? 'entrada' : g.especie === 'economia' ? 'guardado' : MEIOS[g.meio] ? MEIOS[g.meio].toLowerCase() : '<em class="falta">toque para dizer como pagou</em>',
  g.cartao && nomeCartao(g.cartao) ? 'cartão ' + E(nomeCartao(g.cartao)) : '',
  g.parcela ? 'parcela ' + g.parcela + ' de ' + g.vezes + (g.termina ? ', termina em ' + curto(g.termina) : '') : '', REPETE[g.repete] || '', g.tag ? E(g.tag) : ''].filter(Boolean).join(', ');
const listaGastos = r => `<h3>Últimos movimentos ${ajuda('lancamentos')}</h3>` + (r.lancamentos.length ? r.lancamentos.map(g => `<button type="button" class="linha" data-gasto="${g.id}"><span>${E(g.desc)}<small>${detalhe(g)}</small></span><b class="n${g.especie === 'entrada' ? ' entra' : ''}">${g.especie === 'entrada' ? '+ ' : ''}${R(g.valor)}</b></button>`).join('') + '<small class="dm">Toque em um lançamento para corrigir ou apagar.</small>' : vazio('Nada anotado neste mês. Aqui aparece cada entrada e cada gasto. Para anotar um gasto, bastam o valor e como pagou.', 'Padaria, R$ 12,50, Pix', botao('data-add', 'Anotar o primeiro')));

/* ---------- cartões ---------- */
// quanto ainda vai cair, depois deste mês, das compras parceladas de um cartão
const faltaParcelas = (id, m) => vivos('gasto').map(x => x.dados).filter(g => g.repete === 'parcela' && g.cartao === id).reduce((t, g) => { for (let i = Math.max(0, difMes(g.data.slice(0, 7), m) + 1); i < g.vezes; i++) t += parte(g.valor, g.vezes, i); return t; }, 0);
function verCartoes() {
  const r = resumo(), soma = l => l.reduce((t, g) => t + g.valor, 0);
  const noCartao = r.gastos.filter(g => TEM_CARTAO.test(g.meio || ''));
  const bloco = (id, nome, gastos, contas) => {
    const por = k => soma(gastos.filter(g => g.meio === k)), aPagar = soma(contas), falta = id ? faltaParcelas(id, r.mes) : 0;
    const li = (a, v) => v ? `<div class="linha"><span>${a}</span><b class="n">${R(v)}</b></div>` : '';
    return `<div class="bloco cartao"><h3>${E(nome)}</h3><div class="linha"><span>Total no mês</span><b class="n">${R(soma(gastos))}</b></div>${li('Crédito à vista', por('credito'))}${li('Crédito parcelado', por('parcelado'))}${li('Débito', por('debito'))}${li('Contas ainda a pagar', aPagar)}${li('Parcelas dos próximos meses', falta)}${id ? `<button type="button" class="ln" data-tira-cartao="${id}">Tirar este cartão</button>` : ''}</div>`;
  };
  const meus = cartoes(), tem = id => meus.some(c => c.id === id);
  const soltos = noCartao.filter(g => !tem(g.cartao)), contasSoltas = r.contas.filter(c => !c.paga && TEM_CARTAO.test(c.meio || '') && !tem(c.cartao));
  const d = janela(`<h2>Cartões ${ajuda('cartoes')}</h2><p>${nomeMes(r.mes)}</p>` +
    (meus.length ? meus.map(c => bloco(c.id, c.nome, noCartao.filter(g => g.cartao === c.id), r.contas.filter(x => !x.paga && x.cartao === c.id && TEM_CARTAO.test(x.meio || '')))).join('') : vazio('Aqui você vê quanto foi em cada cartão. Dê um apelido para cada um e escolha o cartão ao anotar.', 'Nubank: R$ 320,00<br>Crédito à vista R$ 200,00<br>Débito R$ 120,00')) +
    (soltos.length || contasSoltas.length ? bloco('', 'Sem cartão informado', soltos, contasSoltas) + '<p class="dm">Toque no lançamento, em "Últimos movimentos", para dizer qual foi o cartão.</p>' : '') +
    '<form id="novoCartao"><label class="k">Apelido do cartão<input class="in" name="apelido" maxlength="20" autocomplete="off" placeholder="Nubank"><small class="dm">Só um apelido. Nunca o número do cartão.</small></label><p class="erro" role="alert"></p><button class="bt">Pôr cartão</button></form>');
  d.querySelector('#novoCartao').onsubmit = e => {
    e.preventDefault(); const f = e.target, nome = f.apelido.value.trim();
    const erro = nome ? erroApelido(nome) : 'Digite um apelido.'; if (erro) { f.querySelector('.erro').textContent = erro; return; }
    criaCartao(nome); depois(); verCartoes();
  };
  d.querySelectorAll('[data-tira-cartao]').forEach(b => b.onclick = () => confirmar('Tirar o cartão ' + nomeCartao(b.dataset.tiraCartao) + '?', 'Os gastos continuam anotados e passam para "Sem cartão informado".', 'Tirar', () => { muda('perfil', 'perfil', { ...perfil(), cartoes: cartoes().filter(c => c.id !== b.dataset.tiraCartao) }); depois(); }));
}

/* ---------- rolê e viagem: quem pagou, de quem é, quem cobra quem ---------- */
const EU = 'Você';
const roles = () => vivos('role').filter(x => x.dados.k === 'role').map(x => ({ id: x.id, ...x.dados }));
const doRole = (id, k) => vivos('role').filter(x => x.dados.role === id && x.dados.k === k).map(x => ({ id: x.id, ...x.dados })).flatMap(x => {
  const g = x.noMes && itens[x.noMes];
  return !g ? [x] : g.apagado ? [] : [{ ...x, valor: g.dados.valor }];
});
const gente = r => [EU, ...r.pessoas];
const doRoleAviso = id => vivos('role').some(x => x.dados.noMes === id) ? ' Ele é de um rolê e sai de lá também.' : '';
const diaBR = d => d.split('-').reverse().slice(0, 2).join('/');
// saldo de cada um (o que pagou menos a sua parte) e o menor número de acertos
function acertos(r) {
  const saldo = Object.fromEntries(gente(r).map(n => [n, 0]));
  doRole(r.id, 'item').filter(i => i.de.length).forEach(i => { saldo[i.quem] += i.valor; i.de.forEach((n, k) => saldo[n] -= parte(i.valor, i.de.length, k)); });
  doRole(r.id, 'pago').forEach(p => { saldo[p.de] += p.valor; saldo[p.para] -= p.valor; });
  const devem = Object.entries(saldo).filter(x => x[1] < 0).map(([n, v]) => [n, -v]), recebem = Object.entries(saldo).filter(x => x[1] > 0), l = [];
  for (let a = 0, b = 0; a < devem.length && b < recebem.length;) {
    const valor = Math.min(devem[a][1], recebem[b][1]);
    l.push({ de: devem[a][0], para: recebem[b][0], valor });
    devem[a][1] -= valor; recebem[b][1] -= valor;
    if (!devem[a][1]) a++; if (!recebem[b][1]) b++;
  }
  return l;
}
const semDono = id => doRole(id, 'item').filter(i => !i.de.length).reduce((t, i) => t + i.valor, 0);
const frase = a => a.de === EU ? 'Você deve ' + R(a.valor) + ' para ' + a.para : a.de + ' deve ' + R(a.valor) + ' para ' + (a.para === EU ? 'você' : a.para);
const vencido = r => r.vence && r.vence < isoDe(hoje());

const campoRole = () => roles().length ? `<label class="k">É de um rolê ou viagem? (se quiser)<select class="in" name="role"><option value="">Não</option>${roles().map(r => `<option value="${r.id}">${E(r.nome)}</option>`).join('')}</select></label>` : '';
// o gasto entra no mês de quem passou o cartão e também na divisão do rolê (dá para mudar lá)
function ligaAoRole(role, gasto, desc, valor) {
  if (!role || !itens[role] || itens[role].apagado) return;
  muda(novoId(), 'role', { k: 'item', role, desc: desc.slice(0, 40), valor, quem: EU, de: gente(itens[role].dados), noMes: gasto });
}
const abreRole = () => roles().length ? verRoles() : editarRole();
// pote do rolê: cheio com o que falta te pagarem, esvazia conforme pagam
function poteRole(jarro) {
  const l = roles(), total = l.reduce((t, r) => t + doRole(r.id, 'item').reduce((s, i) => s + i.valor, 0), 0), todos = l.flatMap(acertos), soma = f => todos.filter(f).reduce((s, x) => s + x.valor, 0);
  const falta = soma(x => x.para === EU), devo = soma(x => x.de === EU), v = falta || devo, o_que = falta ? 'falta receber' : devo ? 'falta você pagar' : total ? 'nada pendente' : 'toque para começar';
  return `<button type="button" class="po gd" data-pote="__r">${jarro('__r', '#6c4bc4', v / Math.max(1, total))}<span>Rolê e viagem</span><b class="n${R(v).length > 13 ? ' longo' : ''}">${R(v)}</b><small>${o_que}${falta && devo ? '<br>e falta você pagar ' + R(devo) : ''}${total ? '<br>gastos do grupo: ' + R(total) : ''}</small></button>`;
}
function verRoles() {
  const l = roles();
  const d = janela(`<h2>Rolê e viagem ${ajuda('role')}</h2>` + (l.length ? l.map(r => {
    const a = acertos(r), falta = a.filter(x => x.para === EU).reduce((t, x) => t + x.valor, 0), devo = a.filter(x => x.de === EU).reduce((t, x) => t + x.valor, 0), sem = semDono(r.id);
    return `<button type="button" class="linha" data-role="${r.id}"><span>${E(r.nome)}<small>${[falta && 'falta receber ' + R(falta), devo && 'falta você pagar ' + R(devo), sem && R(sem) + ' sem dono', !a.length && !sem && 'nada pendente', r.vence && a.length && (vencido(r) ? 'venceu ' : 'até ') + diaBR(r.vence)].filter(Boolean).join(', ')}</small></span><b class="n">›</b></button>`;
  }).join('') : vazio('Passou tudo num cartão só? Anote cada gasto, quem pagou e de quem é. O Tôm mostra quem cobra quem e até quando.', 'Praia: R$ 300,00, você pagou<br>Ana deve R$ 100,00 para você')) + botao('data-novo-role', 'Novo rolê ou viagem'));
  d.querySelectorAll('[data-role]').forEach(b => b.onclick = () => verRole(b.dataset.role));
  d.querySelector('[data-novo-role]').onclick = () => editarRole();
}
function editarRole(id) {
  const r = id ? itens[id].dados : { nome: '', pessoas: [], vence: '' };
  formulario(id ? 'Mudar o rolê' : 'Novo rolê ou viagem', linha('Nome', `<input class="in" name="nome" maxlength="30" value="${E(r.nome)}" placeholder="Praia" autocomplete="off">`) + linha('Quem foi junto', `<input class="in" name="pessoas" maxlength="300" value="${E(r.pessoas.join(', '))}" placeholder="Ana, Beto" autocomplete="off"><small class="dm">Separe os nomes com vírgula. Você já está incluído.</small>`) + linha('Pagar até (se quiser)', `<input class="in" type="date" name="vence" value="${r.vence}">`), 'Salvar', f => {
    const vistos = new Set([EU.toLowerCase(), 'eu']);
    const pessoas = f.pessoas.value.split(',').map(n => n.trim().slice(0, 20)).filter(n => n && !vistos.has(n.toLowerCase()) && vistos.add(n.toLowerCase()));
    if (!pessoas.length) return 'Ponha pelo menos um nome além do seu.';
    if (pessoas.length > 20) return 'Cabem até 20 pessoas.';
    if (id) {
      const presos = [...doRole(id, 'item').flatMap(i => [i.quem, ...i.de]), ...doRole(id, 'pago').flatMap(p => [p.de, p.para])];
      const some = presos.find(n => n !== EU && !pessoas.includes(n));
      if (some) return some + ' já aparece num gasto. Mude o gasto antes de tirar o nome.';
    }
    const novo = id || novoId();
    muda(novo, 'role', { ...r, k: 'role', nome: f.nome.value.trim() || 'Rolê', pessoas, vence: f.vence.value }); fecha(); depois(); verRole(novo);
  });
}
function verRole(id) {
  const r = { id, ...itens[id].dados }, itensR = doRole(id, 'item'), pagos = doRole(id, 'pago'), a = acertos(r), sem = semDono(id);
  const d = janela(`<h2>${E(r.nome)} ${ajuda('role')}</h2>` + (r.vence ? `<p class="${vencido(r) && a.length ? 'falta' : ''}">${vencido(r) && a.length ? 'Venceu em ' : 'Pagar até '}${diaBR(r.vence)}</p>` : '') +
    '<h3>Quem cobra quem</h3>' + (a.length ? a.map((x, i) => `<div class="linha"><span>${E(frase(x))}<small><button type="button" class="mini" data-pagou="${i}">Já ${x.de === EU ? 'paguei' : 'pagou'}</button>${x.de === EU ? '' : ` <button type="button" class="mini" data-lembra="${i}">Lembrar</button>`}</small></span></div>`).join('') : `<p>${itensR.length && !sem ? 'Está tudo certo.' : 'Anote os gastos para ver.'}</p>`) +
    (sem ? `<p class="falta">Falta dizer de quem é: ${R(sem)}. Toque no gasto.</p>` : '') +
    '<h3>Gastos do rolê</h3>' + itensR.map(i => `<button type="button" class="linha" data-item="${i.id}"><span>${E(i.desc)}<small>${i.quem === EU ? 'você pagou' : E(i.quem) + ' pagou'}, ${i.de.length ? 'dividido: ' + E(i.de.join(', ')) : '<em class="falta">ainda não sei de quem é</em>'}</small></span><b class="n">${R(i.valor)}</b></button>`).join('') + botao('data-novo-item', 'Anotar gasto do rolê') +
    (pagos.length ? '<h3>Já acertado</h3>' + pagos.map(p => `<div class="linha"><span>${E(p.de)} pagou para ${p.para === EU ? 'você' : E(p.para)}<small>${diaBR(p.data)} <button type="button" class="ln" data-desfaz="${p.id}">Desfazer</button>${p.noMes ? ' está no seu mês' : ''}</small></span><b class="n">${R(p.valor)}</b></div>`).join('') : '') +
    '<p class="dm">No seu mês entra só o dinheiro que passou por você: o que você pagou, e o que te pagaram.</p>' +
    '<p><button type="button" class="ln" data-muda>Mudar nomes ou data</button> <button type="button" class="ln" data-volta>Outros rolês</button></p><button type="button" class="ln perigo-txt" data-apaga>Apagar este rolê</button>');
  d.querySelector('[data-novo-item]').onclick = () => editarItem(id);
  d.querySelectorAll('[data-item]').forEach(b => b.onclick = () => editarItem(id, b.dataset.item));
  d.querySelectorAll('[data-pagou]').forEach(b => b.onclick = () => {
    const x = a[+b.dataset.pagou];
    const acerta = (mov, meio, cartao) => {
      const pago = { k: 'pago', role: id, ...x, data: isoDe(hoje()) };
      if (mov) {
        const g = novoId();
        muda(g, 'gasto', mov === 'entrada' ? { desc: (x.de + ' pagou o rolê ' + r.nome).slice(0, 60), valor: x.valor, data: pago.data, especie: 'entrada' }
          : { desc: ('Paguei ' + x.para + ' do rolê ' + r.nome).slice(0, 60), valor: x.valor, data: pago.data, pote: null, meio, ...(cartao && { cartao }) });
        pago.noMes = g;
      }
      muda(novoId(), 'role', pago); depois(); verRole(id);
    };
    if (x.de !== EU) return acerta(x.para === EU ? 'entrada' : '');
    const p = formulario('Como você pagou ' + x.para + '?', camposMeio(), 'Anotar pagamento', f => { const l = lerMeio(f); if (l.erro) return l.erro; acerta('saida', l.meio === 'parcelado' ? 'credito' : l.meio, pegaCartao(f)); });
    ligaMeio(p.querySelector('form'));
  });
  d.querySelectorAll('[data-desfaz]').forEach(b => b.onclick = () => { const g = itens[b.dataset.desfaz].dados.noMes; apagarItem(b.dataset.desfaz); if (g && itens[g] && !itens[g].apagado) apagarItem(g); verRole(id); });
  d.querySelectorAll('[data-lembra]').forEach(b => b.onclick = () => lembrar(r, a[+b.dataset.lembra]));
  d.querySelector('[data-muda]').onclick = () => editarRole(id);
  d.querySelector('[data-volta]').onclick = verRoles;
  d.querySelector('[data-apaga]').onclick = () => confirmar('Apagar o rolê ' + r.nome + '?', 'Os gastos e os acertos dele somem. O que já está no seu mês continua.', 'Apagar', () => { [...doRole(id, 'item'), ...doRole(id, 'pago')].forEach(x => apagarItem(x.id)); apagarItem(id); verRoles(); }, true);
}
function editarItem(id, item) {
  const r = { id, ...itens[id].dados }, todos = gente(r), i = item ? itens[item].dados : { desc: '', valor: 0, quem: doRole(id, 'item').pop()?.quem || EU, de: todos };
  const ligado = () => i.noMes && itens[i.noMes] && !itens[i.noMes].apagado ? itens[i.noMes].dados : null;
  const atual = ligado()?.valor ?? i.valor;
  const d = formulario(item ? 'Mudar gasto do rolê' : 'Gasto do rolê', linha('O quê (se quiser)', `<input class="in" name="desc" maxlength="40" value="${E(i.desc)}" placeholder="Mercado" autocomplete="off">`) + linha('Valor', `<input class="in" name="valor" data-din="${atual}">`) + linha('Quem pagou (de quem é o cartão)', `<select class="in" name="quem">${todos.map(n => `<option ${n === i.quem ? 'selected' : ''}>${E(n)}</option>`).join('')}</select>`) +
    `<div data-meu>${linha('Como você pagou', `<select class="in" name="meio">${opcoes(ligado()?.meio || '', 'parcelado')}</select><small class="dm">Entra inteiro no seu mês. Quando te pagarem, entra como dinheiro que voltou.</small>`)}${campoCartao(ligado()?.cartao)}</div>` +
    `<fieldset class="dequem"><legend>De quem é</legend>${todos.map(n => `<label class="op"><input type="checkbox" name="de" value="${E(n)}" ${i.de.includes(n) ? 'checked' : ''}> ${E(n)}</label>`).join('')}<p class="dm">O valor é dividido entre os marcados. Não sabe de quem é? Desmarque todos e volte depois.</p></fieldset>`, 'Salvar', f => {
    const valor = centavos(f.valor.value); if (!valor) return 'Digite o valor.';
    const meu = f.quem.value === EU, g = ligado(), parcelado = g?.repete === 'parcela';
    if (meu && !parcelado && !f.meio.value) return 'Escolha como você pagou.';
    const ec = meu ? erroCartao(f) : ''; if (ec) return ec;
    const desc = f.desc.value.trim() || 'Gasto', novo = { k: 'item', role: id, desc, valor, quem: f.quem.value, de: [...f.querySelectorAll('[name=de]:checked')].map(c => c.value) };
    if (!meu && g && !f.dataset.ciente) { f.dataset.ciente = '1'; return 'Isso tira este gasto do seu mês' + (parcelado ? ', com todas as parcelas' : '') + '. Toque em Salvar de novo para confirmar.'; }
    const chave = item || novoId();
    if (meu) {
      const gid = g ? i.noMes : novoId(), meio = f.meio.value || g?.meio, cartao = parcelado ? g.cartao : TEM_CARTAO.test(meio || '') ? pegaCartao(f) : '';
      novo.noMes = gid; muda(chave, 'role', novo);
      muda(gid, 'gasto', { ...(g || { data: isoDe(hoje()), pote: null }), ...((!g || desc !== i.desc) && { desc: (desc + ' (rolê ' + r.nome + ')').slice(0, 60) }), valor, meio, cartao });
    } else { muda(chave, 'role', novo); if (g) apagarItem(i.noMes); }
    fecha(); depois(); verRole(id);
  });
  const f = d.querySelector('form'), ve = () => f.querySelector('[data-meu]').hidden = f.quem.value !== EU || ligado()?.repete === 'parcela';
  f.quem.addEventListener('change', ve); ve(); ligaCartao(f);
  if (!item) return;
  f.insertAdjacentHTML('beforeend', '<button type="button" class="ln perigo-txt" id="ap">Apagar este gasto</button>');
  d.querySelector('#ap').onclick = () => {
    const g = ligado() && i.noMes;
    confirmar('Apagar este gasto?', g ? 'Ele sai do rolê e também do seu mês' + (ligado().repete === 'parcela' ? ', com todas as parcelas.' : '.') : 'Ele sai do rolê.', 'Apagar', () => { apagarItem(item); if (g) apagarItem(g); verRole(id); }, true);
  };
}

// o Tôm não manda nada sozinho: a pessoa revê o texto e escolhe para quem mandar
function lembrar(r, a) {
  const texto = `Oi, ${a.de}! Do rolê "${r.nome}", ficou ${R(a.valor)} para você pagar ${a.para === EU ? 'para mim' : 'para ' + a.para}${r.vence ? ' até ' + diaBR(r.vence) : ''}. Quando puder, me avisa. Valeu!`;
  const d = janela(`<h2>Lembrar ${E(a.de)}</h2><label class="k">Mensagem<textarea class="in" id="msg" rows="5">${E(texto)}</textarea></label><p class="dm">O Tôm não manda nada sozinho. Você escolhe o contato e envia.</p><a class="paguei" id="zap" target="_blank" rel="noopener noreferrer">Abrir no WhatsApp</a> <button type="button" class="ln" id="cop">Copiar mensagem</button><p><button type="button" class="ln" id="vt">Voltar ao rolê</button></p>`);
  const m = d.querySelector('#msg'), poe = () => d.querySelector('#zap').href = 'https://wa.me/?text=' + encodeURIComponent(m.value);
  m.oninput = poe; poe();
  d.querySelector('#cop').onclick = async () => { try { await navigator.clipboard.writeText(m.value); } catch { m.select(); document.execCommand('copy'); } d.querySelector('#cop').textContent = 'Copiada ✓'; };
  d.querySelector('#vt').onclick = () => verRole(r.id);
}

/* ---------- calendário de meses, o mesmo em todo lugar ---------- */
const CURTOS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
function calMes({ valor, ancora, min = '', max = '', hojeSempre = false, escolhe }) {
  let d = $('#cal');
  if (!d) { d = document.createElement('dialog'); d.id = 'cal'; d.setAttribute('aria-label', 'Escolher o mês'); document.body.append(d); }
  const agora = ymDe(hoje()), aberto = valor || agora;
  let ano = +aberto.slice(0, 4), anos = false, pagina = ano - 5;
  const fora = x => (min && x < min) || (max && x > max);
  const pronto_ = x => { d.close(); escolhe(x); };
  const marcado = x => doMes(x).length ? (x > agora ? ['previsto', 'previsto'] : ['anotado', 'com anotação']) : x > agora && resumo(x).contas.length ? ['previsto', 'previsto'] : ['', ''];
  const desenhaCal = foco => {
    d.innerHTML = `<div class="calin"><div class="calTopo"><button type="button" data-anda="-1" aria-label="${anos ? 'Anos anteriores' : 'Ano anterior'}">‹</button><button type="button" data-ano aria-label="Escolher o ano">${anos ? pagina + ' a ' + (pagina + 11) : ano + ' ▾'}</button><button type="button" data-anda="1" aria-label="${anos ? 'Anos seguintes' : 'Ano seguinte'}">›</button></div><div class="calGrade">` +
      (anos ? Array.from({ length: 12 }, (_, k) => pagina + k).map(y => `<button type="button" data-y="${y}" class="${y === +agora.slice(0, 4) ? 'hoje' : ''}" aria-pressed="${y === ano}">${y}</button>`).join('')
        : CURTOS.map((n, k) => { const x = ano + '-' + dois(k + 1), [c, dito] = marcado(x); return `<button type="button" data-m="${x}" class="${x === agora ? 'hoje ' : ''}${c}" aria-pressed="${x === aberto}" aria-label="${nomeMes(x)}${x === agora ? ', mês atual' : ''}${dito ? ', ' + dito : ''}" ${fora(x) ? 'disabled' : ''}>${n}</button>`; }).join('')) +
      `</div>${!anos && (hojeSempre ? false : aberto !== agora) && !fora(agora) ? '<button type="button" class="paguei" data-hj>Voltar para hoje</button>' : ''}</div>`;
    d.querySelectorAll('[data-anda]').forEach(b => b.onclick = () => { if (anos) pagina += 12 * +b.dataset.anda; else ano += +b.dataset.anda; desenhaCal(`[data-anda="${b.dataset.anda}"]`); });
    d.querySelector('[data-ano]').onclick = () => { anos = !anos; pagina = ano - 5; desenhaCal(anos ? `[data-y="${ano}"]` : '[data-ano]'); };
    d.querySelectorAll('[data-y]').forEach(b => b.onclick = () => { ano = +b.dataset.y; anos = false; desenhaCal('[data-m]:not(:disabled)'); });
    d.querySelectorAll('[data-m]').forEach(b => b.onclick = () => pronto_(b.dataset.m));
    const h = d.querySelector('[data-hj]'); if (h) h.onclick = () => pronto_(agora);
    d.querySelector(foco)?.focus();
  };
  // setas do teclado andam pela grade de 3 colunas
  d.onkeydown = e => {
    const passo = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 }[e.key], l = [...d.querySelectorAll('.calGrade button')], k = l.indexOf(document.activeElement);
    if (passo && k >= 0) { e.preventDefault(); l[k + passo]?.focus(); }
  };
  d.onclick = e => { e.stopPropagation(); if (e.target === d) d.close(); };
  d.style.top = d.style.left = '';
  d.showModal(); desenhaCal(`[data-m="${aberto}"]`);
  d.onclick = e => { if (e.target === d) d.close(); };
  if (ancora && matchMedia('(min-width:700px)').matches) {
    const r = ancora.getBoundingClientRect();
    d.style.left = Math.max(8, Math.min(innerWidth - d.offsetWidth - 8, r.left + r.width / 2 - d.offsetWidth / 2)) + 'px';
    d.style.top = Math.max(8, Math.min(innerHeight - d.offsetHeight - 8, r.bottom + 6)) + 'px';
  }
}
const campoMes = (nome, val = '', min = '') => `<button type="button" class="in escolheMes" data-campo="${nome}" data-min="${min}">${val ? nomeMes(val) : 'Escolher o mês'} ▾</button><input type="hidden" name="${nome}" value="${val}">`;
function abreCampoMes(b) {
  const i = b.nextElementSibling;
  calMes({ valor: i.value, ancora: b, min: b.dataset.min, escolhe: x => { i.value = x; b.textContent = nomeMes(x) + ' ▾'; i.dispatchEvent(new Event('input', { bubbles: true })); b.focus(); } });
}

/* ---------- Adicionar ---------- */
function adicionar() {
  const d = janela(`<h2>O que aconteceu? ${ajuda('adicionar')}</h2>` + dica('adicionar') + '<div class="tipos">' + Object.entries(ESPECIES).map(([k, [n, ex, cor]]) => `<button type="button" data-especie="${k}" style="--c:${cor}"><b>${n}</b><small>${ex}</small></button>`).join('') + '</div>');
  d.querySelectorAll('[data-especie]').forEach(b => b.onclick = () => lancar(b.dataset.especie));
}
// "Dá pra comprar?": só calcula. Nada é gravado aqui.
function respostaCompra(valor, poteId) {
  const r = resumo(ymDe(hoje())), p = r.potes.find(x => x.id === poteId);
  if (p) {
    const fica = p.resta - valor, sobra = r.livre - Math.max(0, -fica);
    const tom = sobra < 0 ? 'nao' : fica < 0 || fica < p.limite / 5 ? 'aperta' : 'sim';
    const frase = fica >= 0 ? `Sobrariam ${R(fica)} no pote ${p.nome}.` : `Faltariam ${R(-fica)} no pote ${p.nome}.`;
    return { tom, frase: frase + (sobra < 0 ? ` No mês faltariam ${R(-sobra)}.` : ` No mês sobrariam ${R(sobra)}.`), agora: p.resta / Math.max(1, p.limite), depois: fica / Math.max(1, p.limite), cor: p.cor };
  }
  const sobra = r.livre - valor, base = Math.max(1, r.renda);
  return { tom: sobra < 0 ? 'nao' : sobra < 10000 ? 'aperta' : 'sim', frase: sobra < 0 ? `Faltariam ${R(-sobra)} no mês.` : `Sobrariam ${R(sobra)} no mês.`, agora: r.livre / base, depois: sobra / base, cor: '#e23d80' };
}
function poteCompra(x) {
  const y = f => 200 - Math.max(0, Math.min(1, f)) * 150, v = 'M30 34H110C126 46 130 56 130 72V178Q130 200 108 200H32Q10 200 10 178V72C10 56 14 46 30 34Z';
  return `<svg class="jar compra" viewBox="0 0 140 212" aria-hidden="true"><defs><clipPath id="vcompra"><path d="${v}"/></clipPath></defs><g clip-path="url(#vcompra)"><rect width="140" height="212" fill="#fff"/><rect y="${y(x.agora)}" width="140" height="212" fill="${x.cor}"/></g><path d="${v}" fill="none" stroke="#14305c" stroke-width="4"/><rect x="30" y="14" width="80" height="20" rx="6" fill="${x.cor}" stroke="#14305c" stroke-width="4"/><line class="marca" x1="4" x2="136" y1="${Math.min(188, y(x.depois))}" y2="${Math.min(188, y(x.depois))}" stroke="#14305c" stroke-width="4" stroke-dasharray="9 7"/></svg>`;
}
function daPraComprar() {
  if (!resumo(ymDe(hoje())).renda) return janela('<h2>Dá pra comprar?</h2>' + semRendaHTML());
  const potes = resumo(ymDe(hoje())).potes;
  const d = janela(`<h2>Dá pra comprar? ${ajuda('comprar')}</h2><form novalidate>${linha('Quanto custa', '<input class="in grande" name="valor" data-din>')}${linha('De qual pote', `<select class="in" name="pote"><option value="">Da sobra (sem pote)</option>${potes.map(p => `<option value="${p.id}">${E(p.nome)}</option>`).join('')}</select>`)}</form><p class="dm">Conta como compra à vista.</p><div id="resp" role="status"></div><p><button type="button" class="bt" data-comprei hidden>Comprei, anotar</button> <button type="button" class="ln" data-fecha>Agora não</button></p>`);
  campos(d);
  const f = d.querySelector('form'), resp = d.querySelector('#resp'), comprei = d.querySelector('[data-comprei]');
  const ve = () => {
    const valor = centavos(f.valor.value);
    comprei.hidden = !valor;
    if (!valor) return resp.innerHTML = '';
    const x = respostaCompra(valor, f.pote.value);
    resp.innerHTML = `${poteCompra(x)}<p class="dm">A linha mostra onde o pote fica depois da compra.</p><p class="resposta ${x.tom}"><strong>${{ sim: 'Dá, sim.', aperta: 'Dá, mas aperta.', nao: 'Hoje não.' }[x.tom]}</strong>${E(x.frase)}</p>`;
  };
  f.oninput = f.onchange = ve;
  f.onsubmit = e => e.preventDefault();
  comprei.onclick = () => {
    const valor = centavos(f.valor.value), pote = f.pote.value;
    d.close();
    if (mes !== ymDe(hoje())) { mes = ymDe(hoje()); sessionStorage.setItem('tomapp-mes', mes); desenha(); } // anota no mês de hoje, o mesmo da resposta
    lancar('diario');
    const n = $('#jan form'); n.valor.poe(valor); if (n.pote) { n.pote.value = pote; if (pote) n.pote.closest('details').open = true; }
  };
}
function lancar(especie) {
  const gasta = !['entrada', 'economia'].includes(especie), cartao = especie === 'cartao', potes = resumo().potes;
  const repetir = [['', 'Não repete'], ...(cartao ? [] : [['mensal', 'Todo mês'], ['semanal', 'Toda semana'], ['diario', 'Todo dia']]), ...(gasta ? [['parcelado', 'Parcelado (divide o valor)']] : [])];
  const ateHTML = `<div data-rep hidden>${campoAte()}</div>`;
  const abertas = especie === 'saida' ? resumo().contas.filter(c => !c.paga) : [];
  const op = lista => lista.map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
  const d = formulario(ESPECIES[especie][0],
    (abertas.length ? linha('Qual conta', `<select class="in" name="qual"><option value="">Outra, que não está na lista</option>${abertas.map(c => `<option value="${c.id}">${E(c.nome)}, ${R(c.valor)}</option>`).join('')}</select>`) : '') +
    linha('Valor', `<input class="in grande" name="valor" data-din>`) +
    linha('Descrição (se quiser)', `<input class="in" name="desc" maxlength="60" placeholder="${{ entrada: 'Salário', saida: 'Aluguel', diario: 'Padaria', economia: 'Reserva', cartao: 'Tênis' }[especie]}">`) +
    (gasta && !cartao ? linha('Como pagou', `<select class="in" name="meio">${opcoes('')}</select><small class="dm">Serve para separar crédito, débito, Pix e boleto.</small>`) : '') + (gasta ? campoCartao() : '') +
    (cartao ? linha('Em quantas vezes?', `<select class="in" name="repete">${op([['', 'À vista'], ['parcelado', 'Parcelado']])}</select>`) : '') +
    `<label class="k vezes" hidden>Em quantas parcelas<input class="in" name="vezes" type="number" min="2" inputmode="numeric"></label><p class="previa" hidden></p>` +
    (especie === 'saida' ? '<p class="dm">Fatura do cartão: se você já anotou as compras, não anote a fatura.</p>' : '') +
    '<details class="mais_"><summary>Mais opções</summary>' +
    linha('Data', `<input class="in" name="data" type="date" value="${dataDoMes(mes)}">`) +
    (cartao ? '' : linha('Repete', `<select class="in" name="repete">${op(repetir)}</select>`)) + ateHTML +
    (gasta ? campoRole() : '') +
    (gasta && potes.length ? linha('Pote', `<select class="in" name="pote"><option value="">Nenhum</option>${potes.map(p => `<option value="${p.id}">${E(p.nome)}</option>`).join('')}</select>`) : '') +
    (cartao ? '<label class="op"><input type="checkbox" name="fatura"> É o total da fatura</label><p class="dm">Se usar o total, não anote também as compras dela, para não contar duas vezes.</p>' : '') +
    linha('Etiqueta (se quiser)', '<input class="in" name="tag" maxlength="20" placeholder="viagem">') + '</details>',
    'Anotar', f => {
      const valor = centavos(f.valor.value); if (!valor) return 'Digite o valor.';
      const data = f.data.value || dataDoMes(mes);
      let meio = cartao ? 'credito' : gasta ? f.meio.value : '', repete = f.repete.value;
      if (gasta && !meio) return 'Escolha como pagou.';
      const ec = gasta ? erroCartao(f) : ''; if (ec) return ec;
      if (meio === 'parcelado') repete = 'parcelado';
      if (repete === 'parcelado' && (meio === 'credito' || cartao)) meio = 'parcelado';
      const vezes = repete === 'parcelado' ? Math.floor(+f.vezes.value) : 1;
      if (repete === 'parcelado' && !(vezes >= 2 && vezes <= 1200)) return 'Diga em quantas parcelas, de 2 a 1200.';
      const rep = repete && repete !== 'parcelado';
      if (rep && f.fimTipo.value && !f.ateMes.value) return 'Escolha até qual mês.';
      const ate = rep && f.fimTipo.value ? f.ateMes.value : '';
      if (ate && ate < data.slice(0, 7)) return 'O fim não pode ser antes do começo.';
      if (especie === 'economia') { const e = podeGuardarSerie({ data, valor, ...(repete && { repete }), ...(ate && { ate: ate + '-' + dois(ultimoDia(ate)) }) }); if (e) return e; }
      const desc = f.desc.value.trim() || (f.fatura?.checked ? 'Fatura do cartão' : ESPECIES[especie][3]), tag = f.tag.value.trim();
      const cartao_ = gasta ? pegaCartao(f, cartao) : '';
      const novaConta = novoId();
      const base = { desc, data, especie, ...(gasta && { meio, pote: f.pote?.value || null }), ...(cartao_ && { cartao: cartao_ }), ...(tag && { tag }) };
      if (cartao || !gasta) {} else if (meio !== 'parcelado') localStorage.setItem('tomapp-meio', meio);
      const paga = f.qual?.value && abertas.find(c => c.id === f.qual.value);
      if (paga && data.slice(0, 7) !== mes) return 'O pagamento desta conta fica no mês que está aberto.';
      if (paga) muda('c-' + paga.id + '-' + mes, 'gasto', { desc: paga.nome, valor, data, pote: null, conta: paga.id, meio, ...(cartao_ && { cartao: cartao_ }) });
      else if (especie === 'saida' && repete === 'mensal') muda(novaConta, 'conta', { nome: desc.slice(0, 40), valor, dia: +data.slice(8), desde: data.slice(0, 7), meio, ...(cartao_ && { cartao: cartao_ }), ...(ate && { ate }) }); // vira conta do mês
      if (paga) {} else if (especie === 'saida' && repete === 'mensal') muda('c-' + novaConta + '-' + data.slice(0, 7), 'gasto', { desc: desc.slice(0, 40), valor, data, pote: null, conta: novaConta, meio, ...(cartao_ && { cartao: cartao_ }) }); // e este mês já fica pago
      else {
        const g = novoId();
        muda(g, 'gasto', vezes > 1 ? { ...base, valor, repete: 'parcela', vezes } : { ...base, valor, ...(repete && { repete }), ...(ate && { ate: ate + '-' + dois(ultimoDia(ate)) }) });
        if (gasta && (vezes > 1 || !repete)) ligaAoRole(f.role?.value, g, desc, valor);
      }
      if (!paga) mes = data.slice(0, 7); fecha(); depois(); avisa(especie === 'saida' && repete === 'mensal' ? 'Anotado como pago neste mês. Ela volta nos próximos.' : vezes > 1 ? vezes + ' parcelas anotadas.' : 'Anotado.');
    });
  const f = d.querySelector('form'), previa = f.querySelector('.previa');
  const some = () => { const rl = f.role?.closest('label'); if (rl) rl.hidden = !!f.qual?.value || (!!f.repete.value && f.repete.value !== 'parcelado'); };
  f.addEventListener('change', some);
  if (f.qual) f.qual.addEventListener('change', () => {
    const c = abertas.find(c => c.id === f.qual.value);
    ['repete', 'data', 'pote', 'role'].forEach(n => { const x = f[n]?.closest('label'); if (x && n !== 'data') x.hidden = !!c; });
    if (c) { f.repete.value = ''; f.desc.value = c.nome; f.valor.poe(c.valor); if (MEIOS[c.meio] && c.meio !== 'parcelado') f.meio.value = c.meio; }
    const parc = f.meio?.querySelector('[value=parcelado]');
    if (parc) { parc.hidden = parc.disabled = !!c; if (c && f.meio.value === 'parcelado') f.meio.value = ''; }
  });
  let auto = false;
  const atualiza = () => {
    if (f.meio && f.meio.value !== 'parcelado' && auto) { auto = false; f.repete.value = ''; }
    const parc = f.repete.value === 'parcelado' || f.meio?.value === 'parcelado', v = centavos(f.valor.value), n = Math.floor(+f.vezes.value);
    if (f.meio?.value === 'parcelado') { f.repete.value = 'parcelado'; auto = true; }
    const pt = f.pote?.closest('label'); if (pt) pt.hidden = !!f.qual?.value || (especie === 'saida' && f.repete.value === 'mensal');
    f.querySelector('.vezes').hidden = !parc; previa.hidden = !(parc && v && n >= 2 && n <= 1200);
    if (!previa.hidden) previa.textContent = n + ' parcelas de ' + R(parcelas(v, n)[0]) + ', uma por mês.';
  };
  f.addEventListener('input', atualiza); f.addEventListener('change', atualiza); ligaAte(f); ligaCartao(f, cartao);
  f.addEventListener('change', () => f.querySelector('[data-rep]').hidden = !f.repete.value || f.repete.value === 'parcelado');
}
function editarSerie(id, data) {
  const g = itens[id].dados, gasta = !['entrada', 'economia'].includes(g.especie), parc = g.repete === 'parcela';
  const d = formulario(parc ? 'Corrigir o parcelado' : 'Corrigir o que se repete',
    `<p>${parc ? g.vezes + ' parcelas, termina em ' + curto(somaMes(g.data.slice(0, 7), g.vezes - 1)) + '.' : 'Repete ' + REPETE[g.repete] + '. Mudar o valor vale do mês em uso em diante. O nome e a forma de pagamento valem para todas as vezes.'}</p>` +
    linha('Descrição', `<input class="in" name="desc" maxlength="60" value="${E(g.desc)}">`) + linha(parc ? 'Valor total' : 'Valor a partir de ' + nomeMes(mes).toLowerCase(), `<input class="in" name="valor" data-din="${parc ? g.valor : valorEm(g, mes)}">`) +
    (gasta && !parc ? linha('Como pagou', `<select class="in" name="meio">${opcoes(g.meio, 'parcelado')}</select>`) : '') + (gasta ? campoCartao(g.cartao) : '') + (parc ? '' : campoAte(g.ate) + listaMudas(g.mudas) + campoMuda()), 'Salvar', f => {
    const ec = erroCartao(f); if (ec) return ec;
    const valor = centavos(f.valor.value); if (!valor) return 'Digite o valor.';
    if (f.meio && !f.meio.value) return 'Escolha como pagou.';
    const mu = parc ? {} : lerMuda(f, g.mudas); if (mu.erro) return mu.erro;
    if (f.fimTipo?.value && !f.ateMes.value) return 'Escolha até qual mês.';
    const cor = parc ? { valor } : corrige(g, g.data.slice(0, 7), valor);
    const mudas = { ...(cor.mudas || g.mudas), ...(mu.mudas && { [f.desdeMes.value]: mu.mudas[f.desdeMes.value] }) };
    const novo = { ...g, ...(gasta && { cartao: pegaCartao(f, parc) }), desc: f.desc.value.trim() || g.desc, ...cor, ...(f.meio && { meio: f.meio.value }), ...(Object.keys(mudas).length && { mudas }), ...(!parc && { ate: f.fimTipo.value ? f.ateMes.value + '-' + dois(ultimoDia(f.ateMes.value)) : undefined }) };
    const aumentou = valor > valorEm(g, mes) || mu.mudas || (g.ate && (!novo.ate || novo.ate > g.ate));
    if (g.especie === 'economia' && aumentou) { const e = podeGuardarSerie(novo, id); if (e) return e; }
    muda(id, 'gasto', novo); fecha(); depois();
  });
  ligaAte(d.querySelector('form')); ligaCartao(d.querySelector('form'), parc);
  ligaTirar(d, g.mudas, mudas => muda(id, 'gasto', { ...g, mudas }));
  d.querySelector('form').insertAdjacentHTML('beforeend', (parc ? '' : '<button type="button" class="ln" id="pa">Parar de repetir a partir deste dia</button><br>') + `<button type="button" class="ln perigo-txt" id="ap">Apagar ${parc ? 'todas as parcelas' : 'todas as vezes'}</button>`);
  const antes = new Date(Date.parse(data) - 864e5).toISOString().slice(0, 10);
  const p = d.querySelector('#pa'); if (p) p.onclick = () => confirmar('Parar de repetir?', 'Deste dia em diante não aparece mais. O que passou continua anotado.', 'Parar', () => { muda(id, 'gasto', { ...g, ate: antes }); depois(); });
  d.querySelector('#ap').onclick = () => confirmar(parc ? 'Apagar todas as parcelas?' : 'Apagar todas as vezes?', g.desc + ' some de todos os meses.' + doRoleAviso(id), 'Apagar', () => apagarItem(id), true);
}

function listaContas(r) {
  const agora = ymDe(hoje()), dia = hoje().getDate();
  const quando = c => c.paga ? 'paga' : !c.dia ? 'sem dia marcado' : mes < agora || (mes === agora && c.dia < dia) ? 'venceu dia ' + c.dia : mes === agora && c.dia === dia ? 'vence hoje' : 'vence dia ' + c.dia;
  if (!r.contas.length) return `<h3>Contas do mês ${ajuda('contas')}</h3>` + vazio('Guarde aqui o que vence todo mês, para não esquecer. Preencha o valor e, se quiser, o nome e o dia.', 'Internet, R$ 99,90, dia 10', botao('data-nova-conta', 'Colocar uma conta'));
  return `<h3>Contas do mês ${ajuda('contas')}</h3>` + r.contas.map(c => `<div class="linha ${quando(c).startsWith('venceu') ? 'atraso' : ''}"><button type="button" class="ln" data-conta="${c.id}">${E(c.nome)}<small>${quando(c)}${MEIOS[c.meio] ? ', ' + MEIOS[c.meio].toLowerCase() : ''}</small></button><b class="n">${R(c.valorMes)}</b>${c.paga ? `<button type="button" class="ln" data-gasto="c-${c.id}-${mes}">Corrigir</button>` : `<button type="button" class="paguei" data-pagar="${c.id}">Paguei</button>`}</div>`).join('') + '<button type="button" class="ln" data-nova-conta>+ Conta do mês</button>';
}
function cliques(e) {
  const b = e.target.closest('[data-mes],[data-gasto],[data-conta],[data-pagar],[data-nova-conta],[data-renda],[data-minha],[data-mudar-pote],[data-add],#app [data-ver],[data-novo-pote],[data-esconde],[data-dica-ok],[data-dica-off],[data-baixar],[data-recomecar],[data-calendario],[data-hojemes],[data-campo]'); if (!b) return;
  const d = b.dataset;
  if ('calendario' in d) return calMes({ valor: mes, ancora: b, escolhe: x => { mes = x; desenha(); $('#app [data-calendario]')?.focus(); } });
  if ('hojemes' in d) { mes = ymDe(hoje()); return desenha(); }
  if ('campo' in d) return abreCampoMes(b);
  if ('baixar' in d) return baixar();
  if ('recomecar' in d) return recomecar();
  if (d.mes) { mes = somaMes(mes, +d.mes); desenha(); }
  else if ('add' in d) adicionar();
  else if ('novoPote' in d) editarPote();
  else if ('esconde' in d) marca({ passosOff: true });
  else if ('dicaOk' in d || 'dicaOff' in d) { const x = perfil().dicas || {}; b.closest('.dica').remove(); marca({ dicas: { off: 'dicaOff' in d, vistas: [...(x.vistas || []), d.dicaOk].filter(Boolean) } }); }
  else if (d.ver) d.ver === 'resumo' ? resumoDoMes() : d.ver === 'cartoes' ? verCartoes() : d.ver === 'role' ? verRoles() : futuro();
  else if (d.gasto?.includes('@')) editarSerie(...d.gasto.split('@'));
  else if (d.gasto) editarGasto(d.gasto);
  else if (d.mudarPote) editarPote(d.mudarPote);
  else if (d.conta) editarConta(d.conta);
  else if (d.pagar) pagarConta(d.pagar);
  else if ('novaConta' in d) editarConta();
  else if ('renda' in d) editarRenda();
  else minhaConta();
}

/* ---------- primeiro acesso: 3 passos ---------- */
let passo = 0;
function guia() {
  const g = $('#guia');
  const cabeca = t => `<p class="dm">Passo ${passo} de 3</p><h1>${t}</h1>`;
  const pular = `<button type="button" class="ln" data-pula>Pular por agora</button><button type="button" class="ln" data-pula-tudo>Pular tudo e conhecer o Tôm</button>`;
  if (passo === 1) g.innerHTML = cabeca('Quanto entra por mês?') + `<form><label class="k">Salário e outras entradas<input class="in" name="valor" data-din><small class="dm">Com isso o Tôm mostra quanto sobra.</small></label><p class="erro" role="alert"></p><button class="bt">Continuar</button>${pular}</form>`;
  else if (passo === 2) {
    const r = resumo();
    g.innerHTML = cabeca('Quais contas vencem todo mês?') + r.contas.map(c => `<div class="linha"><span>${E(c.nome)}<small>${c.dia ? 'dia ' + c.dia : 'sem dia marcado'}</small></span><b class="n">${R(c.valor)}</b></div>`).join('') +
      `<form><label class="k">Nome<input class="in" name="nome" maxlength="40" placeholder="Internet"></label><label class="k">Valor<input class="in" name="valor" data-din></label><label class="k">Vence no dia (se quiser)<input class="in" name="dia" type="number" min="1" max="31" inputmode="numeric"></label><label class="k">Como é paga (se quiser)<select class="in" name="meio">${opcoes('', 'parcelado')}</select></label><p class="erro" role="alert"></p><button class="bt">Salvar conta</button>${r.contas.length ? '<button type="button" class="ln" data-pula>Continuar</button><button type="button" class="ln" data-pula-tudo>Pular tudo e conhecer o Tôm</button>' : pular}</form>`;
  } else g.innerHTML = cabeca(window.TOM_PASSO3 || 'Quanto separar em cada pote?') + '<form>' + ['Mercado', 'Transporte', 'Lazer'].map(n => `<label class="k">${n}<input class="in" name="${n}" data-din></label>`).join('') + `<p>Pode deixar em R$ 0,00 o que não quiser criar.</p><p class="erro" role="alert"></p><button class="bt">Pronto</button>${pular}</form>`;
  campos(g);
  const f = g.querySelector('form'), erro = t => f.querySelector('.erro').textContent = t;
  if (f.Mercado && f.querySelector('.erro')) avisaPotes(f, () => ['Mercado', 'Transporte', 'Lazer'].reduce((t, n) => t + centavos(f[n].value), 0));
  const vai = n => { passo = n; if (n > 3) { passo = 0; marca({ guiado: true }); } else marca({ passo: n }); };
  g.querySelectorAll('[data-pula]').forEach(b => b.onclick = () => vai(passo + 1));
  g.querySelectorAll('[data-pula-tudo]').forEach(b => b.onclick = () => vai(4));
  f.onsubmit = e => {
    e.preventDefault();
    if (passo === 1) { const v = centavos(f.valor.value); if (!v) return erro('Digite um valor ou toque em "Pular por agora".'); passo = 2; muda('perfil', 'perfil', { ...perfil(), passo: 2 }); definirRenda(v); }
    else if (passo === 2) { const v = centavos(f.valor.value); if (!v) return erro('Digite o valor da conta ou toque em "Pular por agora".'); salvarConta(null, f.nome.value.trim() || 'Conta', v, +f.dia.value, f.meio.value); guia(); }
    else { for (const n of ['Mercado', 'Transporte', 'Lazer']) { const v = centavos(f[n].value); if (v) salvarPote(null, n, v); } vai(4); }
  };
}

/* ---------- desenho ---------- */
function desenha() {
  atualizaCartoes();
  if (!S) return;
  const p = perfil();
  if (p.guiado) passo = 0;
  else if (baixado && !passo) passo = p.passo || (p.renda ? 2 : 1);
  $('#topo-conta').hidden = false;
  $('#rede').hidden = !(semRede || (pendentes.size && !navigator.onLine));
  $('#rede').textContent = pendentes.size ? 'Aguardando internet. O que você anotou está guardado aqui.' : 'Sem internet.';
  $('#guia').hidden = !passo; $('#dentro').hidden = !!passo;
  if (passo) { if ($('#guia').dataset.passo != passo) { $('#guia').dataset.passo = passo; guia(); } }
  else {
    const r = resumo();
    desenhaTela(r);
    document.querySelectorAll('#dentro [data-aj]').forEach(x => { if (!x.firstChild) x.innerHTML = ajuda(x.dataset.aj); });
    const d = $('#dica'), p1 = $('#passos'), passos_ = primeirosPassos(r); if (d) d.innerHTML = p1 && passos_ ? '' : dica('inicio'); if (p1) p1.innerHTML = passos_;
  }
}

/* ---------- entrar, criar conta, senha ---------- */
const conviteDoLink = () => (new URLSearchParams(location.search).get('convite') || '').trim().toUpperCase().slice(0, 12);
function formEntrada(modo = 'entrar', aviso = '') {
  const caixaF = $('#porta');
  const T = { entrar: [window.TOM_TITULO, 'Entrar'], criar: ['Criar conta', 'Criar conta'], esqueci: ['Esqueci a senha', 'Enviar o link'], nova: ['Senha nova', 'Salvar senha'] }[modo];
  const senha = (nome, rotulo, ac) => `<div class="k"><label for="${nome}">${rotulo}</label><input class="in" id="${nome}" name="${nome}" type="password" autocomplete="${ac}" required><button type="button" class="ver" data-ver>Mostrar</button></div>`;
  caixaF.innerHTML = `<form novalidate><h1>${T[0]}</h1>
    ${modo === 'criar' ? '<div class="k"><label for="nome">Como posso te chamar?</label><input class="in" id="nome" name="nome" maxlength="30" autocomplete="given-name"></div><div class="k"><label for="convite">Código do convite</label><input class="in" id="convite" name="convite" maxlength="12" autocomplete="off" autocapitalize="characters" placeholder="TOM-000000" value="' + E(conviteDoLink()) + '" required><p class="q">Quem te convidou manda o código.</p></div>' : ''}
    ${modo !== 'nova' ? '<div class="k"><label for="email">E-mail</label><input class="in" id="email" name="email" type="email" autocomplete="email" required></div>' : ''}
    ${modo === 'entrar' ? senha('senha', 'Senha', 'current-password') : ''}
    ${modo === 'criar' || modo === 'nova' ? senha('senha', 'Senha (pelo menos 8 caracteres)', 'new-password') + senha('senha2', 'Repita a senha', 'new-password') : ''}
    ${modo === 'entrar' || modo === 'criar' ? `<div class="o"><label><input type="checkbox" name="lembrar"> Continuar conectado</label>${modo === 'entrar' ? '<button type="button" class="ln" data-modo="esqueci">Esqueci a senha</button>' : ''}</div><p class="av" hidden>Marque só em aparelho seu.</p>` : ''}
    <p class="erro" role="alert">${E(aviso)}</p><button class="bt">${T[1]}</button>
    <p class="c">${modo === 'entrar' ? 'Primeira vez aqui? <button type="button" class="ln" data-modo="criar"><b>Criar conta</b></button>' : '<button type="button" class="ln" data-modo="entrar"><b>Voltar para entrar</b></button>'}</p>
    ${modo === 'criar' ? '<p class="q">Para o app funcionar, guardamos seu nome, seu e-mail e o que você anotar. Não vendemos seus dados.</p>' : ''}
    <p class="q">Use a mesma conta no celular e no computador.<br><a class="ln" href="privacidade.html" target="_blank" rel="noopener">Aviso de Privacidade</a></p></form>`;
  const f = caixaF.querySelector('form'), erro = t => f.querySelector('.erro').textContent = t;
  if (f.lembrar) f.lembrar.onchange = () => f.querySelector('.av').hidden = !f.lembrar.checked;
  f.onclick = e => {
    if (e.target.closest('[data-modo]')) formEntrada(e.target.closest('[data-modo]').dataset.modo);
    const v = e.target.closest('[data-ver]'); if (v) { const i = v.previousElementSibling; i.type = i.type === 'password' ? 'text' : 'password'; v.textContent = i.type === 'password' ? 'Mostrar' : 'Esconder'; }
  };
  f.onsubmit = async e => {
    e.preventDefault(); erro('');
    const email = f.email?.value.trim().toLowerCase(), s = f.senha?.value;
    if (modo !== 'nova' && !/^\S+@\S+\.\S+$/.test(email)) return erro('Digite um e-mail válido.');
    if ((modo === 'criar' || modo === 'nova') && (s.length < 8 || s !== f.senha2.value)) return erro(s.length < 8 ? 'A senha precisa de pelo menos 8 caracteres.' : 'As senhas não são iguais.');
    if (modo === 'entrar' && !s) return erro('Digite a senha.');
    const convite = f.convite?.value.trim().toUpperCase();
    if (modo === 'criar' && !convite) return erro('Digite o código do convite.');
    const b = f.querySelector('.bt'); b.disabled = true;
    try {
      if (modo === 'entrar') await entrar(email, s, f.lembrar.checked);
      else if (modo === 'criar') {
        const d = await pede('/auth/v1/signup', { metodo: 'POST', corpo: { email, password: s, data: { nome: f.nome.value.trim(), convite } } });
        if (d.access_token) await abrir(sessaoDe(d, f.lembrar.checked));
        else formEntrada('entrar', 'Quase lá: abra o e-mail que enviamos, toque no link e volte aqui para entrar. Se já tinha conta, é só entrar.');
      } else if (modo === 'esqueci') {
        await pede('/auth/v1/recover' + (location.protocol.startsWith('http') ? '?redirect_to=' + encodeURIComponent(location.origin + location.pathname) : ''), { metodo: 'POST', corpo: { email } });
        formEntrada('entrar', 'Se existir conta com esse e-mail, o link chega em alguns minutos.');
      } else {
        await pede('/auth/v1/user', { metodo: 'PUT', corpo: { password: s }, token: recupera });
        recupera = null; formEntrada('entrar', 'Senha trocada. Entre com a nova.');
      }
    } catch (x) { erro(x.message); }
    if (b.isConnected) b.disabled = false;
  };
}
let recupera = null;
async function entrar(email, senha, lembrar) { await abrir(sessaoDe(await pede('/auth/v1/token?grant_type=password', { metodo: 'POST', corpo: { email, password: senha } }), lembrar)); }
async function abrir(s) {
  gravarSessao(s); S = s; ler(); passo = 0; baixado = false; $('#guia').dataset.passo = ''; mes = ymDe(hoje()); location.hash = 'app'; navega();
  semRede = false;
  const ok = await sincronizar();
  if (!ok && !Object.keys(itens).length) { semRede = true; desenha(); }
}
function saiAqui(manter) {
  if (S && !(manter === true && pendentes.size)) { localStorage.removeItem(caixa()); sessionStorage.removeItem(caixa()); }
  localStorage.removeItem('tomapp-sessao'); sessionStorage.removeItem('tomapp-sessao');
  S = null; itens = {}; pendentes = new Set(); passo = 0; baixado = false; $('#guia').dataset.passo = '';
  $('#jan')?.close(); $('#dentro').hidden = true; $('#guia').hidden = true; $('#guia').innerHTML = ''; $('#dentro').querySelectorAll('[data-limpa]').forEach(x => x.innerHTML = ''); $('#topo-conta').hidden = true; $('#rede').hidden = true;
  formEntrada(); location.hash = 'entrar'; navega();
}
async function sair(global) {
  const vai = async () => {
    try { await pede('/auth/v1/logout?scope=' + (global ? 'global' : 'local'), { metodo: 'POST', token: await token() }); }
    catch (e) { if (global) return avisa('Não deu para sair dos outros aparelhos. Tente de novo.'); }
    saiAqui(); localStorage.setItem('tomapp-saiu', Date.now());
  };
  if (navigator.onLine && pendentes.size) await sincronizar();
  if (!S) return;
  if (pendentes.size) confirmar('Ainda tem coisa sem enviar', 'Se sair agora, o que ainda não foi enviado será perdido.', 'Sair mesmo assim', vai, true);
  else vai();
}

/* ---------- Minha conta ---------- */
function minhaConta() {
  const lotes = desfazer();
  const d = janela(`<h2>Minha conta ${ajuda('conta')}</h2>${dica('conta')}<p><b>${E(S.nome || 'Sem nome')}</b><br>${E(S.email)}</p><div class="menu">
    <button type="button" data-a="sair">Sair da conta</button>
    <button type="button" data-a="todos">Sair de todos os aparelhos</button>
    <button type="button" data-a="senha">Trocar senha</button>
    <button type="button" data-a="dicas">Ver as dicas de novo</button>
    <button type="button" data-a="baixar">Baixar meus dados (planilha)</button>
    ${localStorage.getItem('tom-v1') && location.protocol !== 'https:' ? '<button type="button" data-a="levar">Levar meus dados antigos para a conta</button>' : ''}
    <button type="button" data-a="zero">Recomeçar do zero</button>
    ${lotes.map(l => `<button type="button" data-a="desfaz" data-l="${l.lote}">Desfazer o "Recomeçar" de ${new Date(l.quando).toLocaleDateString('pt-BR')}</button>`).join('')}
    </div><div class="fim"><button type="button" class="ln perigo-txt" data-a="excluir">Excluir minha conta</button></div>`);
  d.querySelectorAll('[data-a]').forEach(b => b.onclick = () => ({ sair: () => { fecha(); sair(); }, dicas: () => { fecha(); marca({ dicas: {} }); avisa('As dicas voltam a aparecer.'); }, todos: () => confirmar('Sair de todos os aparelhos?', 'Os outros aparelhos pedem a senha de novo em até 1 hora.', 'Sair de todos', () => sair(true)), senha: trocarSenha, baixar: () => baixar(), levar, zero: recomecar, desfaz: () => volta(b.dataset.l), excluir })[b.dataset.a]());
}
function trocarSenha() {
  const s = (n, r, a) => linha(r, `<input class="in" type="password" name="${n}" autocomplete="${a}" required>`);
  formulario('Trocar senha', s('atual', 'Senha de hoje', 'current-password') + s('nova', 'Senha nova (pelo menos 8 caracteres)', 'new-password') + s('nova2', 'Repita a nova', 'new-password'), 'Trocar senha', async f => {
    if (f.nova.value.length < 8) return 'A senha nova precisa de pelo menos 8 caracteres.';
    if (f.nova.value !== f.nova2.value) return 'As senhas não são iguais.';
    const n = sessaoDe(await pede('/auth/v1/token?grant_type=password', { metodo: 'POST', corpo: { email: S.email, password: f.atual.value } }), S.lembrar);
    await pede('/auth/v1/user', { metodo: 'PUT', corpo: { password: f.nova.value }, token: n.token });
    gravarSessao(n); S = n; fecha(); avisa('Senha trocada.');
  });
}
function excluir() {
  formulario('Excluir minha conta', '<p class="perigo-txt"><b>É definitivo.</b> A conta, os gastos, os potes e as contas são apagados e não dá para desfazer.</p>' + linha('Sua senha', '<input class="in" type="password" name="senha" autocomplete="current-password" required>'), 'Excluir para sempre', async f => {
    const n = sessaoDe(await pede('/auth/v1/token?grant_type=password', { metodo: 'POST', corpo: { email: S.email, password: f.senha.value } }), S.lembrar);
    await pede('/rest/v1/rpc/excluir_conta', { metodo: 'POST', corpo: {}, token: n.token });
    saiAqui(); localStorage.setItem('tomapp-saiu', Date.now()); formEntrada('entrar', 'Sua conta foi excluída.');
  }).querySelector('.bt').classList.add('perigo');
}

/* ---------- recomeçar do zero, com desfazer por 7 dias ---------- */
function alvo(tudo) { return Object.values(itens).filter(x => !x.apagado && x.id !== 'perfil' && (tudo || (x.tipo === 'gasto' && !x.dados.repete && x.dados.data.startsWith(mes)))); }
function recomecar() {
  const d = formulario('Recomeçar do zero', `<fieldset><label class="op"><input type="radio" name="q" value="mes" checked> Só este mês (${nomeMes(mes).toLowerCase()})</label><label class="op"><input type="radio" name="q" value="tudo"> Tudo</label></fieldset><p id="oque"></p><button type="button" class="ln" id="copia">Baixar uma planilha antes (só para consultar)</button>` + linha('Para confirmar, digite RECOMEÇAR', '<input class="in" name="ok" autocomplete="off">'), 'Apagar e recomeçar', f => {
    if (f.ok.value.trim().toUpperCase() !== 'RECOMEÇAR') return 'Digite RECOMEÇAR, com Ç.';
    const tudo = f.q.value === 'tudo', lista = alvo(tudo), agora = new Date().toISOString(), lote = 'r-' + novoId();
    if (!lista.length && !tudo) return 'Não há nada para apagar neste mês.';
    lista.forEach(x => muda(x.id, x.tipo, x.dados, { apagado: agora, lote }));
    if (tudo) { muda('old-' + lote, 'perfil', perfil(), { apagado: agora, lote }); muda('perfil', 'perfil', { dicas: perfil().dicas }); passo = 1; mes = ymDe(hoje()); $('#guia').dataset.passo = ''; }
    fecha(); depois(); avisa('Apagado. Dá para desfazer em Minha conta por 7 dias.');
  });
  const f = d.querySelector('form');
  const mostra = () => {
    const tudo = f.q.value === 'tudo', l = alvo(tudo), n = t => l.filter(x => x.tipo === t).length;
    d.querySelector('#oque').textContent = 'Será apagado: ' + (tudo ? `${q(n('gasto'), 'gasto', 'gastos')}, ${q(n('pote'), 'pote', 'potes')}, ${q(n('conta'), 'conta do mês', 'contas do mês')}, os rolês e o quanto entra.` : `${q(n('gasto'), 'gasto', 'gastos')} de ${nomeMes(mes).toLowerCase()}.`) + (tudo ? '' : ' Os gastos e acertos de rolê anotados neste mês também saem do rolê. O que se repete e as parcelas continuam.') + ' Sua conta, e-mail e senha continuam.';
  };
  f.q.forEach(r => r.onchange = mostra); mostra();
  d.querySelector('#copia').onclick = baixar;
  d.querySelector('.bt').classList.add('perigo');
}
function desfazer() {
  const limite = Date.now() - 7 * 864e5, l = {};
  Object.values(itens).forEach(x => { if (x.lote?.startsWith('r-') && x.apagado && Date.parse(x.apagado) > limite) l[x.lote] = x.apagado; });
  return Object.entries(l).map(([lote, quando]) => ({ lote, quando }));
}
function volta(lote) {
  Object.values(itens).filter(x => x.lote === lote && x.apagado).forEach(x => {
    if (x.id === 'old-' + lote) { muda('perfil', 'perfil', x.dados); muda(x.id, x.tipo, x.dados, { apagado: x.apagado }); }
    else muda(x.id, x.tipo, x.dados);
  });
  passo = 0; fecha(); depois(); avisa('Pronto, voltou como era.');
}

/* ---------- levar dados do Tôm antigo ---------- */
function importa(a) {
  let n = 0;
  const poe = (id, tipo, dados) => { if (!itens[id]) { muda(id, tipo, dados); n++; } };
  const nat = v => Number.isInteger(v) && v > 0 && v < 1e11;
  for (const g of Array.isArray(a.gastos) ? a.gastos : []) if (nat(g.valor) && /^\d{4}-\d\d-\d\d$/.test(g.data)) poe('v-' + String(g.id).slice(0, 30), 'gasto', { desc: String(g.desc || 'Gasto').slice(0, 60), valor: g.valor, data: g.data, pote: null, meio: g.cartao ? 'credito' : '' });
  for (const c of Array.isArray(a.contas) ? a.contas : []) if (nat(c.valor)) {
    const id = 'v-' + String(c.id).slice(0, 20);
    if (c.repete) poe(id, 'conta', { nome: String(c.nome).slice(0, 40), valor: c.valor, dia: Math.min(31, c.dia | 0 || 1), desde: /^\d{4}-\d\d$/.test(c.desde) ? c.desde : ymDe(hoje()) });
    for (const [m, v] of Object.entries(c.pagas || {})) if (nat(v) && /^\d{4}-\d\d$/.test(m)) poe(c.repete ? 'c-' + id + '-' + m : id + m, 'gasto', { desc: String(c.nome).slice(0, 60), valor: v, data: m + '-' + dois(Math.min(c.dia | 0 || 1, ultimoDia(m))), pote: null, ...(c.repete && { conta: id }) });
  }
  if (nat(a.renda) && !perfil().renda) { muda('perfil', 'perfil', { ...perfil(), renda: a.renda, guiado: true }); n++; }
  return n;
}
function levar() {
  let antigas = {}; try { antigas = JSON.parse(localStorage.getItem('tom-v1')) || {}; } catch {}
  const tem = Object.keys(antigas).length;
  formulario('Levar meus dados antigos', (tem ? '<p>Achei uma conta do Tôm antigo neste aparelho. Use o e-mail e a senha que você usava nele.</p>' + linha('E-mail antigo', `<input class="in" name="email" type="email" value="${E(Object.keys(antigas)[0])}">`) + linha('Senha antiga', '<input class="in" name="senha" type="password">') + '<p>Ou escolha um arquivo de cópia:</p>' : '<p>Não achei dados antigos neste navegador. Se você tem um arquivo de cópia, escolha abaixo.</p>') + linha('Arquivo de cópia (.json)', '<input class="in" name="arq" type="file" accept=".json,application/json">') + '<p class="dm">Vêm junto os gastos, as contas do mês e quanto entra. O resto fica guardado no app antigo.</p>', 'Trazer para a conta', async f => {
    let dados;
    if (f.arq.files[0]) { try { dados = JSON.parse(await f.arq.files[0].text()); dados = dados.dados && !dados.gastos ? dados.dados : dados; } catch { return 'Não consegui ler o arquivo.'; } }
    else {
      const c = antigas[f.email?.value.trim().toLowerCase()]; if (!c) return 'Escolha um arquivo ou digite o e-mail antigo.';
      try {
        const bin = s => Uint8Array.from(atob(s), x => x.charCodeAt(0));
        const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(f.senha.value), 'PBKDF2', false, ['deriveKey']);
        const k = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: bin(c.salt), iterations: 310000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
        dados = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bin(c.iv) }, k, bin(c.dados))));
      } catch { return 'Senha antiga não confere.'; }
    }
    const n = importa(dados || {}); fecha(); depois(); avisa(n ? q(n, 'item levado', 'itens levados') + ' para a conta. O app antigo continua como estava.' : 'Não havia nada novo para levar.');
  });
}

/* ---------- planilha .xlsx ---------- */
function zip(arqs) {
  const tab = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = b => { let c = ~0; for (const x of b) c = tab[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
  const u = (...p) => { const o = []; p.forEach(([v, n]) => { for (let i = 0; i < n; i++) o.push(v >>> (8 * i) & 255); }); return new Uint8Array(o); };
  const partes = [], dir = []; let pos = 0, tdir = 0;
  for (const [nome, texto] of arqs) {
    const n = new TextEncoder().encode(nome), d = new TextEncoder().encode(texto), c = crc(d);
    const comum = [[20, 2], [0x800, 2], [0, 2], [0, 2], [0x21, 2], [c, 4], [d.length, 4], [d.length, 4], [n.length, 2], [0, 2]];
    const local = u([0x04034b50, 4], ...comum); partes.push(local, n, d);
    const cen = u([0x02014b50, 4], [20, 2], ...comum, [0, 2], [0, 2], [0, 2], [0, 4], [pos, 4]); dir.push(cen, n); tdir += cen.length + n.length; pos += local.length + n.length + d.length;
  }
  return new Blob([...partes, ...dir, u([0x06054b50, 4], [0, 2], [0, 2], [arqs.length, 2], [arqs.length, 2], [tdir, 4], [pos, 4], [0, 2])], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
function planilha() {
  const din = c => ({ din: c / 100 });
  const datas = vivos('gasto').map(x => x.dados.data.slice(0, 7)).sort(), meses = [];
  for (let m = datas[0] || ymDe(hoje()), fim = [ymDe(hoje()), ...vivos('gasto').filter(x => !x.dados.repete).map(x => x.dados.data.slice(0, 7))].sort().pop(); m <= fim; m = somaMes(m, 1)) meses.push(m);
  const ultimo = [meses[meses.length - 1], ...vivos('gasto').filter(x => x.dados.repete === 'parcela').map(x => somaMes(x.dados.data.slice(0, 7), x.dados.vezes - 1))].sort().pop();
  const todos = [];
  for (let m = meses[0]; m <= ultimo; m = somaMes(m, 1)) todos.push(...resumo(m).lancamentos.filter(g => m <= meses[meses.length - 1] || g.parcela).reverse());
  const nomePote = id => itens[id]?.dados.nome || '';
  const tipo_ = g => g.especie === 'economia' ? 'Guardado' : ESPECIES[g.especie]?.[3] || 'Gasto';
  const abas = [
    ['Meses', [['Mês', 'Entrou', 'Gastou'], ...meses.map(m => { const r = resumo(m); return [m, din(r.renda), din(r.gastou)]; })]],
    ['Lançamentos', [['Dia', 'O quê', 'Tipo', 'Pote', 'Valor', 'Como pagou', 'Parcela', 'Cartão'], ...todos.map(g => [g.data.split('-').reverse().join('/'), g.desc, tipo_(g), nomePote(g.pote), din(g.valor), g.meio !== undefined ? nomeMeio(g.meio) : '', g.parcela ? g.parcela + ' de ' + g.vezes : '', nomeCartao(g.cartao)])]],
    ['Contas do mês', [['Conta', 'Vence no dia', 'Valor', 'Como é paga'], ...vivos('conta').map(x => [x.dados.nome, x.dados.dia || '', din(valorEm(x.dados, ymDe(hoje()))), nomeMeio(x.dados.meio)])]],
    ['Rolês', [['Rolê', 'O quê', 'Valor', 'Quem pagou', 'De quem é'], ...roles().flatMap(r => doRole(r.id, 'item').map(i => [r.nome, i.desc, din(i.valor), i.quem, i.de.join(', ') || 'ainda não sei']))]],
    ['Quem deve', [['Rolê', 'Quem deve', 'Para quem', 'Valor', 'Pagar até'], ...roles().flatMap(r => acertos(r).map(a => [r.nome, a.de, a.para, din(a.valor), r.vence ? r.vence.split('-').reverse().join('/') : '']))]],
    ['Potes', [['Pote', 'Separado por mês'], ...vivos('pote').map(x => [x.dados.nome, din(x.dados.limite)])]]
  ];
  const col = v => v?.din !== undefined ? `<c s="2"><v>${v.din}</v></c>` : typeof v === 'number' ? `<c><v>${v}</v></c>` : `<c t="inlineStr"><is><t>${E(String(v).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, ''))}</t></is></c>`;
  const ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"', rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', pkg = 'http://schemas.openxmlformats.org/package/2006', tipo = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  return zip([
    ['[Content_Types].xml', `<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${tipo}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${tipo}.styles+xml"/>${abas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${tipo}.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `<workbook ${ns} xmlns:r="${rel}"><sheets>${abas.map(([n], i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `<Relationships xmlns="${pkg}/relationships">${abas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId9" Type="${rel}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `<styleSheet ${ns}><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;R$&quot;\\ #,##0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf xfId="0"/><xf xfId="0" fontId="1" applyFont="1"/><xf xfId="0" numFmtId="164" applyNumberFormat="1"/></cellXfs></styleSheet>`],
    ...abas.map(([, ls], i) => [`xl/worksheets/sheet${i + 1}.xml`, `<worksheet ${ns}><cols><col min="1" max="8" width="20" customWidth="1"/></cols><sheetData>${ls.map(l => `<row>${l.map(col).join('')}</row>`).join('')}</sheetData></worksheet>`])
  ]);
}
function baixar() {
  const a = document.createElement('a'); a.href = URL.createObjectURL(planilha()); a.download = 'tom-meus-dados-' + isoDe(hoje()) + '.xlsx'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------- início ---------- */
let navega = () => {};
function iniciar(opcoes) {
  desenhaTela = opcoes.desenha;
  capsulas();
  navega = () => {
    let h = (location.hash || '#inicio').slice(1);
    if (!['inicio', 'entrar', 'app'].includes(h)) h = 'inicio';
    if (h === 'app' && !S) h = 'entrar';
    if (h === 'entrar' && S) h = 'app';
    document.querySelectorAll('.v').forEach(x => x.hidden = x.id !== h); scrollTo(0, 0);
    if (h === 'app') desenha();
  };
  addEventListener('hashchange', navega);
  addEventListener('click', e => { if (S) cliques(e); });
  addEventListener('online', sincronizar);
  addEventListener('offline', () => { semRede = true; desenha(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sincronizar(); });
  addEventListener('storage', e => {
    if (!S) return;
    if (e.key === 'tomapp-saiu') return saiAqui();
    if (e.key === caixa() && e.newValue) { ler(); desenha(); }
  });
  setInterval(() => { if (S && pendentes.size) sincronizar(); }, 20000);
  if (location.protocol === 'https:' && navigator.serviceWorker) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (location.protocol === 'https:') document.body.insertAdjacentHTML('afterbegin', '<p class="teste">Versão de teste. Use só dados de mentira.</p>');
  formEntrada();
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.get('type') === 'recovery' && h.get('access_token')) { recupera = h.get('access_token'); history.replaceState(null, '', location.pathname + '#entrar'); formEntrada('nova'); navega(); return; }
  if (h.get('access_token') || h.get('error')) { history.replaceState(null, '', location.pathname + '#entrar'); formEntrada('entrar', h.get('error') ? 'O link venceu. Peça outro.' : 'E-mail confirmado. Agora é só entrar.'); }
  const s = lerSessao();
  if (s) { S = s; ler(); const destino = location.hash === '#inicio' ? 'inicio' : 'app'; if (location.hash !== '#' + destino) location.hash = destino; navega(); sincronizar(); }
  else { if (conviteDoLink()) { formEntrada('criar'); location.hash = 'entrar'; } navega(); }
}
return { iniciar, daPraComprar, porta: modo => { if (!S) formEntrada(modo); }, campoRole, poteRole, abreRole, rodape, cartao: pegaCartao, gastei: () => lancar('diario'), podeGuardar, guardar: guardar_, editarMeta, meta: () => perfil().meta || 0, guardadoAte: () => guardadoAte(mes), ajuda, vazio, botao, semRendaHTML, R, E, campo, campos, centavos, resumo, porMeio, camposMeio, ligaMeio, lerMeio, parcelas, somaMes, anotarMeio: ultimoMeio, anotar, editarPote, definirRenda, barraMes, listaGastos, listaContas, sincronizar, pendentes: () => pendentes.size, mes: () => mes };
})();
