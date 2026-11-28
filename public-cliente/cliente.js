const $ = s => document.querySelector(s);
const NS = 'http://www.w3.org/2000/svg';
let cfg = {}, token = '', me = null, poll = null, pixTimer = null, pixCode = '';
const brl = v => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
const fmtDate = iso => { const m = String(iso || '').match(/^(\d{4})-(\d\d)-(\d\d)/); return m ? m[3] + '/' + m[2] + '/' + m[1] : '—'; };
const ss = {
  get(k) { try { return sessionStorage.getItem(k) || ''; } catch { return ''; } },
  set(k, v) { try { v ? sessionStorage.setItem(k, v) : sessionStorage.removeItem(k); } catch { } }
};
const wa = extra => cfg.whatsapp ? 'https://wa.me/' + cfg.whatsapp + '?text=' + encodeURIComponent('Olá! Preciso de ajuda com a minha conta' + (me ? ' (' + me.usuario + ')' : '') + (extra ? ' — ' + extra : '')) : '';
const OK_ID = v => /^[0-9a-f]{24}$/.test(v);

function icon(name) { const s = document.createElementNS(NS, 'svg'), u = document.createElementNS(NS, 'use'); u.setAttribute('href', '#i-' + name); s.append(u); return s; }
function tile(label, value, o = {}) {
  const t = document.createElement('div'); t.className = 'tile' + (o.wide ? ' wide' : '') + (o.secret ? ' secret' : '');
  const l = document.createElement('span'); l.className = 't-l'; l.textContent = label;
  const v = document.createElement('b'); v.className = 't-v'; const MASK = '••••••••'; v.textContent = o.secret ? MASK : value;
  const act = document.createElement('div'); act.className = 't-a';
  const mk = (txt, icon, aria) => { const b = document.createElement('button'); b.type = 'button'; b.className = 't-btn'; b.setAttribute('aria-label', aria); b.title = aria; b.innerHTML = '<svg aria-hidden="true"><use href="#i-' + icon + '"/></svg>'; return b; };
  let shown = false;
  if (o.secret) {
    const eye = mk('', 'eye', 'Mostrar senha');
    eye.onclick = async () => {
      if (shown) { shown = false; v.textContent = MASK; eye.firstChild.firstChild.setAttribute('href', '#i-eye'); return; }
      let s = ''; try { s = await o.secret(); } catch { }
      if (!s) { v.textContent = 'Use a senha que você digitou ao entrar'; v.classList.add('hint'); return; }
      v.classList.remove('hint'); v.textContent = s; shown = true; eye.firstChild.firstChild.setAttribute('href', '#i-eyeoff');
    };
    act.append(eye);
  }
  const cp = mk('', 'copy', 'Copiar ' + label.toLowerCase());
  cp.onclick = async () => {
    let txt = value; if (o.secret) { try { txt = await o.secret(); } catch { txt = ''; } }
    if (!txt) { v.textContent = 'Use a senha que você digitou ao entrar'; v.classList.add('hint'); return; }
    try { await navigator.clipboard.writeText(txt); t.classList.add('ok'); setTimeout(() => t.classList.remove('ok'), 1400); } catch { }
  };
  act.append(cp);
  const ic = document.createElement('span'); ic.className = 't-ic'; ic.append(icon({ 'Usuário': 'user', Senha: 'lock', Servidor: 'laptop', Porta: 'bolt', UUID: 'key', Link: 'wave' }[label] || 'key'));
  t.append(ic, l, v, act); return t;
}

function row(label, value) {
  const d = document.createElement('div'); d.className = 'row';
  const dt = document.createElement('dt'); dt.textContent = label;
  const dd = document.createElement('dd'); dd.textContent = value;
  const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Copiar';
  b.onclick = async () => { try { await navigator.clipboard.writeText(value); b.textContent = 'Copiado'; setTimeout(() => b.textContent = 'Copiar', 1500); } catch { b.textContent = 'Selecione'; } };
  d.append(dt, dd, b); return d;
}

