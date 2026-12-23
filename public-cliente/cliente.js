const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
let cfg = {}, token = '', me = null, poll = null, pixTimer = null, pixCode = '', senhaCache = null, sel = null, hist = null, tab = 'overview';
const brl = v => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
const fmtDate = iso => { const m = String(iso || '').match(/^(\d{4})-(\d\d)-(\d\d)/); return m ? m[3] + '/' + m[2] + '/' + m[1] : '—'; };
const ssStore = (window.AndroidApp ? localStorage : sessionStorage); // no app nativo, mantém o login salvo entre aberturas
const ss = { get(k) { try { return ssStore.getItem(k) || ''; } catch { return ''; } }, set(k, v) { try { v ? ssStore.setItem(k, v) : ssStore.removeItem(k); } catch { } } };
const OK_ID = v => /^[0-9a-f]{24}$/.test(v);
const wa = extra => cfg.whatsapp ? 'https://wa.me/' + cfg.whatsapp + '?text=' + encodeURIComponent('Olá! Preciso de ajuda com a minha conta' + (me ? ' (' + me.usuario + ')' : '') + (extra ? ' — ' + extra : '')) : '';
const plural = (n, a, b) => n + ' ' + (n === 1 ? a : b);
const svg = n => '<svg aria-hidden="true"><use href="#i-' + n + '"/></svg>';
const isoLocal = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const addDias = (iso, n) => { const m = String(iso || '').match(/^(\d{4})-(\d\d)-(\d\d)/); const d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(); d.setDate(d.getDate() + n); return isoLocal(d); };

function toast(msg, bad) {
  const t = document.createElement('div'); t.className = 'toast' + (bad ? ' bad' : ''); t.setAttribute('role', 'status');
  t.innerHTML = svg(bad ? 'circle-alert' : 'circle-check'); const s = document.createElement('span'); s.textContent = msg; t.append(s);
  $('#toasts').append(t); setTimeout(() => t.remove(), 3200);
}
async function copy(txt, ok) { try { await navigator.clipboard.writeText(txt); toast(ok || 'Copiado!'); return true; } catch { toast('Não foi possível copiar. Selecione e copie manualmente.', true); return false; } }
async function api(path, opts = {}) {
  const r = await fetch(path, { ...opts, headers: { 'Content-Type': 'application/json', 'X-Cliente': token, ...(opts.headers || {}) } });
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && token) sair(true);
  return { r, d };
}
const senha = async () => { if (senhaCache === null) { const { d } = await api('/api/cliente/senha'); senhaCache = d.senha || ''; } return senhaCache; };
const NOPASS = '(use a senha que você digitou ao entrar)';

/* ---------- telas ---------- */
function view(n) { $('#vLogin').hidden = n !== 'login'; $('#vConta').hidden = n !== 'conta'; window.scrollTo({ top: 0 }); }
function showLogin(msg) { view('login'); loginErr(msg); $('#lbtn').disabled = false; setTimeout(() => $('#lu').focus(), 50); }
function loginErr(m) { const e = $('#lerr'); e.hidden = !m; e.querySelector('span').textContent = m || ''; }
function sair(expirou) {
  fetch('/api/cliente/logout', { method: 'POST', headers: { 'X-Cliente': token } }).catch(() => { });
  token = ''; me = null; senhaCache = null; hist = null; fcmEnviado = null; ss.set('tk', ''); ss.set('pd', ''); clearInterval(poll); clearInterval(pixTimer);
  closeModals(); showLogin(expirou === true ? 'Sua sessão expirou. Entre de novo.' : '');
}
function goTab(n) {
  tab = n; ['overview', 'credentials', 'payments'].forEach(k => $('#tab-' + k).hidden = k !== n);
  $$('.tab').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === n));
  if (n === 'payments') loadHist();
}

