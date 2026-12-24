// Drum Control: telas dos plugins mapeados (copia independente, adaptada do Auto Mix Live; nao depende dele).
// TELA REMOTA DO PLUGIN DO REAPER: janela do aplicativo com os controles do plugin (sem foto), no PC que controla ou no celular.
// O REAPER nao entrega o desenho do plugin, so a lista de parametros (nome, valor 0..1 e o texto que o proprio plugin mostra).
// Por isso cada plugin tem o seu desenho montado a mao (ReaEQ, ReaComp, ReaGate, ReaDelay, ReaVerbate, ReaLimit) e os demais usam a tela generica.
// Tempo real nos dois sentidos: mexer aqui muda o plugin no REAPER e o que mudar la (ou automacao) aparece aqui. Passa por window.api.fx('parAbrir' | 'parSet' | 'parFechar').
(() => {
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const sv = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const rgbDe = (c, f) => (/^#[0-9a-f]{6}$/i.test(c) ? [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16)) : f);   // '#rrggbb' -> [r,g,b] (para fazer rgba)
  let J = null;
  const LISTA = Array.from({ length: 100 }, (_, k) => k).join(',');

  // envio ao REAPER (ate ~25 por segundo por parametro)
  function envia(p, v) {
    J.ate[p] = performance.now() + 900; J.pend[p] = v;
    if (J.cron[p]) return;
    const manda = () => { J.cron[p] = null; if (!(p in J.pend)) return; const x = J.pend[p]; delete J.pend[p]; window.api.fx('parSet', J.i, p, x); J.cron[p] = setTimeout(manda, 40); };
    manda();
  }
  const valor = (p) => (J.P && J.P.v && J.P.v[p] != null ? J.P.v[p] : 0);
  const texto = (p) => (J.P && J.P.f && J.P.f[p] != null ? J.P.f[p] : '');
  const vd = (p) => (J.disp && J.disp[p] != null ? J.disp[p] : valor(p));   // valor que esta DESENHADO (desliza ate o valor real)
  // os dados chegam ~30 vezes por segundo; entre uma leitura e outra tudo desliza a 60 quadros por segundo
  function quadro(t) {
    if (!J) return; J.raf = 0;
    const dt = J.t0 ? Math.min(100, t - J.t0) : 16; J.t0 = t;
    const k = 1 - Math.exp(-dt / 38); let mexe = false;
    for (const p of Object.keys(J.ctl)) {
      const alvo = valor(+p); let d = J.disp[p]; if (d == null) d = alvo;
      const df = alvo - d;
      if (Math.abs(df) > 0.0004) { d += df * k; mexe = true; } else if (d === alvo) continue; else d = alvo;
      J.disp[p] = d; J.ctl[p].forEach((f) => f.set(d, texto(+p)));
    }
    const R = J.P && J.P.rta, rtaVivo = !!(J.rtaOn && R && R.ok && Array.isArray(R.v));
    if (rtaVivo) {
      const ks = 1 - Math.exp(-dt / 22), kd = 1 - Math.exp(-dt / 120);
      if (!J.rtaD || J.rtaD.length !== R.v.length) J.rtaD = R.v.slice();
      R.v.forEach((a, i) => { const d = a - J.rtaD[i]; J.rtaD[i] += d * (d > 0 ? ks : kd); });
    }
    let lvVivo = false;
    if (J.lvEl && J.P && J.P.lv) {   // sinal que entra no plugin (RMS em verde, pico em traco): sobe rapido, desce devagar
      lvVivo = true; const a1 = J.P.lv.rms, a2 = J.P.lv.pk;
      if (J.lvR == null) { J.lvR = a1; J.lvP = a2; }
      J.lvR += (a1 - J.lvR) * (1 - Math.exp(-dt / (a1 > J.lvR ? 10 : 160)));
      J.lvP += (a2 - J.lvP) * (1 - Math.exp(-dt / (a2 > J.lvP ? 6 : 260)));
      J.lvEl.fill.style.height = (J.lvEl.pos(J.lvR) * 100).toFixed(2) + '%'; J.lvEl.pk.style.bottom = (J.lvEl.pos(J.lvP) * 100).toFixed(2) + '%';
    }
    if (J.lvX && J.P) for (const m of J.lvX) {   // medidores de entrada/saida do plugin (mesmo suavizado do medidor do Threshold)
      const src = J.P[m.chave]; if (!src) continue; lvVivo = true;
      if (m.draw) { if (m.r == null) { m.r = src.rms; m.p = src.pk; } m.r += (src.rms - m.r) * (1 - Math.exp(-dt / (src.rms > m.r ? 10 : 160))); m.p += (src.pk - m.p) * (1 - Math.exp(-dt / (src.pk > m.p ? 6 : 260))); m.draw(m.r, m.p); continue; }
      if (m.r == null) { m.r = src.rms; m.p = src.pk; }
      m.r += (src.rms - m.r) * (1 - Math.exp(-dt / (src.rms > m.r ? 10 : 160)));
      m.p += (src.pk - m.p) * (1 - Math.exp(-dt / (src.pk > m.p ? 6 : 260)));
      m.fill.style.height = (m.pos(m.r) * 100).toFixed(2) + '%'; m.pk.style.bottom = (m.pos(m.p) * 100).toFixed(2) + '%'; m.num.textContent = m.p <= -99 ? '-inf' : m.p.toFixed(1);
    }
    let grVivo = false;
    if (J.grEl && J.P && J.P.gr != null) {   // reducao de ganho: desce rapido, volta devagar
      grVivo = true; const alvo = clamp(-J.P.gr, 0, 40); if (J.grD == null) J.grD = alvo;
      const dg = alvo - J.grD; J.grD += dg * (1 - Math.exp(-dt / (dg > 0 ? 12 : 140)));
      J.grEl.bar.style.height = (clamp(J.grD, 0, 20) / 20 * 100).toFixed(2) + '%'; J.grEl.num.textContent = '-' + J.grD.toFixed(1);
    }
    if ((mexe || rtaVivo) && J.aoMudar) J.aoMudar();
    if (mexe || rtaVivo || grVivo || lvVivo) J.raf = requestAnimationFrame(quadro);
  }
  const agenda = () => { if (J && !J.raf) { J.t0 = 0; J.raf = requestAnimationFrame(quadro); } };
  const muda = (p, t) => { t = clamp(t, 0, J.vmax[p] || 1); J.P.v[p] = t; J.disp[p] = t; envia(p, t); const c = J.ctl[p]; if (c) c.forEach((f) => f.set(t, texto(p))); if (J.aoMudar) J.aoMudar(); };
  const reg = (p, fn) => { (J.ctl[p] = J.ctl[p] || []).push(fn); };

  // ---------- controles ----------
  function botao(p, rot, extra) {
    const c = el('div', 'fx-pk'); c.tabIndex = 0; c.title = 'Arraste para cima/baixo · roda do mouse = ajuste · Shift = fino';
    const s = sv('svg', { viewBox: '0 0 64 64', class: 'cx-kvg' });
    const tr = sv('path', { d: 'M 14.5 49.5 A 25 25 0 1 1 49.5 49.5', class: 'cx-ktr', pathLength: 100 }), ar = sv('path', { d: 'M 14.5 49.5 A 25 25 0 1 1 49.5 49.5', class: 'cx-kar', pathLength: 100 }), pt = sv('line', { x1: 32, y1: 32, x2: 32, y2: 15, class: 'cx-kpt' });
    s.append(tr, ar, pt);
    const val = el('div', 'fx-pk-v', '…'); c.append(s, val, el('div', 'fx-pk-r', rot));
    reg(p, { set: (t, tx) => { ar.setAttribute('stroke-dasharray', (t * 100).toFixed(1) + ' 200'); pt.setAttribute('transform', 'rotate(' + (-135 + 270 * t).toFixed(1) + ' 32 32)'); val.textContent = tx; } });
    let y0 = 0, t0 = 0, arr = false;
    c.addEventListener('pointerdown', (e) => { arr = true; y0 = e.clientY; t0 = valor(p); c.setPointerCapture(e.pointerId); c.classList.add('arrasta'); e.preventDefault(); c.focus(); });
    c.addEventListener('pointermove', (e) => { if (arr) muda(p, t0 + (y0 - e.clientY) / (e.shiftKey ? 600 : 160)); });
    const fim = () => { arr = false; c.classList.remove('arrasta'); }; c.addEventListener('pointerup', fim); c.addEventListener('pointercancel', fim);
    c.addEventListener('wheel', (e) => { e.preventDefault(); muda(p, valor(p) + (e.deltaY < 0 ? 1 : -1) * (e.shiftKey ? 0.004 : 0.02)); }, { passive: false });
    if (extra) c.classList.add(extra);
    return c;
  }
  function fader(p, rot, mp, nivel) {   // mp: { pos(t), t(pos) } quando a posicao do fader nao e igual ao valor 0..1; nivel: desenha o medidor de sinal atras
    const c = el('div', 'fx-rf'); const f = el('div', 'fx-apar-f'); f.tabIndex = 0; f.title = 'Arraste · roda do mouse = ajuste · Shift = fino';
    if (nivel) {
      const lv = el('div', 'fx-lv'), fill = el('div', 'fx-lv-f'), pk = el('div', 'fx-lv-p'); lv.append(fill, pk); f.append(lv);
      [0, -20, -40, -60, -80, -100].forEach((d) => { const t = el('span', 'fx-lv-t', String(d)); t.style.top = 'calc(6px + (100% - 12px) * ' + (1 - nivel.pos(d)).toFixed(4) + ')'; f.append(t); });
      c.classList.add('th'); J.lvEl = { fill, pk, pos: nivel.pos };
    }
    const tr = el('div', 'fx-apar-tr'), cap = el('div', 'fx-apar-cap'); f.append(tr, cap);
    const val = el('div', 'fx-pk-v', '…'); c.append(f, val, el('div', 'fx-pk-r', rot));
    reg(p, { set: (t, tx) => { const q = mp ? mp.pos(t) : t; cap.style.top = 'calc(6px + (100% - 12px) * ' + (1 - q).toFixed(4) + ')'; val.textContent = tx; } });
    const doY = (e) => { const r = f.getBoundingClientRect(), q = 1 - clamp((e.clientY - r.top - 6) / (r.height - 12), 0, 1); return mp ? mp.t(q) : q; };
    let arr = false;
    f.addEventListener('pointerdown', (e) => { arr = true; f.setPointerCapture(e.pointerId); muda(p, doY(e)); e.preventDefault(); });
    f.addEventListener('pointermove', (e) => { if (arr) muda(p, doY(e)); });
    const fim = () => { arr = false; }; f.addEventListener('pointerup', fim); f.addEventListener('pointercancel', fim);
    f.addEventListener('wheel', (e) => { e.preventDefault(); const st = (e.deltaY < 0 ? 1 : -1) * (e.shiftKey ? 0.004 : 0.02); muda(p, mp ? mp.t(clamp(mp.pos(valor(p)) + st, 0, 1)) : valor(p) + st); }, { passive: false });
    return c;
  }
  // medidor vertical de nivel (entrada ou saida do plugin): escala de 0 a -60 dB, verde = nivel medio, traco = pico
  function medidor(rot, chave) {
    return null;   // Drum Control: sem sonda de nivel (so os controles)
  }
  function medidorAML(rot, chave) {
    const c = el('div', 'fx-lm'), num = el('div', 'fx-gr-n', '-inf'), bx = el('div', 'fx-lm-b'), fill = el('div', 'fx-lv-f'), pk = el('div', 'fx-lv-p');
    const pos = (db) => clamp((db + 60) / 60, 0, 1); bx.append(fill, pk);
    [0, -12, -24, -36, -48, -60].forEach((d) => { const t = el('span', 'fx-lm-t', String(d)); t.style.top = ((1 - pos(d)) * 100).toFixed(2) + '%'; bx.append(t); });
    c.append(num, bx, el('div', 'fx-pk-r', rot));
    (J.lvX = J.lvX || []).push({ chave, fill, pk, num, pos }); return c;
  }
  function chave(p, rot) {
    const b = el('button', 'fx-pn-ch'); b.type = 'button'; const led = el('i', 'fx-led verde'); b.append(led, el('span', null, rot));
    reg(p, { set: (t) => led.classList.toggle('on', t >= 0.5) });
    b.addEventListener('click', () => muda(p, valor(p) >= 0.5 ? 0 : 1));
    return b;
  }

  // ---------- montagem por plugin ----------
  const achar = (re) => { const n = J.P.nomes || []; for (let i = 0; i < n.length; i++) if (re.test(n[i])) return i; return -1; };
  const acharTodos = (re) => (J.P.nomes || []).map((n, i) => (re.test(n) ? i : -1)).filter((i) => i >= 0);

  // slider deitado com rotulo e caixa de valor (como na janela original do plugin)
  function hs(p, rot, un, mp) {   // mp: { pos(t), t(pos) } quando a posicao do slider nao e igual ao valor 0..1 do plugin
    const r = el('div', 'fx-rh'); const lab = el('div', 'fx-rh-l', rot), trk = el('div', 'fx-rh-t'), fil = el('div', 'fx-rh-f'), th = el('div', 'fx-rh-c');
    trk.append(fil, th); trk.tabIndex = 0; trk.title = 'Arraste · roda do mouse = ajuste · Shift = fino';
    const val = el('div', 'fx-rh-v', '…'), u = el('div', 'fx-rh-u', un || ''); r.append(lab, trk, val, u);
    reg(p, { set: (t, tx) => { const q = mp ? mp.pos(t) : t; th.style.left = (q * 100).toFixed(1) + '%'; fil.style.width = (q * 100).toFixed(1) + '%'; val.textContent = tx; } });
    const doX = (e) => { const b = trk.getBoundingClientRect(), q = clamp((e.clientX - b.left) / b.width, 0, 1); return mp ? mp.t(q) : q; };
    let arr = false;
    trk.addEventListener('pointerdown', (e) => { arr = true; trk.setPointerCapture(e.pointerId); muda(p, doX(e)); e.preventDefault(); });
    trk.addEventListener('pointermove', (e) => { if (arr) muda(p, doX(e)); });
    const fim = () => { arr = false; }; trk.addEventListener('pointerup', fim); trk.addEventListener('pointercancel', fim);
    trk.addEventListener('wheel', (e) => { e.preventDefault(); const st = (e.deltaY < 0 ? 1 : -1) * (e.shiftKey ? 0.004 : 0.02); muda(p, mp ? mp.t(clamp(mp.pos(valor(p)) + st, 0, 1)) : valor(p) + st); }, { passive: false });
    return r;
  }
  // lista de opcoes (ex.: "Detector input"): o plugin guarda um numero inteiro (valor 0..1 = numero / 1084)
  function dd(p, rot, opcoes) {
    const r = el('div', 'fx-rh fx-rdd'), lab = el('div', 'fx-rh-l', rot), sl = el('select', 'fx-rq-sel');
    opcoes.forEach(([n, nome]) => { const o = el('option', null, nome); o.value = String(n); sl.append(o); });
    r.append(lab, sl);
    reg(p, { set: (t) => { const n = String(Math.round(t * 1084)); if (![...sl.options].some((o) => o.value === n)) { const o = el('option', null, 'Outro (' + n + ')'); o.value = n; sl.append(o); } if (sl.value !== n) sl.value = n; } });
    sl.addEventListener('change', () => muda(p, (+sl.value) / 1084));
    return r;
  }
  const DET = [[0, 'Main Inputs'], [2, 'Auxiliary Inputs'], [1024, 'Main Input Channel L'], [1025, 'Main Input Channel R'], [1026, 'Auxiliary Input Channel L'], [1027, 'Auxiliary Input Channel R']];
  const dt = () => { const p = achar(/^SignIn$/); return p < 0 ? null : dd(p, 'Detector input:', DET); };
  // caixinha de marcar
  function cb(p, rot) {
    const b = el('button', 'fx-cb'); b.type = 'button'; const q = el('i', 'fx-cb-q'); b.append(q, el('span', null, rot));
    reg(p, { set: (t) => b.classList.toggle('on', t >= 0.5) });
    b.addEventListener('click', () => muda(p, valor(p) >= 0.5 ? 0 : 1));
    return b;
  }
  // fader vertical (variante da classe: 'grande')
  function vf(p, rot, cls, mp, nivel) { const c = fader(p, rot, mp, nivel); if (cls) c.classList.add(cls); return c; }
  // medidor vertical de reducao de ganho (vermelho, de cima para baixo, 0 a -20 dB) como o da janela original do ReaComp/ReaGate
  function grBarra(alt) {
    const c = el('div', 'fx-gr'), num = el('div', 'fx-gr-n', '0.0'), cx = el('div', 'fx-gr-c'), bar = el('div', 'fx-gr-b'); cx.style.height = (alt || 240) + 'px';
    [0, -6, -12, -20].forEach((d) => { const t = el('span', 'fx-gr-t', d === 0 ? '0' : String(d)); t.style.top = (-d / 20 * 100) + '%'; cx.append(t); });
    cx.append(bar); c.append(num, cx, el('div', 'fx-pk-r', 'Redução'));
    J.grEl = { bar, num }; return c;
  }
  const grupo = (titulo, filhos, cls) => { const g = el('div', 'fx-rg' + (cls ? ' ' + cls : '')); if (titulo) g.append(el('div', 'fx-rg-t', titulo)); filhos.filter(Boolean).forEach((x) => g.append(x)); return g; };
  const lin = (cls, filhos) => { const l = el('div', cls || 'fx-rlin'); filhos.filter(Boolean).forEach((x) => l.append(x)); return l; };
  const hh = (re, rot, un) => { const p = achar(re); return p < 0 ? null : hs(p, rot, un); };
  const cc = (re, rot) => { const p = achar(re); return p < 0 ? null : cb(p, rot); };
  // Threshold do ReaComp/ReaGate: valor do plugin v -> dB = 20*log10(2v) (exato); o fader anda em dB de -100 a +6 e tem o medidor de sinal atras
  const TH_MIN = -100, TH_MAX = 6;
  const THM = { pos: (t) => clamp(((t <= 0 ? TH_MIN : Math.max(TH_MIN, 20 * Math.log10(2 * t))) - TH_MIN) / (TH_MAX - TH_MIN), 0, 1), t: (q) => (q <= 0 ? 0 : Math.pow(10, (TH_MIN + q * (TH_MAX - TH_MIN)) / 20) / 2) };
  const thr = () => { const p = achar(/^Threshold$/); return p < 0 ? null : vf(p, 'Threshold', 'grande', THM, { pos: (db) => clamp((db - TH_MIN) / (TH_MAX - TH_MIN), 0, 1) }); };
  const vv = (re, rot, cls) => { const p = achar(re); return p < 0 ? null : vf(p, rot, cls); };

  const bloco = (titulo, itens, cls) => { const b = el('div', 'fx-pn-bloco' + (cls ? ' ' + cls : '')); if (titulo) b.append(el('div', 'fx-pn-bt', titulo)); const l = el('div', 'fx-pn-linha'); itens.filter(Boolean).forEach((x) => l.append(x)); b.append(l); return b; };
  // item por nome do parametro: tipo 'b' botao (padrao), 'c' chave, 'f' fader
  const it = (re, rot, tipo) => { const p = typeof re === 'number' ? re : achar(re); if (p < 0) return null; return tipo === 'c' ? chave(p, rot) : tipo === 'f' ? fader(p, rot) : botao(p, rot); };
  const itens = (...x) => x;

  const MONTA = [];
  // --- ReaComp: igual a janela original (Threshold grande a esquerda, Envelope, detector, Output mix)
  MONTA.push([/ReaComp/i, () => [lin('fx-rcol', [
    grupo(null, [thr()], 'fx-rg-nu'),
    lin('fx-rmeio', [grupo('Envelope', [hh(/^Pre-comp$/, 'Pre-comp:', 'ms'), hh(/^Attack$/, 'Attack:', 'ms'), hh(/^Release$/, 'Release:', 'ms'), cc(/^Auto Release$/, 'Auto release'), hh(/^Ratio$/, 'Ratio:', ':1'), hh(/^Knee$/, 'Knee size:', 'dB')], 'fx-rg-env'),
    grupo(null, [dt(), hh(/^Lowpass$/, 'Lowpass:', 'Hz'), hh(/^Hipass$/, 'Highpass:', 'Hz'), hh(/^RMS size$/, 'RMS size:', 'ms')], 'fx-rg-det')]),
    grupo(null, [grBarra(240)], 'fx-rg-nu fx-rg-gr'),
    grupo('Output mix', [lin('fx-rvfs', [vv(/^Wet$/, 'Wet:'), vv(/^Dry$/, 'Dry:')]), cc(/^Filter Preview$/, 'Preview filter'), cc(/^Auto Make Up Gain$/, 'Auto make-up')], 'fx-rg-mix')])]]);
  // --- ReaGate
  MONTA.push([/ReaGate/i, () => [lin('fx-rcol', [
    grupo(null, [thr()], 'fx-rg-nu'),
    lin('fx-rmeio', [grupo('Envelope', [hh(/^Pre-open$/, 'Pre-open:', 'ms'), hh(/^Attack$/, 'Attack:', 'ms'), hh(/^Hold$/, 'Hold:', 'ms'), hh(/^Release$/, 'Release:', 'ms'), hh(/^Hysteresis$/, 'Hysteresis:', 'dB')], 'fx-rg-env'),
    grupo(null, [dt(), hh(/^Lowpass$/, 'Lowpass:', 'Hz'), hh(/^Hipass$/, 'Highpass:', 'Hz'), hh(/^RMS size$/, 'RMS size:', 'ms'), cc(/^Send MIDI$/, 'Send MIDI on open/close'), hh(/^Midi Note$/, 'MIDI note:', ''), hh(/^Midi Channel$/, 'Channel:', '')], 'fx-rg-det')]),
    grupo('Output mix', [lin('fx-rvfs', [vv(/^Wet$/, 'Wet:'), vv(/^Dry$/, 'Dry:'), vv(/^Noise level$/, 'Noise:')]), cc(/^Preview Filter$/, 'Preview filter output'), cc(/^Invert Wet$/, 'Invert gate (duck)')], 'fx-rg-mix')])]]);
  // --- ReaVerbate
  MONTA.push([/ReaVerbate/i, () => [lin('fx-rcol', [
    grupo(null, [lin('fx-rvfs', [vv(/^Wet$/, 'Wet:'), vv(/^Dry$/, 'Dry:')])], 'fx-rg-nu'),
    grupo(null, [hh(/^Room size$/, 'Room size:', ''), hh(/^Dampening$/, 'Dampening:', ''), hh(/^Width$/, 'Stereo width:', ''), hh(/^Delay$/, 'Initial delay:', 'ms'), hh(/^Lowpass$/, 'Lowpass:', 'Hz'), hh(/^Hipass$/, 'Highpass:', 'Hz')], 'fx-rg-env fx-rg-lg')])]]);
  // --- ReaLimit: Threshold e Ceiling, Release, True peak / Constant gain, Metering, Performance e o medidor de reducao
  MONTA.push([/ReaLimit/i, () => {
    const est = { tp: 0, cg: 0, ll: 0, mt: 0 }, ate = {}, bts = {}; let sels = null;
    const grava = (op, v) => { est[op] = v; ate[op] = performance.now() + 900; window.api.fx('parLimit', op, J.i, v); pinta(); };
    const caixa = (op, rot) => { const b = el('button', 'fx-cb'); b.type = 'button'; b.append(el('i', 'fx-cb-q'), el('span', null, rot)); b.addEventListener('click', () => grava(op, est[op] ? 0 : 1)); bts[op] = b; return b; };
    const lista = (op, rot, opcoes) => {
      const r = el('div', 'fx-rh fx-rdd'), sl = el('select', 'fx-rq-sel'); opcoes.forEach(([n, nome]) => { const o = el('option', null, nome); o.value = String(n); sl.append(o); });
      r.append(el('div', 'fx-rh-l', rot), sl); sl.addEventListener('change', () => grava(op, +sl.value)); bts[op] = sl; return r;
    };
    const pinta = () => { ['tp', 'cg'].forEach((o) => bts[o].classList.toggle('on', !!est[o])); bts.ll.value = String(est.ll); bts.mt.value = String(est.mt); };
    const gm = lista('mt', 'Metering:', [[0, 'All'], [1, '1'], [2, '2']]), gp = lista('ll', 'Performance:', [[0, 'High quality'], [1, 'Low latency']]);
    const c1 = caixa('cg', 'Constant gain'), c2 = caixa('tp', 'True peak');
    J.aoRl = () => {
      const r = J.P && J.P.rl; if (!r) return; const agora = performance.now();
      ['tp', 'cg', 'll', 'mt'].forEach((o) => { if ((ate[o] || 0) <= agora && r[o] != null) est[o] = r[o]; });
      pinta();
    };
    J.depois = () => J.aoRl();
    return [lin('fx-rcol', [
      grupo(null, [lin('fx-rvfs', [vv(/^Threshold$/, 'Threshold', 'grande'), vv(/^Ceiling$/, 'Brickwall Ceiling', 'grande')])], 'fx-rg-nu'),
      grupo(null, [hh(/^Release$/, 'Release:', 'dB/sec'), lin('fx-rlin', [c1, c2]), gm, gp], 'fx-rg-env fx-rg-lg'),
      grupo(null, [grBarra(240)], 'fx-rg-nu fx-rg-gr')])];
  }]);
  // --- JS: Auto Expander (Stillwell): sliders e listas como a janela original, com os medidores de entrada e saida dos lados
  MONTA.push([/Auto Expander/i, () => {
    const en = (p, rot, opcoes) => {   // lista de opcoes de um JSFX: posicao do slider = indice / (n-1)
      const r = el('div', 'fx-rh fx-rdd'), sl = el('select', 'fx-rq-sel'), n = opcoes.length; opcoes.forEach((nome, k) => { const o = el('option', null, nome); o.value = String(k); sl.append(o); });
      r.append(el('div', 'fx-rh-l', rot), sl);
      reg(p, { set: (t) => { const k = String(Math.round(clamp(t, 0, 1) * (n - 1))); if (sl.value !== k) sl.value = k; } });
      sl.addEventListener('change', () => muda(p, (+sl.value) / (n - 1))); return r;
    };
    const e = (re, rot, ops) => { const p = achar(re); return p < 0 ? null : en(p, rot, ops); };
    return [lin('fx-rcol', [
      grupo(null, [medidor('Entrada', 'lv')], 'fx-rg-nu'),
      grupo('Auto Expander [Stillwell]', [hh(/^Threshold \(dB\)$/, 'Threshold (dB):', 'dB'), hh(/^Ratio$/, 'Ratio:', ':1'), hh(/^Gain \(dB\)$/, 'Gain (dB):', 'dB'),
        e(/^Knee$/, 'Knee:', ['Hard (Blown Capacitor)', 'Soft (Blown Capacitor)', 'Hard', 'Soft']), e(/^Detector Input$/, 'Detector Input:', ['Normal', 'Sidechain']), e(/^Detection$/, 'Detection:', ['Peak', 'RMS'])], 'fx-rg-env fx-rg-lg'),
      grupo(null, [medidor('Saída', 'lo')], 'fx-rg-nu')])];
  }]);
  // --- JS: Exciter (Treble Enhancer) (Stillwell): 3 sliders, com os medidores de entrada e saida dos lados
  MONTA.push([/Exciter \(Treble Enhancer\)/i, () => [lin('fx-rcol', [
    grupo(null, [medidor('Entrada', 'lv')], 'fx-rg-nu'),
    grupo('Exciter (Treble Enhancer) [Stillwell]', [hh(/^Mix \(%\)$/, 'Mix (%):', '%'), hh(/^Drive \(%\)$/, 'Drive (%):', '%'), hh(/^Frequency \(Hz\)$/, 'Frequency (Hz):', 'Hz')], 'fx-rg-env fx-rg-lg'),
    grupo(null, [medidor('Saída', 'lo')], 'fx-rg-nu')])]]);
  // --- JS: Exciter (LOSER, o que vem com o REAPER): 4 sliders, com os medidores de entrada e saida dos lados
  // (vem depois do "Exciter (Treble Enhancer)" na lista, que tem o nome mais especifico)
  MONTA.push([/^JS: Exciter$/i, () => [lin('fx-rcol', [
    grupo(null, [medidor('Entrada', 'lv')], 'fx-rg-nu'),
    grupo('Exciter [LOSER]', [hh(/^Frequency \(Hz\)$/, 'Frequency (Hz):', 'Hz'), hh(/^Clip Boost \(dB\)$/, 'Clip Boost (dB):', 'dB'), hh(/^Harmonics \(%\)$/, 'Harmonics (%):', '%'), hh(/^Mix Back \(dB\)$/, 'Mix Back (dB):', 'dB')], 'fx-rg-env fx-rg-lg'),
    grupo(null, [medidor('Saída', 'lo')], 'fx-rg-nu')])]]);
  // --- Stereo Enhancer (LOSER, o que vem com o REAPER): largura dos graves e dos agudos e a frequencia de corte, com os medidores dos lados
  MONTA.push([/Stereo Enhancer/i, () => [lin('fx-rcol', [
    grupo(null, [medidor('Entrada', 'lv')], 'fx-rg-nu'),
    grupo('Stereo Enhancer [LOSER]', [hh(/^Width Low \(%\)$/, 'Width Low (%):', '%'), hh(/^Crossover \(Hz\)$/, 'Crossover (Hz):', 'Hz'), hh(/^Width High \(%\)$/, 'Width High (%):', '%')], 'fx-rg-env fx-rg-lg'),
    grupo(null, [medidor('Saída', 'lo')], 'fx-rg-nu')])]]);
  // --- Stereo Width [Stillwell] (JS do REAPER): 5 sliders (lados, centro, ganho, balanco e rotacao), com os medidores de entrada e saida
  MONTA.push([/Stereo Width/i, () => [lin('fx-rcol', [
    grupo(null, [medidor('Entrada', 'lv')], 'fx-rg-nu'),
    grupo('Stereo Width [Stillwell]', [hh(/^Width Boost \(dB\)$/, 'Width Boost (dB):', 'dB'), hh(/^Center Boost \(dB\)$/, 'Center Boost (dB):', 'dB'), hh(/^Gain \(dB\)$/, 'Gain (dB):', 'dB'), hh(/^Width Balance \(%\)$/, 'Width Balance (%):', '%'), hh(/^Width Rotation \(deg\)$/, 'Width Rotation (deg):', '°')], 'fx-rg-env fx-rg-lg'),
    grupo(null, [medidor('Saída', 'lo')], 'fx-rg-nu')])]]);
  // --- TRAX (Analog Obsession, transient shaper de terceiro): como a janela original, em coluna:
  // Attack, Sustain e Output (-15 a +15 dB, lineares) e a chave I/O (o parametro de indice 4, que o plugin chama de "Bypass")
  const botaoDb = (p, rot) => {   // botao giratorio com os pontos e os numeros 15..0..15 em volta
    const c = botao(p, rot, 'fx-trx-k'), s = c.querySelector('svg'); s.setAttribute('viewBox', '-18 -16 100 90');
    for (let i = -5; i <= 5; i++) {
      const a = i * 27 * Math.PI / 180, x = (r) => 32 + r * Math.sin(a), y = (r) => 32 - r * Math.cos(a);
      const t = sv('text', { x: x(40), y: y(40) + 2.2, class: 'fx-trx-n' }); t.textContent = String(Math.abs(i * 3));
      s.append(sv('circle', { cx: x(32), cy: y(32), r: 1.2, class: 'fx-trx-p' }), t);
    }
    return c;
  };
  MONTA.push([/TRAX \(AnalogObsession\)/i, () => {
    const col = el('div', 'fx-rg fx-trx');
    [['Attack', 'ATTACK (dB)'], ['Sustain', 'SUSTAIN (dB)'], ['Output', 'OUTPUT (dB)']].forEach(([n, rot]) => { const p = achar(new RegExp('^' + n + '$')); if (p >= 0) col.append(botaoDb(p, rot)); });
    const pe = el('div', 'fx-trx-pe'), liga = acharTodos(/^Bypass$/)[1];
    const os = cc(/^Oversampling$/, 'Oversampling'); if (os) pe.append(os);
    if (liga != null) pe.append(chave(liga, 'I/O'));
    col.append(pe);
    return [lin('fx-rcol fx-trx-lin', [grupo(null, [medidor('Entrada', 'lv')], 'fx-rg-nu'), col, grupo(null, [medidor('Saída', 'lo')], 'fx-rg-nu')])];
  }]);
  // --- Fresh Air (Slate Digital), como a janela original: medidor em arco (saida) em cima; embaixo Power, Mid Air, link, High Air e Trim.
  // O "link" do plugin nao e liberado para o REAPER: aqui ele e do AutoMix (mexer em um leva o outro junto, mantendo a diferenca)
  const arcoFA = () => {
    const cx = 361, cy = 296, R = 172, A = 54.5, DB = [-150, -96, -48, -24, -12, -6, -3, 0], ROT = ['-INF', '-96', '-48', '-24', '-12', '-6', '-3', '+'];
    const pos = (db) => { if (db <= DB[0]) return 0; for (let i = 1; i < DB.length; i++) if (db <= DB[i]) return (i - 1 + (db - DB[i - 1]) / (DB[i] - DB[i - 1])) / (DB.length - 1); return 1; };
    const xy = (q, r) => { const a = (-A + 2 * A * q) * Math.PI / 180; return [cx + r * Math.sin(a), cy - r * Math.cos(a)]; };
    const caminho = () => { const [x0, y0] = xy(0, R), [x1, y1] = xy(1, R); return `M ${x0} ${y0} A ${R} ${R} 0 0 1 ${x1} ${y1}`; };
    const s = sv('svg', { viewBox: '0 0 720 232', class: 'fx-fa-arco' });
    const t0 = sv('text', { x: 360, y: 52, class: 'fx-fa-nome' }); t0.textContent = 'FRESH AIR';
    const fundo = sv('path', { d: caminho(), class: 'fx-fa-tr', pathLength: 100 }), nivel = sv('path', { d: caminho(), class: 'fx-fa-nv', pathLength: 100, 'stroke-dasharray': '0 200' });
    const pico = sv('circle', { r: 6, class: 'fx-fa-pico' }); s.append(t0, fundo, nivel);
    ROT.forEach((r, i) => { const q = i / (ROT.length - 1), [px, py] = xy(q, R - 4), [tx, ty] = xy(q, R - 30); const t = sv('text', { x: tx, y: ty, class: 'fx-fa-esc', transform: `rotate(${-A + 2 * A * q} ${tx} ${ty})` }); t.textContent = r; s.append(sv('circle', { cx: px, cy: py, r: 2, class: 'fx-fa-pt' }), t); });
    s.append(pico);
    const draw = (rms, pk) => { nivel.setAttribute('stroke-dasharray', (pos(rms) * 100).toFixed(2) + ' 200'); const [x, y] = xy(pos(pk), R); pico.setAttribute('cx', x.toFixed(1)); pico.setAttribute('cy', y.toFixed(1)); };
    draw(-150, -150); (J.lvX = J.lvX || []).push({ chave: 'lo', draw }); return s;
  };
  const botaoFA = (p, rot, cls, mover) => {
    const c = el('div', 'fx-fa-k ' + cls), disco = el('div', 'fx-fa-d'), agulha = el('i', 'fx-fa-ag'), val = el('div', 'fx-fa-v', '…');
    disco.tabIndex = 0; disco.title = 'Arraste para cima/baixo · roda do mouse = ajuste · Shift = fino';
    disco.append(agulha, val, el('div', 'fx-fa-r', rot)); c.append(disco);
    reg(p, { set: (t, tx) => { agulha.style.transform = 'rotate(' + (-135 + 270 * t).toFixed(1) + 'deg)'; val.textContent = String(tx).replace(/\s*(%|dB)\s*$/, '').replace(/\.0$/, ''); } });
    let y0 = 0, t0 = 0, arr = false;
    disco.addEventListener('pointerdown', (e) => { arr = true; y0 = e.clientY; t0 = valor(p); disco.setPointerCapture(e.pointerId); e.preventDefault(); disco.focus(); });
    disco.addEventListener('pointermove', (e) => { if (arr) mover(p, t0 + (y0 - e.clientY) / (e.shiftKey ? 800 : 220)); });
    const fim = () => { arr = false; }; disco.addEventListener('pointerup', fim); disco.addEventListener('pointercancel', fim);
    disco.addEventListener('wheel', (e) => { e.preventDefault(); mover(p, valor(p) + (e.deltaY < 0 ? 1 : -1) * (e.shiftKey ? 0.002 : 0.01)); }, { passive: false });
    return c;
  };
  MONTA.push([/Fresh Air/i, () => {
    J.semRodape = true;
    const pm = achar(/^Mid Air$/), ph = achar(/^High Air$/), pt = achar(/^Trim$/), pb = achar(/^Bypass$/);
    const mover = (p, t) => {
      t = clamp(t, 0, 1); const d = t - valor(p); muda(p, t);
      const outro = p === pm ? ph : p === ph ? pm : -1;
      if (J.faLink && outro >= 0) muda(outro, valor(outro) + d);
    };
    const tela = el('div', 'fx-fa-tela'); tela.append(arcoFA());
    const base = el('div', 'fx-fa-base');
    const pw = el('div', 'fx-fa-lado'); if (pb >= 0) {
      const b = el('button', 'fx-fa-pw', '⏻'); b.type = 'button'; b.title = 'Power (liga/desliga o plugin)';
      reg(pb, { set: (t) => b.classList.toggle('on', t < 0.5) });
      b.addEventListener('click', () => muda(pb, valor(pb) >= 0.5 ? 0 : 1));
      pw.append(el('div', 'fx-fa-lr', 'POWER'), b);
    }
    const link = el('button', 'fx-fa-link' + (J.faLink ? ' on' : ''), 'LINK'); link.type = 'button'; link.title = 'Mid e High andam juntos';
    link.addEventListener('click', () => { J.faLink = !J.faLink; link.classList.toggle('on', J.faLink); });
    const grande = (p, rot) => { const w = el('div', 'fx-fa-g'); if (p < 0) return w; const esc = el('div', 'fx-fa-es'); esc.append(el('span', null, '0'), el('span', null, '100')); w.append(botaoFA(p, rot, 'grande', mover), esc); return w; };
    const tr = el('div', 'fx-fa-lado'); if (pt >= 0) tr.append(el('div', 'fx-fa-lr', 'TRIM'), botaoFA(pt, '', 'peq', mover));
    base.append(pw, grande(pm, 'MID AIR'), link, grande(ph, 'HIGH AIR'), tr);
    const j = el('div', 'fx-fa'); j.append(tela, base); return [j];
  }]);
  // --- ReaXcomp (multibanda): grafico das bandas (linhas azuis = fim de cada banda, linha vermelha = threshold), abas por banda,
  //     Add band / Delete band / Reset to defaults, Solo, Metering, Output gain, Tabs, Grid
  MONTA.push([/ReaXcomp/i, () => {
    const bandas = []; (J.P.nomes || []).forEach((n) => { const m = /^(\d+)-/.exec(n); if (m && !bandas.includes(+m[1])) bandas.push(+m[1]); });
    const B = bandas.map((k) => { const q = (nome) => achar(new RegExp('^' + k + '-' + nome + '$')); return { k, freq: q('Band top frequency'), thr: q('Threshold'), on: q('Active') }; });
    const est = { og: 0, so: 0, mt: 0, gr: 1, tb: 1 }, ate = {}, ult = {}, pend = {};
    const manda = (op, v) => { window.api.fx('parMulti', op, J.i, v); ult[op] = performance.now(); };
    const grava = (op, v, fino) => {   // v: og em decimos de dB; so = banda (1..n) ou 0; mt 0..3; gr/tb 0 ou 1
      est[op] = op === 'og' ? v / 10 : v; ate[op] = performance.now() + 900; pinta();
      if (!fino) { manda(op, v); return; }
      const dt = performance.now() - (ult[op] || 0);
      clearTimeout(pend[op]); if (dt > 90) manda(op, v); else pend[op] = setTimeout(() => manda(op, v), 90 - dt);
    };
    const T0 = 12, T1 = -60, FSEL = 0.012;
    const cv = el('canvas', 'cx-tcv fx-rq-cv fx-xc-cv'); cv.title = 'Arraste a bolinha para cima/baixo = threshold da banda · arraste a linha azul = frequência final da banda';
    const py = (db, H) => ((T0 - clamp(db, T1, T0)) / (T0 - T1)) * H, deY = (y, H) => T0 - (y / H) * (T0 - T1);
    const dbThr = (b) => (b.thr < 0 ? 0 : gDb(vd(b.thr)));
    const fx = (b) => (b.freq < 0 ? 1 : vd(b.freq));
    const lig = (b) => b.on < 0 || vd(b.on) >= 0.5;
    let sel = 0, arr = null, hov = null, pd = false;
    const geo = () => { const r = cv.getBoundingClientRect(); return { W: r.width, H: r.height }; };
    const desenha = () => {
      pd = false; if (!cv.isConnected) return;
      const rc = cv.getBoundingClientRect(), d = window.devicePixelRatio || 1, w = Math.max(10, Math.round(rc.width * d)), h = Math.max(10, Math.round(rc.height * d));
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      const cx = cv.getContext('2d'); cx.setTransform(d, 0, 0, d, 0, 0); cx.clearRect(0, 0, rc.width, rc.height);
      const { W, H } = geo(), cs = getComputedStyle(document.body), g1 = (n, p) => (cs.getPropertyValue(n) || p).trim(), cor = g1('--eq-curva', g1('--azul', '#4f8cff')), borda = g1('--borda', '#333'), fraco = g1('--fraco', '#888'), amb = g1('--eq-rta', g1('--ambar', '#ffb020')), vivo = !!cs.getPropertyValue('--eq-rta').trim(), crgb = rgbDe(cor, [79, 140, 255]);
      cx.font = '10px sans-serif'; cx.lineWidth = 1;
      let esq = 0; const solo = est.so;
      B.forEach((b, i) => {   // faixa de cada banda
        const dir = fx(b); cx.fillStyle = i % 2 ? `rgba(${crgb},.05)` : `rgba(${crgb},.11)`; if (i === sel) cx.fillStyle = `rgba(${crgb},.22)`;
        cx.fillRect(esq * W, 0, (dir - esq) * W, H); esq = dir;
      });
      if (est.gr) {
        cx.strokeStyle = borda; cx.fillStyle = fraco; cx.textAlign = 'center';
        [50, 100, 200, 500, 1000, 2000, 5000, 10000].forEach((f) => { const x = tDeFreq(f) * W; cx.beginPath(); cx.moveTo(x, 0); cx.lineTo(x, H); cx.stroke(); cx.fillText(f >= 1000 ? f / 1000 + 'k' : String(f), x, H - 3); });
        cx.textAlign = 'left'; for (let g = T0; g >= T1; g -= 12) { const y = py(g, H); cx.beginPath(); cx.moveTo(0, y); cx.lineTo(W, y); cx.stroke(); cx.fillText(String(g), 3, y - 2); }
      }
      const R = J.P.rta;   // espectro da saida do grupo, atras
      if (J.rtaOn && R && R.ok && Array.isArray(R.v) && R.v.length > 8) {
        const RV = J.rtaD && J.rtaD.length === R.v.length ? J.rtaD : R.v, yR = (db) => H - ((clamp(db, -90, -10) + 90) / 80) * H;
        cx.beginPath(); cx.moveTo(0, H); RV.forEach((db, q) => { cx.lineTo(tDeFreq(20 * Math.pow(1000, (q + 0.5) / RV.length)) * W, yR(db)); }); cx.lineTo(W, H); cx.closePath();
        if (vivo) { const gg = cx.createLinearGradient(0, 0, 0, H), rr = rgbDe(amb, [255, 255, 255]); gg.addColorStop(0, `rgba(${rr},.5)`); gg.addColorStop(1, `rgba(${rr},.03)`); cx.fillStyle = gg; } else cx.fillStyle = 'rgba(255,176,32,.22)'; cx.fill(); cx.strokeStyle = amb; cx.lineWidth = 1.2; cx.stroke(); cx.lineWidth = 1;
      }
      esq = 0;
      B.forEach((b, i) => {
        const dir = fx(b), y = py(dbThr(b), H), at = i === sel, apagada = !lig(b) || (solo > 0 && solo !== i + 1);
        cx.globalAlpha = apagada ? 0.35 : 1;
        cx.beginPath(); cx.moveTo(esq * W, y); cx.lineTo(dir * W, y); cx.strokeStyle = '#ff5c6c'; cx.lineWidth = at ? 3 : 2; cx.shadowColor = '#ff5c6c'; cx.shadowBlur = at ? 8 : 0; cx.stroke(); cx.shadowBlur = 0;
        if (i < B.length - 1) { cx.beginPath(); cx.moveTo(dir * W, 0); cx.lineTo(dir * W, H); cx.strokeStyle = cor; cx.lineWidth = (arr && arr.t === 'e' && arr.i === i) || (hov && hov.t === 'e' && hov.i === i) ? 3 : 1.5; cx.stroke(); }
        const nx = ((esq + dir) / 2) * W, ho = hov && hov.t === 'n' && hov.i === i, ar = arr && arr.t === 'n' && arr.i === i;
        cx.beginPath(); cx.arc(nx, y, at || ho || ar ? 10 : 8, 0, 7); cx.fillStyle = '#0b0b0b'; cx.fill(); cx.lineWidth = 2; cx.strokeStyle = '#ff5c6c'; cx.stroke();
        cx.fillStyle = '#ff5c6c'; cx.textAlign = 'center'; cx.font = 'bold 10px sans-serif'; cx.fillText(String(b.k), nx, y + 3.5); cx.font = '10px sans-serif';
        cx.globalAlpha = 1; esq = dir;
      });
    };
    const redes = () => { if (!pd) { pd = true; requestAnimationFrame(desenha); } };
    J.aoMudar = redes; window.addEventListener('resize', redes); setTimeout(redes, 0);
    const acha = (e) => {
      const r = cv.getBoundingClientRect(), { W, H } = geo(), mx = e.clientX - r.left, my = e.clientY - r.top; let esq = 0, m = null, md = 16;
      B.forEach((b, i) => { const dir = fx(b), d = Math.hypot(mx - ((esq + dir) / 2) * W, my - py(dbThr(b), H)); if (d < md) { md = d; m = { t: 'n', i }; } esq = dir; });
      if (m) return m;
      B.forEach((b, i) => { if (i < B.length - 1 && Math.abs(mx - fx(b) * W) < 6) m = { t: 'e', i }; });
      if (m) return m;
      const t = mx / W; let q = B.findIndex((b) => fx(b) >= t); if (q < 0) q = B.length - 1; return { t: 'b', i: q };
    };
    cv.addEventListener('pointerdown', (e) => { arr = acha(e); if (J.selX) J.selX(arr.i); if (arr.t !== 'b') { cv.setPointerCapture(e.pointerId); e.preventDefault(); } else arr = null; redes(); });
    cv.addEventListener('pointermove', (e) => {
      const r = cv.getBoundingClientRect(), { W, H } = geo();
      if (arr && arr.t === 'n') { const b = B[arr.i]; if (b.thr >= 0) muda(b.thr, gV(clamp(deY(e.clientY - r.top, H), T1, T0))); }
      else if (arr && arr.t === 'e') { const b = B[arr.i], ant = arr.i > 0 ? fx(B[arr.i - 1]) : 0, prox = fx(B[arr.i + 1]); if (b.freq >= 0) muda(b.freq, clamp((e.clientX - r.left) / W, ant + FSEL, prox - FSEL)); }
      else { const a = acha(e), n = a.t === 'b' ? null : a; if (JSON.stringify(n) !== JSON.stringify(hov)) { hov = n; cv.style.cursor = n ? (n.t === 'n' ? 'ns-resize' : 'ew-resize') : ''; redes(); } }
    });
    const fim = () => { arr = null; redes(); }; cv.addEventListener('pointerup', fim); cv.addEventListener('pointercancel', fim);

    // abas e controles da banda escolhida
    const abas = el('div', 'fx-rabas'), painel = el('div', 'fx-rtap');
    const mostra = (i) => {
      sel = clamp(i, 0, B.length - 1); const k = B[sel].k; J.tap = k;
      abas.querySelectorAll('button').forEach((b) => b.classList.toggle('on', +b.dataset.k === k));
      painel.replaceChildren(); for (const p of Object.keys(J.ctl)) if (J.tapP && J.tapP.includes(+p)) delete J.ctl[p];
      J.tapP = [];
      const q = (nome) => achar(new RegExp('^' + k + '-' + nome + '$'));
      const H = (nome, rot, un) => { const p = q(nome); if (p < 0) return null; J.tapP.push(p); return hs(p, rot, un); };
      const C = (nome, rot) => { const p = q(nome); if (p < 0) return null; J.tapP.push(p); return cb(p, rot); };
      [C('Active', 'Active'), H('Band top frequency', 'Top freq:', 'Hz'), H('Threshold', 'Threshold:', 'dB'), H('Ratio', 'Ratio:', ':1'), H('Knee', 'Knee:', 'dB'), H('Attack', 'Attack:', 'ms'), H('Release', 'Release:', 'ms'), H('RMS', 'RMS size:', 'ms'), H('Gain', 'Band gain:', 'dB'), C('Make Up Gain', 'Auto makeup gain'), C('Auto Release', 'Program dependent release'), C('FeedBack Detector', 'Feedback detector')].filter(Boolean).forEach((x) => painel.append(x));
      J.tapP.forEach((p) => J.ctl[p] && J.ctl[p].forEach((f) => f.set(valor(p), texto(p))));
      pinta(); redes();
    };
    J.selX = mostra;
    bandas.forEach((k, i) => { const b = el('button', null, String(k)); b.type = 'button'; b.dataset.k = k; b.addEventListener('click', () => mostra(i)); abas.append(b); });
    const bAdd = el('button', 'fx-rbt', 'Add band'), bDel = el('button', 'fx-rbt', 'Delete band'), bRst = el('button', 'fx-rbt', 'Reset to defaults');
    bAdd.type = bDel.type = bRst.type = 'button';
    bAdd.title = 'Divide a banda escolhida em duas (até 32 bandas)'; bDel.title = 'Remove a banda escolhida'; bRst.title = 'Volta às 4 bandas padrão (200 Hz, 1 kHz, 5 kHz, 24 kHz)';
    bAdd.disabled = bandas.length >= 32; bDel.disabled = bandas.length <= 1;
    bAdd.addEventListener('click', () => { J.tap = B[sel].k; window.api.fx('parMulti', 'add', J.i, sel); });
    bDel.addEventListener('click', () => { if (bandas.length > 1) { J.tap = Math.max(1, B[sel].k - 1); window.api.fx('parMulti', 'del', J.i, sel); } });
    bRst.addEventListener('click', () => { if (window.confirm('Voltar o ReaXcomp às 4 bandas padrão? Os ajustes de todas as bandas serão perdidos.')) { J.tap = 1; window.api.fx('parMulti', 'reset', J.i, 0); } });

    // controles gerais (ficam no plugin, fora dos parametros normais)
    const caixa = (rot, ao) => { const b = el('button', 'fx-cb'); b.type = 'button'; b.append(el('i', 'fx-cb-q'), el('span', null, rot)); b.addEventListener('click', ao); return b; };
    const cSolo = caixa('Solo current band', () => grava('so', est.so === sel + 1 ? 0 : sel + 1));
    const cTabs = caixa('Tabs', () => grava('tb', est.tb ? 0 : 1)), cGrid = caixa('Grid', () => grava('gr', est.gr ? 0 : 1));
    const rtaCb = caixa('RTA (espectro da saída do grupo)', () => { J.rtaOn = !J.rtaOn; rtaCb.classList.toggle('on', J.rtaOn); window.api.fx('parRta', J.rtaOn); redes(); });
    rtaCb.classList.toggle('on', !!J.rtaOn); if (J.rtaOn == null) { J.rtaOn = true; rtaCb.classList.add('on'); window.api.fx('parRta', true); }
    const sm = el('select', 'fx-rq-sel'); [[0, 'All'], [1, 'All (no FFT)'], [2, '1'], [3, '2']].forEach(([n, nome]) => { const o = el('option', null, nome); o.value = String(n); sm.append(o); });
    sm.addEventListener('change', () => grava('mt', +sm.value));
    const lMet = el('div', 'fx-rh fx-rdd'); lMet.append(el('div', 'fx-rh-l', 'Metering:'), sm);
    // slider do Output gain (-60 a +12 dB)
    const gl = el('div', 'fx-rh'), gt = el('div', 'fx-rh-t'), gf = el('div', 'fx-rh-f'), gc = el('div', 'fx-rh-c'), gv = el('div', 'fx-rh-v', '0.0');
    gt.append(gf, gc); gt.tabIndex = 0; gt.title = 'Arraste · roda do mouse = ajuste'; gl.append(el('div', 'fx-rh-l', 'Output gain:'), gt, gv, el('div', 'fx-rh-u', 'dB'));
    let ga = false; const gDoX = (e) => { const b = gt.getBoundingClientRect(); return clamp((e.clientX - b.left) / b.width, 0, 1); };
    const gPoe = (q) => grava('og', Math.round((-60 + q * 72) * 10), true);
    gt.addEventListener('pointerdown', (e) => { ga = true; gt.setPointerCapture(e.pointerId); gPoe(gDoX(e)); e.preventDefault(); });
    gt.addEventListener('pointermove', (e) => { if (ga) gPoe(gDoX(e)); });
    gt.addEventListener('pointerup', () => { ga = false; }); gt.addEventListener('pointercancel', () => { ga = false; });
    gt.addEventListener('wheel', (e) => { e.preventDefault(); gPoe(clamp((est.og + 60) / 72 + (e.deltaY < 0 ? 1 : -1) * (e.shiftKey ? 0.004 : 0.02), 0, 1)); }, { passive: false });
    function pinta() {
      cSolo.classList.toggle('on', est.so === sel + 1); cTabs.classList.toggle('on', !!est.tb); cGrid.classList.toggle('on', !!est.gr);
      sm.value = String(est.mt); const q = clamp((est.og + 60) / 72, 0, 1);
      gc.style.left = (q * 100).toFixed(1) + '%'; gf.style.width = (q * 100).toFixed(1) + '%'; gv.textContent = est.og.toFixed(1);
      abas.style.display = est.tb ? '' : 'none'; redes();
    }
    J.aoEq = () => {
      const x = J.P && J.P.xc; if (x) { const agora = performance.now(); ['og', 'so', 'mt', 'gr', 'tb'].forEach((o) => { if ((ate[o] || 0) <= agora && x[o] != null) est[o] = x[o]; }); }
      const R = J.P && J.P.rta;
      rtaMsg.textContent = !J.rtaOn ? '' : !R ? 'RTA: aguardando dados do REAPER…' : R.ok === false ? 'RTA indisponível (não consegui colocar o analisador na faixa)' : (Array.isArray(R.v) && R.v.every((d) => d < -89) ? 'RTA: sem sinal passando (dê play no áudio)' : '');
      pinta();
    };
    J.depois = () => { mostra(Math.max(0, bandas.indexOf(J.tap))); J.aoEq(); };
    const rtaMsg = el('div', 'fx-rq-av', ''); J.rtaAviso = rtaMsg;
    const opcoes = el('div', 'fx-rtap fx-xc-op'); [gl, lMet, cSolo, cTabs, cGrid, rtaCb].forEach((x) => opcoes.append(x));
    return [lin('fx-rcol', [grupo(null, [cv, lin('fx-rbts', [bAdd, bDel, bRst]), abas, lin('fx-xc-2', [painel, opcoes])], 'fx-rg-env fx-rg-lg')])];
  }]);
  // --- ReaDelay: Wet/Dry a esquerda, abas por "tap" e os sliders do tap escolhido (parametros "1: Feedback", ...)
  MONTA.push([/ReaDelay/i, () => {
    const taps = []; (J.P.nomes || []).forEach((n) => { const m = /^(\d+):/.exec(n); if (m && !taps.includes(+m[1])) taps.push(+m[1]); });
    const abas = el('div', 'fx-rabas'), painel = el('div', 'fx-rtap');
    const mostra = (k) => {
      J.tap = k; abas.querySelectorAll('button').forEach((b) => b.classList.toggle('on', +b.dataset.k === k));
      painel.replaceChildren(); for (const p of Object.keys(J.ctl)) if (J.tapP && J.tapP.includes(+p)) delete J.ctl[p];
      J.tapP = [];
      const q = (nome) => achar(new RegExp('^' + k + ': ' + nome.replace(/[()]/g, '\\$&') + '$'));
      const H = (nome, rot, un) => { const p = q(nome); if (p < 0) return null; J.tapP.push(p); return hs(p, rot, un); };
      const C = (nome, rot) => { const p = q(nome); if (p < 0) return null; J.tapP.push(p); return cb(p, rot); };
      [C('Enabled', 'Enabled'), H('Length (time)', 'Length (time):', 'ms'), H('Length (musical)', 'Length (musical):', '1/8 notes'), H('Feedback', 'Feedback:', 'dB'), H('Lowpass', 'Lowpass filter:', 'Hz'), H('Hipass', 'Hipass filter:', 'Hz'), H('Resolution', 'Resolution:', 'bits'), H('Stereo width', 'Stereo width:', ''), H('Volume', 'Volume:', 'dB'), H('Pan', 'Pan:', '')].filter(Boolean).forEach((x) => painel.append(x));
      J.tapP.forEach((p) => J.ctl[p] && J.ctl[p].forEach((f) => f.set(valor(p), texto(p))));
    };
    taps.forEach((k) => { const b = el('button', null, String(k)); b.type = 'button'; b.dataset.k = k; b.addEventListener('click', () => mostra(k)); abas.append(b); });
    J.depois = () => mostra(taps.includes(J.tap) ? J.tap : taps[0]);
    const bAdd = el('button', 'fx-rbt', 'Add tap'), bDel = el('button', 'fx-rbt', 'Delete tap'), bRst = el('button', 'fx-rbt', 'Reset all');
    bAdd.type = bDel.type = bRst.type = 'button';
    bAdd.title = 'Adiciona um tap novo (até 32)'; bDel.title = 'Remove o tap escolhido'; bRst.title = 'Volta o plugin inteiro ao padrão (1 tap, tudo zerado)';
    bAdd.disabled = taps.length >= 32; bDel.disabled = taps.length <= 1;
    bAdd.addEventListener('click', () => { J.tap = taps.length + 1; window.api.fx('parDelay', 'add', J.i, 0); });
    bDel.addEventListener('click', () => { const k = taps.includes(J.tap) ? J.tap : taps[0]; if (taps.length > 1) { J.tap = Math.max(1, k - 1); window.api.fx('parDelay', 'del', J.i, k - 1); } });
    bRst.addEventListener('click', () => { if (window.confirm('Voltar o ReaDelay inteiro ao padrão? Todos os taps e ajustes serão perdidos (só 1 tap padrão fica).')) { J.tap = 1; window.api.fx('parDelay', 'reset', J.i, 0); } });
    return [lin('fx-rcol', [grupo(null, [lin('fx-rvfs', [vv(/^Wet$/, 'Wet:'), vv(/^Dry$/, 'Dry:')])], 'fx-rg-nu'), grupo(null, [lin('fx-rbts', [bAdd, bDel, bRst]), abas, painel], 'fx-rg-env fx-rg-lg')])];
  }]);
  // --- ReaEQ: curva com bolinhas arrastaveis + 3 botoes por banda
  const TAB_F = [20, 40.9, 69.2, 107.4, 158.9, 228.3, 322.1, 448.6, 619.3, 849.7, 1160.5, 1580.1, 2146.2, 2910.1, 3941, 5332.2, 7209.5, 9742.8, 13161.4, 17774.7, 24000];
  const TAB_G = [-100, -34.0, -28.0, -24.4, -21.9, -20.0, -18.4, -17.1, -15.9, -14.9, -14.0, -13.2, -12.4, -11.7, -11.1, -10.5, -9.9, -9.4, -8.9, -8.4, -8.0, -7.5, -7.1, -6.7, -6.4, -6.0, -5.7, -5.4, -5.0, -4.7, -4.4, -4.2, -3.9, -3.6, -3.3, -3.1, -2.9, -2.6, -2.4, -2.2, -1.9, -1.7, -1.5, -1.3, -1.1, -0.9, -0.7, -0.5, -0.4, -0.2, 0.0, 0.5, 1.0, 1.4, 1.9, 2.3, 2.7, 3.0, 3.4, 3.8, 4.1, 4.4, 4.7, 5.0, 5.3, 5.6, 5.8, 6.1, 6.4, 6.6, 6.8, 7.1, 7.3, 7.5, 7.7, 8.0, 8.2, 8.4, 8.6, 8.8, 8.9, 9.1, 9.3, 9.5, 9.7, 9.8, 10.0, 10.2, 10.3, 10.5, 10.6, 10.8, 10.9, 11.1, 11.2, 11.4, 11.5, 11.6, 11.8, 11.9, 12.0];   // ganho em dB para t = 0, 0.01 ... 1 (lido do ReaEQ real; o primeiro e -inf)
  const tabPara = (tab, t) => { const n = tab.length - 1, x = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(x)), f = x - i; return tab[i] + (tab[i + 1] - tab[i]) * f; };
  const tabDe = (tab, v) => { const n = tab.length - 1; let i = 0; while (i < n - 1 && tab[i + 1] < v) i++; const a = tab[i], b = tab[i + 1]; return clamp((i + (v - a) / (b - a || 1)) / n, 0, 1); };
  // ganho do ReaEQ: ate 0,5 (0 dB) e exatamente 20*log10(2*v); de 0,5 a 1 (ate +12 dB) vale a tabela; acima de 1 o plugin aceita ate 11 (= +36 dB)
  const TAB_GA = [[1.0000, 12.0], [1.0778, 13.0], [1.2000, 14.3], [1.4000, 16.1], [1.6000, 17.6], [1.8000, 18.9], [2.0000, 20.0], [2.2000, 21.0], [2.4000, 21.9], [2.6000, 22.7], [2.8000, 23.4], [3.0000, 24.1], [3.2000, 24.7], [3.4000, 25.3], [3.6000, 25.8], [3.8000, 26.4], [4.0000, 26.8], [4.2000, 27.3], [4.4000, 27.7], [4.6000, 28.2], [4.8000, 28.6], [5.0000, 28.9], [5.2000, 29.3], [5.4000, 29.7], [5.6000, 30.0], [5.8000, 30.3], [6.0000, 30.6], [6.2000, 30.9], [6.4000, 31.2], [6.6000, 31.5], [6.8000, 31.8], [7.0000, 32.0], [7.2000, 32.3], [7.4000, 32.5], [7.6000, 32.8], [7.8000, 33.0], [8.0000, 33.3], [8.2000, 33.5], [8.4000, 33.7], [8.6000, 33.9], [8.8000, 34.1], [9.0000, 34.3], [9.2000, 34.5], [9.4000, 34.7], [9.6000, 34.9], [9.8000, 35.1], [10.0000, 35.3], [10.2000, 35.4], [10.4000, 35.6], [10.6000, 35.8], [10.8000, 36.0], [11.0000, 36.1]];   // [valor do parametro, dB], lido do ReaEQ real
  const gDb = (v) => {
    if (v <= 0) return -100;
    if (v <= 0.5) return 20 * Math.log10(2 * v);
    if (v <= 1) return tabPara(TAB_G, v);
    if (v >= 11) return 36.1;
    let i = 0; while (i < TAB_GA.length - 2 && TAB_GA[i + 1][0] < v) i++;
    const a = TAB_GA[i], b = TAB_GA[i + 1]; return a[1] + (b[1] - a[1]) * (v - a[0]) / (b[0] - a[0]);
  };
  const gV = (db) => {
    if (db <= 0) return Math.pow(10, db / 20) / 2;
    if (db <= 12) return tabDe(TAB_G, db);
    if (db >= 36.1) return 11;
    let i = 0; while (i < TAB_GA.length - 2 && TAB_GA[i + 1][1] < db) i++;
    const a = TAB_GA[i], b = TAB_GA[i + 1]; return a[0] + (b[0] - a[0]) * (db - a[1]) / (b[1] - a[1]);
  };
  const freqDe = (t) => { const x = clamp(t, 0, 1) * 20, i = Math.min(19, Math.floor(x)), f = x - i; return TAB_F[i] * Math.pow(TAB_F[i + 1] / TAB_F[i], f); };   // interpola em escala log
  const tDeFreq = (hz) => { hz = clamp(hz, 20, 24000); let i = 0; while (i < 19 && TAB_F[i + 1] < hz) i++; return clamp((i + Math.log(hz / TAB_F[i]) / Math.log(TAB_F[i + 1] / TAB_F[i])) / 20, 0, 1); };
  // tipos de banda do ReaEQ (numero que o plugin usa) -> nome na janela original e "forma" da curva
  const EQ_TIPOS = ['Low Shelf', 'High Shelf', 'Band (alt 2)', 'Low Pass', 'High Pass', 'All Pass', 'Notch', 'Band Pass', 'Band', 'Band (alt)', 'Parallel Band Pass'];
  const EQ_FORMA = ['ls', 'hs', 'pk', 'lp', 'hp', 'ap', 'nt', 'bp', 'pk', 'pk', 'bp'];
  const EQ_SEM_GANHO = ['lp', 'hp', 'ap', 'nt', 'bp'];
  MONTA.push([/ReaEQ/i, () => {
    const E0 = J.P.eq, nb = E0 ? E0.tipos.length : Math.max(1, Math.floor(((J.P.nomes || []).length - 4) / 3));
    const bandas = []; for (let k = 0; k < nb; k++) { bandas.push({ k, freq: 3 * k, gain: 3 * k + 1, bw: 3 * k + 2 }); J.vmax[3 * k + 1] = 11; }
    const tipoN = (b) => (J.P.eq && J.P.eq.tipos[b.k] != null ? J.P.eq.tipos[b.k] : 8), forma = (b) => EQ_FORMA[tipoN(b)] || 'pk';
    const ligada = (b) => !J.P.eq || J.P.eq.on[b.k] !== 0, semGanho = (b) => EQ_SEM_GANHO.includes(forma(b));
    const cv = el('canvas', 'cx-tcv fx-rq-cv'); cv.title = 'Arraste as bolinhas: horizontal = frequência, vertical = ganho · roda do mouse = largura da banda';
    const resp = (b, f) => {
      if (!ligada(b)) return 0;
      const fc = freqDe(vd(b.freq)), G = gDb(vd(b.gain)), bw = vd(b.bw) * 4, o = Math.log2(f / fc), t = forma(b);
      if (t === 'pk') { const s = Math.max(0.05, bw / 2.355); return Math.max(G, -40) * Math.exp(-0.5 * (o / s) * (o / s)); }
      const k = 2.6 / Math.max(0.3, bw);
      if (t === 'ls') return Math.max(G, -40) / (1 + Math.exp(k * o));
      if (t === 'hs') return Math.max(G, -40) / (1 + Math.exp(-k * o));
      if (t === 'hp') return -10 * Math.log10(1 + Math.pow(fc / f, 4));
      if (t === 'lp') return -10 * Math.log10(1 + Math.pow(f / fc, 4));
      if (t === 'nt') { const s = Math.max(0.03, bw / 4); return -30 * Math.exp(-0.5 * (o / s) * (o / s)); }
      if (t === 'bp') { const s = Math.max(0.15, bw / 2); return -24 * (1 - Math.exp(-0.5 * (o / s) * (o / s))); }
      return 0;
    };
    const geo = () => { const r = cv.getBoundingClientRect(); return { W: r.width, H: r.height }; };
    const FMIN = 20, FMAX = 20000, DB = 30;
    const px = (f, W) => (Math.log(f / FMIN) / Math.log(FMAX / FMIN)) * W, py = (g, H) => H / 2 - (g / DB) * (H / 2 - 8);
    const yNo = (b, H) => py(semGanho(b) ? 0 : clamp(gDb(vd(b.gain)), -DB, DB), H);
    let pend = false, arr = -1, hov = -1, sel = 0;
    const desenha = () => {
      pend = false; if (!cv.isConnected || !J.P) return;
      const rc = cv.getBoundingClientRect(), d = window.devicePixelRatio || 1, w = Math.max(10, Math.round(rc.width * d)), h = Math.max(10, Math.round(rc.height * d));
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      const cx = cv.getContext('2d'); cx.setTransform(d, 0, 0, d, 0, 0); cx.clearRect(0, 0, rc.width, rc.height);
      const { W, H } = geo(), cs = getComputedStyle(document.body), g1 = (n, p) => (cs.getPropertyValue(n) || p).trim(), cor = g1('--eq-curva', g1('--azul', '#4f8cff')), borda = g1('--borda', '#333'), fraco = g1('--fraco', '#888'), amb = g1('--eq-rta', g1('--ambar', '#ffb020'));
      cx.font = '10px sans-serif'; cx.textAlign = 'center'; cx.fillStyle = fraco; cx.strokeStyle = borda; cx.lineWidth = 1;
      [50, 100, 200, 500, 1000, 2000, 5000, 10000].forEach((f) => { const x = px(f, W); cx.beginPath(); cx.moveTo(x, 0); cx.lineTo(x, H); cx.stroke(); cx.fillText(f >= 1000 ? f / 1000 + 'k' : String(f), x, H - 3); });
      for (let g = -DB; g <= DB; g += 10) { const y = py(g, H); cx.strokeStyle = g === 0 ? fraco : borda; cx.beginPath(); cx.moveTo(0, y); cx.lineTo(W, y); cx.stroke(); cx.textAlign = 'left'; cx.fillText((g > 0 ? '+' : '') + g, 3, y - 2); }
      // RTA: espectro da saida do grupo, atras da curva (escala da direita: -90 a -10 dBFS)
      const R = J.P.rta;
      if (J.rtaOn && R && R.ok && Array.isArray(R.v) && R.v.length > 8) {
        const RV = J.rtaD && J.rtaD.length === R.v.length ? J.rtaD : R.v;
        const yR = (db) => H - ((clamp(db, -90, -10) + 90) / 80) * H;
        // suaviza no sentido da frequencia (2 passadas 1-2-1) e desenha como curva continua
        let sm = Array.from(RV);
        for (let pass = 0; pass < 2; pass++) { const t2 = sm.slice(); for (let i = 0; i < sm.length; i++) { const a0 = sm[Math.max(0, i - 1)], a2 = sm[Math.min(sm.length - 1, i + 1)]; t2[i] = (a0 + 2 * sm[i] + a2) / 4; } sm = t2; }
        const pts = sm.map((db, i) => [px(20 * Math.pow(1000, (i + 0.5) / sm.length), W), yR(db)]);
        const curva = () => { cx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length - 1; i++) { const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2; cx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my); } cx.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]); };
        const gr = cx.createLinearGradient(0, 0, 0, H); const rgb = rgbDe(amb, [255, 176, 32]); gr.addColorStop(0, `rgba(${rgb},.55)`); gr.addColorStop(1, `rgba(${rgb},.06)`);
        cx.beginPath(); cx.moveTo(pts[0][0], H); cx.lineTo(pts[0][0], pts[0][1]); curva(); cx.lineTo(pts[pts.length - 1][0], H); cx.closePath(); cx.fillStyle = gr; cx.fill();
        cx.beginPath(); curva(); cx.lineJoin = 'round'; cx.strokeStyle = amb; cx.lineWidth = 1.4; cx.globalAlpha = 0.95; cx.stroke(); cx.globalAlpha = 1;
        cx.fillStyle = amb; cx.textAlign = 'right'; [-30, -60, -90].forEach((db) => cx.fillText(String(db), W - 3, yR(db) - 2));
      }
      cx.beginPath(); for (let x = 0; x <= W; x += 2) { const f = FMIN * Math.pow(FMAX / FMIN, x / W); let g = 0; bandas.forEach((b) => { g += resp(b, f); }); const y = py(clamp(g, -DB * 1.5, DB * 1.5), H); if (x === 0) cx.moveTo(x, y); else cx.lineTo(x, y); }
      cx.strokeStyle = cor; cx.shadowColor = cor; cx.shadowBlur = 8; cx.lineWidth = 2.4; cx.stroke(); cx.shadowBlur = 0;
      bandas.forEach((b, i) => {
        const x = px(freqDe(vd(b.freq)), W), y = yNo(b, H), at = hov === i || arr === i || sel === i, lig = ligada(b);
        cx.globalAlpha = lig ? 1 : 0.4; cx.beginPath(); cx.arc(x, y, at ? 9 : 7, 0, 7); cx.fillStyle = '#0b0b0b'; cx.fill(); cx.lineWidth = lig ? 2 : 1; cx.strokeStyle = cor; cx.stroke();
        cx.fillStyle = cor; cx.textAlign = 'center'; cx.font = 'bold 9px sans-serif'; cx.fillText(String(i + 1), x, y + 3); cx.font = '10px sans-serif'; cx.globalAlpha = 1;
      });
    };
    const redes = () => { if (!pend) { pend = true; requestAnimationFrame(desenha); } };
    J.aoMudar = redes; window.addEventListener('resize', redes); setTimeout(redes, 0);
    const acha = (e) => { const r = cv.getBoundingClientRect(), { W, H } = geo(); let m = -1, md = 22; bandas.forEach((b, i) => { const dd = Math.hypot(e.clientX - r.left - px(freqDe(vd(b.freq)), W), e.clientY - r.top - yNo(b, H)); if (dd < md) { md = dd; m = i; } }); return m; };
    cv.addEventListener('pointerdown', (e) => { arr = acha(e); if (arr >= 0 && J.selBanda && sel !== arr) J.selBanda(arr); if (arr >= 0) { cv.setPointerCapture(e.pointerId); e.preventDefault(); } redes(); });
    cv.addEventListener('pointermove', (e) => {
      const r = cv.getBoundingClientRect(), { W, H } = geo();
      if (arr >= 0) { const b = bandas[arr]; muda(b.freq, tDeFreq(FMIN * Math.pow(FMAX / FMIN, clamp((e.clientX - r.left) / W, 0, 1)))); if (!semGanho(b)) muda(b.gain, gV(clamp((H / 2 - (e.clientY - r.top)) / (H / 2 - 8) * DB, -DB, DB))); }
      else { const i = acha(e); if (i !== hov) { hov = i; redes(); } }
    });
    const fim = () => { arr = -1; redes(); }; cv.addEventListener('pointerup', fim); cv.addEventListener('pointercancel', fim);
    cv.addEventListener('wheel', (e) => { const i = acha(e); if (i < 0) return; e.preventDefault(); muda(bandas[i].bw, valor(bandas[i].bw) + (e.deltaY < 0 ? -1 : 1) * 0.02); }, { passive: false });

    // abas das bandas + controles da banda escolhida (igual a janela original)
    const abas = el('div', 'fx-rabas'), painel = el('div', 'fx-rtap');
    let tapP = [], elOn = null, elTipo = null;
    const refazEq = () => {   // chama a cada estado: liga/desliga, tipo e aparencia das abas
      abas.querySelectorAll('button').forEach((t) => t.classList.toggle('desl', !ligada(bandas[+t.dataset.k])));
      const b = bandas[sel]; if (!b) return;
      if (elOn) elOn.classList.toggle('on', ligada(b));
      if (elTipo && +elTipo.value !== tipoN(b)) elTipo.value = String(tipoN(b));
      redes();
    };
    J.aoEq = refazEq;
    const mostra = (i) => {
      sel = i; J.banda = i; abas.querySelectorAll('button').forEach((t) => t.classList.toggle('on', +t.dataset.k === i));
      tapP.forEach((p) => { delete J.ctl[p]; }); tapP = []; painel.replaceChildren(); elOn = elTipo = null;
      const b = bandas[i]; if (!b) return;
      const MPG = { pos: (t) => clamp((Math.max(gDb(t), -30) + 30) / 60, 0, 1), t: (q) => gV(-30 + q * 60) };   // posicao = dB entre -30 e +30
      const H = (p, rot, un, mp) => { tapP.push(p); return hs(p, rot, un, mp); };
      elOn = el('button', 'fx-cb'); elOn.type = 'button'; elOn.append(el('i', 'fx-cb-q'), el('span', null, 'Enabled'));
      elOn.addEventListener('click', () => {
        const novoV = ligada(b) ? 0 : 1;
        if (J.P.eq) { J.P.eq.on[b.k] = novoV; J.eqAte = performance.now() + 900; }
        window.api.fx('parEq', 'on', J.i, b.k, novoV); refazEq();
      });
      elTipo = el('select', 'fx-rq-sel'); EQ_TIPOS.forEach((n, t) => { const o = el('option', null, n); o.value = String(t); elTipo.append(o); }); elTipo.value = String(tipoN(b));
      elTipo.addEventListener('change', () => {
        const t = +elTipo.value; if (J.P.eq) { J.P.eq.tipos[b.k] = t; J.eqAte = performance.now() + 900; }
        window.api.fx('parEq', 'tipo', J.i, b.k, t); redes();
      });
      const cab = el('div', 'fx-rq-cab'); cab.append(elOn, el('span', 'fx-rq-tl', 'Type:'), elTipo);
      painel.append(cab);
      painel.append(H(b.freq, 'Frequency (Hz):', 'Hz'));
      if (!semGanho(b)) painel.append(H(b.gain, 'Gain (dB):', 'dB', MPG));
      painel.append(H(b.bw, 'Bandwidth (oct):', 'oct'));
      tapP.forEach((p) => { J.disp[p] = valor(p); J.ctl[p] && J.ctl[p].forEach((f) => f.set(valor(p), texto(p))); });
      refazEq();
    };
    bandas.forEach((b, i) => { const t = el('button', null, String(i + 1)); t.type = 'button'; t.dataset.k = i; t.addEventListener('click', () => mostra(i)); abas.append(t); });
    const bAdd = el('button', 'fx-rbt', 'Add band'), bDel = el('button', 'fx-rbt', 'Remove band');
    bAdd.type = bDel.type = 'button'; bAdd.title = 'Adiciona uma banda nova (até 24)'; bDel.title = 'Remove a banda escolhida';
    bAdd.addEventListener('click', () => { J.selNovo = 'ultima'; window.api.fx('parEq', 'add', J.i); });
    bDel.addEventListener('click', () => { if (bandas.length > 1) { J.selNovo = Math.max(0, sel - 1); window.api.fx('parEq', 'del', J.i, sel); } });
    bAdd.disabled = nb >= 24; bDel.disabled = nb <= 1;
    const rtaCb = el('button', 'fx-cb'); rtaCb.type = 'button'; rtaCb.append(el('i', 'fx-cb-q'), el('span', null, 'RTA (espectro da saída do grupo)')); rtaCb.classList.toggle('on', !!J.rtaOn);
    rtaCb.addEventListener('click', () => { J.rtaOn = !J.rtaOn; rtaCb.classList.toggle('on', J.rtaOn); window.api.fx('parRta', J.rtaOn); redes(); });
    if (J.rtaOn == null) { J.rtaOn = true; rtaCb.classList.add('on'); window.api.fx('parRta', true); }
    J.rtaAviso = el('span', 'fx-rq-av', '');
    const g = achar(/^Global Gain$/);
    J.selBanda = (i) => mostra(i);
    J.depois = () => {
      let alvo = bandas[J.banda] ? J.banda : 0;
      if (J.selNovo === 'ultima') alvo = bandas.length - 1; else if (typeof J.selNovo === 'number') alvo = Math.min(J.selNovo, bandas.length - 1);
      J.selNovo = null; mostra(alvo);
    };
    const topo = lin('fx-rq-top', [grupo(null, [cv, lin('fx-rq-rta', [])], 'fx-rq-gr'), grupo(null, [g >= 0 ? vf(g, 'Gain:', 'grande') : null], 'fx-rg-nu')]);
    return [topo, grupo(null, [abas, painel, lin('fx-rq-bts', [bAdd, bDel])], 'fx-rg-env fx-rg-lg fx-rq-pn')];
  }]);

  // generico: todos os parametros como botoes
  function genericoMonta() {
    const ns = (J.P.nomes || []).slice(0, 64), pul = /^(Bypass|Wet|Delta|resvd|Deprecated|Multichannel Mode|Metering Index)/i;
    const bs = []; ns.forEach((n, i) => { if (n && !pul.test(n)) bs.push(botao(i, n.length > 16 ? n.slice(0, 15) + '…' : n)); });
    const r = []; for (let k = 0; k < bs.length; k += 8) r.push(bloco(k === 0 ? 'PARÂMETROS' : null, bs.slice(k, k + 8)));
    return r;
  }

  // rodape comum: Bypass e Wet global do plugin
  function rodape() {
    const n = J.P.nomes || [], pb = n.lastIndexOf('Bypass'), pw = n.lastIndexOf('Wet');
    if (pb < 0) return null;
    return lin('fx-rodape', [cb(pb, 'Bypass (desliga o plugin)'), pw > pb ? hs(pw, 'Wet do plugin:', '%') : null]);
  }

  function montaTela() {
    J.host.replaceChildren(); J.ctl = {}; J.aoMudar = null; J.aoEq = null; J.aoRl = null; J.depois = null; J.grEl = null; J.grD = null; J.lvEl = null; J.lvX = null; J.lvR = null; J.lvP = null; J.semRodape = false;
    const reg0 = MONTA.find((m) => m[0].test(J.nome));
    const pn = el('div', 'fx-pn fx-rpn'); const bl = el('div', 'fx-pn-blocos'); pn.append(bl);
    (reg0 ? reg0[1]() : genericoMonta()).filter(Boolean).forEach((b) => bl.append(b));
    J.host.append(pn); const rp = J.semRodape ? null : rodape(); if (rp) J.host.append(rp);
    if (J.depois) J.depois();
    J.montado = true; if (J.ajusta) { J.ajusta(); setTimeout(() => J && J.ajusta && J.ajusta(), 120); }
    if (!J.nivelPedido && (J.lvEl || J.lvX)) { J.nivelPedido = true; window.api.fx('parNivel', J.lvX ? 2 : true); }
    for (const p of Object.keys(J.ctl)) { J.disp[p] = valor(+p); J.ctl[p].forEach((f) => f.set(valor(+p), texto(+p))); }
    agenda();
  }

  // ---------- janela ----------
  function fechar() {
    if (!J) return;
    for (const k of Object.keys(J.cron)) clearTimeout(J.cron[k]);
    if (J.raf) cancelAnimationFrame(J.raf); clearTimeout(J.limite); document.removeEventListener('keydown', J.tecla, true);
    window.removeEventListener('resize', J.aoRedim); const f = J.fundo; J = null; window.api.fx('parFechar');
    f.style.pointerEvents = 'none'; f.classList.add('cx-saindo'); setTimeout(() => f.remove(), 220);
  }
  function abrir(i, nome) {
    if (J) fechar();
    J = { i, nome: String(nome || ''), P: null, ctl: {}, ate: {}, pend: {}, cron: {}, disp: {}, vmax: {}, raf: 0, rtaD: null, montado: false, aoMudar: null };
    const fundo = el('div', 'am-modal cx-modal'), caixa = el('div', 'am-caixa cx-caixa fx-caixa');
    caixa.setAttribute('role', 'dialog'); caixa.setAttribute('aria-modal', 'true');
    const cab = el('div', 'am-cab cx-cab'), tit = el('div', 'am-tit');
    tit.append(el('span', 'am-marca', (J.nome.replace(/^[A-Z0-9]+:\s*/i, '').replace(/\s*\([^)]*\)\s*$/, '')) || 'Plugin'), el('span', 'am-sub', 'Tela remota · ' + J.nome));
    const dir = el('div', 'cx-cab-dir'), st = el('span', 'cx-vivo off', 'conectando…'); J.stEl = st;
    const x = el('button', 'am-x', '×'); x.title = 'Fechar'; x.setAttribute('aria-label', 'Fechar'); dir.append(st, x); cab.append(tit, dir);
    const corpo = el('div', 'cx-corpo'); J.host = el('div', 'fx-editor'); J.host.append(el('p', 'sub', 'Lendo os parâmetros do plugin no REAPER…'));
    corpo.append(J.host); caixa.append(cab, corpo); fundo.append(caixa); J.fundo = fundo;
    x.addEventListener('click', fechar); fundo.addEventListener('mousedown', (e) => { if (e.target === fundo) fechar(); });
    J.tecla = (e) => { if (e.key === 'Escape') { e.preventDefault(); fechar(); } }; document.addEventListener('keydown', J.tecla, true);
    document.body.append(fundo);
    // celular em pe: a tela do plugin mantem o MESMO arranjo da tela larga (deitado/PC), so que reduzida para caber na largura
    J.ajusta = () => {
      if (!J || J.fundo !== fundo) return;
      const D = 900, W = window.innerWidth, H = window.innerHeight, st = caixa.style;
      if (!document.body.classList.contains('celular') || W >= D) { st.position = st.left = st.top = st.width = st.maxHeight = st.transform = st.transformOrigin = st.overflowY = ''; return; }
      const z = (W - 12) / D;
      st.position = 'absolute'; st.left = '6px'; st.width = D + 'px'; st.maxWidth = 'none'; st.maxHeight = ((H - 12) / z) + 'px'; st.transformOrigin = 'top left'; st.transform = 'scale(' + z + ')';
      const h = Math.min(caixa.scrollHeight, (H - 12) / z) * z;
      st.top = Math.max(6, (H - h) / 2) + 'px';
    };
    J.ajusta(); J.aoRedim = () => J && J.ajusta && J.ajusta(); window.addEventListener('resize', J.aoRedim);
    window.api.fx('parAbrir', i, LISTA);
    J.limite = setTimeout(() => { if (J && !J.montado) { J.host.replaceChildren(el('p', 'sub', 'O REAPER não respondeu. Confira se o ajudante está rodando e se o plugin ainda está na cadeia.')); } }, 6000);
  }
  // chega a cada estado do REAPER: { guid, idx, n, nomes, v: [0..1], f: { "indice": "texto" } }
  function atualiza(par) {
    if (!J || !par || par.idx !== J.i) return;
    const novo = !J.P || (par.nomes || []).join('|') !== (J.P.nomes || []).join('|');
    const agora = performance.now();
    const v = Array.isArray(par.v) ? par.v.slice() : [];
    if (J.P && J.P.v) v.forEach((x, p) => { if ((J.ate[p] || 0) > agora) v[p] = J.P.v[p]; });   // nao briga com o que esta sendo arrastado
    const eqAnt = J.P && J.P.eq, guarda = (J.eqAte || 0) > agora && eqAnt;
    J.P = { nomes: par.nomes || [], v, f: par.f || {}, eq: guarda ? eqAnt : (par.eq || null), rta: par.rta || null, gr: par.gr != null ? par.gr : null, lv: par.lv || null, rl: par.rl || null, xc: par.xc || null, lo: par.lo || null };
    if (J.rtaAviso) J.rtaAviso.textContent = !J.rtaOn ? '' : (par.rta && par.rta.ok === false ? 'RTA indisponível (não consegui colocar o analisador na faixa)' : '');
    J.stEl.classList.remove('off'); J.stEl.textContent = 'ao vivo';
    if (novo || !J.montado) { montaTela(); agenda(); return; }
    agenda();
    if (J.aoEq) J.aoEq();
    if (J.aoRl) J.aoRl();
  }
  // so plugin mapeado abre no controle remoto; os outros aparecem na cadeia sem o botao
  const temTela = (nome) => MONTA.some((m) => m[0].test(String(nome || '')));
  window.fxReaperUI = { abrir, fechar, atualiza, temTela, setRta: (x) => { if (J && J.P) J.P.rta = x; }, ativo: () => !!J };
})();
