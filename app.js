const MIN = -60, MAX = 6;   // faixa do fader em dB
const $ = (s) => document.querySelector(s);
const mesa = $('#mesa'), status = $('#status');
const GRUPOS = [
  ['Bumbo', /bumbo|kick|\bbd\b/i], ['Caixa', /caixa|snare|\bsd\b/i], ['Tons', /\btom|toms|floor|surdo/i],
  ['Chimbal', /chimbal|hi.?hat|\bhh\b|hat/i], ['Pratos', /prato|cymbal|crash|ride|china|splash|overhead|\boh\b/i],
  ['Ambiente', /ambiente|room|amb|hall|reverb|verb|slr/i], ['Outros', /.*/]];
const grupoDe = (nome) => GRUPOS.findIndex(([, re]) => re.test(nome || ''));
let ordemSig = '';
let autorizado = false, ws, tokenKey = 'dc_token', fx = new Map(), arrastando = null, ultimaEnv = 0;

// 0 dB fica a 2/3 do caminho (de baixo para cima): -60..0 dB ocupa os 2/3 de baixo e 0..+6 dB o terço de cima
const ZERO = 2 / 3;
const dbParaY = (db) => { const d = Math.max(MIN, Math.min(MAX, db)); const pos = d <= 0 ? (d - MIN) / (0 - MIN) * ZERO : ZERO + d / MAX * (1 - ZERO); return 1 - pos; };
const yParaDb = (y) => { const pos = 1 - y; const db = pos <= ZERO ? MIN + pos / ZERO * (0 - MIN) : (pos - ZERO) / (1 - ZERO) * MAX; return db < MIN + 0.8 ? -150 : Math.round(db * 10) / 10; };
const txtDb = (db) => (db <= MIN ? '-∞' : db.toFixed(1)) + ' dB';
const nivel = (pk) => 1 - dbParaY(pk);   // o medidor usa a mesma escala do fader (0 dB a 2/3)

function aoMsg(m) {
    if (m.t === 'hello') {
      if (m.ok) { autorizado = true; $('#pareio').hidden = true; if (m.local) $('#bnet').hidden = false; if (m.codigo) $('#info').textContent = 'Código para parear celular: ' + m.codigo; }
      else { localStorage.removeItem(tokenKey); $('#pareio').hidden = false; $('#msg').textContent = m.msg || ''; }
    } else if (m.t === 'pair') {
      if (m.ok) { autorizado = true; localStorage.setItem(tokenKey, m.token); $('#pareio').hidden = true; } else $('#msg').textContent = m.msg;
    } else if (m.t === 'nuvem') statusNuvem(m);
    else if (m.t === 'estado') desenhar(m);
    else if (m.t === 'picos') picos(m);
    else if (m.t === 'plugins') mostrarPlugins(m.lista || []);
}

// ---------- internet (só no Mac da bateria) ----------
const TXT_NUVEM = { parado: 'Desconectado da internet.', conectando: 'Conectando…', ativa: 'Conectado. Você pode controlar de qualquer lugar.', erro: 'Erro.' };
function statusNuvem(m) {
  if (!m.configurado) { $('#nstatus').textContent = 'Ainda não configurado: falta o endereço e a chave do Supabase em web/config.json.'; $('#nform').hidden = true; $('#bnet').textContent = 'Internet: —'; return; }
  const ativa = m.estado === 'ativa';
  $('#nstatus').textContent = (TXT_NUVEM[m.estado] || '') + (m.email ? ' Conta: ' + m.email + '.' : '') + (ativa ? ' Controles conectados agora: ' + m.controles + '.' : '') + (m.msg ? ' ' + m.msg : '');
  $('#nmail').hidden = $('#nsenha').hidden = $('#nentrar').hidden = !!m.email && m.estado !== 'parado';
  $('#nsair').hidden = !(m.email && m.estado !== 'parado');
  $('#bnet').textContent = 'Internet: ' + (ativa ? 'ligada' : m.estado === 'conectando' ? '…' : 'desligada');
  $('#bnet').classList.toggle('tem', ativa);
}
$('#bnet').onclick = () => { $('#pnet').hidden = false; ws.send(JSON.stringify({ t: 'nuvem_status' })); };
$('#nfecha').onclick = () => { $('#pnet').hidden = true; };
$('#nform').onsubmit = (ev) => { ev.preventDefault(); ws.send(JSON.stringify({ t: 'nuvem_entrar', email: $('#nmail').value, senha: $('#nsenha').value })); $('#nsenha').value = ''; };
$('#nsair').onclick = () => ws.send(JSON.stringify({ t: 'nuvem_sair' }));

function conectar() {
  ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host);
  ws.onopen = () => { const t = localStorage.getItem(tokenKey); if (t) ws.send(JSON.stringify({ t: 'hello', token: t })); };
  ws.onclose = () => { status.textContent = 'sem conexão — tentando de novo…'; status.className = ''; setTimeout(conectar, 1500); };
  ws.onmessage = (e) => aoMsg(JSON.parse(e.data));
}
$('#parear').onclick = () => ws.send(JSON.stringify({ t: 'pair', codigo: $('#cod').value, nome: navigator.userAgent.includes('Mobile') ? 'Celular' : 'Computador' }));
setTimeout(() => { if (!autorizado && ws && ws.readyState === 1) $('#pareio').hidden = false; }, 1200);

