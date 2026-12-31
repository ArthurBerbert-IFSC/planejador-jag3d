# Especificação

## 1. Decisões já tomadas (Arthur, 31/12/2026)
| Tema | Decisão |
|---|---|
| Usuário | qualquer pessoa que baixar |
| Função | só gerar os arquivos do JAG3D |
| Dimensões | 1D, 2D e 3D |
| Entrada principal | desenhar pontos e linhas em um mapa |
| Tecnologia | site estático (HTML, CSS, JavaScript) no GitHub Pages |
| Internet | exigida |
| Compatibilidade | pensado para poder ser incluído no JAG3D (seção 9) |
| Natureza | projeto pessoal, fora do trabalho da disciplina |

## 2. Tela
- **Mapa (centro).** Ferramentas: ponto de apoio, estação, alvo, visada, mover, apagar, desfazer.
  - Visada: clicar na estação e depois no alvo. A linha gruda no ponto mais próximo; não existe linha solta.
- **Tabelas (lado).** Pontos e Visadas, editáveis, sincronizadas com o mapa nos dois sentidos.
- **Avisos (rodapé).** Lista clicável, que leva ao ponto com problema.
- **Botão "Gerar arquivos".** Baixa um zip com todos os txt. Mostra o n esperado e a ordem de importação no JAG3D.
- **Projeto** salvo em um arquivo JSON (baixar e abrir). Guardar também um rascunho no próprio navegador.
- **Idioma:** português e inglês, com botão para trocar.

## 3. Dados
**Ponto:** nome (único, sem espaço), tipo (Apoio ou Novo), usar (sim/não), E, N, H (m), σE, σN, σH (mm, só no Apoio).
Estação ou alvo não é um tipo fixo: é estação quem origina uma visada.

**Visada:** estação, alvo, altura do instrumento (m), altura do prisma (m). As alturas só valem em 3D.

**Desnível (1D):** ponto de ré, ponto de vante, comprimento do lance (m).

**Coordenadas:** o mapa trabalha em latitude/longitude. O programa guarda E/N em SIRGAS 2000 / UTM (sul: EPSG 31978 a 31985, fusos 18 a 25), com fuso 22 por padrão. Ao trocar de fuso, preserva E/N e recalcula a posição no mapa; ao clicar ou mover um ponto no mapa, calcula E/N no fuso selecionado. Usar proj4js. Em 1D e 3D o usuário digita H; o mapa não fornece altitude.

## 4. Cálculo das leituras
dE = E(alvo) − E(estação), idem dN e dH.
- Distância horizontal = raiz(dE² + dN²)
- Azimute = atan2(dE, dN), em graus, de 0 a 360
- Direção = azimute − azimute do primeiro alvo ATIVO da estação, módulo 360
- dz = (H alvo + altura do prisma) − (H estação + altura do instrumento)
- Distância inclinada = raiz(dh² + dz²)
- Ângulo zenital = atan2(dh, dz), em graus
- Desnível = H(vante) − H(ré)

Arredondamento padrão: 1 grau e 1 metro (igual ao tutorial), configurável. Direção arredondada para 360 vira 0.
Para desnível, usar 0,01 m; para zenital, 0,1 grau.

## 5. Formato dos arquivos
Conferido no código-fonte do JAG3D v20261205 (`PointRow.java` e `TerrestrialObservationRow.java`).
Separador: espaço. Decimal: ponto. Linhas vazias são ignoradas. UTF-8 sem BOM. Fim de linha CRLF. σ em METROS no arquivo.

| Arquivo | Colunas | Menu Import |
|---|---|---|
| Apoio 1D | nome H σH | Stochastic points 1D |
| Apoio 2D | nome E N σE σN | Stochastic points 2D |
| Apoio 3D | nome E N H σE σN σH | Stochastic points 3D |
| Novos 1D | nome H | New points 1D |
| Novos 2D | nome E N | New points 2D |
| Novos 3D | nome E N H | New points 3D |
| Direções | estação alvo valor | Direction sets |
| Distâncias horizontais | estação alvo valor | Horizontal distances |
| Distâncias inclinadas (3D) | estação alvo hi hp valor | Slope distances |
| Ângulos zenitais (3D) | estação alvo hi hp valor | Zenith angles |
| Desníveis (1D) | ré vante valor comprimento | Leveling data |

