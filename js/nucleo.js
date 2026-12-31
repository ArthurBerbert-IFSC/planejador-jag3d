// Planejador de redes para o JAG3D - núcleo de cálculo e gravação.
// Copyright (C) 2026 Arthur Peixoto Berbert Lima
// SPDX-License-Identifier: GPL-3.0-or-later
//
// Funções puras: não usam navegador, mapa nem tela. Servem ao site, aos testes
// e de modelo para uma futura versão em Java dentro do JAG3D.
//
// Ponto:    { nome, tipo: 'apoio'|'novo', usar, E, N, H, sE, sN, sH }  (m; incertezas em mm)
// Visada:   { estacao, alvo, hi, hp }                                  (alturas em m, só 3D)
// Desnível: { re, vante, comprimento }                                 (m, só 1D)
// Rede:     { pontos: [], visadas: [], desniveis: [] }

const GRAU = 180 / Math.PI;
const ehNumero = v => typeof v === 'number' && Number.isFinite(v);
const arred = (v, casas) => Number(v.toFixed(casas));
/** Número com ponto decimal, sem zeros sobrando, em qualquer idioma do Windows. */
const txt = (v, casas) => String(arred(v, casas) || 0);
const giro = graus => ((graus % 360) + 360) % 360;

export const azimute = (a, b) => giro(Math.atan2(b.E - a.E, b.N - a.N) * GRAU);

/** Leitura completa de uma visada, sem arredondar. Direção é tratada em calcularVisadas. */
export function medir(a, b, hi = 0, hp = 0) {
  const horizontal = Math.hypot(b.E - a.E, b.N - a.N);
  const dz = (b.H ?? 0) + hp - ((a.H ?? 0) + hi);
  return { azimute: azimute(a, b), horizontal, inclinada: Math.hypot(horizontal, dz), zenital: Math.atan2(horizontal, dz) * GRAU };
}

const ativos = rede => new Map(rede.pontos.filter(p => p.usar !== false).map(p => [p.nome, p]));

/** Visadas ativas, agrupadas por estação. O primeiro alvo ativo de cada estação é o zero. */
export function calcularVisadas(rede) {
  const pts = ativos(rede), grupos = new Map();
  for (const v of rede.visadas ?? []) {
    const a = pts.get(v.estacao), b = pts.get(v.alvo);
    if (!a || !b) continue;
    if (!grupos.has(v.estacao)) grupos.set(v.estacao, []);
    grupos.get(v.estacao).push({ ...v, ...medir(a, b, v.hi, v.hp) });
  }
  return [...grupos.values()].flatMap(g => g.map(v => ({ ...v, direcao: giro(v.azimute - g[0].azimute) })));
}

export function calcularDesniveis(rede) {
  const pts = ativos(rede);
  return (rede.desniveis ?? []).filter(d => pts.has(d.re) && pts.has(d.vante))
    .map(d => ({ ...d, desnivel: pts.get(d.vante).H - pts.get(d.re).H }));
}