/* ---------- entrar ---------- */
async function entrar(ev) {
  ev.preventDefault();
  const b = $('#lbtn'), lbl = b.querySelector('span'); loginErr(''); b.disabled = true; lbl.textContent = 'Entrando…';
  try {
    const r = await fetch('/api/cliente/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: $('#lu').value.trim(), senha: $('#lp').value }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.token) throw new Error(d.error || 'Não foi possível entrar agora.');
    token = d.token; ss.set('tk', token); senhaCache = $('#lp').value; $('#lp').value = '';
    await carrega(); const pend = ss.get('pd'); if (OK_ID(pend)) acompanha(pend);
  } catch (e) { loginErr(e.message); }
  b.disabled = false; lbl.textContent = 'Acessar minha conta';
}

/* ---------- conta ---------- */
async function ping() {
  const t0 = performance.now();
  try { await fetch('/api/cliente/config', { cache: 'no-store' }); $('#hPingN').textContent = '• ' + Math.max(1, Math.round(performance.now() - t0)) + ' ms'; $('#hPing').hidden = false; } catch { $('#hPing').hidden = true; }
}
async function carrega() {
  const { r, d } = await api('/api/cliente/me');
  if (!r.ok) { if (r.status !== 401) showLogin(d.error || 'Não foi possível carregar sua conta.'); return false; }
  me = d; hist = null; renderConta(); view('conta'); goTab(tab); ping(); syncFcm(); return true;
}

/* ---------- avisos pelo app nativo (token do Firebase Cloud Messaging) ---------- */
let fcmEnviado = null;
async function syncFcm(t) {
  try {
    const tok = t || (window.AndroidApp && AndroidApp.fcmToken && AndroidApp.fcmToken());
    if (!tok || !token || tok === fcmEnviado) return;
    const { r } = await api('/api/cliente/fcm/sub', { method: 'POST', body: JSON.stringify({ token: tok }) });
    if (r.ok) fcmEnviado = tok;
  } catch { }
}
window.onFcmToken = t => syncFcm(t);
function renderConta() {
  const m = me, venc = m.status === 'vencido' || (m.dias != null && m.dias < 0), breve = m.status === 'ativo' && m.dias != null && m.dias <= 3, bloq = m.status === 'bloqueado';
  $('#dUser').textContent = m.usuario; $('#dAv').textContent = String(m.usuario || 'A')[0];
  const bd = $('#hStatus'); bd.className = 'badge ' + (bloq || venc ? 'bad' : breve ? 'warn' : 'ok'); bd.textContent = bloq ? 'Bloqueado' : venc ? 'Vencido' : breve ? 'Vence em breve' : 'Assinatura ativa';
  $('#hPlan').textContent = m.teste ? 'Teste grátis' : (m.plano || 'Acesso contratado');
  $('#hDue').textContent = fmtDate(m.expira);
  const pi = m.planoInfo; $('#hPrice').textContent = pi && pi.preco && !m.teste ? ' • ' + brl(pi.preco) + ' / ' + pi.dias + ' dias' : '';
  const ciclo = (pi && pi.dias) || (m.teste ? Math.max(m.dias || 1, 1) : 30);
  $('#hCycleD').textContent = ciclo;
  const frac = m.dias == null ? 1 : venc ? 0 : Math.min(m.dias / ciclo, 1), pct = Math.round(frac * 100);
  const bar = $('#hBar'); bar.parentNode.className = 'bar' + (bloq || venc ? ' bad' : breve ? ' warn' : ''); bar.style.width = '0'; requestAnimationFrame(() => requestAnimationFrame(() => bar.style.width = pct + '%'));
  $('#hPct').textContent = m.dias == null ? '—' : pct + '% restante';
  const d = $('#hDays'); d.textContent = m.dias == null ? '∞' : venc ? Math.abs(m.dias || 0) : m.dias; d.parentNode.className = 'days' + (bloq || venc ? ' bad' : breve ? ' warn' : '');
  $('#hDaysL').textContent = m.dias == null ? 'sem vencimento' : venc ? (Math.abs(m.dias || 0) === 1 ? 'dia' : 'dias') : (m.dias === 1 ? 'dia' : 'dias');
  $('#hDaysS').textContent = m.dias == null ? '' : venc ? 'em atraso' : 'restantes';
  const pode = m.vendas && m.planos && m.planos.length && !bloq;
  const br = $('#bRenew'); br.hidden = !pode; br.querySelector('span').textContent = m.teste ? 'Assinar um plano' : 'Renovar assinatura';
  $$('[data-act=renew]').forEach(b => b.hidden = !pode);
  const sup = $('#bSup'); sup.hidden = !cfg.whatsapp; if (cfg.whatsapp) sup.href = wa('');
  const w = $('#aWarn'); w.className = 'notice' + (bloq || venc ? ' bad' : '');
  const msg = bloq ? 'Sua conta está bloqueada. Fale com o suporte para liberar.' : venc ? 'Seu acesso venceu. Renove abaixo e ele volta a funcionar na hora.' : m.teste ? 'Esta é uma conta de teste e será apagada quando o tempo acabar. Assine um plano para continuar com o mesmo usuário e senha.' : '';
  w.hidden = !msg; w.textContent = msg;

  $('#qUser').textContent = m.usuario;
  const at = m.ativas || 0; $('#qCon').textContent = at + ' de ' + m.limite + (m.limite === 1 ? ' conexão' : ' conexões');
  const qb = $('#qBadge'); const cheio = at >= m.limite; qb.className = 'badge soft ' + (cheio ? 'warn' : 'ok'); qb.textContent = cheio ? 'No limite' : 'Liberado';
  const app = $('#aApp'); if (cfg.appUrl) { app.href = cfg.appUrl; $('#aAppT').textContent = cfg.appLabel || 'Baixar aplicativo'; app.hidden = false; } else app.hidden = true;
  const appC = $('#aAppCliente'); if (cfg.clienteAppUrl) { appC.href = cfg.clienteAppUrl; $('#aAppClienteT').textContent = cfg.clienteAppLabel || 'App da área do cliente'; appC.hidden = false; } else appC.hidden = true;

  // cofre
  const g = $('#vaultGrid'); g.replaceChildren();
  g.append(tile('Usuário', 'user', m.usuario), tile('Senha', 'lock', '', senha), ...(m.host ? [tile('Servidor', 'server', m.host), tile('Porta', 'zap', String(m.porta))] : []));
  if (m.uuid) g.append(tile('UUID (V2Ray)', 'key-round', m.uuid, null, true));
  if (m.link) g.append(tile('Link de conexão', 'wifi', m.link, null, true));
  $('#vScr').textContent = plural(m.limite, 'dispositivo', 'dispositivos');
  $('#vDots').replaceChildren(...Array.from({ length: Math.min(m.limite, 12) }, (_, i) => { const e = document.createElement('i'); if (i < at) e.className = 'on'; return e; }));
  $('#vUuid').hidden = !(m.xray && !m.uuid && m.status === 'ativo');
  pushRender(); fillContato();
}
function tile(label, icon, value, secret, wide) {
  const t = document.createElement('div'); t.className = 'box tile' + (wide ? ' wide' : '');
  const th = document.createElement('div'); th.className = 'th'; const sp = document.createElement('span'); sp.innerHTML = svg(icon); sp.append(label); th.append(sp);
  const tv = document.createElement('div'); tv.className = 'tv'; const c = document.createElement('code'); c.textContent = secret ? '••••••••' : value; if (wide) c.className = 'brk';
  tv.append(c);
  const mk = (ic, aria) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'sq'; b.title = b.ariaLabel = aria; b.innerHTML = svg(ic); return b; };
  let shown = false;
  if (secret) {
    const eye = mk('eye', 'Mostrar senha');
    eye.onclick = async () => {
      if (shown) { shown = false; c.textContent = '••••••••'; eye.firstChild.firstChild.setAttribute('href', '#i-eye'); return; }
      const s = await secret().catch(() => ''); c.textContent = s || 'Use a senha digitada ao entrar'; if (s) { shown = true; eye.firstChild.firstChild.setAttribute('href', '#i-eye-off'); }
    }; tv.append(eye);
  }
  const cp = mk('copy', 'Copiar ' + label.toLowerCase());
  cp.onclick = async () => { const txt = secret ? await secret().catch(() => '') : value; if (!txt) return toast('Use a senha que você digitou ao entrar.', true); if (await copy(txt, label.split(' ')[0] + ' copiado!')) { cp.classList.add('done'); setTimeout(() => cp.classList.remove('done'), 1400); } };
  tv.append(cp); t.append(th, tv); return t;
}
async function copiaTudo() {
  const m = me, l = ['Usuário: ' + m.usuario, 'Senha: ' + (await senha().catch(() => '') || NOPASS)];
  if (m.host) l.push('Servidor: ' + m.host, 'Porta: ' + m.porta); if (m.uuid) l.push('UUID: ' + m.uuid);
  copy(l.join('\n'), 'Dados copiados!');
}
async function gerarUuid() {
  const b = $('#vUuid'); b.disabled = true;
  const { r, d } = await api('/api/cliente/uuid', { method: 'POST', body: '{}' }); b.disabled = false;
  if (r.ok && d.uuid) { me.uuid = d.uuid; me.link = d.link; renderConta(); toast('UUID gerado!'); } else toast(d.error || 'Não foi possível gerar agora.', true);
}