Cuidados:
- **1D com 4 colunas** é lido como nome E N H. Nunca gravar 1D com colunas a mais.
- **3D:** gravar sempre os três σ. Com menos, o programa interpreta de outro jeito.
- **Quarta coluna das observações:** menor que 1 é lida como desvio-padrão; 1 ou mais, como distância. No desnível, o lance precisa ter 1 m ou mais.
- **Agrupar por estação:** nas direções, as linhas da mesma estação ficam juntas, senão o JAG3D abre dois grupos.
- **Em 3D** usar inclinada + zenital, não a horizontal.
- **Unidade do JAG3D:** precisa estar em Degree antes de importar. Avisar na tela depois de gerar.
- O JAG3D põe 0,97″ em todo grupo novo de direções. Lembrar o usuário de informar a precisão do aparelho.

## 6. Avisos
Erros (impedem gerar): nome repetido ou com espaço; coordenada faltando; apoio sem σ; visada repetida; estação igual ao alvo; pontos no mesmo lugar; lance menor que 1 m (1D).
Atenção (não impedem): alvo visto por uma só estação; ponto sem visada; visada com menos de 10 m; menos de dois apoios em 2D; estação com uma só visada.

## 7. n esperado no JAG3D
- 2D: 2 × visadas + 2 × apoios
- 3D: 3 × visadas + 3 × apoios (direção, inclinada, zenital)
- 1D: desníveis + apoios

## 8. Mapa de fundo
- **OSM:** padrão. O navegador precisa enviar o Referer. Política: https://operations.osmfoundation.org/policies/tiles/
- **Google:** não usar. https://developers.google.com/maps/documentation/tile/policies
- **Imagem:** permitir que o usuário informe um endereço WMS ou XYZ (ortofoto de prefeitura ou estado). Antes de embutir qualquer serviço de satélite pronto, conferir se a licença permite digitalizar sobre a imagem.
- **Sem internet:** avisar no lugar do mapa. Não há modo offline.

## 9. Compatibilidade com o JAG3D
O JAG3D é em **Java**; este site é em **JavaScript**. São linguagens diferentes, então o código não entra lá direto. O que aproxima os dois:
- **Mesma licença:** GPL v3 ou posterior. Sem isso, o autor não poderia incluir.
- **Arquivos aceitos pelo programa:** saída 1D, 2D e 3D lida sem perda pelas classes `PointRow` e `TerrestrialObservationRow` da versão v20261205.
- **Núcleo separado da tela:** `js/nucleo.js` tem só funções simples, fáceis de reescrever em Java. Os casos de teste servem para conferir a tradução.
- **Inglês desde o início.** Nomes de campos equivalentes: E = y0, N = x0, H = z0, hi = instrument_height, hp = reflector_height, estacao = start_point_name, alvo = end_point_name.
- **Precedente:** o JAG3D já inclui ferramentas separadas no menu Module (transformação de coordenadas, ajuste de formas).

Caminhos possíveis, do mais simples ao mais trabalhoso: um link no site ou na wiki do JAG3D; um item de menu que abre o site; o núcleo reescrito em Java com o mapa dentro do programa. Quem decide é o autor, Michael Lösler. O contato fica para quando a fase 3 estiver pronta.

## 10. Fases
1. **Núcleo e testes.** PRONTA: `js/nucleo.js`, 9 testes passando.
2. **Mapa e tabelas em 2D, já publicados no Pages.** Pronta quando: a rede do exemplo é desenhada, salva, reaberta e gerada.
3. **1D e 3D.** Pronta quando: os arquivos entram na tela do JAG3D sem perder linha.
4. **Importar CSV e KML; fundo WMS/XYZ informado pelo usuário.**
5. **Divulgação.** Página de ajuda, botão com a rede do tutorial como exemplo, contato com o autor do JAG3D.

## 11. Casos de teste
- MEL sem C e I: 3 apoios, 26 novos, 46 visadas, n = 98.
- MEL com C e I: 3 apoios, 28 novos, 52 visadas, n = 110.
- O botão de exemplo carrega os dados MEL em `testes/dados_mel`, com C e I inicialmente desativados.
- Desligar PR1: o zero da estação A passa a ser PR3, e 3 visadas saem (n = 92).
- 3D: estação (0, 0, 10) hi 1,5; alvo (30, 40, 15) hp 1,3. Horizontal 50,000; dz 4,8; inclinada 50,2299; zenital 84,5163°; azimute 36,8699°; desnível +5.
- Excel ou Windows em português não pode gerar vírgula decimal.
