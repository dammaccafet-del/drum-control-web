// Drum Control — envio confiável de comandos pela internet (roda no controle e no Mac da bateria).
// O canal do Supabase não confirma entrega: se uma mensagem se perde, ninguém sabe. Aqui:
//  - cada comando leva um número de sequência (seq) e o id do controle (de);
//  - o Mac confirma (acks) em lote; sem confirmação, o controle reenvia (até 4 vezes);
//  - o Mac ignora um comando repetido (mesmo de+seq), então nada executa duas vezes;
//  - comandos "ajustar valor" (volume, pan...) do mesmo controle substituem o anterior pendente (vale o último).
(function (root) {
  const COALESCE = new Set(['setvol', 'pan', 'fx_set', 'mute', 'solo']);
  const REENVIO_MS = 700, TENTATIVAS = 4;

  function criarControle({ enviar, id, agora = Date.now }) {
    let seq = 0; const pend = new Map();
    const chaveDe = (c, guid, valor) => c + '|' + guid + (c === 'fx_set' ? '|' + String(valor).split(':').slice(0, 2).join(':') : '');
    function cmd(c, guid, valor) {
      const chave = COALESCE.has(c) ? chaveDe(c, guid, valor) : null;
      if (chave) for (const [s, it] of pend) if (it.chave === chave) pend.delete(s);
      const it = { seq: ++seq, cmd: c, guid, valor, chave, t: agora(), tent: 0 };
      pend.set(it.seq, it);
      enviar({ cmd: c, guid, valor, de: id, seq: it.seq });
    }
    function acks(lista) { for (const s of lista || []) pend.delete(s); }
    function varrer() {   // reenvia o que ficou sem confirmação; devolve quantos desistiu de enviar
      const t = agora(); let perdidos = 0;
      for (const [s, it] of pend) {
        if (t - it.t < REENVIO_MS) continue;
        if (it.tent >= TENTATIVAS) { pend.delete(s); perdidos++; continue; }
        it.tent++; it.t = t;
        enviar({ cmd: it.cmd, guid: it.guid, valor: it.valor, de: id, seq: it.seq, re: it.tent });
      }
      return perdidos;
    }
    return { cmd, acks, varrer, pendentes: () => pend.size };
  }

  function criarHost({ executar, enviarAcks }) {
    const vistos = new Map(), fila = new Map();
    function receber(p) {
      if (!p || typeof p !== 'object') return;
      if (p.seq == null || !p.de) { executar(p); return; }   // sem número de sequência: executa como antes
      const de = String(p.de).slice(0, 40);
      let v = vistos.get(de); if (!v) { v = { set: new Set(), ordem: [] }; vistos.set(de, v); if (vistos.size > 50) vistos.delete(vistos.keys().next().value); }
      let f = fila.get(de); if (!f) { f = []; fila.set(de, f); }
      f.push(p.seq);   // confirma sempre (também as repetidas, porque a confirmação anterior pode ter se perdido)
      if (v.set.has(p.seq)) return;
      v.set.add(p.seq); v.ordem.push(p.seq); if (v.ordem.length > 500) v.set.delete(v.ordem.shift());
      executar(p);
    }
    function descarregar() { for (const [de, l] of fila) if (l.length) enviarAcks({ de, s: [...new Set(l)] }); fila.clear(); }
    return { receber, descarregar };
  }
  root.dcConfiavel = { criarControle, criarHost, REENVIO_MS };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.dcConfiavel;
})(typeof window !== 'undefined' ? window : globalThis);