async function api(path, opts = {}) {
  const r = await fetch(path, { ...opts, headers: { 'Content-Type': 'application/json', 'X-Cliente': token, ...(opts.headers || {}) } });
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && token) { sair(true); }
  return { r, d };
}

/* ---------- telas ---------- */
function view(name) {
  $('#vLogin').hidden = name !== 'login'; $('#vConta').hidden = name !== 'conta'; $('#pay').hidden = name !== 'pay';
  $('#sair').hidden = name === 'login'; $('#toTeste').hidden = name !== 'login' || !cfg.teste;
  window.scrollTo({ top: 0 });
}
function showLogin(msg) { view('login'); $('#lerr').textContent = msg || ''; $('#lbtn').disabled = false; $('#lu').focus(); }
function sair(expirou) {
  fetch('/api/cliente/logout', { method: 'POST', headers: { 'X-Cliente': token } }).catch(() => { });
  token = ''; me = null; ss.set('tk', ''); ss.set('pd', ''); clearInterval(poll); clearInterval(pixTimer);
  showLogin(expirou === true ? 'Sua sessão expirou. Entre de novo.' : '');
}

/* ---------- entrar ---------- */
async function entrar(ev) {
  ev.preventDefault();
  const b = $('#lbtn'); $('#lerr').textContent = ''; b.disabled = true; b.textContent = 'Entrando…';
  try {
    const r = await fetch('/api/cliente/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: $('#lu').value.trim(), senha: $('#lp').value }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.token) throw new Error(d.error || 'Não foi possível entrar agora.');
    token = d.token; ss.set('tk', token); $('#lp').value = '';
    await carrega();
    const pend = ss.get('pd'); if (OK_ID(pend)) acompanha(pend);
  } catch (e) { $('#lerr').textContent = e.message; }
  b.disabled = false; b.textContent = 'Entrar';
}

/* ---------- minha conta ---------- */
async function carrega() {
  const { r, d } = await api('/api/cliente/me');
  if (!r.ok) { if (r.status !== 401) showLogin(d.error || 'Não foi possível carregar sua conta.'); return false; }
  me = d; renderConta(); view('conta'); return true;
}
function renderConta() {
  const m = me;
  $('#aUser').textContent = m.usuario;
  $('#aAv').textContent = String(m.usuario || 'A').slice(0, 1).toUpperCase();
  const st = { ativo: ['ok', 'Ativo'], vencido: ['bad', 'Vencido'], bloqueado: ['bad', 'Bloqueado'] }[m.status] || ['warn', m.status];
  const bd = $('#aBadge'); bd.className = 'badge ' + (m.status === 'ativo' && m.dias != null && m.dias <= 3 ? 'warn' : st[0]); bd.textContent = m.status === 'ativo' && m.dias != null && m.dias <= 3 ? 'Vence em breve' : st[1];
  $('#aExp').textContent = fmtDate(m.expira);
  $('#aDias').textContent = m.dias == null ? 'sem vencimento' : m.status === 'vencido' ? 'venceu há ' + Math.abs(m.dias) + (Math.abs(m.dias) === 1 ? ' dia' : ' dias') : m.dias === 0 ? 'vence hoje' : m.dias === 1 ? 'resta 1 dia' : 'restam ' + m.dias + ' dias';
  { // anel de validade: cheio com 30 dias ou mais
    const rg = $('#ring'), venc = m.status === 'vencido' || (m.dias != null && m.dias < 0), frac = m.dias == null ? 1 : venc ? 0 : Math.min(m.dias, 30) / 30;
    rg.className = 'ring' + (venc || m.status === 'bloqueado' ? ' bad' : (m.dias != null && m.dias <= 3 ? ' warn' : ''));
    $('#ringNum').textContent = m.dias == null ? '∞' : venc ? '0' : m.dias;
    $('#ringLbl').textContent = m.dias == null ? 'sem vencimento' : venc ? 'vencido' : m.dias === 1 ? 'dia restante' : 'dias restantes';
    const arc = $('#ringArc'); arc.style.strokeDashoffset = 477.5; requestAnimationFrame(() => requestAnimationFrame(() => { arc.style.strokeDashoffset = 477.5 * (1 - frac); }));
  }
  $('#aLim').textContent = m.limite;
  $('#aTipo').textContent = m.teste ? 'Teste' : 'Plano'; $('#aTipoS').textContent = m.teste ? 'acesso de teste grátis' : 'acesso contratado';

  const warn = $('#aWarn');
  if (m.status === 'bloqueado') { warn.textContent = 'Sua conta está bloqueada. Fale com o suporte para liberar.'; warn.hidden = false; }
  else if (m.status === 'vencido') { warn.textContent = 'Seu acesso venceu. Renove abaixo e ele volta a funcionar na hora.'; warn.hidden = false; }
  else if (m.teste) { warn.textContent = 'Esta é uma conta de teste e será apagada quando o tempo acabar. Assine um plano para continuar com o mesmo usuário e senha.'; warn.hidden = false; }
  else warn.hidden = true;

  const box = $('#aDados'); box.replaceChildren();
  let senhaCache = null; const senha = async () => { if (senhaCache === null) { const { d } = await api('/api/cliente/senha'); senhaCache = d.senha || ''; } return senhaCache; };
  box.append(tile('Usuário', m.usuario), tile('Senha', '', { secret: senha }));
  if (m.host) box.append(tile('Servidor', m.host), tile('Porta', String(m.porta)));
  if (m.uuid) box.append(tile('UUID', m.uuid, { wide: true }));
  if (m.link) box.append(tile('Link', m.link, { wide: true }));
  $('#aCopyAll').onclick = async e => {
    const b = e.currentTarget, linhas = ['Usuário: ' + m.usuario, 'Senha: ' + (await senha().catch(() => '') || '(use a senha que você digitou ao entrar)')];
    if (m.host) linhas.push('Servidor: ' + m.host, 'Porta: ' + m.porta); if (m.uuid) linhas.push('UUID: ' + m.uuid);
    const old = b.textContent; try { await navigator.clipboard.writeText(linhas.join('\n')); b.textContent = 'Tudo copiado!'; } catch { b.textContent = 'Não foi possível copiar'; } setTimeout(() => b.textContent = old, 1800);
  };
  $('#aUuid').hidden = !(m.xray && !m.uuid && m.status === 'ativo');
  const app = $('#aApp'); if (cfg.appUrl) { app.href = cfg.appUrl; app.textContent = cfg.appLabel || 'Baixar aplicativo'; app.hidden = false; } else app.hidden = true;

  const pode = m.vendas && m.planos.length && m.status !== 'bloqueado';
  $('#aPlanos').hidden = !pode; $('#aTrust').hidden = !pode;
  if (pode) {
    $('#aPlanosT').textContent = m.teste ? 'Assinar um plano' : 'Renovar acesso';
    $('#aPlanosP').textContent = m.teste ? 'Escolha o plano e continue com o mesmo usuário e senha.' : 'Os dias do plano são somados à sua validade atual — não perde nada.';
    renderPlans(m);
  }
  pushRender();
  const sup = $('#aSuporte'); sup.hidden = !cfg.whatsapp; if (cfg.whatsapp) $('#aWa').href = wa('');
}

async function gerarUuid() {
  const b = $('#aUuid'); b.disabled = true;
  const { r, d } = await api('/api/cliente/uuid', { method: 'POST', body: '{}' });
  b.disabled = false;
  if (r.ok && d.uuid) { me.uuid = d.uuid; me.link = d.link; renderConta(); } else alert(d.error || 'Não foi possível gerar agora.');
}

/* ---------- planos / renovação ---------- */

const PERIODO = d => ({ 30: '/mês', 90: '/trimestre', 180: '/semestre', 365: '/ano' }[d] || '/' + d + ' dias');
function renderPlans(m) {
  const grid = $('#planGrid'), verbo = m.teste ? 'Assinar' : 'Renovar';
  const ref = m.planos.reduce((a, p) => p.dias < a.dias ? p : a, m.planos[0]), diaRef = ref.preco / ref.dias;
  grid.replaceChildren(...m.planos.map(p => {
    const c = document.createElement('article'); c.className = 'plan' + (p.destaque ? ' hot' : '');
    if (p.destaque) { const t = document.createElement('span'); t.className = 'tag'; t.append(icon('star'), document.createTextNode('Recomendado')); c.append(t); }
    const l = document.createElement('div'); l.className = 'pl-l';
    const ic = document.createElement('span'); ic.className = 'pl-ic'; ic.append(icon(p.destaque ? 'gem' : 'cal'));
    const h = document.createElement('h3'); h.textContent = p.nome;
    const eco = p !== ref && diaRef > 0 ? Math.round((1 - (p.preco / p.dias) / diaRef) * 100) : 0;
    if (eco >= 5) { const e = document.createElement('span'); e.className = 'eco'; e.textContent = 'Economize ' + eco + '%'; h.append(e); }
    const per = document.createElement('p'); per.className = 'per'; per.textContent = 'Acesso por ' + p.dias + (p.dias === 1 ? ' dia' : ' dias') + ' · ' + brl(p.preco / p.dias) + '/dia';
    const head = document.createElement('div'); head.className = 'pl-head'; const hd = document.createElement('div'); hd.append(h, per); head.append(ic, hd);
    const ul = document.createElement('ul');
    [p.limite + (p.limite === 1 ? ' conexão simultânea' : ' conexões simultâneas'), 'Liberação automática após o pagamento', 'Soma à validade atual'].forEach(t => { const li = document.createElement('li'); li.append(icon('check'), document.createTextNode(t)); ul.append(li); });
    l.append(head, ul);
    const r = document.createElement('div'); r.className = 'pl-r';
    const pr = document.createElement('b'); pr.textContent = brl(p.preco); const sm = document.createElement('small'); sm.textContent = PERIODO(p.dias); r.append(pr, sm);
    const main = document.createElement('div'); main.className = 'pl-main'; main.append(l, r);
    const pix = document.createElement('button'); pix.type = 'button'; pix.className = 'btn pixb ' + (p.destaque ? 'primary' : ''); pix.textContent = verbo + ' com Pix'; pix.onclick = () => comprar(p, pix, 'pix');
    const bt = document.createElement('div'); bt.className = 'pl-btns'; bt.append(pix);
    c.append(main, bt); return c;
  }));
}
async function comprar(p, btn, metodo) {
  $('#planErr').textContent = '';
  const all = [...document.querySelectorAll('#planGrid .btn')]; all.forEach(x => x.disabled = true);
  const old = btn.textContent; btn.textContent = metodo === 'pix' ? 'Gerando Pix…' : 'Abrindo pagamento…';
  const back = () => { all.forEach(x => x.disabled = false); btn.textContent = old; };
  try {
    const { r, d } = await api('/api/cliente/renovar', { method: 'POST', body: JSON.stringify({ plano: p.id, metodo }) });
    if (!r.ok || !(d.url || d.pix || d.cartao)) throw new Error(d.error || 'Não foi possível abrir o pagamento agora. Tente de novo.');
    ss.set('pd', d.id);
    if (d.pix) { renderPix(d.pix, 'Plano ' + p.nome + ' · ' + brl(p.preco)); acompanha(d.id); back(); return; }
    if (d.cartao) { renderCartao(d.cartao, d.id, 'Plano ' + p.nome + ' · ' + brl(p.preco)); back(); return; }
    location.href = d.url;
  } catch (e) { $('#planErr').textContent = e.message; back(); }
}

/* ---------- acompanhamento do pagamento ---------- */
function showPay(state) {
  ['Wait', 'Pix', 'Card', 'Ok', 'Bad'].forEach(k => { $('#pay' + k).hidden = k !== state; });
  if ($('#pay').hidden) view('pay');
}
function renderPix(pix, label) {
  clearInterval(pixTimer);
  if (label) $('#pixInfo').textContent = label + ' — escaneie o QR Code no app do seu banco ou copie o código.';
  const img = $('#pixQr'); if (pix.qr) { img.src = 'data:image/png;base64,' + pix.qr; img.hidden = false; } else img.hidden = true;
  $('#pixCode').textContent = pix.codigo; pixCode = pix.codigo; $('#pixNew').hidden = true; $('#pixCopy').hidden = false;
  $('#pixCopy').onclick = async () => { const b = $('#pixCopy'); try { await navigator.clipboard.writeText(pixCode); b.textContent = 'Código copiado!'; } catch { b.textContent = 'Selecione e copie o código'; } setTimeout(() => b.textContent = 'Copiar código Pix', 2000); };
  $('#pixNew').onclick = voltaConta;
  const tick = () => {
    const s = Math.max(0, Math.round((pix.ate - Date.now()) / 1000));
    if (!s) { clearInterval(pixTimer); $('#pixTimer').textContent = 'Esse Pix expirou. Se você já pagou, aguarde alguns segundos; senão, volte e gere um novo.'; img.hidden = true; $('#pixCopy').hidden = true; $('#pixNew').hidden = false; return; }
    $('#pixTimer').textContent = 'Válido por ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  };
  tick(); pixTimer = setInterval(tick, 1000);
  showPay('Pix');
}
function voltaConta() { clearInterval(poll); clearInterval(pixTimer); ss.set('pd', ''); pixCode = ''; carrega(); }
function paidView(d) {
  clearInterval(poll); clearInterval(pixTimer); ss.set('pd', '');
  $('#okT').textContent = d.renovacao ? 'Renovação confirmada!' : 'Pagamento aprovado!';
  $('#payPlano').textContent = 'Plano ' + d.plano + ' · +' + d.dias + (d.dias === 1 ? ' dia' : ' dias');
  $('#payDados').replaceChildren(row('Usuário', d.usuario), row('Válido até', fmtDate(d.expira)));
  showPay('Ok');
}
function badView(t, p) { clearInterval(poll); clearInterval(pixTimer); $('#payBadT').textContent = t; $('#payBadP').textContent = p; $('#wa3').hidden = !cfg.whatsapp; if (cfg.whatsapp) $('#wa3').href = wa('pedido ' + ss.get('pd')); showPay('Bad'); }
async function checa(id, first) {
  try {
    const r = await fetch('/api/pedidos/' + encodeURIComponent(id)), d = await r.json().catch(() => ({}));
    if (!r.ok) { if (r.status === 429) return; ss.set('pd', ''); clearInterval(poll); if (!first) badView('Pedido não encontrado', 'Não achamos esse pedido. Se você pagou, fale com a gente no WhatsApp.'); else carrega(); return; }
    if (d.status === 'pago') return paidView(d);
    if (d.status === 'estornado') return badView('Pagamento estornado', 'Esse pagamento foi devolvido.');
    if (d.status === 'divergente') return badView('Valor do pagamento diferente', 'O valor pago não confere com o plano. Chame no WhatsApp para resolvermos rápido.');
    if (d.pix) { if (pixCode !== d.pix.codigo) renderPix(d.pix, 'Plano ' + d.plano); return; }
    if (d.cartao && !d.analise) { if ($('#payCard').hidden) renderCartao(d.cartao, id, 'Plano ' + d.plano); return; }
    showPay('Wait'); if (d.url) $('#payRetry').href = d.url;
  } catch { /* tenta de novo no próximo ciclo */ }
}
function acompanha(id) {
  if ($('#payPix').hidden) showPay('Wait'); const t0 = Date.now();
  setTimeout(() => { if (!$('#payWait').hidden && $('#payRetry').href) $('#payRetry').hidden = false; }, 20000);
  checa(id, true); clearInterval(poll);
  poll = setInterval(() => { if (Date.now() - t0 > 30 * 60e3) { clearInterval(poll); return; } checa(id, false); }, 3000);
}

/* ---------- cartão direto na página (formulário do Mercado Pago) ---------- */
let brick = null;
function loadMp() {
  return new Promise((ok, no) => {
    if (window.MercadoPago) return ok();
    const s = document.createElement('script'); s.src = 'https://sdk.mercadopago.com/js/v2'; s.onload = ok;
    s.onerror = () => no(new Error('Não foi possível carregar o formulário de cartão. Verifique sua conexão ou pague com Pix.')); document.head.append(s);
  });
}
async function renderCartao(c, id, label) {
  clearInterval(pixTimer); showPay('Card'); window.scrollTo({ top: 0, behavior: 'smooth' });
  $('#cardInfo').textContent = label + ' — preencha os dados do cartão abaixo. O pagamento é processado pelo Mercado Pago.'; $('#cardErr').textContent = '';
  try { await loadMp(); } catch (e) { $('#cardErr').textContent = e.message; return; }
  try { if (brick) await brick.unmount(); } catch { } brick = null; $('#cardBrick').replaceChildren();
  try {
    const mpx = new window.MercadoPago(c.key, { locale: 'pt-BR' });
    brick = await mpx.bricks().create('cardPayment', 'cardBrick', {
      initialization: { amount: c.valor },
      customization: { visual: { style: { theme: 'dark' } }, paymentMethods: { minInstallments: 1, maxInstallments: c.parcelas || 1 } },
      callbacks: {
        onReady: () => { },
        onSubmit: async data => {
          $('#cardErr').textContent = '';
          let r, d; try { r = await fetch('/api/pedidos/' + encodeURIComponent(id) + '/cartao', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }); d = await r.json().catch(() => ({})); } catch { r = { ok: false }; d = {}; }
          if (!r.ok) { $('#cardErr').textContent = d.error || 'Sem conexão. Tente de novo.'; throw new Error('falhou'); }
          if (d.status === 'recusado') { $('#cardErr').textContent = d.msg; throw new Error('recusado'); }
          acompanha(id);
        },
        onError: e => { console.warn('cartão:', e && (e.message || e.type)); }
      }
    });
  } catch (e) { $('#cardErr').textContent = 'Não foi possível abrir o formulário de cartão. Tente de novo ou pague com Pix.'; }
}

$('#cardBack').onclick = () => { try { if (brick) brick.unmount(); } catch { } brick = null; voltaConta(); };

/* ---------- avisos de vencimento (notificação push) ---------- */
const PUSH_OK = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const b64 = s => { const p = '='.repeat((4 - s.length % 4) % 4), r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, c => c.charCodeAt(0)); };
async function pushSub() { try { const reg = await navigator.serviceWorker.getRegistration('/cliente/'); return reg ? await reg.pushManager.getSubscription() : null; } catch { return null; } }
async function pushRender() {
  const box = $('#pushBox'), btn = $('#pushBtn'), dias = (cfg.push && cfg.push.dias && cfg.push.dias[0]) || 3;
  box.hidden = !(cfg.push && cfg.push.on && me && me.status !== 'bloqueado');
  if (box.hidden) return;
  $('#pushP').textContent = 'Receba uma notificação neste aparelho quando faltarem ' + dias + ' dias para o acesso vencer.';
  if (!PUSH_OK) {
    btn.hidden = true;
    $('#pushP').textContent = /iPhone|iPad|iPod/.test(navigator.userAgent) ? 'No iPhone, toque em Compartilhar e em "Adicionar à Tela de Início". Depois abra o Painel por lá e ative os avisos.' : 'Este navegador não aceita notificações. Tente pelo Chrome ou pelo Firefox.';
    return;
  }
  btn.hidden = false;
  const sub = await pushSub();
  if (Notification.permission === 'denied') { btn.hidden = true; $('#pushP').textContent = 'As notificações estão bloqueadas neste navegador. Libere nas configurações do site para receber os avisos.'; return; }
  $('#pushT').textContent = sub ? 'Avisos ativados' : 'Avisos de vencimento';
  btn.textContent = sub ? 'Desativar avisos' : 'Ativar avisos'; btn.className = 'btn ' + (sub ? 'ghost' : 'primary');
  if (sub) $('#pushP').textContent = 'Este aparelho vai receber um aviso aos ' + dias + ' dias, 1 dia e no dia do vencimento.';
}
async function pushToggle() {
  const btn = $('#pushBtn'); btn.disabled = true;
  try {
    const sub = await pushSub();
    if (sub) {
      await api('/api/cliente/push/unsub', { method: 'POST', body: JSON.stringify({ endpoint: sub.endpoint }) }); await sub.unsubscribe();
    } else {
      const perm = await Notification.requestPermission(); if (perm !== 'granted') throw new Error('Sem permissão para notificar.');
      const reg = await navigator.serviceWorker.register('/cliente/sw.js', { scope: '/cliente/' }); await navigator.serviceWorker.ready;
      const nova = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(cfg.push.key) });
      const { r, d } = await api('/api/cliente/push/sub', { method: 'POST', body: JSON.stringify({ sub: nova.toJSON() }) });
      if (!r.ok) { await nova.unsubscribe(); throw new Error(d.error || 'Não foi possível ativar os avisos.'); }
    }
  } catch (e) {
    const m = String(e && e.message || '');
    alert(/push service|AbortError|registration failed/i.test(m)
      ? 'Este celular não conseguiu se conectar ao serviço de notificações do Google. Confira: 1) internet sem VPN ou DNS privado bloqueando; 2) Google Play Services atualizado; 3) Chrome sem economia de dados; 4) data e hora automáticas. Depois feche o Chrome e tente de novo. Se não funcionar neste aparelho, avise o suporte.'
      : (m || 'Não foi possível concluir.'));
  }
  btn.disabled = false; pushRender();
}