/* ---------- pagamentos ---------- */
async function loadHist() {
  const { r, d } = await api('/api/cliente/pedidos', { cache: 'no-store' });
  const body = $('#histB'); body.replaceChildren();
  if (!r.ok) { hist = null; $('#histT').hidden = true; $('#histEmpty').hidden = false; $('#histEmpty').querySelector('p').textContent = 'Não foi possível carregar o histórico'; toast(d.error || 'Não foi possível carregar o histórico.', true); return; }
  hist = d.pedidos || [];
  $('#histEmpty').querySelector('p').textContent = 'Nenhum pagamento ainda';
  $('#histEmpty').hidden = hist.length > 0; $('#histT').hidden = !hist.length;
  const ROT = { pago: ['ok', 'Pago'], estornado: ['bad', 'Estornado'], pendente: ['warn', 'Aguardando'], divergente: ['warn', 'Em análise'] };
  hist.forEach(p => {
    const tr = document.createElement('tr'), td = () => document.createElement('td');
    const a = td(), b = document.createElement('b'); b.textContent = 'Plano ' + p.plano; const s = document.createElement('small'); s.textContent = '#' + p.id + (p.renovacao === false ? ' • primeira compra' : ' • renovação'); a.append(b, s);
    const q = td(); q.textContent = p.quando ? new Date(p.quando).toLocaleDateString('pt-BR') : '—';
    const mt = td(); mt.textContent = p.metodo; const v = td(); v.className = 'strong tab-n'; v.textContent = brl(p.preco);
    const st = td(), bg = document.createElement('span'), rt = ROT[p.status] || ['warn', p.status]; bg.className = 'badge ' + rt[0]; bg.textContent = rt[1]; st.append(bg);
    tr.append(a, q, mt, v, st); body.append(tr);
  });
}

