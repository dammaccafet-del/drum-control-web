// Drum Control — controle pela INTERNET (celular/PC em qualquer lugar).
// Esta página, aberta por https (ex.: GitHub Pages), entra com e-mail e senha no Supabase e conversa com o Mac da bateria
// por um canal privado "dc:<id da conta>". Só a mesma conta entra nesse canal. A senha não é guardada; só a sessão (token).
(function () {
  const remoto = location.protocol === 'https:' || /[?&]remoto\b/.test(location.search);
  window.DC_REMOTO = remoto;
  if (!remoto) return;
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  const $ = (s) => document.querySelector(s);
  let sb = null, canal = null, aoMsg = null, hostOn = false, ultimoEnvio = new Map();

  async function carregar() {
    const cfg = await (await fetch('config.json', { cache: 'no-store' })).json();
    if (!cfg.url || !cfg.key) throw new Error('Falta configurar o Supabase (config.json).');
    return window.supabase.createClient(cfg.url, cfg.key, { auth: { persistSession: true, autoRefreshToken: true, storage: window.localStorage }, realtime: { params: { eventsPerSecond: 60 } } });
  }
  const aviso = (t) => { $('#lmsg').textContent = t || ''; };
  function mostraLogin(sim) { $('#login').hidden = !sim; $('#bsair').hidden = sim; }

  function envia(evento, payload) { try { canal && canal.send({ type: 'broadcast', event: evento, payload }); } catch {} }
  // o aplicativo fala com "ws"; aqui "ws" é este objeto, que manda tudo pelo canal da internet
  const ws = {
    readyState: 1,
    send(txt) {
      let m; try { m = JSON.parse(txt); } catch { return; }
      if (m.t === 'plugins') return envia('pedir', { t: 'plugins' });
      if (m.t !== 'cmd') return;
      const chave = m.cmd + '|' + m.guid, agora = Date.now(), u = ultimoEnvio.get(chave) || { t: 0, timer: 0 };
      clearTimeout(u.timer);
      const mandar = () => { u.t = Date.now(); envia('cmd', { cmd: m.cmd, guid: m.guid, valor: m.valor }); };
      if (agora - u.t >= 40) mandar(); else u.timer = setTimeout(mandar, 40 - (agora - u.t));   // limita a ~25 por segundo, sem perder o último valor
      ultimoEnvio.set(chave, u);
    },
    addEventListener() {},
  };

  async function entrarNoCanal() {
    const { data } = await sb.auth.getSession();
    const sess = data && data.session;
    if (!sess) { mostraLogin(true); return false; }
    mostraLogin(false);
    try { sb.realtime.setAuth(sess.access_token); } catch {}
    if (canal) { try { sb.removeChannel(canal); } catch {} }
    const id = 'c-' + Math.random().toString(36).slice(2, 10);
    const ch = sb.channel('dc:' + sess.user.id, { config: { private: true, broadcast: { self: false }, presence: { key: id } } });
    canal = ch; hostOn = false;
    ['estado', 'picos', 'plugins'].forEach((ev) => ch.on('broadcast', { event: ev }, ({ payload }) => { if (payload) aoMsg(payload); }));
    ch.on('presence', { event: 'sync' }, () => {
      const st = ch.presenceState(), tem = !!st.host;
      if (tem && !hostOn) envia('pedir', { t: 'estado' });
      if (!tem) aoMsg({ t: 'estado', conectado: false, motivo: 'mac_offline' });
      hostOn = tem;
    });
    ch.subscribe((status) => {
      if (canal !== ch) return;
      if (status === 'SUBSCRIBED') { try { ch.track({ papel: 'controle' }); } catch {} envia('pedir', { t: 'estado' }); }
      else if (status === 'CHANNEL_ERROR') aoMsg({ t: 'estado', conectado: false, motivo: 'canal_recusado' });
      else if (status === 'CLOSED' || status === 'TIMED_OUT') aoMsg({ t: 'estado', conectado: false, motivo: 'sem_internet' });
    });
    return true;
  }

  window.dcRemoto = {
    ws,
    async iniciar(cb) {
      aoMsg = cb;
      try { sb = await carregar(); } catch (e) { mostraLogin(true); aviso(String(e.message || e)); return; }
      $('#lform').onsubmit = async (ev) => {
        ev.preventDefault(); aviso('Entrando…');
        const { error } = await sb.auth.signInWithPassword({ email: $('#lmail').value.trim(), password: $('#lsenha').value });
        $('#lsenha').value = '';
        if (error) return aviso(/invalid/i.test(error.message) ? 'E-mail ou senha incorretos.' : error.message);
        aviso(''); entrarNoCanal();
      };
      $('#bsair').onclick = async () => { try { if (canal) sb.removeChannel(canal); } catch {} canal = null; await sb.auth.signOut(); mostraLogin(true); aoMsg({ t: 'estado', conectado: false, motivo: 'saiu' }); };
      sb.auth.onAuthStateChange((ev, s) => { if (ev === 'TOKEN_REFRESHED' && s) { try { sb.realtime.setAuth(s.access_token); } catch {} } });
      await entrarNoCanal();
    },
  };
})();