function cmd(c, guid, valor) { if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'cmd', cmd: c, guid, valor })); }

function desenhar(m) {
  if (!m.conectado) { $('#bkits').hidden = true; $('#bssd').hidden = true; $('#bsai').hidden = true; $('#bvel').hidden = true; $('#bpre').hidden = true; status.textContent = ({ mac_offline: 'Mac da bateria desconectado da internet', sem_internet: 'Sem conexão com a internet…', canal_recusado: 'Canal recusado pelo Supabase (SQL não executado?)', saiu: 'Você saiu. Entre de novo.' })[m.motivo] || ('REAPER/ajudante não encontrado (' + (m.motivo || '') + ')'); status.className = ''; mesa.innerHTML = ''; fx.clear(); ordemSig = ''; return; }
  status.textContent = 'REAPER conectado — ' + (m.projeto || 'projeto sem nome') + (m.versao ? ' · ajudante ' + m.versao : ''); status.className = 'ok';
  const vivos = new Set();
  for (const f of m.faixas) {
    vivos.add(f.guid);
    let e = fx.get(f.guid);
    if (!e) {
      const d = document.createElement('div'); d.className = 'f';
      d.innerHTML = '<div class="n"></div><div class="fw"><div class="tr"></div><div class="z0"></div><div class="me"><i></i></div><div class="kn"></div></div><div class="db"></div><div class="fb"><button class="bfx">FX</button></div><div class="pw"><div class="pc"></div><div class="pk"></div></div><div class="pt"></div><div class="b"><button class="m">M</button><button class="s">S</button></div>';
      e = { d, n: d.querySelector('.n'), kn: d.querySelector('.kn'), fw: d.querySelector('.fw'), db: d.querySelector('.db'), me: d.querySelector('.me i'), bfx: d.querySelector('.bfx'), pw: d.querySelector('.pw'), pk: d.querySelector('.pk'), pt: d.querySelector('.pt'), pan: f.pan || 0, m: d.querySelector('.m'), s: d.querySelector('.s'), vol: f.vol };
      e.m.onclick = () => cmd('mute', f.guid, e.m.classList.contains('on') ? 0 : 1);
      e.s.onclick = () => cmd('solo', f.guid, e.s.classList.contains('on') ? 0 : 1);
      // Tocar no fader (a "bolinha"): ele acompanha o dedo normalmente.
      // Tocar no caminho do volume: ajuste FINO — o fader anda só metade do que o dedo andar.
      const mover = (ev) => {
        const g = e.g0; if (!g) return;
        const y = Math.max(0, Math.min(1, g.p + (ev.clientY - g.y) / g.h * g.razao));
        e.vol = yParaDb(y); pintaFader(e);
        if (Date.now() - ultimaEnv > 30) { ultimaEnv = Date.now(); cmd('setvol', f.guid, e.vol); }
      };
      const solta = () => { if (arrastando === f.guid) { e.seguraVol = Date.now() + 1500; cmd('setvol', f.guid, e.vol); arrastando = null; e.g0 = null; e.fw.classList.remove('fino'); } };
      e.fw.onpointerdown = (ev) => {
        arrastando = f.guid; try { e.fw.setPointerCapture(ev.pointerId); } catch {}
        const fino = !ev.target.closest('.kn');
        e.g0 = { y: ev.clientY, p: dbParaY(e.vol), h: e.fw.getBoundingClientRect().height || 1, razao: fino ? 0.5 : 1 };
        e.fw.classList.toggle('fino', fino);
      };
      e.fw.onpointermove = (ev) => { if (arrastando === f.guid) mover(ev); };
      e.fw.onpointerup = solta; e.fw.onpointercancel = solta;
      e.bfx.onclick = () => abrirFx(f.guid, f.name);
      const panDe = (ev) => { const r = e.pw.getBoundingClientRect(); let p = ((ev.clientX - r.left) / r.width) * 2 - 1; p = Math.round(Math.max(-1, Math.min(1, p)) * 100) / 100; return Math.abs(p) < 0.04 ? 0 : p; };
      const movePan = (ev) => { e.pan = panDe(ev); pintaPan(e); if (Date.now() - ultimaEnv > 30) { ultimaEnv = Date.now(); cmd('pan', f.guid, e.pan); } };
      e.pw.onpointerdown = (ev) => { arrastando = f.guid + 'p'; e.pw.setPointerCapture(ev.pointerId); movePan(ev); };
      e.pw.onpointermove = (ev) => { if (arrastando === f.guid + 'p') movePan(ev); };
      e.pw.onpointerup = () => { if (arrastando === f.guid + 'p') { e.seguraPan = Date.now() + 1500; cmd('pan', f.guid, e.pan); arrastando = null; } };
      e.pw.ondblclick = () => { e.pan = 0; pintaPan(e); cmd('pan', f.guid, 0); };
      fx.set(f.guid, e);
    }
    e.n.textContent = f.name || ('Faixa ' + f.num);
    if (arrastando !== f.guid && !(e.seguraVol > Date.now())) { e.vol = f.vol; pintaFader(e); }
    if (arrastando !== f.guid + 'p' && !(e.seguraPan > Date.now())) { e.pan = f.pan || 0; pintaPan(e); }
    e.bfx.classList.toggle('tem', f.nfx > 0); e.nome = f.name || ('Faixa ' + f.num);
    e.num = f.num; e.chave = f.pai ? 'p:' + f.pai : (f.folder ? 'p:' + f.guid : 'r:' + grupoDe(f.name)); e.pasta = !!f.folder;
    
    e.m.classList.toggle('on', !!f.mute); e.s.classList.toggle('on', !!f.solo);
  }
  for (const [g, e] of fx) if (!vivos.has(g)) { e.d.remove(); fx.delete(g); }
  organizar();
  atualizarPainel(m.foco);
  atualizarKits(m);
  atualizarFx(m.cadeia);
  ponteTela(m.foco);
  if (m.aviso && fxjGuid && m.aviso.id !== avisoId && avisoId !== null) $('#fxjmsg').textContent = m.aviso.texto;
  $('#bssd').hidden = false; $('#bsai').hidden = false; $('#bvel').hidden = !ssdGuid; $('#bpre').hidden = false; atualizarPresets(m.presets || []); atualizarSsdPresets(m);
  if (m.aviso && m.aviso.id !== avisoId) { if (painel && avisoId !== null) $('#pmsg').textContent = m.aviso.texto; if (avisoId !== null) { const t = $('#toast'); t.textContent = m.aviso.texto; t.hidden = false; clearTimeout(window._tt); window._tt = setTimeout(() => { t.hidden = true; }, 12000); } avisoId = m.aviso.id; }
}
// ---------- medidores a 60 quadros por segundo ----------
// O REAPER entrega os picos ~30x por segundo; aqui a barra sobe rápido e cai suave, desenhada a cada quadro da tela.
const alvoPk = new Map();   // guid -> dB mais recente
let ultimoRta = null;
function picos(m) {
  for (const [g, l, r] of m.p) alvoPk.set(g, Math.max(l, r));
  if (m.rta) { ultimoRta = { ok: true, v: m.rta }; if (window.fxReaperUI && window.fxReaperUI.setRta) window.fxReaperUI.setRta(ultimoRta); } else ultimoRta = null;
}
let tQuadro = performance.now();
function quadroMedidores(t) {
  const dt = Math.min(0.1, (t - tQuadro) / 1000); tQuadro = t;
  for (const [g, e] of fx) {
    const alvo = alvoPk.has(g) ? alvoPk.get(g) : -150;
    if (e.lv == null) e.lv = -150;
    e.lv = alvo > e.lv ? e.lv + (alvo - e.lv) * Math.min(1, dt * 40) : Math.max(alvo, e.lv - 45 * dt);   // sobe em ~25 ms, cai 45 dB/s
    const h = Math.round(nivel(e.lv) * 1000) / 10;
    if (h !== e.hAnt) { e.hAnt = h; e.me.style.height = h + '%'; }
  }
  requestAnimationFrame(quadroMedidores);
}
requestAnimationFrame(quadroMedidores);
function organizar() {
  // grupos: pasta do REAPER (a pasta e suas filhas) ou, para faixas soltas, o grupo pelo nome
  const gr = new Map();
  for (const e of fx.values()) {
    if (!gr.has(e.chave)) gr.set(e.chave, { itens: [], min: e.num, titulo: null });
    const g = gr.get(e.chave); g.itens.push(e); g.min = Math.min(g.min, e.num);
  }
  for (const [k, g] of gr) {
    const pasta = g.itens.find((x) => x.pasta);
    g.titulo = pasta ? pasta.nome : (k.startsWith('r:') ? GRUPOS[Number(k.slice(2))][0] : '');
    g.itens.sort((a, b) => a.num - b.num);
  }
  const lista = [...gr.values()].sort((a, b) => a.min - b.min);
  const sig = lista.map((g) => g.titulo + '[' + g.itens.map((e) => e.num + (e.pasta ? 'P' : '')).join(',') + ']').join('|') + '#' + [...fx.keys()].join(',');
  if (sig === ordemSig) return;
  ordemSig = sig;
  mesa.innerHTML = ''; subs.innerHTML = '';
  for (const g of lista) {
    const pasta = g.itens.find((x) => x.pasta);
    if (!pasta) {   // faixas soltas: aparecem direto na mesa
      for (const e of g.itens) { e.d.classList.remove('pasta'); e.n.onclick = null; e.n.removeAttribute('data-n'); mesa.appendChild(e.d); }
      continue;
    }
    // pasta do REAPER: só a faixa da pasta aparece na mesa; as filhas ficam recolhidas e abrem ao tocar no nome da pasta
    const filhas = g.itens.filter((x) => x !== pasta);
    const chave = pasta.chave;
    pasta.d.classList.add('pasta'); mesa.appendChild(pasta.d);
    if (filhas.length) {
      pasta.n.dataset.n = filhas.length; pasta.n.onclick = () => abrirSub(chave);
      const sp = document.createElement('div'); sp.className = 'subp'; sp.dataset.k = chave;
      sp.innerHTML = '<div class="subh"><b></b><button type="button">Fechar ✕</button></div><div class="fs"></div>';
      sp.querySelector('b').textContent = pasta.nome; sp.querySelector('button').onclick = fechaSub;
      const caixa = sp.querySelector('.fs');
      for (const e of filhas) { e.d.classList.remove('pasta'); e.n.onclick = null; e.n.removeAttribute('data-n'); caixa.appendChild(e.d); }
      subs.appendChild(sp);
    } else { pasta.n.onclick = null; pasta.n.removeAttribute('data-n'); }
  }
  if (subAberto) { const sp = subs.querySelector('[data-k="' + subAberto + '"]'); if (sp) { sp.classList.add('aberto'); subs.classList.add('ativo'); } else fechaSub(); }
}
// ---------- subgrupos recolhidos (tocar no nome da pasta abre as faixas dela) ----------
const subs = $('#subs'); let subAberto = null;
function abrirSub(k) { subAberto = k; subs.classList.add('ativo'); subs.querySelectorAll('.subp').forEach((x) => x.classList.toggle('aberto', x.dataset.k === k)); }
function fechaSub() { subAberto = null; subs.classList.remove('ativo'); subs.querySelectorAll('.subp').forEach((x) => x.classList.remove('aberto')); }
subs.addEventListener('click', (ev) => { if (ev.target === subs) fechaSub(); });
function pintaPan(e) {
  e.pk.style.left = ((e.pan + 1) / 2 * 100) + '%';
  e.pt.textContent = Math.abs(e.pan) < 0.01 ? 'C' : (e.pan < 0 ? 'E ' : 'D ') + Math.round(Math.abs(e.pan) * 100);
}
function pintaFader(e) { e.kn.style.top = (dbParaY(e.vol) * 100) + '%'; e.db.textContent = txtDb(e.vol); }
if (window.DC_REMOTO) { autorizado = true; ws = window.dcRemoto.ws; $('#pareio').hidden = true; status.textContent = 'entrando…'; window.dcRemoto.iniciar(aoMsg); } else conectar();

