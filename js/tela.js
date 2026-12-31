import { calcularVisadas, gerarArquivos, nEsperado, validar } from './nucleo.js?v=3';

let idioma = localStorage.getItem('planejador-idioma') || 'pt-BR';
let textos = {};
const rede = { pontos: [], visadas: [], desniveis: [], fuso: 22 };
const historico = [];
let ferramenta = 'mao';
let origemVisada = null;
let marcadores = new Map();
let linhas = [];
const camadas = { apoios: true, novos: true, visadas: true, direcoes: true, distancias: true };
let controleCamadas = null;

const $ = seletor => document.querySelector(seletor);
const escapeHtml = valor => String(valor ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function simboloPonto(tipo, estacao = false) {
  const forma = tipo === 'apoio'
    ? '<rect x="5" y="5" width="14" height="14" fill="#a93434" stroke="white" stroke-width="2"/>'
    : '<path d="M12 3 L21 20 H3 Z" fill="#2c6da4" stroke="white" stroke-width="2"/>';
  return `<svg class="simbolo-ponto" viewBox="0 0 24 24" aria-hidden="true">${estacao ? '<circle cx="12" cy="12" r="11" fill="none" stroke="#111" stroke-width="2"/>' : ''}${forma}</svg>`;
}

async function carregarIdioma(codigo) {
  idioma = codigo;
  localStorage.setItem('planejador-idioma', codigo);
  textos = await (await fetch(`idiomas/${codigo}.json`)).json();
  document.documentElement.lang = codigo;
  $('#idioma').textContent = codigo === 'pt-BR' ? 'PT' : 'EN';
  if (!controleCamadas) controleCamadas = criarControleCamadas();
  for (const elemento of document.querySelectorAll('[data-t]')) {
    elemento.textContent = textos.interface[elemento.dataset.t] ?? elemento.dataset.t;
  }
  atualizarTabelas();
  atualizarAvisos();
}

function texto(codigo, alvo = '') {
  const modelo = textos.avisos?.[codigo] || codigo;
  return modelo.replace('{alvo}', alvo);
}

function configurarProj4() {
  if (!window.proj4) return;
  for (let zona = 18; zona <= 25; zona++) {
    proj4.defs(`EPSG:${31960 + zona}`, `+proj=utm +zone=${zona} +south +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs`);
  }
  proj4.defs('EPSG:4326', '+proj=longlat +datum=WGS84 +no_defs');
}

function epsg() {
  const zona = Number(rede.fuso);
  return `EPSG:${31960 + zona}`;
}

function atualizarUTM(ponto) {
  if (!ponto.latlng || !window.proj4) return;
  const [E, N] = proj4('EPSG:4326', epsg(), [ponto.latlng.lng, ponto.latlng.lat]);
  ponto.E = Number(E.toFixed(3));
  ponto.N = Number(N.toFixed(3));
}

function atualizarLatLng(ponto) {
  if (!ehNumero(ponto.E) || !ehNumero(ponto.N)) {
    delete ponto.latlng;
    return;
  }
  if (!window.proj4) return;
  const [lng, lat] = proj4(epsg(), 'EPSG:4326', [ponto.E, ponto.N]);
  ponto.latlng = { lat, lng };
}

function ehNumero(valor) {
  return typeof valor === 'number' && Number.isFinite(valor);
}

const mapa = L.map('mapa').setView([-27.59417, -48.54333], 17);
const mapaOsm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
});
const mapaEsri = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
  maxZoom: 19,
  attribution: 'Tiles &copy; Esri'
});
const imagemEsri = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
  maxZoom: 19,
  attribution: 'Tiles &copy; Esri'
});
for (const fundo of [mapaOsm, mapaEsri, imagemEsri]) {
  fundo.on('tileerror', () => {
    if (mapa.hasLayer(fundo)) notificar(textos.interface?.mapa_offline || 'The basemap failed to load.');
  });
}
mapaOsm.addTo(mapa);

