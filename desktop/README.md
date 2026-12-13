# PS Games — app desktop

Invólucro Electron do site estático: uma janela nativa carregando `site/index.html`, com ícone próprio, tela cheia (F11), zoom (Ctrl +/−/0) e links externos abertos no navegador padrão.

## Rodar em desenvolvimento

```powershell
cd desktop
npm install
npm start
```

`npm start` copia o site da pasta pai para `desktop/site` e abre o Electron.

## Gerar o .exe

```powershell
cd desktop
npm run icon    # opcional: regenera build/icon.ico
npm run dist    # gera dist/PSGames-1.0.0-portable.exe
```

O alvo é **portable**: um único `.exe` x64, sem instalador e sem exigir Node/Electron no PC de destino. Ele extrai para `%TEMP%` ao abrir e sai limpo ao fechar.

## Estrutura

```
main.js             processo principal do Electron
prepare.mjs         copia ../index.html, css, js e assets para ./site
tools/make-icon.mjs gera build/icon.ico (gradiente + play) sem dependências
build/icon.ico      ícone do app e do executável
site/               cópia do site (gerada, fora do git)
dist/               executáveis gerados (fora do git)
```