// ---------- painel de EQ / compressor ----------
const DEF = {
  vel: { titulo: 'Velocity por peça', add: 'Adicionar o controle de velocity no SSD5', sufixo: ' %', padrao: 0.5, secoes: [
    ['Velocity por peça (100% = sem mudança, 0% = peça muda, 200% = o dobro)', [['Bumbo', 0], ['Caixa', 1], ['Tons', 2], ['Chimbal', 3], ['Pratos', 4]]],
    ['Geral (vale para todas as peças)', [['Geral', 5]]]] },
  eq: { titulo: 'EQ (ReaEQ)', add: 'Adicionar EQ nesta faixa', secoes: [
    ['Corte de graves (filtro passa-altas)', [['Frequência', 12]]],
    ['Graves (shelf)', [['Frequência', 0], ['Ganho', 1], ['Largura', 2]]],
    ['Médio 1', [['Frequência', 3], ['Ganho', 4], ['Largura', 5]]],
    ['Médio 2', [['Frequência', 6], ['Ganho', 7], ['Largura', 8]]],
    ['Agudos (shelf)', [['Frequência', 9], ['Ganho', 10], ['Largura', 11]]],
    ['Geral', [['Ganho geral', 15]]]] },
  comp: { titulo: 'Compressor (ReaComp)', add: 'Adicionar compressor nesta faixa', secoes: [
    ['Compressor', [['Limiar (threshold)', 0], ['Taxa (ratio)', 1], ['Ataque', 2], ['Soltura (release)', 3], ['Joelho (knee)', 14], ['Pré-compressão', 4]]],
    ['Saída', [['Volume de saída', 11], ['Compensar ganho (auto)', 15, 'chave']]]] },
};
let painel = null, sliders = new Map(), esqueleto = '';
const P = $('#painel'), PC = $('#pcorpo');
function abrir(guid, tipo) {
  painel = { guid, tipo }; P.hidden = false; esqueleto = ''; cmd('foco', guid, tipo);
  for (const b of document.querySelectorAll('.abas button')) b.classList.toggle('at', b.dataset.t === tipo);
  document.querySelector('.abas').hidden = tipo === 'vel'; $('#padd').hidden = tipo !== 'vel'; $('#pmsg').textContent = '';
  const e = fx.get(guid); $('#pnome').textContent = (e ? e.nome : '') ;
  PC.innerHTML = '<div class="vazio">carregando…</div>';
}
for (const b of document.querySelectorAll('.abas button')) b.onclick = () => { if (painel) abrir(painel.guid, b.dataset.t); };
$('#pfecha').onclick = () => { if (painel) cmd('foco', painel.guid, ''); painel = null; P.hidden = true; };
$('#pon').onclick = () => { if (painel) cmd('fx_on', painel.guid, painel.tipo + ':' + ($('#pon').classList.contains('off') ? 1 : 0)); };
function atualizarPainel(foco) {
  if (!painel) return;
  if (!foco || foco.guid !== painel.guid || foco.tipo !== painel.tipo) return;
  const generico = /^i\d+$/.test(painel.tipo);
  const def = generico ? { add: 'Plugin não encontrado', secoes: [], generico: true } : DEF[painel.tipo];
  if (!foco.existe) {
    if (esqueleto !== 'vazio') { esqueleto = 'vazio'; PC.innerHTML = '<div class="vazio"><button>' + def.add + '</button></div>'; PC.querySelector('button').onclick = () => cmd('fx_add', painel.guid, painel.tipo); }
    return;
  }
  if (painel.tipo === 'vel' && foco.params.length < 53) {   // versao antiga do efeito: atualiza sozinho
    if (!window._atualizando) { window._atualizando = true; cmd('fx_atualizar', painel.guid, 'vel'); setTimeout(() => { window._atualizando = false; }, 4000); }
    PC.innerHTML = '<div class="vazio">Atualizando o controle de velocity para a versão nova…</div>'; esqueleto = ''; return;
  }
  $('#pon').textContent = foco.on ? 'Ligado' : 'Desligado'; $('#pon').classList.toggle('off', !foco.on);
  if (esqueleto !== 'ok:' + painel.tipo) {
    esqueleto = 'ok:' + painel.tipo; sliders.clear(); PC.innerHTML = ''; notasSig = ''; aprender = -1; contAnt = null;
    if (generico) def.secoes = secoesGenericas(foco.params);
    for (const [titulo, itens] of def.secoes) {
      const h = document.createElement('div'); h.className = 'sec'; h.textContent = titulo; PC.appendChild(h);
      for (const [rotulo, idx, modo] of itens) {
        const l = document.createElement('div'); l.className = 'sl';
        l.innerHTML = '<span></span><input type="range" min="0" max="1" step="0.001"><span></span>';
        l.children[0].textContent = rotulo;
        const inp = l.children[1], tx = l.children[2];
        if (modo === 'chave') { inp.step = '1'; }
        let ult = 0;
        inp.oninput = () => { arrastando = 'painel' + idx; if (Date.now() - ult > 40) { ult = Date.now(); cmd('fx_set', painel.guid, painel.tipo + ':' + idx + ':' + inp.value); } };
        inp.onchange = () => { cmd('fx_set', painel.guid, painel.tipo + ':' + idx + ':' + inp.value); setTimeout(() => { if (arrastando === 'painel' + idx) arrastando = null; }, 400); };
        if (def.padrao !== undefined) inp.ondblclick = () => { inp.value = def.padrao; cmd('fx_set', painel.guid, painel.tipo + ':' + idx + ':' + def.padrao); };
        sliders.set(idx, { inp, tx, linha: l, rotulo });
        PC.appendChild(l);
      }
    }
  }
  if (generico && !document.getElementById('gbusca')) { const b = document.createElement('input'); b.id = 'gbusca'; b.placeholder = 'filtrar parâmetros'; b.oninput = () => { const q = b.value.toLowerCase(); for (const [, s] of sliders) s.linha.style.display = s.rotulo.toLowerCase().includes(q) ? '' : 'none'; }; PC.prepend(b); }
  for (const p of foco.params) {
    const s = sliders.get(p.i); if (!s) continue;
    if (arrastando !== 'painel' + p.i) s.inp.value = p.v;
    s.tx.textContent = p.t + (def.sufixo || '');
  }
  if (painel.tipo === 'vel') notasVel(foco.params);
}

