import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { gerarArquivos, nEsperado, validar, calcularVisadas, medir } from '../js/nucleo.js';

const ler = (...f) => f.flatMap(n => readFileSync(new URL(`dados_mel/${n}`, import.meta.url), 'utf8').split(/\r?\n/).filter(l => l.trim()).map(l => l.trim().split(/\s+/)));
const numeros = linhas => linhas.map(l => l.map((x, i) => i && /^-?[\d.]+$/.test(x) ? Number(x) : x));
const linhas = t => numeros(t.split('\r\n').filter(Boolean).map(l => l.split(' ')));

function mel(comExtras) {
  const novo = usar => ([nome, E, N]) => ({ nome, tipo: 'novo', usar, E: +E, N: +N });
  return {
    pontos: [...ler('1_pontos_apoio.txt').map(([nome, E, N, a, b]) => ({ nome, tipo: 'apoio', usar: true, E: +E, N: +N, sE: a * 1000, sN: b * 1000 })),
      ...ler('2_pontos_novos.txt').map(novo(true)), ...ler('5_estacoes_extras.txt').map(novo(comExtras))],
    visadas: ler('3_direcoes.txt', '6_direcoes_extras.txt').map(([estacao, alvo]) => ({ estacao, alvo })),
  };
}
const confere = (arq, extras) => {
  const com = (a, b) => numeros(extras ? ler(a, b) : ler(a));
  assert.deepEqual(linhas(arq['1_pontos_apoio.txt']), numeros(ler('1_pontos_apoio.txt')));
  assert.deepEqual(linhas(arq['2_pontos_novos.txt']), com('2_pontos_novos.txt', '5_estacoes_extras.txt'));
  assert.deepEqual(linhas(arq['3_direcoes.txt']), com('3_direcoes.txt', '6_direcoes_extras.txt'));
  assert.deepEqual(linhas(arq['4_distancias.txt']), com('4_distancias.txt', '7_distancias_extras.txt'));
};

test('rascunho do tutorial: arquivos iguais e n = 98', () => { const r = mel(false); confere(gerarArquivos(r, 2), false); assert.equal(nEsperado(r, 2), 98); });
test('com as estações C e I: n = 110', () => { const r = mel(true); confere(gerarArquivos(r, 2), true); assert.equal(nEsperado(r, 2), 110); });
test('n conta somente medições selecionadas entre pontos ativos', () => {
  const r = mel(false);
  assert.equal(nEsperado(r, 2), 98);
  const ativa = r.visadas.find(v => r.pontos.find(p => p.nome === v.estacao)?.usar && r.pontos.find(p => p.nome === v.alvo)?.usar);
  ativa.angulo = false;
  assert.equal(nEsperado(r, 2), 97);
  ativa.distancia = false;
  assert.equal(nEsperado(r, 2), 96);
  r.pontos.find(p => p.nome === ativa.estacao).usar = false;
  const ativos = new Set(r.pontos.filter(p => p.usar).map(p => p.nome));
  const esperado = 2 * r.pontos.filter(p => p.usar && p.tipo === 'apoio').length + r.visadas
    .filter(v => ativos.has(v.estacao) && ativos.has(v.alvo))
    .reduce((n, v) => n + (v.angulo !== false) + (v.distancia !== false), 0);
  assert.equal(nEsperado(r, 2), esperado);
});
test('avisa que PR4 e PR5 só são vistos por uma estação', () => {
  const so = r => validar(r, 2).filter(a => a.codigo === 'visto_por_uma_estacao').map(a => a.alvo);
  assert.ok(['PR4', 'PR5'].every(p => so(mel(false)).includes(p)));
  assert.ok(!['PR4', 'PR5'].some(p => so(mel(true)).includes(p)));
});
test('desligar PR1 muda o zero da estação A', () => {
  const r = mel(false); r.pontos.find(p => p.nome === 'PR1').usar = false;
  const v = calcularVisadas(r); assert.equal(v[0].alvo, 'PR3'); assert.equal(v[0].direcao, 0); assert.equal(nEsperado(r, 2), 92);
});
test('visadas fora de ordem ficam agrupadas por estação', () => {
  const r = mel(false); r.visadas.push(r.visadas.shift());
  const s = calcularVisadas(r).map(v => v.estacao); assert.equal(s.filter((x, i) => x !== s[i - 1]).length, 7);
});
test('leitura 3D conferida à mão', () => {
  const m = medir({ E: 0, N: 0, H: 10 }, { E: 30, N: 40, H: 15 }, 1.5, 1.3);
  for (const [k, v] of Object.entries({ horizontal: 50, inclinada: 50.2299, zenital: 84.5164, azimute: 36.8699 })) assert.ok(Math.abs(m[k] - v) < 1e-4, k);
});
const p = (nome, tipo, E, N, H) => ({ nome, tipo, usar: true, E, N, H, sE: 5, sN: 5, sH: 3 });
export const r3 = { pontos: [p('M1', 'apoio', 0, 0, 10), p('M2', 'apoio', 100, 0, 12), p('P1', 'novo', 30, 40, 15)],
  visadas: [{ estacao: 'M1', alvo: 'P1', hi: 1.5, hp: 1.3 }, { estacao: 'M1', alvo: 'M2', hi: 1.5, hp: 1.3 }, { estacao: 'M2', alvo: 'P1', hi: 1.6, hp: 1.3 }, { estacao: 'M2', alvo: 'M1', hi: 1.6, hp: 1.3 }],
  desniveis: [{ re: 'M1', vante: 'P1', comprimento: 50 }, { re: 'P1', vante: 'M2', comprimento: 80 }] };