function criarControleCamadas() {
  const controle = L.control({ position: 'topright' });
  controle.onAdd = () => {
    const painel = L.DomUtil.create('div', 'controle-camadas');
    L.DomEvent.disableClickPropagation(painel);
    painel.innerHTML = `
      <details>
      <summary data-t="camadas"></summary>
      <details open>
        <summary data-t="mapa_base"></summary>
        <div class="ramo">
          <label><input type="radio" name="mapa-base" value="osm" checked> OpenStreetMap</label>
          <label><input type="radio" name="mapa-base" value="esri"> ESRI - ruas</label>
          <label><input type="radio" name="mapa-base" value="imagem"> ESRI - imagem</label>
          <label><input type="radio" name="mapa-base" value="nenhum"> <span data-t="mapa_sem"></span></label>
        </div>
      </details>
      <details open>
        <summary data-t="pontos"></summary>
        <div class="ramo">
          <label><input type="checkbox" data-camada="apoios" checked>${simboloPonto('apoio')}<span data-t="apoios_camada"></span></label>
          <label><input type="checkbox" data-camada="novos" checked>${simboloPonto('novo')}<span data-t="novos_camada"></span></label>
        </div>
      </details>
      <details open>
        <summary data-t="visadas_tabela"></summary>
        <div class="ramo">
          <label><input type="checkbox" data-camada="visadas" checked><span data-t="visadas_camada"></span></label>
          <label><input type="checkbox" data-camada="direcoes" checked><span class="legenda-direcao"></span><span data-t="direcoes_camada"></span></label>
          <label><input type="checkbox" data-camada="distancias" checked><span class="legenda-distancia"></span><span data-t="distancias_camada"></span></label>
        </div>
      </details>
      </details>`;

    for (const radio of painel.querySelectorAll('input[name="mapa-base"]')) {
      radio.addEventListener('change', evento => {
        for (const fundo of [mapaOsm, mapaEsri, imagemEsri]) mapa.removeLayer(fundo);
        if (evento.target.value === 'osm') mapaOsm.addTo(mapa);
        if (evento.target.value === 'esri') mapaEsri.addTo(mapa);
        if (evento.target.value === 'imagem') imagemEsri.addTo(mapa);
      });
    }
    for (const checkbox of painel.querySelectorAll('[data-camada]')) {
      checkbox.checked = camadas[checkbox.dataset.camada];
      checkbox.addEventListener('change', evento => {
        camadas[evento.target.dataset.camada] = evento.target.checked;
        redesenhar();
      });
    }
    return painel;
  };
  controle.addTo(mapa);
  return controle;
}


function nomeNovo(tipo) {
  const prefixo = tipo === 'apoio' ? 'A' : 'P';
  let indice = 1;
  while (rede.pontos.some(p => p.nome === `${prefixo}${indice}`)) indice++;
  return `${prefixo}${indice}`;
}

function snapshot() {
  historico.push(JSON.stringify(rede));
  if (historico.length > 50) historico.shift();
}

function restaurarRede(dados, enquadrar = false) {
  rede.pontos = dados.pontos?.map(p => ({ ...p, usar: p.usar !== false })) || [];
  rede.visadas = dados.visadas || [];
  rede.desniveis = dados.desniveis || [];
  rede.fuso = dados.fuso ?? 22;
  atualizarTodasAsCoordenadas();
  $('#fuso').value = String(rede.fuso);
  redesenhar();
  persistir();
  if (enquadrar) enquadrarRede();
}

function enquadrarRede() {
  const posicoes = rede.pontos.filter(p => p.latlng && Number.isFinite(p.latlng.lat) && Number.isFinite(p.latlng.lng))
    .map(p => [p.latlng.lat, p.latlng.lng]);
  if (posicoes.length === 1) mapa.setView(posicoes[0], 17);
  else if (posicoes.length > 1) mapa.fitBounds(posicoes, { padding: [40, 40], maxZoom: 17 });
}