// ---------- kits do SSD5 (estados guardados) ----------
let avisoId = null, kitSig = '', ssdGuid = null;
const PK = $('#pkits');
function atualizarKits(m) {
  const f = m.faixas.find((x) => x.ssd); ssdGuid = f ? f.guid : null;
  $('#bkits').hidden = !ssdGuid;
  const sig = JSON.stringify(m.kits || []);
  if (sig === kitSig) return; kitSig = sig;
  const L = $('#klista'); L.innerHTML = '';
  if (!(m.kits || []).length) L.innerHTML = '<p class="dica">Nenhum kit guardado ainda.</p>';
  for (const n of m.kits || []) {
    const d = document.createElement('div'); d.className = 'kl';
    d.innerHTML = '<span></span><button class="c">Carregar</button><button class="x">Apagar</button>';
    d.querySelector('span').textContent = n;
    d.querySelector('.c').onclick = () => { if (ssdGuid && confirm('Carregar o kit "' + n + '" no SSD5?')) cmd('kit_carregar', ssdGuid, n); };
    d.querySelector('.x').onclick = () => { if (ssdGuid && confirm('Apagar o kit guardado "' + n + '"?')) cmd('kit_apagar', ssdGuid, n); };
    L.appendChild(d);
  }
}
$('#bkits').onclick = () => { PK.hidden = false; };
$('#kfecha').onclick = () => { PK.hidden = true; };
$('#ksalva').onclick = () => {
  const n = $('#knome').value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9_\- ]/g, '').trim().replace(/ +/g, '_').slice(0, 30);
  if (!n || !ssdGuid) return;
  cmd('kit_salvar', ssdGuid, n); $('#knome').value = '';
};