/* ---------- janelas ---------- */
let lastFocus = null;
function openModal(id) { lastFocus = document.activeElement; $(id).hidden = false; document.body.style.overflow = 'hidden'; const f = $(id).querySelector('input:not([readonly]),button.accent'); if (f && !/mRenew/.test(id)) setTimeout(() => f.focus(), 30); }
function closeModals() {
  $$('.modal').forEach(m => m.hidden = true); document.body.style.overflow = '';
  clearInterval(pixTimer); if (lastFocus && lastFocus.focus) try { lastFocus.focus(); } catch { }
}
function closeRenew() { clearInterval(poll); clearInterval(pixTimer); const w = !$('#rnWait').hidden || !$('#rnPix').hidden; if (!w) ss.set('pd', ''); closeModals(); if (!$('#rnOk').hidden) carrega(); }

/* renovar */
const dEco = p => { const ref = me.planos.reduce((a, x) => x.dias < a.dias ? x : a, me.planos[0]); const e = p !== ref && ref.preco > 0 ? Math.round((1 - (p.preco / p.dias) / (ref.preco / ref.dias)) * 100) : 0; return e >= 5 ? e : 0; };
const rnStep = k => ['Pick', 'Pix', 'Wait', 'Ok', 'Bad'].forEach(x => $('#rn' + x).hidden = x !== k);
function openRenew() {
  if (!me || !me.planos || !me.planos.length) return;
  $('#rnT').textContent = me.teste ? 'Assinar plano via Pix' : 'Renovar assinatura via Pix';
  const g = $('#rnPlans'); g.replaceChildren(); $('#rnErr').hidden = true; rnStep('Pick');
  me.planos.forEach(p => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'per'; b.dataset.id = p.id;
    const e = dEco(p); if (e) { const em = document.createElement('em'); em.textContent = '-' + e + '%'; b.append(em); }
    const n = document.createElement('b'); n.textContent = p.nome; const s = document.createElement('small'); s.textContent = plural(p.dias, 'dia', 'dias'); b.append(n, s);
    b.onclick = () => pick(p); g.append(b);
  });
  pick(me.planos.find(p => p.destaque) || me.planos[0]);
  openModal('#mRenew'); $('#rnGo').focus();
}
function pick(p) {
  sel = p; $$('#rnPlans .per').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === p.id));
  const base = me.dias != null && me.dias >= 0 && me.expira ? me.expira : isoLocal(new Date());
  $('#rnDate').textContent = fmtDate(addDias(base, p.dias)); $('#rnPrice').textContent = brl(p.preco);
}
async function gerarPix() {
  const b = $('#rnGo'), l = b.querySelector('span'); $('#rnErr').hidden = true; b.disabled = true; l.textContent = 'Gerando Pix…';
  try {
    const { r, d } = await api('/api/cliente/renovar', { method: 'POST', body: JSON.stringify({ plano: sel.id, metodo: 'pix' }) });
    if (!r.ok || !(d.pix || d.url)) throw new Error(d.error || 'Não foi possível gerar o Pix agora. Tente de novo.');
    ss.set('pd', d.id);
    if (d.pix) { renderPix(d.pix, 'Plano ' + sel.nome + ' • ' + brl(sel.preco)); acompanha(d.id); }
    else location.href = d.url;
  } catch (e) { const er = $('#rnErr'); er.hidden = false; er.querySelector('span').textContent = e.message; }
  b.disabled = false; l.textContent = 'Gerar Pix';
}
function renderPix(pix, label) {
  clearInterval(pixTimer); if ($('#mRenew').hidden) openModal('#mRenew');
  $('#pixInfo').textContent = label || '';
  const img = $('#pixQr'); if (pix.qr) { img.src = 'data:image/png;base64,' + pix.qr; img.hidden = false; } else img.hidden = true;
  $('#pixCode').value = pix.codigo; pixCode = pix.codigo; $('#pixNew').hidden = true; $('#pixCopy').hidden = false;
  const tick = () => {
    const s = Math.max(0, Math.round((pix.ate - Date.now()) / 1000));
    if (!s) { clearInterval(pixTimer); $('#pixTimer').textContent = 'Esse Pix expirou. Se você já pagou, aguarde alguns segundos; senão, volte e gere um novo.'; img.hidden = true; $('#pixCopy').hidden = true; $('#pixNew').hidden = false; return; }
    $('#pixTimer').textContent = 'Válido por ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  };
  tick(); pixTimer = setInterval(tick, 1000); rnStep('Pix');
}
function paidView(d) {
  clearInterval(poll); clearInterval(pixTimer); ss.set('pd', ''); if ($('#mRenew').hidden) openModal('#mRenew');
  $('#okT').textContent = d.renovacao ? 'Renovação confirmada!' : 'Pagamento aprovado!';
  $('#okP').textContent = 'Plano ' + d.plano + ' • +' + plural(d.dias, 'dia', 'dias');
  nextSteps();
  $('#okU').textContent = d.usuario; $('#okD').textContent = fmtDate(d.expira); rnStep('Ok'); hist = null; if (tab === 'payments') loadHist();
}
function nextSteps() {
  const p = $('#okPush'); p.hidden = !(cfg.push && cfg.push.on && PUSH_OK && Notification.permission !== 'denied');
  pushSub().then(s => { $('#okPushT').textContent = s ? 'Avisos já ativados' : 'Ativar avisos neste aparelho'; p.disabled = !!s; });
  const a = $('#okApp'); a.hidden = !cfg.appUrl; if (cfg.appUrl) { a.href = cfg.appUrl; $('#okAppT').textContent = cfg.appLabel || 'Baixar aplicativo'; }
  const b = $('#okApp2'); b.hidden = !cfg.clienteAppUrl; if (cfg.clienteAppUrl) { b.href = cfg.clienteAppUrl; $('#okApp2T').textContent = cfg.clienteAppLabel || 'App da área do cliente'; }
  fillContato();
}
function fillContato() { const c = (me && me.contato) || {}; $$('[data-cform]').forEach(f => { f.whatsapp.value = c.whatsapp ? c.whatsapp.replace(/^55(\d\d)(\d{4,5})(\d{4})$/, '($1) $2-$3') : ''; f.email.value = c.email || ''; }); }
async function salvaContato(ev) {
  ev.preventDefault(); const f = ev.target, er = f.querySelector('.ferr'), b = f.querySelector('button'); er.hidden = true; b.disabled = true;
  const { r, d } = await api('/api/cliente/contato', { method: 'POST', body: JSON.stringify({ whatsapp: f.whatsapp.value, email: f.email.value }) });
  b.disabled = false;
  if (!r.ok) { er.hidden = false; er.querySelector('span').textContent = d.error || 'Não foi possível salvar agora.'; return; }
  me.contato = d.contato || {}; fillContato(); toast(me.contato.whatsapp || me.contato.email ? 'Contato salvo!' : 'Contato removido.');
}
function badView(t, p) { clearInterval(poll); clearInterval(pixTimer); if ($('#mRenew').hidden) openModal('#mRenew'); $('#badT').textContent = t; $('#badP').textContent = p; const w = $('#badWa'); w.hidden = !cfg.whatsapp; if (cfg.whatsapp) w.href = wa('pedido ' + ss.get('pd')); rnStep('Bad'); }
async function checa(id, first) {
  try {
    const r = await fetch('/api/pedidos/' + encodeURIComponent(id)), d = await r.json().catch(() => ({}));
    if (!r.ok) { if (r.status === 429) return; ss.set('pd', ''); clearInterval(poll); if (!first) badView('Pedido não encontrado', 'Não achamos esse pedido. Se você pagou, fale com a gente no WhatsApp.'); else carrega(); return; }
    if (d.status === 'pago') return paidView(d);
    if (d.status === 'estornado') return badView('Pagamento estornado', 'Esse pagamento foi devolvido.');
    if (d.status === 'divergente') return badView('Valor do pagamento diferente', 'O valor pago não confere com o plano. Chame no WhatsApp para resolvermos rápido.');
    if (d.pix) { if (pixCode !== d.pix.codigo) renderPix(d.pix, 'Plano ' + d.plano); return; }
    if (d.url && first) { location.href = d.url; }
  } catch { }
}
function acompanha(id) {
  if ($('#mRenew').hidden) { openModal('#mRenew'); rnStep('Wait'); }
  const t0 = Date.now(); checa(id, true); clearInterval(poll);
  poll = setInterval(() => { if (Date.now() - t0 > 30 * 60e3) { clearInterval(poll); return; } checa(id, false); }, 3000);
}
function voltaRenew() { clearInterval(poll); clearInterval(pixTimer); ss.set('pd', ''); pixCode = ''; if (me && me.planos && me.planos.length) { $('#rnErr').hidden = true; rnStep('Pick'); } else closeModals(); }

/* senha */
function openPass() { $('#fPass').reset(); $('#pwErr').hidden = true; ['pw0', 'pw1', 'pw2'].forEach(i => { $('#' + i).type = 'password'; }); openModal('#mPass'); }
async function trocaSenha(ev) {
  ev.preventDefault(); const er = $('#pwErr'), say = m => { er.hidden = !m; er.querySelector('span').textContent = m || ''; };
  const a = $('#pw0').value, n = $('#pw1').value, c = $('#pw2').value; say('');
  if (n.length < 4) return say('A nova senha precisa ter pelo menos 4 caracteres.');
  if (n !== c) return say('A confirmação não é igual à nova senha.');
  if (n === a) return say('A nova senha precisa ser diferente da atual.');
  const b = $('#pwGo'); b.disabled = true;
  const { r, d } = await api('/api/cliente/trocar-senha', { method: 'POST', body: JSON.stringify({ atual: a, nova: n }) });
  b.disabled = false;
  if (!r.ok) return say(d.error || 'Não foi possível trocar a senha agora.');
  senhaCache = n; closeModals(); toast('Senha alterada! Atualize no seu aplicativo.');
}

/* guia */
const GUIA = {
  android: ['Baixe e instale o aplicativo de conexão (botão abaixo ou peça o link ao suporte).', 'Abra o aplicativo e crie ou importe uma configuração nova.', 'Preencha usuário, senha, servidor e porta da aba Credenciais.', 'Salve e toque em conectar. Se pedir permissão de VPN, aceite.']
};
function guide(k) {
  const ol = document.createElement('ol'); GUIA[k].forEach(t => { const li = document.createElement('li'); li.textContent = t; ol.append(li); });
  const body = $('#gdBody'); body.replaceChildren(ol);
  const ex = (u, t, ic) => { const a = document.createElement('a'); a.className = 'btn pill block'; a.href = u; a.target = '_blank'; a.rel = 'noopener'; a.innerHTML = svg(ic); a.append(t); body.append(a); };
  if (cfg.appUrl) ex(cfg.appUrl, cfg.appLabel || 'Baixar aplicativo', 'download');
  if (cfg.whatsapp) ex(wa('preciso de ajuda para instalar'), 'Falar com o suporte', 'message-circle');
}
function openGuide() { guide('android'); openModal('#mGuide'); }

/* ---------- avisos de vencimento (push) ---------- */
const PUSH_OK = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const b64 = s => { const p = '='.repeat((4 - s.length % 4) % 4), r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, c => c.charCodeAt(0)); };
async function pushSub() { try { const reg = await navigator.serviceWorker.getRegistration('/cliente/'); return reg ? await reg.pushManager.getSubscription() : null; } catch { return null; } }
async function pushRender() {
  const btn = $('#pushBtn'), dias = (cfg.push && cfg.push.dias && cfg.push.dias[0]) || 3;
  btn.hidden = !(cfg.push && cfg.push.on && me && me.status !== 'bloqueado'); if (btn.hidden) return;
  btn.disabled = false; $('#pushP').textContent = 'Aviso neste aparelho ' + dias + ' dias antes de vencer';
  if (!PUSH_OK) { btn.disabled = true; $('#pushP').textContent = /iPhone|iPad|iPod/.test(navigator.userAgent) ? 'No iPhone: Compartilhar > Adicionar à Tela de Início e abra por lá' : 'Este navegador não aceita notificações'; return; }
  if (Notification.permission === 'denied') { btn.disabled = true; $('#pushP').textContent = 'Bloqueado no navegador. Libere nas configurações do site'; return; }
  const sub = await pushSub(); $('#pushT').textContent = sub ? 'Avisos ativados' : 'Avisos de vencimento';
  if (sub) $('#pushP').textContent = 'Toque para desativar neste aparelho';
}
async function pushToggle() {
  const btn = $('#pushBtn'); btn.disabled = true;
  try {
    const sub = await pushSub();
    if (sub) { await api('/api/cliente/push/unsub', { method: 'POST', body: JSON.stringify({ endpoint: sub.endpoint }) }); await sub.unsubscribe(); toast('Avisos desativados.'); }
    else {
      const perm = await Notification.requestPermission(); if (perm !== 'granted') throw new Error('Sem permissão para notificar.');
      const reg = await navigator.serviceWorker.register('/cliente/sw.js', { scope: '/cliente/' }); await navigator.serviceWorker.ready;
      const nova = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(cfg.push.key) });
      const { r, d } = await api('/api/cliente/push/sub', { method: 'POST', body: JSON.stringify({ sub: nova.toJSON() }) });
      if (!r.ok) { await nova.unsubscribe(); throw new Error(d.error || 'Não foi possível ativar os avisos.'); }
      toast('Avisos ativados!');
    }
  } catch (e) {
    const m = String(e && e.message || '');
    alert(/push service|AbortError|registration failed/i.test(m) ? 'Este celular não conseguiu se conectar ao serviço de notificações do Google. Confira: 1) internet sem VPN ou DNS privado bloqueando; 2) Google Play Services atualizado; 3) Chrome sem economia de dados; 4) data e hora automáticas. Depois feche o Chrome e tente de novo. Se não funcionar neste aparelho, avise o suporte.' : (m || 'Não foi possível concluir.'));
  }
  pushRender();
}

