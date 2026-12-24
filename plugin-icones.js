// ICONES DOS PLUGINS MAPEADOS: um desenho simples (traco unico, uma cor so) por plugin, que lembra o que o plugin faz.
// Sao SVG em linha, na cor do texto (currentColor): ficam certos em qualquer visual (Classico, Granito, Marmore).
// PLUGIN NOVO MAPEADO = acrescentar UMA linha em ICONES (mesmo texto de nome usado em MONTA, em fx-reaper-ui.js).
// Regras do desenho (grade 48x48): traco 2, pontas arredondadas, sem preenchimento, so o essencial.
// Elementos de apoio (eixos, guias) com opacity .35; o que e "o plugin" em traco cheio.
(() => {
  const ICONES = [
    // [regra do nome, desenho, descricao]
    [/ReaEQ/i, '<path d="M6 40h36" opacity=".35"/><path d="M6 30c8 0 10-18 19-18s9 18 17 18"/><circle cx="25" cy="12" r="2.5" fill="currentColor" stroke="none"/>', 'curva de equalizacao com um pico'],
    [/ReaXcomp/i, '<rect x="7" y="20" width="10" height="20" rx="2"/><rect x="19" y="10" width="10" height="30" rx="2"/><rect x="31" y="26" width="10" height="14" rx="2"/><path d="M5 18h38" stroke-dasharray="2 3" opacity=".5"/>', 'tres bandas e a linha de threshold'],
    [/ReaComp/i, '<path d="M8 8v32h32" opacity=".35"/><path d="M8 40L40 8" stroke-dasharray="2 3" opacity=".35"/><path d="M8 40l16-16 16-6"/><circle cx="24" cy="24" r="2.5" fill="currentColor" stroke="none"/>', 'curva do compressor: sobe 1:1 e achata depois do threshold'],
    [/ReaGate/i, '<path d="M6 18h36M6 30h36" stroke-dasharray="2 3" opacity=".5"/><path d="M10 21.5v5M17 21.5v5M24 21.5v5" opacity=".4"/><path d="M31 9v30M38 14v20"/>', 'barras fracas ficam de fora do portao, as fortes passam'],
    [/ReaVerbate/i, '<circle cx="10" cy="24" r="2.5" fill="currentColor" stroke="none"/><path d="M19.2 16.3a12 12 0 0 1 0 15.4"/><path d="M26.9 9.9a22 22 0 0 1 0 28.2" opacity=".65"/><path d="M34.5 3.4a32 32 0 0 1 0 41.2" opacity=".35"/>', 'ondas que se abrem e somem (reverb)'],
    [/ReaLimit/i, '<path d="M6 9h36M6 39h36" opacity=".35"/><path d="M6 24c2 0 4-12 8-12h4c4 0 5 12 8 12s4 12 8 12h4c3 0 4-8 5-12"/>', 'onda cortada no teto'],
    [/ReaDelay/i, '<path d="M10 8v32" /><path d="M19 13v22" opacity=".7"/><path d="M28 18v12" opacity=".45"/><path d="M37 21v6" opacity=".25"/>', 'ecos cada vez mais fracos'],
    [/Auto Expander/i, '<path d="M8 8v32h32" opacity=".35"/><path d="M8 40L40 8" stroke-dasharray="2 3" opacity=".35"/><path d="M12 40l10-14 18-18"/><circle cx="22" cy="26" r="2.5" fill="currentColor" stroke="none"/>', 'curva do expansor: cai mais rapido abaixo do threshold'],
    [/Exciter \(Treble Enhancer\)/i, '<path d="M6 40h28" opacity=".35"/><path d="M9 40v-4M15 40v-8M21 40v-13M27 40v-20"/><path d="M38 7l1.6 4.4L44 13l-4.4 1.6L38 19l-1.6-4.4L32 13l4.4-1.6z" fill="currentColor" stroke-width="1"/>', 'agudos subindo e uma faisca de brilho'],
    [/^JS: Exciter$/i, '<path d="M6 24c6-16 12-16 18 0s12 16 18 0"/><path d="M6 24c3-6 6-6 9 0s6 6 9 0 6-6 9 0 6 6 9 0" opacity=".45"/>', 'onda e seus harmonicos'],
    [/Stereo Width/i, '<path d="M24 7v34" opacity=".35" stroke-dasharray="2 3"/><path d="M6 24h10m-3-3 3 3-3 3"/><path d="M42 24H32m3-3-3 3 3 3"/><circle cx="24" cy="24" r="3.5"/>', 'centro fixo e lados que abrem (largura estereo)'],
    [/Stereo Enhancer/i, '<path d="M24 8v32" opacity=".35" stroke-dasharray="2 3"/><path d="M20 24H8m3-3-3 3 3 3"/><path d="M28 24h12m-3-3 3 3-3 3"/><path d="M20 14c-4 0-8 3-8 10s4 10 8 10M28 14c4 0 8 3 8 10s-4 10-8 10" opacity=".45"/>', 'ondas abrindo para os dois lados (largura estereo)'],
    [/TRAX \(AnalogObsession\)/i, '<path d="M6 24h36" opacity=".25"/><path d="M6 24h7l3-16 3 32 3-20 3 9 3-5h14"/>', 'pancada forte (ataque) que decai'],
    [/Fresh Air/i, '<path d="M8 33a16 16 0 0 1 32 0" opacity=".45"/><path d="M24 33l8-11"/><circle cx="24" cy="33" r="2.5" fill="currentColor" stroke="none"/><path d="M12 41q3-3 6 0t6 0 6 0 6 0" opacity=".5"/>', 'medidor em arco e ar'],
    // --- plugins de medicao e ajuste do proprio Auto Mix Live ---
    [/DC Gain/i, '<path d="M5 24c1.5-4 3-4 4.5 0s3 4 4.5 0"/><path d="M18 24h7m-3-3 3 3-3 3" opacity=".6"/><path d="M28 24c2.5-13 5-13 7.5 0s5 13 7.5 0"/>', 'ganho de entrada: onda pequena vira onda maior'],
    [/DC K-Meter/i, '<rect x="17" y="5" width="14" height="38" rx="2" opacity=".35"/><path d="M21 37h6M21 32h6M21 27h6M21 22h6"/><path d="M21 17h6M21 12h6" opacity=".3"/><path d="M35 22l6-3.5v7z" fill="currentColor" stroke-width="1"/>', 'medidor vertical de loudness com a marca da meta'],
    [/DC Master Meter/i, '<path d="M15 41V20M33 41V26" stroke-width="8" stroke-linecap="butt" opacity=".85"/><path d="M6 15h36" stroke-dasharray="2 3" opacity=".6"/>', 'dois medidores (L e R) e a linha da meta do master'],
    [/DC Probe/i, '<path d="M5 34q3-9 6 0t6 0 6 0 6 0" opacity=".5"/><circle cx="35" cy="13" r="4"/><path d="M35 17v9"/><path d="M31 31l4 5 4-5" /><path d="M35 36v5" opacity=".5"/>', 'sonda que le o nivel do sinal'],
  ];
  const svg = (d) => `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  // FAMILIAS: plugin que ainda NAO foi mapeado ganha o desenho da familia dele (pelo nome), ou o desenho generico (3 faders).
  // Assim todo plugin de qualquer slot ou cadeia tem imagem; quando for mapeado, ganha o desenho proprio em ICONES.
  const D = (amostra) => ICONES.find((x) => x[0].test(amostra))[1];   // desenho do plugin mapeado que casa com este nome
  const FAMILIAS = [
    [/de-?ess|sibil/i, '<path d="M6 24h5l2-6 2 12 2-9 2 5h4" opacity=".5"/><path d="M30 12v24M36 16v16M42 21v6" opacity=".5"/><path d="M26 24h20" stroke-dasharray="2 3"/>'],
    [/pitch|tune|autotune|melodyne|harmon[iy]z|vocodr|formant/i, '<path d="M6 30q4-10 8 0t8 0 8 0" opacity=".5"/><path d="M38 34V12m-4 4 4-4 4 4"/>'],
    [/chorus|flang|phas|vibrat|tremolo|modul|ensemble/i, '<path d="M6 24c6-14 12-14 18 0s12 14 18 0"/><path d="M6 24c6-14 12-14 18 0s12 14 18 0" opacity=".5" transform="translate(0 6)"/><path d="M6 24c6-14 12-14 18 0s12 14 18 0" opacity=".25" transform="translate(0 -6)"/>'],
    [/eq|equaliz|pro-?q|filter|baxandall|pultec|bell|shelf/i, D('ReaEQ')],
    [/multiband|ozone|xcomp|c4|c6/i, D('ReaXcomp')],
    [/limit|maxim|l1\b|l2\b|l3\b|clip|ceiling/i, D('ReaLimit')],
    [/gate|expand/i, D('ReaGate')],
    [/comp|1176|la-?2a|opto|vca|fet\b|dynamics|leveler|riders?/i, D('ReaComp')],
    [/reverb|verb|room|hall|plate|spring|space|convol/i, D('ReaVerbate')],
    [/delay|echo|slap/i, D('ReaDelay')],
    [/satur|tape|tube|valve|distort|overdrive|fuzz|drive|warm|exciter|enhanc|aural|air\b/i, D('JS: Exciter')],
    [/trans(ient)?|shaper|punch|sustain/i, D('TRAX (AnalogObsession)')],
    [/gain|trim|volume|utility|fader|amp\b/i, D('DC Gain')],
    [/meter|analy[sz]er|spectrum|scope|loudness|lufs|rta|tuner/i, D('DC K-Meter')],
  ];
  const GENERICO = '<path d="M14 8v32M24 8v32M34 8v32" opacity=".35"/><rect x="10.5" y="28" width="7" height="5" rx="1.5" fill="currentColor" stroke="none"/><rect x="20.5" y="14" width="7" height="5" rx="1.5" fill="currentColor" stroke="none"/><rect x="30.5" y="22" width="7" height="5" rx="1.5" fill="currentColor" stroke="none"/>';
  // devolve o SVG (texto) do plugin: desenho proprio, senao o da familia, senao o generico; null so se nao houver nome (slot vazio)
  window.pluginIcone = (nome) => {
    const n = String(nome || ''); if (!n.trim()) return null;
    const i = ICONES.find((x) => x[0].test(n)); if (i) return svg(i[1]);
    const f = FAMILIAS.find((x) => x[0].test(n)); return svg(f ? f[1] : GENERICO);
  };
  window.pluginTemIconeProprio = (nome) => ICONES.some((x) => x[0].test(String(nome || '')));
  window.pluginIconesLista = () => ICONES.map((x) => ({ regra: x[0].source, desenho: svg(x[1]), descricao: x[2] }));
})();