$('#bssd').onclick = () => { if (confirm('Abrir uma aba nova no REAPER com o SSD5 pronto (faixa do SSD5, 16 saídas e pastas)?')) cmd('ssd_abrir', '-', 1); };
let presetSig = '';
// presets do plugin SSD5 (os do botão "Save preset" do REAPER)
let ssdpSig = '';
function atualizarSsdPresets(m) {
  const l = m.ssdpresets || [], pad = m.ssdpadrao || '';
  const arq = m.ssdarq || []; const sig = JSON.stringify([l, pad, !!ssdGuid, arq]); if (sig === ssdpSig) return; ssdpSig = sig;
  const L = $('#slista'); L.innerHTML = '';
  if (!l.length) { const p = document.createElement('p'); p.className = 'dica'; p.textContent = 'Nenhum preset do SSD5 encontrado. Na janela do SSD5 no REAPER, use "Save preset" (botão de presets do plugin) e ele aparece aqui. Arquivos de preset do SSD5 vistos na pasta presets do REAPER: ' + (arq.length ? arq.join(', ') : 'nenhum') + '.'; L.appendChild(p); }
  l.forEach((n, i) => {
    const d = document.createElement('div'); d.className = 'kl';
    d.innerHTML = '<button class="est" title="Preset padrão ao abrir o SSD5">☆</button><span></span><button class="c">Aplicar</button>';
    d.querySelector('span').textContent = n;
    const est = d.querySelector('.est'); est.textContent = n === pad ? '★' : '☆'; est.classList.toggle('on', n === pad);
    est.onclick = () => cmd('ssd_padrao', ssdGuid || '-', n === pad ? -1 : i);
    const ap = d.querySelector('.c'); ap.disabled = !ssdGuid; ap.title = ssdGuid ? '' : 'Não há faixa com o SSD5 no projeto aberto';
    ap.onclick = () => { if (confirm('Aplicar o preset "' + n + '" ao SSD5? O som pode falhar por um instante.')) { cmd('ssd_preset', ssdGuid, i); $('#ppre').hidden = true; } };
    L.appendChild(d);
  });
}
function atualizarPresets(l) {
  const sig = JSON.stringify(l); if (sig === presetSig) return; presetSig = sig;
  const L = $('#plista'); L.innerHTML = '';
  if (!l.length) L.innerHTML = '<p class="dica">Nenhum preset encontrado. No REAPER, salve um modelo de faixa (botão direito na faixa > Save tracks as track template) e ele aparece aqui.</p>';
  l.forEach((n, i) => {
    const d = document.createElement('div'); d.className = 'kl';
    d.innerHTML = '<span></span><button class="c">Adicionar</button>'; d.querySelector('span').textContent = n;
    d.querySelector('.c').onclick = () => { if (confirm('Adicionar o preset "' + n + '" ao projeto aberto no REAPER?')) { cmd('preset_add', '-', i); $('#ppre').hidden = true; } };
    L.appendChild(d);
  });
}
$('#bpre').onclick = () => { $('#ppre').hidden = false; };
$('#pfech2').onclick = () => { $('#ppre').hidden = true; };
$('#bsai').onclick = () => { if (confirm('Criar 16 faixas, uma para cada saída do SSD5 (out 1 a 16), logo abaixo da faixa do SSD5?')) cmd('ssd_saidas', '-', 1); };

