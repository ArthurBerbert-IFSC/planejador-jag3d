# Como começar no VS Code

1. Descompacte esta pasta em `C:\Projetos\planejador-jag3d`. Não use a pasta do Google Drive: a sincronização pode corromper o Git.
2. Instale o Node.js, versão LTS (nodejs.org), e o Git (git-scm.com).
3. No VS Code, tecle Ctrl+Shift+X, procure **Claude Code** (da Anthropic) e instale. Entre com a sua conta Claude.
4. Em File > Open Folder, abra a pasta `planejador-jag3d`.
5. Abra o painel do Claude Code e cole:

> Leia o CLAUDE.md e o docs/ESPECIFICACAO.md. Rode os testes para confirmar que a fase 1 está funcionando, inicie o Git e planeje a fase 2. Antes de programar, mostre o plano e as dúvidas.

# Como publicar no GitHub Pages

1. Crie um repositório **público** no GitHub, chamado `planejador-jag3d`.
2. Peça ao Claude Code para enviar o projeto para esse repositório.
3. No GitHub: Settings > Pages > Source: "Deploy from a branch" > branch `main`, pasta `/ (root)` > Save.
4. O endereço será `https://SEU-USUARIO.github.io/planejador-jag3d/`. Só terá o que mostrar a partir da fase 2.

Licença: GPL v3 ou posterior, a mesma do JAG3D. O texto está no arquivo LICENSE.
