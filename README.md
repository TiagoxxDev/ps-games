# PS Games

Catálogo estático no estilo PlayStation com **3.384 jogos de PS4 e PS5**, capas oficiais, trailers, filtros e biblioteca pessoal.

**Site publicado:** https://tiagoxxdev.github.io/ps-games/
**App para Windows (.exe):** https://github.com/TiagoxxDev/ps-games/releases/latest

## Recursos

- Catálogo com **3.384 jogos** (listas oficiais da Wikipédia) e **3.102 capas** reais via CDN da Steam e Wikipédia.
- **1.855 trailers** oficiais (Steam); nos demais jogos, o botão abre a busca do YouTube.
- Todo jogo de PS4 também aparece como **jogável no PS5** (retrocompatibilidade).
- Filtros por plataforma, gênero, busca por nome/estúdio e ordenação.
- Página de detalhes com banner, nota, descrição e **trailer oficial** (quando disponível).
- Biblioteca pessoal salva no `localStorage`.
- Tema escuro/claro, 4 cores de destaque, animações e densidade ajustáveis.
- Layout responsivo, ícones SVG próprios e acessibilidade por teclado.

## Estrutura

```
index.html          página principal
css/styles.css      estilos e temas
js/data.js          catálogo gerado (não editar à mão)
js/curated.js       jogos curados (fonte)
js/trailers.js      trailers gerados (não editar à mão)
js/covers.js        capas extras (Wikimedia)
js/app.js           lógica da interface
assets/logo.svg     logo do site
tools/              geradores do catálogo e dos trailers
desktop/            app desktop em Electron (gera PSGames.exe)
```

## Regerar dados

```bash
node tools/build-games.mjs      # catálogo (Wikipédia + Steam)
node tools/build-trailers.mjs   # trailers oficiais (Steam)
```

## Rodar localmente

Abra `index.html` no navegador ou use um servidor simples:

```bash
npx serve .
```

## App desktop (.exe)

```powershell
cd desktop
npm install
npm run dist
```

Gera `desktop/dist/PSGames-1.0.0-portable.exe` (x64, portátil, sem instalação). Detalhes em `desktop/README.md`.

> Projeto de estudo, sem afiliação com a Sony. Capas e trailers pertencem aos respectivos donos.