$('#bvel').onclick = () => { if (ssdGuid) { const e = { nome: 'SSD5 — velocity' }; abrir(ssdGuid, 'vel'); $('#pnome').textContent = 'SSD5 — velocity por peça'; } };

// ---------- notas MIDI de cada peça (painel velocity) ----------
const NOTAS_PADRAO = [[35, 36], [37, 38, 39, 40], [41, 43, 45, 47, 48, 50], [42, 44, 46], [49, 51, 52, 53, 55, 57, 59]];
const NOMES_PECA = ['Bumbo', 'Caixa', 'Tons', 'Chimbal', 'Pratos'];
const NOMES_NOTA = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const nomeNota = (n) => n + ' (' + NOMES_NOTA[n % 12] + (Math.floor(n / 12) - 1) + ')';
let masc = [], aprender = -1, contAnt = null, notasSig = '';
function lerMasc(params) {
  const m = [];
  for (let g = 0; g < 5; g++) { m[g] = []; for (let k = 0; k < 8; k++) { const p = params[12 + g * 8 + k]; m[g][k] = p ? Math.round(p.v * 65535) : 0; } }
  return m;
}
const notasDe = (m, g) => { const l = []; for (let k = 0; k < 8; k++) for (let b = 0; b < 16; b++) if (m[g][k] & (1 << b)) l.push(k * 16 + b); return l; };
function enviaMasc(g, k, valor) { masc[g][k] = valor; cmd('fx_set', painel.guid, 'vel:' + (12 + g * 8 + k) + ':' + (valor / 65535).toFixed(8)); }
function poeNota(g, n, ligar) {
  const k = Math.floor(n / 16), b = n % 16;
  if (ligar) for (let o = 0; o < 5; o++) if (o !== g && (masc[o][k] & (1 << b))) enviaMasc(o, k, masc[o][k] & ~(1 << b));   // uma nota so pertence a uma peca
  const novo = ligar ? (masc[g][k] | (1 << b)) : (masc[g][k] & ~(1 << b));
  if (novo !== masc[g][k]) enviaMasc(g, k, novo);
}
function notasVel(params) {
  if (params.length < 53) return;
  masc = lerMasc(params);
  const cont = Math.round(params[52].v * 1000), ultima = Math.round(params[6].v * 127);
  if (aprender >= 0 && contAnt !== null && cont !== contAnt) { poeNota(aprender, ultima, true); aprender = -1; notasSig = ''; }
  contAnt = cont;
  const sig = JSON.stringify(masc) + '|' + aprender + '|' + ultima;
  if (sig === notasSig && document.getElementById('notasvel')) return;
  notasSig = sig;
  let box = document.getElementById('notasvel');
  if (!box) { box = document.createElement('div'); box.id = 'notasvel'; PC.appendChild(box); }
  box.innerHTML = '<div class="sec">Notas MIDI de cada peça</div><p class="dica">Última nota recebida: <b>' + (cont === 0 && ultima === 0 ? '—' : nomeNota(ultima)) + '</b>. Toque uma peça na bateria para ver a nota dela. Use "Aprender" e toque a peça para adicionar a nota sem digitar.</p>';
  for (let g = 0; g < 5; g++) {
    const l = document.createElement('div'); l.className = 'nl';
    const t = document.createElement('b'); t.textContent = NOMES_PECA[g]; l.appendChild(t);
    for (const n of notasDe(masc, g)) { const c = document.createElement('button'); c.className = 'chip'; c.textContent = nomeNota(n) + ' ✕'; c.onclick = () => { poeNota(g, n, false); notasSig = ''; }; l.appendChild(c); }
    const inp = document.createElement('input'); inp.type = 'number'; inp.min = 0; inp.max = 127; inp.placeholder = 'nota'; l.appendChild(inp);
    const add = document.createElement('button'); add.textContent = 'Adicionar'; add.onclick = () => { const n = Number(inp.value); if (Number.isInteger(n) && n >= 0 && n <= 127) { poeNota(g, n, true); notasSig = ''; } }; l.appendChild(add);
    const ap = document.createElement('button'); ap.textContent = aprender === g ? 'Toque a peça…' : 'Aprender'; ap.className = aprender === g ? 'on' : ''; ap.onclick = () => { aprender = aprender === g ? -1 : g; notasSig = ''; }; l.appendChild(ap);
    box.appendChild(l);
  }
  const rs = document.createElement('button'); rs.textContent = 'Restaurar notas padrão (General MIDI)'; rs.className = 'rst';
  rs.onclick = () => { if (!confirm('Voltar as notas de todas as peças ao padrão?')) return; for (let g = 0; g < 5; g++) for (let k = 0; k < 8; k++) { let v = 0; for (const n of NOTAS_PADRAO[g]) if (Math.floor(n / 16) === k) v |= 1 << (n % 16); if (v !== masc[g][k]) enviaMasc(g, k, v); } notasSig = ''; };
  box.appendChild(rs);
}