/** Lista de { nivel: 'erro'|'atencao', codigo, alvo }. O texto de cada código fica em idiomas/. */
export function validar(rede, dim) {
  const r = [], add = (nivel, codigo, alvo) => r.push({ nivel, codigo, alvo });
  const nomes = new Map(rede.pontos.map(p => [p.nome, p])), vistos = new Set(), pts = ativos(rede);
  const eixos = { 1: ['H'], 2: ['E', 'N'], 3: ['E', 'N', 'H'] }[dim];
  for (const p of rede.pontos) {
    if (!p.nome) add('erro', 'ponto_sem_nome', '');
    else if (/[\s;]/.test(p.nome)) add('erro', 'nome_com_espaco', p.nome);
    if (vistos.has(p.nome)) add('erro', 'nome_repetido', p.nome);
    vistos.add(p.nome);
    if (p.usar === false) continue;
    if (eixos.some(e => !ehNumero(p[e]))) add('erro', 'falta_coordenada', p.nome);
    if (p.tipo === 'apoio' && eixos.some(e => !(p['s' + e] > 0))) add('erro', 'falta_incerteza', p.nome);
  }
  const lig = dim === 1 ? (rede.desniveis ?? []).map(d => [d.re, d.vante, d]) : (rede.visadas ?? []).map(v => [v.estacao, v.alvo, v]);
  const pares = new Set(), quemVe = new Map(), porEstacao = new Map(), usados = new Set();
  for (const [a, b, o] of lig) {
    const id = `${a} > ${b}`;
    if (!nomes.has(a) || !nomes.has(b)) { add('erro', 'ponto_inexistente', id); continue; }
    if (a === b) { add('erro', 'estacao_igual_alvo', id); continue; }
    if (pares.has(id)) add('erro', 'visada_repetida', id);
    pares.add(id);
    if (!pts.has(a) || !pts.has(b)) continue;
    usados.add(a).add(b);
    if (dim === 1) { if (!(o.comprimento >= 1)) add('erro', 'lance_curto', id); continue; }
    const d = medir(pts.get(a), pts.get(b)).horizontal;
    if (d < 0.001) add('erro', 'pontos_coincidentes', id);
    else if (d < 10) add('atencao', 'visada_curta', id);
    quemVe.set(b, (quemVe.get(b) ?? 0) + 1);
    porEstacao.set(a, (porEstacao.get(a) ?? 0) + 1);
  }
  for (const p of pts.values()) {
    if (!usados.has(p.nome)) add('atencao', 'ponto_sem_visada', p.nome);
    else if (dim !== 1 && p.tipo === 'novo' && !porEstacao.has(p.nome) && quemVe.get(p.nome) === 1) add('atencao', 'visto_por_uma_estacao', p.nome);
  }
  for (const [e, n] of porEstacao) if (n === 1) add('atencao', 'estacao_com_uma_visada', e);
  if ([...pts.values()].filter(p => p.tipo === 'apoio').length < (dim === 1 ? 1 : 2)) add('atencao', 'poucos_apoios', '');
  return r;
}

/** Quantas informações o JAG3D deve mostrar em "Global adjustment". */
export function nEsperado(rede, dim) {
  const apoios = [...ativos(rede).values()].filter(p => p.tipo === 'apoio').length;
  if (dim === 1) return apoios + calcularDesniveis(rede).length;
  return dim * apoios + calcularVisadas(rede).reduce((total, v) =>
    total + (v.angulo !== false ? 1 : 0) + (v.distancia !== false ? dim - 1 : 0), 0);
}

/** Devolve { 'arquivo.txt': conteúdo }. Lança erro se validar() acusar algum erro. */
export function gerarArquivos(rede, dim, casas = {}) {
  const c = { direcao: 0, distancia: 0, zenital: 1, desnivel: 2, ...casas };
  const erros = validar(rede, dim).filter(x => x.nivel === 'erro');
  if (erros.length) throw Object.assign(new Error('rede com erros'), { erros });
  const eixos = { 1: ['H'], 2: ['E', 'N'], 3: ['E', 'N', 'H'] }[dim];
  const pts = [...ativos(rede).values()], de = t => pts.filter(p => p.tipo === t);
  const xyz = p => eixos.map(e => txt(p[e], 3));
  const junta = linhas => linhas.map(l => l.join(' ') + '\r\n').join('');
  // Distância muito curta não pode virar zero no arredondamento.
  const dist = d => txt(d, arred(d, c.distancia) > 0 ? c.distancia : 3);
  const arq = {
    '1_pontos_apoio.txt': junta(de('apoio').map(p => [p.nome, ...xyz(p), ...eixos.map(e => txt(p['s' + e] / 1000, 5))])),
    '2_pontos_novos.txt': junta(de('novo').map(p => [p.nome, ...xyz(p)])),
  };
  if (dim === 1) {
    arq['3_desniveis.txt'] = junta(calcularDesniveis(rede).map(d => [d.re, d.vante, txt(d.desnivel, c.desnivel), txt(d.comprimento, 1)]));
    return arq;
  }
  const vis = calcularVisadas(rede);
  arq['3_direcoes.txt'] = junta(vis.map(v => [v.estacao, v.alvo, txt(giro(arred(v.direcao, c.direcao)), c.direcao)]));
  if (dim === 2) arq['4_distancias.txt'] = junta(vis.map(v => [v.estacao, v.alvo, dist(v.horizontal)]));
  else {
    const alt = v => [txt(v.hi ?? 0, 3), txt(v.hp ?? 0, 3)];
    arq['4_distancias_inclinadas.txt'] = junta(vis.map(v => [v.estacao, v.alvo, ...alt(v), dist(v.inclinada)]));
    arq['5_angulos_zenitais.txt'] = junta(vis.map(v => [v.estacao, v.alvo, ...alt(v), txt(v.zenital, c.zenital)]));
  }
  return arq;
}