function atualizarTodasAsCoordenadas() {
  for (const ponto of rede.pontos) {
    if (ehNumero(ponto.E) && ehNumero(ponto.N)) atualizarLatLng(ponto);
    else if (ponto.E == null && ponto.N == null && ponto.latlng) atualizarUTM(ponto);
    else delete ponto.latlng;
  }
}

function persistir() {
  localStorage.setItem('planejador-rede', JSON.stringify(rede));
  atualizarAvisos();
}

function removerVisada(visada) {
  const indice = rede.visadas.indexOf(visada);
  if (indice < 0) return;
  snapshot();
  rede.visadas.splice(indice, 1);
  redesenhar();
  persistir();
}

function registrarLinha(linha, visada) {
  linha.on('click', evento => {
    if (ferramenta !== 'apagar') return;
    L.DomEvent.stopPropagation(evento);
    removerVisada(visada);
  });
  linhas.push(linha);
}

function redesenhar() {
  for (const marker of marcadores.values()) mapa.removeLayer(marker);
  marcadores.clear();
  for (const linha of linhas) mapa.removeLayer(linha);
  linhas = [];

  for (const ponto of rede.pontos) {
    if (!ponto.latlng) continue;
    if ((ponto.tipo === 'apoio' && !camadas.apoios) || (ponto.tipo === 'novo' && !camadas.novos)) continue;
    const estacao = rede.visadas.some(v => v.estacao === ponto.nome);
    const marker = L.marker([ponto.latlng.lat, ponto.latlng.lng], {
      draggable: ferramenta === 'mover',
      icon: L.divIcon({
        className: 'marcador',
        html: `<div class="marcador-ponto ${origemVisada === ponto.nome ? 'marcador-origem' : ''}">${simboloPonto(ponto.tipo, estacao)}</div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12]
      })
    }).addTo(mapa).bindTooltip(escapeHtml(ponto.nome), { permanent: true, direction: 'right', offset: [10, 0] });

    marker.on('dragstart', snapshot);
    marker.on('dragend', evento => {
      const posicao = evento.target.getLatLng();
      ponto.latlng = { lat: posicao.lat, lng: posicao.lng };
      atualizarUTM(ponto);
      redesenhar();
      atualizarTabelas();
      persistir();
    });
    marker.on('click', evento => {
      L.DomEvent.stopPropagation(evento);
      tratarCliquePonto(ponto);
    });
    marcadores.set(ponto.nome, marker);
  }

  for (const visada of rede.visadas) {
    const estacao = rede.pontos.find(p => p.nome === visada.estacao);
    const alvo = rede.pontos.find(p => p.nome === visada.alvo);
    if (!estacao?.latlng || !alvo?.latlng) continue;
    const direcao = camadas.direcoes && visada.angulo !== false;
    const distancia = camadas.distancias && visada.distancia !== false;
    if (!camadas.visadas || (!direcao && !distancia)) continue;
    const linha = L.polyline([
      [estacao.latlng.lat, estacao.latlng.lng],
      [alvo.latlng.lat, alvo.latlng.lng]
    ], { color: direcao ? '#7257a3' : '#bd6d16', weight: 2, opacity: 0.9, dashArray: distancia ? '8 5' : null }).addTo(mapa);
    registrarLinha(linha, visada);
  }
  atualizarTabelas();
  atualizarAvisos();
}

function tratarCliquePonto(ponto) {
  if (ferramenta === 'visada') {
    if (!origemVisada) {
      origemVisada = ponto.nome;
      redesenhar();
      notificar(textos.interface.origem_selecionada.replace('{alvo}', ponto.nome));
      return;
    }
    if (origemVisada === ponto.nome) {
      origemVisada = null;
      redesenhar();
      return;
    }
    const repetida = rede.visadas.some(v => v.estacao === origemVisada && v.alvo === ponto.nome);
    if (!repetida) {
      snapshot();
      rede.visadas.push({ estacao: origemVisada, alvo: ponto.nome, hi: 0, hp: 0, angulo: true, distancia: true });
    }
    redesenhar();
    persistir();
  } else if (ferramenta === 'apagar') {
    snapshot();
    rede.pontos = rede.pontos.filter(p => p.nome !== ponto.nome);
    rede.visadas = rede.visadas.filter(v => v.estacao !== ponto.nome && v.alvo !== ponto.nome);
    redesenhar();
    persistir();
  }
}

mapa.on('click', evento => {
  if (ferramenta !== 'apoio' && ferramenta !== 'novo') return;
  snapshot();
  const ponto = {
    nome: nomeNovo(ferramenta),
    tipo: ferramenta,
    usar: true,
    latlng: { lat: evento.latlng.lat, lng: evento.latlng.lng },
    sE: ferramenta === 'apoio' ? 5 : undefined,
    sN: ferramenta === 'apoio' ? 5 : undefined,
    sH: 5
  };
  atualizarUTM(ponto);
  rede.pontos.push(ponto);
  redesenhar();
  persistir();
});

function atualizarTabelas() {
  const p = textos.interface;
  const tabelaPontos = $('#tabela-pontos');
  tabelaPontos.innerHTML = `<thead><tr>
    <th>${p.nome}</th><th>${p.tipo}</th><th>${p.usar}</th>
    <th>${p.e}</th><th>${p.n}</th><th>${p.se}</th><th>${p.sn}</th>
  </tr></thead><tbody>${rede.pontos.map((ponto, indice) => `
    <tr>
      <td><input data-ponto="${indice}" data-campo="nome" value="${escapeHtml(ponto.nome)}"></td>
      <td><select data-ponto="${indice}" data-campo="tipo">
        <option value="apoio" ${ponto.tipo === 'apoio' ? 'selected' : ''}>${p.tipo_apoio}</option>
        <option value="novo" ${ponto.tipo === 'novo' ? 'selected' : ''}>${p.tipo_novo}</option>
      </select></td>
      <td><input data-ponto="${indice}" data-campo="usar" type="checkbox" ${ponto.usar !== false ? 'checked' : ''}></td>
      <td><input data-ponto="${indice}" data-campo="E" type="number" step="0.001" value="${ponto.E ?? ''}"></td>
      <td><input data-ponto="${indice}" data-campo="N" type="number" step="0.001" value="${ponto.N ?? ''}"></td>
      <td><input data-ponto="${indice}" data-campo="sE" type="number" step="0.1" value="${ponto.sE ?? ''}"></td>
      <td><input data-ponto="${indice}" data-campo="sN" type="number" step="0.1" value="${ponto.sN ?? ''}"></td>
    </tr>`).join('')}</tbody>`;

  tabelaPontos.querySelectorAll('input,select').forEach(campo => campo.addEventListener('change', evento => {
    snapshot();
    const indice = Number(evento.target.dataset.ponto);
    const nomeCampo = evento.target.dataset.campo;
    const ponto = rede.pontos[indice];
    if (nomeCampo === 'usar') ponto.usar = evento.target.checked;
    else if (['E', 'N', 'sE', 'sN'].includes(nomeCampo)) ponto[nomeCampo] = evento.target.value === '' ? undefined : Number(evento.target.value);
    else {
      const nomeAnterior = ponto.nome;
      ponto[nomeCampo] = evento.target.value;
      if (nomeCampo === 'nome') {
        if (origemVisada === nomeAnterior) origemVisada = ponto.nome;
        for (const visada of rede.visadas) {
          if (visada.estacao === nomeAnterior) visada.estacao = ponto.nome;
          if (visada.alvo === nomeAnterior) visada.alvo = ponto.nome;
        }
      }
    }
    if (nomeCampo === 'E' || nomeCampo === 'N') atualizarLatLng(ponto);
    redesenhar();
    persistir();
  }));

  const chaveVisada = v => JSON.stringify([v.estacao, v.alvo]);
  const medicoes = new Map(calcularVisadas(rede).map(v => [chaveVisada(v), v]));
  const direcoes = new Map(calcularVisadas({ ...rede, visadas: rede.visadas.filter(v => v.angulo !== false) })
    .map(v => [chaveVisada(v), v.direcao]));
  const formatar = valor => Number.isFinite(valor) ? valor.toFixed(3) : '—';
  $('#tabela-visadas').innerHTML = `<thead><tr><th>${p.estacao}</th><th>${p.alvo}</th><th>${p.direcao}</th><th>${p.direcao_valor}</th><th>${p.distancia}</th><th>${p.distancia_valor}</th><th>${p.apagar}</th></tr></thead><tbody>${rede.visadas.map((visada, indice) => `
    <tr>
      <td><select data-visada="${indice}" data-campo="estacao">${rede.pontos.map(q => `<option value="${escapeHtml(q.nome)}" ${q.nome === visada.estacao ? 'selected' : ''}>${escapeHtml(q.nome)}</option>`).join('')}</select></td>
      <td><select data-visada="${indice}" data-campo="alvo">${rede.pontos.map(q => `<option value="${escapeHtml(q.nome)}" ${q.nome === visada.alvo ? 'selected' : ''}>${escapeHtml(q.nome)}</option>`).join('')}</select></td>
      <td><input data-visada="${indice}" data-campo="angulo" type="checkbox" ${visada.angulo !== false ? 'checked' : ''}></td>
      <td>${formatar(direcoes.get(chaveVisada(visada)))}</td>
      <td><input data-visada="${indice}" data-campo="distancia" type="checkbox" ${visada.distancia !== false ? 'checked' : ''}></td>
      <td>${visada.distancia !== false ? formatar(medicoes.get(chaveVisada(visada))?.horizontal) : '—'}</td>
      <td><button type="button" data-apagar-visada="${indice}" aria-label="${p.apagar_visada}">${p.apagar}</button></td>
    </tr>`).join('')}</tbody>`;

  $('#tabela-visadas').querySelectorAll('[data-apagar-visada]').forEach(botao => botao.addEventListener('click', () => {
    removerVisada(rede.visadas[Number(botao.dataset.apagarVisada)]);
  }));
  $('#tabela-visadas').querySelectorAll('select,input').forEach(campo => campo.addEventListener('change', evento => {
    snapshot();
    const campoNome = evento.target.dataset.campo;
    rede.visadas[Number(evento.target.dataset.visada)][campoNome] =
      evento.target.type === 'checkbox' ? evento.target.checked : evento.target.value;
    redesenhar();
    persistir();
  }));
}

document.addEventListener('keydown', evento => {
  if (evento.key === 'Escape' && origemVisada) {
    origemVisada = null;
    redesenhar();
    return;
  }
  const campo = evento.target;
  if (evento.key !== 'Tab' || !campo.matches('#tabela-pontos [data-ponto], #tabela-visadas [data-visada]')) return;
  const campos = [...document.querySelectorAll('button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled])')]
    .filter(elemento => elemento.getClientRects().length);
  const proximo = campos[campos.indexOf(campo) + (evento.shiftKey ? -1 : 1)];
  if (!proximo) return;
  const { ponto, visada, apagarVisada, campo: nomeCampo } = proximo.dataset;
  evento.preventDefault();
  campo.blur();
  const seletor = ponto !== undefined ? `[data-ponto="${ponto}"][data-campo="${nomeCampo}"]`
    : visada !== undefined ? `[data-visada="${visada}"][data-campo="${nomeCampo}"]`
      : apagarVisada !== undefined ? `[data-apagar-visada="${apagarVisada}"]` : null;
  (seletor ? document.querySelector(seletor) : proximo)?.focus();
});

function atualizarAvisos() {
  const lista = $('#lista-avisos');
  if (!lista) return;
  lista.innerHTML = '';
  for (const aviso of validar(rede, 2)) {
    const item = document.createElement('li');
    item.className = aviso.nivel;
    item.textContent = texto(aviso.codigo, aviso.alvo);
    item.addEventListener('click', () => {
      const ponto = rede.pontos.find(p => p.nome === aviso.alvo);
      if (ponto?.latlng) mapa.flyTo([ponto.latlng.lat, ponto.latlng.lng], Math.max(mapa.getZoom(), 16));
    });
    lista.appendChild(item);
  }
  if (!lista.children.length) {
    const item = document.createElement('li');
    item.textContent = textos.interface?.sem_erros || '';
    lista.appendChild(item);
  }
}

function notificar(mensagem) {
  $('#notificacao').textContent = mensagem;
  $('#notificacao').style.display = 'block';
  clearTimeout(notificar.timeout);
  notificar.timeout = setTimeout(() => $('#notificacao').style.display = 'none', 2600);
}

function configurarFuso() {
  const select = $('#fuso');
  select.innerHTML = '';
  for (let zona = 18; zona <= 25; zona++) {
    const option = document.createElement('option');
    option.value = String(zona);
    option.textContent = String(zona);
    select.appendChild(option);
  }
  select.value = String(rede.fuso);
  select.addEventListener('change', () => {
    snapshot();
    rede.fuso = Number(select.value);
    atualizarTodasAsCoordenadas();
    redesenhar();
    persistir();
  });
}

function baixar(blob, nome) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nome;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function gerar() {
  try {
    const erros = validar(rede, 2).filter(aviso => aviso.nivel === 'erro');
    if (erros.length) throw Object.assign(new Error('rede com erros'), { erros });
    const redeDirecoes = { ...rede, visadas: rede.visadas.filter(v => v.angulo !== false) };
    const redeDistancias = { ...rede, visadas: rede.visadas.filter(v => v.distancia !== false) };
    const arquivos = {};
    const angulos = gerarArquivos(redeDirecoes, 2);
    const distancias = gerarArquivos(redeDistancias, 2);
    arquivos['1_pontos_apoio.txt'] = angulos['1_pontos_apoio.txt'];
    arquivos['2_pontos_novos.txt'] = angulos['2_pontos_novos.txt'];
    if (redeDirecoes.visadas.length) arquivos['3_direcoes.txt'] = angulos['3_direcoes.txt'];
    if (redeDistancias.visadas.length) arquivos['4_distancias.txt'] = distancias['4_distancias.txt'];
    const zip = new JSZip();
    for (const [nome, conteudo] of Object.entries(arquivos)) zip.file(nome, conteudo);
    const blob = await zip.generateAsync({ type: 'blob' });
    baixar(blob, 'rede-jag3d-2d.zip');
    $('#resultado-n').textContent = String(nEsperado(rede, 2));
    const menus = {
      '1_pontos_apoio.txt': 'Stochastic points 2D',
      '2_pontos_novos.txt': 'New points 2D',
      '3_direcoes.txt': 'Direction sets',
      '4_distancias.txt': 'Horizontal distances'
    };
    $('#ordem-importacao').replaceChildren(...Object.keys(arquivos).map(nome => {
      const item = document.createElement('li');
      item.textContent = `${nome} — ${menus[nome]}`;
      return item;
    }));
    $('#resultado').showModal();
  } catch (erro) {
    if (erro.erros) notificar(textos.interface.erro_gerar);
    else {
      console.error(erro);
      notificar(textos.interface.falha_gerar);
    }
  }
}

async function carregarExemplo() {
  try {
    const nomes = ['1_pontos_apoio.txt', '2_pontos_novos.txt', '5_estacoes_extras.txt',
      '3_direcoes.txt', '6_direcoes_extras.txt'];
    const dados = await Promise.all(nomes.map(async nome => {
      const resposta = await fetch(`testes/dados_mel/${nome}`);
      if (!resposta.ok) throw new Error(`${nome}: HTTP ${resposta.status}`);
      return (await resposta.text()).split(/\r?\n/).filter(linha => linha.trim()).map(linha => linha.trim().split(/\s+/));
    }));
    const novos = (linhas, usar) => linhas.map(([nome, E, N]) => ({ nome, tipo: 'novo', usar, E: Number(E), N: Number(N) }));
    const pontos = [
      ...dados[0].map(([nome, E, N, sE, sN]) => ({ nome, tipo: 'apoio', usar: true, E: Number(E), N: Number(N), sE: Number(sE) * 1000, sN: Number(sN) * 1000 })),
      ...novos(dados[1], true),
      ...novos(dados[2], false)
    ];
    const visadas = [...dados[3], ...dados[4]].map(([estacao, alvo]) => ({ estacao, alvo }));
    snapshot();
    restaurarRede({ fuso: 22, pontos, visadas }, true);
  } catch (erro) {
    console.error(erro);
    notificar(textos.interface.falha_exemplo);
  }
}

for (const botao of document.querySelectorAll('[data-tool]')) {
  botao.addEventListener('click', () => {
    ferramenta = botao.dataset.tool;
    origemVisada = null;
    for (const item of document.querySelectorAll('[data-tool]')) item.classList.toggle('ativa', item === botao);
    redesenhar();
  });
}

$('#desfazer').addEventListener('click', () => {
  const anterior = historico.pop();
  if (!anterior) return;
  restaurarRede(JSON.parse(anterior));
});
$('#idioma').addEventListener('click', () => carregarIdioma(idioma === 'pt-BR' ? 'en' : 'pt-BR'));
$('#exemplo').addEventListener('click', carregarExemplo);
$('#gerar').addEventListener('click', gerar);
$('#resultado').addEventListener('cancel', evento => evento.preventDefault());
$('#fechar-resultado').addEventListener('click', () => $('#resultado').close());
$('#adicionar-coordenada').addEventListener('click', () => {
  $('#form-ponto').reset();
  $('#form-ponto').elements.nome.value = nomeNovo('novo');
  $('#erro-ponto').textContent = '';
  $('#dialogo-ponto').showModal();
});
$('#cancelar-ponto').addEventListener('click', () => $('#dialogo-ponto').close());
$('#form-ponto').addEventListener('submit', evento => {
  evento.preventDefault();
  const campos = evento.currentTarget.elements;
  const nome = campos.nome.value;
  const E = Number(campos.E.value), N = Number(campos.N.value);
  if (!nome || /[\s;]/.test(nome) || rede.pontos.some(p => p.nome === nome) || !Number.isFinite(E) || !Number.isFinite(N)) {
    $('#erro-ponto').textContent = textos.interface.ponto_invalido;
    return;
  }
  const ponto = { nome, tipo: campos.tipo.value, usar: true, E, N };
  if (ponto.tipo === 'apoio') Object.assign(ponto, { sE: 5, sN: 5 });
  atualizarLatLng(ponto);
  if (!ponto.latlng || !Number.isFinite(ponto.latlng.lat) || !Number.isFinite(ponto.latlng.lng)) {
    $('#erro-ponto').textContent = textos.interface.ponto_invalido;
    return;
  }
  snapshot();
  rede.pontos.push(ponto);
  redesenhar();
  persistir();
  $('#dialogo-ponto').close();
  mapa.setView([ponto.latlng.lat, ponto.latlng.lng], 17);
});
$('#baixar-projeto').addEventListener('click', () => {
  baixar(new Blob([JSON.stringify(rede, null, 2)], { type: 'application/json' }), 'rede-jag3d.json');
});
$('#abrir-projeto').addEventListener('click', () => $('#arquivo-projeto').click());
$('#arquivo-projeto').addEventListener('change', async evento => {
  const arquivo = evento.target.files[0];
  if (!arquivo) return;
  try {
    const dados = JSON.parse(await arquivo.text());
    if (!Array.isArray(dados.pontos) || !Array.isArray(dados.visadas)) throw new Error();
    snapshot();
    restaurarRede(dados, true);
  } catch {
    notificar(textos.interface.arquivo_invalido);
  }
  evento.target.value = '';
});

configurarProj4();
configurarFuso();
await carregarIdioma(idioma);

const salvo = localStorage.getItem('planejador-rede');
if (salvo) {
  try { restaurarRede(JSON.parse(salvo), true); } catch {}
}