$('#padd').onclick = () => { if (painel && painel.tipo === 'vel') cmd('fx_add', painel.guid, 'vel'); };

// ---------- janela FX da faixa (cadeia de plugins) ----------
let fxjGuid = null, fxjSig = '';
const FXJ = $('#fxj');
function abrirFx(guid, nome) { fxjGuid = guid; fxjSig = ''; $('#fxjnome').textContent = 'FX — ' + (nome || ''); $('#fxjlista').innerHTML = ''; $('#fxjmsg').textContent = 'Carregando…'; FXJ.hidden = false; cmd('fxj', guid, 1); }
$('#fxjfecha').onclick = () => { if (fxjGuid) cmd('fxj', fxjGuid, 0); fxjGuid = null; FXJ.hidden = true; };
function telaDe(nome, i) {
  if (/Drum Control Velocity/i.test(nome)) return 'vel';
  if (window.fxReaperUI && window.fxReaperUI.temTela(nome)) return 'm' + i;   // tela desenhada do plugin
  return 'i' + i;
}
function atualizarFx(c) {
  if (!fxjGuid || !c || c.guid !== fxjGuid) return;
  const sig = JSON.stringify(c.fx); if (sig === fxjSig) return; fxjSig = sig;
  const L = $('#fxjlista'); L.innerHTML = '';
  $('#fxjmsg').textContent = c.fx.length ? '' : 'Nenhum plugin nesta faixa. Use "Adicionar plugin".';
  for (const f of c.fx) {
    const d = document.createElement('div'); d.className = 'fc' + (f.on ? '' : ' off');
    d.innerHTML = '<span class="fx-th fx-ic"></span><span class="nm"></span><button class="tela">TELA</button><button class="byp"></button><button class="sub" title="subir">◀</button><button class="desc" title="descer">▶</button><button class="abr">ABRIR NO REAPER</button><button class="del">APAGAR</button>';
    d.querySelector('.nm').textContent = f.n;
    { const ic = window.pluginIcone ? window.pluginIcone(f.n) : null; const th = d.querySelector('.fx-th'); if (ic) th.innerHTML = ic; else th.textContent = (f.n.replace(/^[A-Z0-9]+i?:\s*/i, '').match(/[A-Za-z0-9]/) || ['?'])[0].toUpperCase(); }
    const byp = d.querySelector('.byp'); byp.textContent = f.on ? 'LIGADO' : 'BYPASS'; byp.classList.toggle('off', !f.on);
    d.querySelector('.tela').onclick = () => {
      const t = telaDe(f.n, f.i);
      if (t[0] === 'm') { telaMap = { guid: fxjGuid, i: f.i }; window.fxReaperUI.abrir(f.i, f.n); return; }
      abrir(fxjGuid, t); if (/^i\d+$/.test(t)) $('#pnome').textContent = f.n;
    };
    byp.onclick = () => cmd('fx_on', fxjGuid, 'i' + f.i + ':' + (f.on ? 0 : 1));
    d.querySelector('.sub').onclick = () => cmd('fxj_mover', fxjGuid, f.i + ':-1');
    d.querySelector('.desc').onclick = () => cmd('fxj_mover', fxjGuid, f.i + ':1');
    d.querySelector('.abr').onclick = () => cmd('fxj_abrir', fxjGuid, f.i);
    d.querySelector('.del').onclick = () => { if (confirm('Apagar "' + f.n + '" desta faixa?')) cmd('fxj_apagar', fxjGuid, f.i); };
    L.appendChild(d);
  }
}
// adicionar plugin: lista de plugins instalados no REAPER, com busca
let listaPlugins = [];
$('#fxjadd').onclick = () => { $('#fxadd').hidden = false; $('#fxaddlista').innerHTML = '<p class="dica">Buscando plugins instalados…</p>'; $('#fxbusca').value = ''; if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'plugins' })); };
$('#fxaddfecha').onclick = () => { $('#fxadd').hidden = true; };
function mostrarPlugins(l) { listaPlugins = l; filtrarPlugins(); }
function filtrarPlugins() {
  const q = $('#fxbusca').value.toLowerCase().trim(), L = $('#fxaddlista'); L.innerHTML = '';
  if (!listaPlugins.length) { L.innerHTML = '<p class="dica">Nenhum plugin encontrado (o REAPER precisa estar aberto).</p>'; return; }
  let n = 0;
  const mapeado = (nome) => !!(window.fxReaperUI && window.fxReaperUI.temTela(nome));   // só plugins com tela mapeada
  listaPlugins.forEach((nome, i) => {
    if (!mapeado(nome) || (q && !nome.toLowerCase().includes(q))) return; n++;
    const d = document.createElement('div'); d.className = 'fa'; d.textContent = nome;
    d.onclick = () => { cmd('fxj_add', fxjGuid, i); $('#fxadd').hidden = true; };
    L.appendChild(d);
  });
  if (!n) L.innerHTML = '<p class="dica">Nenhum plugin com tela mapeada' + (q ? ' para essa busca' : ' instalado') + '.</p>';
}
$('#fxbusca').oninput = filtrarPlugins;
function secoesGenericas(params) {
  const itens = [];
  for (const p of params) { if (/^MIDI CC /.test(p.n)) continue; if (itens.length >= 300) break; itens.push([p.n, p.i]); }
  return [['Parâmetros', itens]];
}