/* olhinho: mostra/esconde a senha digitada, para conferir e corrigir */
function pwEye(input) {
  const w = document.createElement('div'), b = document.createElement('button');
  w.className = 'pw'; b.type = 'button'; b.className = 'eye';
  const set = on => { input.type = on ? 'text' : 'password'; b.replaceChildren(icon(on ? 'eyeoff' : 'eye')); b.title = b.ariaLabel = on ? 'Esconder senha' : 'Mostrar senha'; };
  b.onclick = () => { set(input.type === 'password'); input.focus(); };
  input.replaceWith(w); w.append(input, b); set(false);
}

/* ---------- início ---------- */
(async () => {
  try { cfg = await (await fetch('/api/cliente/config')).json(); } catch { }
  try { cfg.push = await (await fetch('/api/cliente/push/config')).json(); } catch { }
  $('#pushBtn').onclick = pushToggle;
  $('#lhelp').hidden = !cfg.teste;
  pwEye($('#lp'));
  $('#fLogin').addEventListener('submit', entrar);
  $('#sair').onclick = () => sair(false);
  $('#aUuid').onclick = gerarUuid;
  $('#payBack').onclick = voltaConta; $('#badBack').onclick = voltaConta;
  const fromUrl = new URLSearchParams(location.search).get('pedido') || '';
  if (OK_ID(fromUrl)) { ss.set('pd', fromUrl); history.replaceState(null, '', location.pathname); }
  token = ss.get('tk');
  if (token && await carrega()) { const pend = ss.get('pd'); if (OK_ID(pend)) acompanha(pend); }
  else showLogin(token ? '' : (OK_ID(ss.get('pd')) ? 'Entre para ver o resultado do seu pagamento.' : ''));
})();
