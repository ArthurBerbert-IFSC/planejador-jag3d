# Planejador de redes para o JAG3D

Site estático, hospedado no GitHub Pages. O usuário desenha a rede em um mapa (pontos e visadas) e o site gera os arquivos .txt que o JAG3D importa. Público: qualquer pessoa, com foco em técnicos em Agrimensura.

Leia `docs/ESPECIFICACAO.md` antes de escrever código.

## Regras do projeto
- Fale em português do Brasil. Nomes no código, comentários e commits em português.
- HTML, CSS e JavaScript puros, em módulos ES. Sem framework, sem etapa de compilação, sem servidor: o que está no repositório é o que o Pages publica.
- Arquivos separados por função. Um arquivo só não é necessário.
- Mapa: Leaflet. Coordenadas: proj4js. Bibliotecas copiadas em `libs/`, com versão e licença anotadas, compatíveis com GPL v3.
- Licença do projeto: GPL-3.0-or-later, a mesma do JAG3D, para que o código possa ser incluído lá.
- O site SÓ gera arquivos. Não calcula elipse, redundância nem ajustamento: isso é papel do JAG3D.
- Tudo é planejamento: leituras calculadas de coordenadas aproximadas. A tela precisa dizer isso.
- Nenhum dado do usuário sai do navegador.
- `js/nucleo.js` já está pronto e testado. Não usa navegador nem mapa, e deve continuar assim.
- O estado da rede fica em um só lugar. Mapa e tabelas apenas mostram e editam esse estado.
- Nenhum texto de tela solto no código: tudo em `idiomas/` (pt-BR e en desde o início; en é o idioma-base do JAG3D).
- NÃO usar mapas do Google como fundo: os termos proíbem digitalizar sobre as imagens.
- OSM: mostrar "© OpenStreetMap contributors", não baixar área em lote e não bloquear o envio do Referer.
- Uma fase por vez. Só avance quando os testes passarem e o Arthur tiver testado.

## Comandos
- Testes: `npm test` (não precisa instalar nada além do Node).
- Ver no computador: `python -m http.server 8000` e abrir http://localhost:8000. Abrir o index.html com dois cliques não funciona, porque o navegador bloqueia módulos.