// ---------- ponte das telas desenhadas dos plugins (fx-telas.js) ----------
let telaMap = null;
window.api = { fx(op, ...a) {
  if (!telaMap) return;
  const g = telaMap.guid, i = telaMap.i;
  if (op === 'parAbrir') cmd('foco', g, 'i' + i);
  else if (op === 'parFechar') { cmd('foco', g, ''); telaMap = null; }
  else if (op === 'parSet') cmd('fx_set', g, 'i' + i + ':' + a[1] + ':' + Number(a[2]).toFixed(6));
  else if (op === 'parEq') { const [o, , k, v] = a; cmd(o === 'add' ? 'fx_eq_add' : o === 'del' ? 'fx_eq_del' : o === 'tipo' ? 'fx_eq_tipo' : 'fx_eq_on', g, o === 'add' ? String(i) : i + ':' + k + (o === 'del' ? '' : ':' + v)); }
  else if (op === 'parDelay') cmd('fx_dl', g, i + ':' + a[0] + ':' + (a[2] || 0));
  else if (op === 'parLimit') cmd('fx_rl', g, i + ':' + a[0] + ':' + a[2]);
  else if (op === 'parMulti') cmd('fx_xc', g, i + ':' + a[0] + ':' + Math.round(a[2] == null ? 0 : a[2]));
  else if (op === 'parRta') cmd('rta', g, a[0] ? '1' : '0');
  // parNivel: sem medidor de entrada/saída no Drum Control
} };
function ponteTela(foco) {
  if (!telaMap || !window.fxReaperUI || !window.fxReaperUI.ativo() || !foco) return;
  if (foco.guid !== telaMap.guid || foco.tipo !== 'i' + telaMap.i || !foco.existe) return;
  const f = {}; foco.params.forEach((p) => { f[p.i] = p.t; });
  window.fxReaperUI.atualiza({ guid: foco.guid, idx: telaMap.i, nomes: foco.params.map((p) => p.n), v: foco.params.map((p) => p.v), f, eq: foco.eq || null, rl: foco.rl || null, xc: foco.xc || null, rta: foco.rta ? ultimoRta : null, gr: foco.gr != null ? foco.gr : null });
}