test('arquivos 3D e 1D', () => {
  const a3 = gerarArquivos(r3, 3), a1 = gerarArquivos(r3, 1);
  assert.equal(a3['4_distancias_inclinadas.txt'].split('\r\n')[0], 'M1 P1 1.5 1.3 50');
  assert.equal(a3['5_angulos_zenitais.txt'].split('\r\n')[0], 'M1 P1 1.5 1.3 84.5');
  assert.equal(a1['3_desniveis.txt'], 'M1 P1 5 50\r\nP1 M2 -3 80\r\n');
  assert.equal(nEsperado(r3, 3), 18); assert.equal(nEsperado(r3, 1), 4);
  if (process.env.SAIDA) for (const [d, a] of [['3', a3], ['1', a1], ['2', gerarArquivos(mel(true), 2)]]) { mkdirSync(`${process.env.SAIDA}/${d}`, { recursive: true }); for (const [n, t] of Object.entries(a)) writeFileSync(`${process.env.SAIDA}/${d}/${n}`, t); }
});
test('erros impedem gerar', () => {
  const r = structuredClone(r3); r.pontos[2].nome = 'P 1'; delete r.pontos[0].sE; r.visadas.push({ ...r.visadas[1] });
  const c = validar(r, 2).map(x => x.codigo);
  for (const k of ['nome_com_espaco', 'falta_incerteza', 'visada_repetida', 'ponto_inexistente']) assert.ok(c.includes(k), k);
  assert.throws(() => gerarArquivos(r, 2));
});
test('todo aviso tem texto em português e inglês', () => {
  const cod = [...readFileSync(new URL('../js/nucleo.js', import.meta.url), 'utf8').matchAll(/add\('(?:erro|atencao)', '(\w+)'/g)].map(m => m[1]);
  for (const i of ['pt-BR', 'en']) { const t = JSON.parse(readFileSync(new URL(`../idiomas/${i}.json`, import.meta.url), 'utf8')).avisos; assert.deepEqual(cod.filter(c => !t[c]), []); assert.equal(Object.keys(t).length, new Set(cod).size); }
});