/* ---------- início ---------- */
(async () => {
  $$('[data-year]').forEach(e => e.textContent = new Date().getFullYear());
  try { cfg = await (await fetch('/api/cliente/config')).json(); } catch { }
  try { cfg.push = await (await fetch('/api/cliente/push/config')).json(); } catch { }
  $('#lhelp').hidden = !cfg.teste;
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-tab],[data-goto],[data-act],[data-close],[data-eye],[data-gd]');
    if (e.target.classList && e.target.classList.contains('modal')) return e.target.id === 'mRenew' ? closeRenew() : closeModals();
    if (!t) return;
    if (t.dataset.tab) goTab(t.dataset.tab); else if (t.dataset.goto) goTab(t.dataset.goto);
    else if (t.dataset.act === 'renew') openRenew(); else if (t.dataset.act === 'pass') openPass(); else if (t.dataset.act === 'guide') openGuide();
    else if (t.hasAttribute('data-close')) (t.closest('#mRenew') ? closeRenew() : closeModals());
    else if (t.dataset.eye) { const i = $('#' + t.dataset.eye), on = i.type === 'password'; i.type = on ? 'text' : 'password'; t.firstChild.firstChild.setAttribute('href', on ? '#i-eye-off' : '#i-eye'); }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$$('.modal').every(m => m.hidden)) $('#mRenew').hidden ? closeModals() : closeRenew(); });
  $('#fLogin').addEventListener('submit', entrar); $('#fPass').addEventListener('submit', trocaSenha);
  $('#sair').onclick = () => sair(false);
  $('#bRenew').onclick = openRenew; $('#aGuide').onclick = openGuide; $('#aPass').onclick = openPass;
  $('#qCopyU').onclick = () => copy(me.usuario, 'Usuário copiado!'); $('#qCopyAll').onclick = copiaTudo; $('#vCopyAll').onclick = copiaTudo;
  $('#vUuid').onclick = gerarUuid; $('#pushBtn').onclick = pushToggle;
  $$('[data-cform]').forEach(f => f.addEventListener('submit', salvaContato)); $('#okPush').onclick = async () => { await pushToggle(); nextSteps(); };
  $('#rnGo').onclick = gerarPix; $('#pixNew').onclick = voltaRenew; $('#badBack').onclick = voltaRenew; $('#okBack').onclick = closeRenew;
  $('#pixCopy').onclick = () => copy(pixCode, 'Código Pix copiado!');
  const fromUrl = new URLSearchParams(location.search).get('pedido') || '';
  if (OK_ID(fromUrl)) { ss.set('pd', fromUrl); history.replaceState(null, '', location.pathname); }
  token = ss.get('tk');
  if (token && await carrega()) { const pend = ss.get('pd'); if (OK_ID(pend)) acompanha(pend); }
  else showLogin(token ? '' : (OK_ID(ss.get('pd')) ? 'Entre para ver o resultado do seu pagamento.' : ''));
})();
