/* =========================================================
   PS Games — lógica do catálogo
   ========================================================= */
(function () {
  "use strict";

  const GAMES = window.GAMES || [];
  const LS_LIB = "psgames_library";
  const LS_SET = "psgames_settings";
  const DEFAULTS = { theme: "dark", accent: "blue", motion: "on", density: "comfortable" };

  const $ = (sel) => document.querySelector(sel);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* Ícones SVG próprios (sem emojis) */
  const ICON_PLAY = `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>`;
  const ICON_PLUS = `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /></svg>`;
  const ICON_CHECK = `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg>`;
  const ICON_BACK = `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" /></svg>`;
  const SHAPES_MARK = `<svg class="cf-mark" viewBox="0 0 48 48" aria-hidden="true">
      <path d="M10 8l7 12H3z" fill="#34d399" />
      <circle cx="37" cy="14" r="6.5" fill="none" stroke="#ff5c8a" stroke-width="3" />
      <path d="M5 34l13 11M18 34 5 45" stroke="#a78bfa" stroke-width="3" stroke-linecap="round" />
      <rect x="32" y="33" width="12" height="12" rx="2.4" fill="none" stroke="#2ea3ff" stroke-width="3" />
    </svg>`;

  /* Capas oficiais via Steam CDN (sem chave). Sem appid -> capa extra (Wikimedia) ou arte em CSS. */
  const steamImg = (appid, kind) => `https://cdn.akamai.steamstatic.com/steam/apps/${appid}/${kind}.jpg`;
  const appidOf = (g) => g.appid || (window.APPID_EXTRA || {})[g.id] || null;
  const extraCover = (g) => (window.COVERS || {})[g.id] || {};
  const autoCover = (g) => (window.COVERS_AUTO || {})[g.id] || {};
  const coverOf = (g) => {
    const a = appidOf(g);
    if (a) return steamImg(a, "library_600x900");
    return autoCover(g).cover || extraCover(g).cover || null;
  };
  const heroOf = (g) => {
    const a = appidOf(g);
    if (a) return steamImg(a, "library_hero");
    return autoCover(g).hero || autoCover(g).cover || extraCover(g).hero || extraCover(g).cover || null;
  };
  const trailerOf = (id) => (window.TRAILERS || {})[id] || (window.TRAILERS_EXTRA || {})[id] || null;
  const initials = (t) => t.replace(/[^\p{L}\p{N} ]/gu, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

  /* ---------- Estado ---------- */
  const state = {
    platform: "Todos",
    genre: "Todos",
    sort: "featured",
    query: "",
    limit: 60,
    settings: loadSettings(),
    library: loadLibrary(),
  };
  const PAGE_SIZE = 60;

  /* ---------- Persistência ---------- */
  function loadSettings() {
    try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(LS_SET) || "{}") }; }
    catch { return { ...DEFAULTS }; }
  }
  function saveSettings() {
    try { localStorage.setItem(LS_SET, JSON.stringify(state.settings)); } catch {}
  }
  function loadLibrary() {
    try { return new Set(JSON.parse(localStorage.getItem(LS_LIB) || "[]")); }
    catch { return new Set(); }
  }
  function saveLibrary() {
    try { localStorage.setItem(LS_LIB, JSON.stringify([...state.library])); } catch {}
  }

  /* ---------- Utilidades ---------- */
  function stars(rating) {
    const n = Math.max(1, Math.min(5, Math.round(rating / 20)));
    return "★".repeat(n) + "☆".repeat(5 - n);
  }
  function platformPills(game) {
    return game.platforms
      .map((p) => {
        const bc = p === "PS5" && game.bc;
        return `<span class="pill ${p.toLowerCase()}"${bc ? ' title="Jogável no PS5 por retrocompatibilidade"' : ""}>${p}</span>`;
      })
      .join("");
  }
  function toast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove("show"), 2200);
  }

  /* ---------- Configurações ---------- */
  function applySettings() {
    const r = document.documentElement;
    r.dataset.theme = state.settings.theme;
    r.dataset.accent = state.settings.accent;
    r.dataset.motion = state.settings.motion;
    r.dataset.density = state.settings.density;
    syncSettingsUI();
  }
  function syncSettingsUI() {
    document.querySelectorAll("[data-theme-set]").forEach((b) =>
      b.classList.toggle("active", b.dataset.themeSet === state.settings.theme));
    document.querySelectorAll("[data-accent-set]").forEach((b) =>
      b.classList.toggle("active", b.dataset.accentSet === state.settings.accent));
    document.querySelectorAll("[data-motion-set]").forEach((b) =>
      b.classList.toggle("active", b.dataset.motionSet === state.settings.motion));
    document.querySelectorAll("[data-density-set]").forEach((b) =>
      b.classList.toggle("active", b.dataset.densitySet === state.settings.density));
  }

  /* ---------- Hero ---------- */
  let heroIndex = 0;
  let heroGames = [];
  let heroTimer = null;

  function renderHero() {
    heroGames = GAMES.filter((g) => g.featured).slice(0, 5);
    if (!heroGames.length) heroGames = GAMES.slice(0, 5);
    heroIndex = 0;
    updateHero();

    const dots = $("#heroDots");
    dots.innerHTML = heroGames
      .map((g, i) => `<button data-dot="${i}" aria-label="${esc(g.title)}" role="tab"></button>`)
      .join("");
    dots.querySelectorAll("button").forEach((b) =>
      b.addEventListener("click", () => { heroIndex = +b.dataset.dot; updateHero(true); }));

    startHeroTimer();
  }

  function updateHero(manual) {
    const g = heroGames[heroIndex];
    if (!g) return;

    const bg = $("#heroBg");
    bg.style.setProperty("--hero-a", g.colors[0]);
    bg.style.setProperty("--hero-b", g.colors[1]);

    const heroUrl = heroOf(g);
    const coverUrl = coverOf(g);

    const media = $("#heroMedia");
    if (heroUrl) { media.src = heroUrl; media.style.display = ""; }
    else { media.removeAttribute("src"); media.style.display = "none"; }

    const cover = $("#heroCover");
    if (coverUrl) { cover.src = coverUrl; cover.style.display = ""; }
    else { cover.removeAttribute("src"); cover.style.display = "none"; }

    $("#heroBadge").textContent = "Em destaque · " + g.platforms.join(" · ");
    $("#heroTitle").textContent = g.title;
    $("#heroDesc").textContent = g.desc;
    $("#heroMeta").innerHTML =
      platformPills(g) +
      (g.rating ? `<span class="pill rating">★ ${g.rating}</span>` : "") +
      (g.year ? `<span class="pill">${g.year}</span>` : "") +
      g.genres.map((x) => `<span class="pill">${esc(x)}</span>`).join("") +
      (g.plus ? `<span class="pill plus">PS Plus</span>` : "");

    $("#heroDetails").onclick = () => openGame(g.id);
    const addBtn = $("#heroAdd");
    const inLib = state.library.has(g.id);
    addBtn.innerHTML = `${inLib ? ICON_CHECK : ICON_PLUS} ${inLib ? "Na biblioteca" : "Biblioteca"}`;
    addBtn.onclick = () => toggleLibrary(g.id);

    document.querySelectorAll("#heroDots button").forEach((b, i) =>
      b.classList.toggle("active", i === heroIndex));

    if (manual) startHeroTimer();
  }

  function startHeroTimer() {
    clearInterval(heroTimer);
    if (state.settings.motion === "off") return;
    heroTimer = setInterval(() => {
      heroIndex = (heroIndex + 1) % heroGames.length;
      updateHero();
    }, 7000);
  }

  /* ---------- Filtros ---------- */
  function renderFilters() {
    const platforms = ["Todos", "PS5", "PS4"];
    $("#platformTabs").innerHTML = platforms
      .map((p) => `<button data-plat="${p}" class="${p === state.platform ? "active" : ""}">${p}</button>`)
      .join("");
    $("#platformTabs").querySelectorAll("button").forEach((b) =>
      b.addEventListener("click", () => { state.platform = b.dataset.plat; state.limit = PAGE_SIZE; renderFilters(); renderGrid(); }));

    const genres = ["Todos", ...new Set(GAMES.flatMap((g) => g.genres || []))].sort((a, b) =>
      a === "Todos" ? -1 : b === "Todos" ? 1 : a.localeCompare(b));
    $("#genreChips").innerHTML = genres
      .map((g) => `<button class="chip ${g === state.genre ? "active" : ""}" data-genre="${esc(g)}">${esc(g)}</button>`)
      .join("");
    $("#genreChips").querySelectorAll("button").forEach((b) =>
      b.addEventListener("click", () => { state.genre = b.dataset.genre; state.limit = PAGE_SIZE; renderFilters(); renderGrid(); }));
  }

  function filteredGames() {
    let list = GAMES.filter((g) => {
      const okPlat = state.platform === "Todos" || g.platforms.includes(state.platform);
      const okGenre = state.genre === "Todos" || (g.genres || []).includes(state.genre);
      const q = state.query.trim().toLowerCase();
      const okQuery = !q || g.title.toLowerCase().includes(q) || (g.dev || "").toLowerCase().includes(q);
      return okPlat && okGenre && okQuery;
    });
    switch (state.sort) {
      case "rating": list.sort((a, b) => (b.rating || 0) - (a.rating || 0)); break;
      case "year": list.sort((a, b) => (b.year || 0) - (a.year || 0)); break;
      case "title": list.sort((a, b) => a.title.localeCompare(b.title)); break;
      default: list.sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0));
    }
    return list;
  }

  /* ---------- Grade ---------- */
  function cardHTML(g) {
    const inLib = state.library.has(g.id);
    const coverUrl = coverOf(g);
    const appid = appidOf(g);
    const imgFallback = appid
      ? `if(!this.dataset.fb){this.dataset.fb='1';this.src='${steamImg(appid, "header")}';}else{this.remove()}`
      : "this.remove()";
    return `
      <article class="game-card" data-id="${g.id}" tabindex="0" role="button"
               aria-label="Ver detalhes de ${esc(g.title)}">
        <div class="cover" style="--c1:${g.colors[0]};--c2:${g.colors[1]}">
          <span class="cover-fallback" aria-hidden="true">
            ${SHAPES_MARK}
            <span class="cf-title">${esc(g.title)}</span>
          </span>
          ${coverUrl
            ? `<img class="cover-img" loading="lazy" src="${coverUrl}" alt="Capa de ${esc(g.title)}" onerror="${imgFallback}" />`
            : ""}
          <div class="cover-top">
            <div class="plat-badges">
              ${platformPills(g)}
            </div>
          </div>
          <button class="lib-btn ${inLib ? "added" : ""}" data-lib="${g.id}"
                  aria-label="${inLib ? "Remover da biblioteca" : "Adicionar à biblioteca"}"
                  title="${inLib ? "Remover da biblioteca" : "Adicionar à biblioteca"}">${inLib ? ICON_CHECK : ICON_PLUS}</button>
          ${g.plus ? `<span class="cover-plus" title="Incluído no PS Plus">PLUS</span>` : ""}
        </div>
        <div class="card-info">
          <div class="card-title">${esc(g.title)}</div>
          <div class="card-meta">
            ${g.rating ? `<span class="pill rating">★ ${g.rating}</span>` : ""}
            ${g.year ? `<span class="dot">${g.year}</span>` : ""}
            <span class="dot">· ${esc(g.genres?.[0] || "Jogo")}</span>
          </div>
        </div>
      </article>`;
  }

  function renderGrid() {
    const list = filteredGames();
    const shown = list.slice(0, state.limit);
    $("#gamesGrid").innerHTML = shown.map(cardHTML).join("");
    $("#resultCount").textContent = `${shown.length} de ${list.length} jogos`;
    $("#emptyState").hidden = list.length > 0;
    const more = $("#loadMoreWrap");
    if (more) more.hidden = list.length <= state.limit;
    bindCards($("#gamesGrid"));
  }

  function bindCards(root) {
    root.querySelectorAll(".game-card").forEach((card) => {
      card.addEventListener("click", (e) => {
        if (e.target.closest("[data-lib]")) return;
        openGame(card.dataset.id);
      });
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openGame(card.dataset.id); }
      });
    });
    root.querySelectorAll("[data-lib]").forEach((btn) =>
      btn.addEventListener("click", (e) => { e.stopPropagation(); toggleLibrary(btn.dataset.lib); }));
  }

  /* ---------- Biblioteca ---------- */
  function renderLibrary() {
    const ids = [...state.library];
    const games = ids.map((id) => GAMES.find((g) => g.id === id)).filter(Boolean);
    $("#libraryGrid").innerHTML = games.map(cardHTML).join("");
    $("#libraryCount").textContent = games.length ? `${games.length} jogo(s)` : "";
    $("#libraryCount").hidden = games.length === 0;
    $("#libraryEmpty").hidden = games.length > 0;
    const countEl = $("#libCount");
    if (countEl) {
      countEl.textContent = games.length;
      countEl.hidden = games.length === 0;
    }
    bindCards($("#libraryGrid"));
  }

  function toggleLibrary(id) {
    const g = GAMES.find((x) => x.id === id);
    if (!g) return;
    if (state.library.has(id)) {
      state.library.delete(id);
      toast(`Removido da biblioteca: ${g.title}`);
    } else {
      state.library.add(id);
      toast(`Adicionado à biblioteca: ${g.title}`);
    }
    saveLibrary();
    renderGrid();
    renderLibrary();
    updateHero();
    syncModalAdd(id);
  }

  /* ---------- Modal de detalhes ---------- */
  function openGame(id) {
    const g = GAMES.find((x) => x.id === id);
    if (!g) return;
    const inLib = state.library.has(id);
    const coverUrl = coverOf(g);
    const heroUrl = heroOf(g);
    const tr = trailerOf(id);

    $("#gameModalBody").innerHTML = `
      <div class="modal-banner" style="--c1:${g.colors[0]};--c2:${g.colors[1]}">
        ${heroUrl ? `<img class="modal-banner-img" src="${heroUrl}" alt="" onerror="${coverUrl ? `if(!this.dataset.f){this.dataset.f=1;this.src='${coverUrl}'}else{this.remove()}` : "this.remove()"}" />` : ""}
        <div class="modal-banner-shade"></div>
        <div class="modal-banner-content container">
          <div class="modal-thumb-wrap">
            <div class="modal-thumb fallback"><span>${initials(g.title)}</span></div>
            ${coverUrl ? `<img class="modal-thumb" src="${coverUrl}" alt="Capa de ${esc(g.title)}" onerror="this.remove()" />` : ""}
          </div>
          <div class="modal-titles">
            <h2 id="mTitle">${esc(g.title)}</h2>
            <div class="meta-row">
              ${platformPills(g)}
              ${g.plus ? '<span class="pill plus">PS Plus</span>' : ""}
              ${g.year ? `<span class="pill">${g.year}</span>` : ""}
            </div>
          </div>
        </div>
      </div>
      <div class="modal-info">
        ${g.rating ? `<div class="rating-line">
          <span class="stars" aria-hidden="true">${stars(g.rating)}</span>
          <b>${g.rating}</b><span class="dot">/100</span>
        </div>` : ""}
        <p>${esc(g.desc || `${g.title}${g.year ? ` (${g.year})` : ""}.`)}</p>
        <p class="dot" style="margin-bottom:20px">${esc([g.dev, (g.genres || []).join(", ")].filter(Boolean).join(" · ") || "PlayStation")}</p>
        <div class="modal-actions">
          <button class="btn btn-primary" id="modalAdd">${inLib ? ICON_CHECK : ICON_PLUS} ${inLib ? "Na biblioteca" : "Adicionar à biblioteca"}</button>
          <button class="btn btn-ghost" id="modalTrailer">
            ${ICON_PLAY} ${tr ? "Ver trailer" : "Trailer no YouTube"}
          </button>
        </div>
      </div>`;

    $("#modalAdd").addEventListener("click", () => toggleLibrary(id));
    $("#modalTrailer").addEventListener("click", () =>
      tr ? openTrailer(id) : openTrailerSearch(g));

    $("#gameModal").hidden = false;
    document.body.style.overflow = "hidden";
    $("#gameModal .modal-close").focus();
  }

  /* ---------- Trailer ---------- */
  function openTrailer(id) {
    const g = GAMES.find((x) => x.id === id);
    const tr = trailerOf(id);
    if (!g || !tr) { toast("Trailer indisponível"); return; }

    $("#gameModalBody").innerHTML = `
      <div class="trailer-view">
        <video class="trailer-video" controls autoplay playsinline preload="metadata"
               poster="${tr.poster || ""}" src="${tr.src}"></video>
        <div class="trailer-bar">
          <button class="btn btn-ghost" id="trailerBack">${ICON_BACK} Voltar</button>
          <span class="trailer-name">${esc(g.title)}<small>${esc(tr.name || "Trailer")}</small></span>
        </div>
      </div>`;

    $("#trailerBack").addEventListener("click", () => openGame(id));
    const video = $(".trailer-video");
    if (video) {
      video.addEventListener("error", () => {
        $(".trailer-view").innerHTML = `
          <div class="trailer-fail">
            <p>Não foi possível carregar este trailer.</p>
            <div class="trailer-bar">
              <button class="btn btn-ghost" id="trailerBack2">${ICON_BACK} Voltar</button>
              <a class="btn btn-primary" href="${youtubeSearch(g)}" target="_blank" rel="noopener">Ver no YouTube</a>
            </div>
          </div>`;
        $("#trailerBack2").addEventListener("click", () => openGame(id));
      });
    }
  }

  function youtubeSearch(g) {
    return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${g.title} trailer PS5 PS4`)}`;
  }

  function openTrailerSearch(g) {
    window.open(youtubeSearch(g), "_blank", "noopener");
    toast(`Abrindo trailers de ${g.title} no YouTube...`);
  }

  function syncModalAdd(id) {
    const inLib = state.library.has(id);
    const btn = $("#modalAdd");
    if (btn) btn.innerHTML = `${inLib ? ICON_CHECK : ICON_PLUS} ${inLib ? "Na biblioteca" : "Adicionar à biblioteca"}`;
  }

  function closeModals() {
    $("#gameModal").hidden = true;
    $("#settingsModal").hidden = true;
    document.body.style.overflow = "";
  }

  /* ---------- Inicialização ---------- */
  function init() {
    applySettings();
    renderHero();
    renderFilters();
    renderGrid();
    renderLibrary();
    $("#year").textContent = new Date().getFullYear();

    $("#search").addEventListener("input", (e) => {
      state.query = e.target.value;
      state.limit = PAGE_SIZE;
      renderGrid();
    });

    $("#sortSelect").addEventListener("change", (e) => {
      state.sort = e.target.value;
      state.limit = PAGE_SIZE;
      renderGrid();
    });

    $("#loadMore").addEventListener("click", () => {
      state.limit += PAGE_SIZE;
      renderGrid();
    });

    $("#openSettings").addEventListener("click", () => {
      $("#settingsModal").hidden = false;
      document.body.style.overflow = "hidden";
      syncSettingsUI();
    });

    $("#openLibrary").addEventListener("click", () => {
      closeModals();
      const sec = $("#biblioteca");
      sec.scrollIntoView({ behavior: state.settings.motion === "off" ? "auto" : "smooth", block: "start" });
      if (state.settings.motion !== "off") {
        const b = $("#openLibrary");
        b.classList.remove("pulse"); void b.offsetWidth; b.classList.add("pulse");
        sec.classList.remove("flash"); void sec.offsetWidth; sec.classList.add("flash");
      }
    });

    document.querySelectorAll(".modal").forEach((m) => {
      m.querySelectorAll("[data-close]").forEach((el) =>
        el.addEventListener("click", closeModals));
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeModals();
    });

    document.querySelectorAll("[data-theme-set]").forEach((b) =>
      b.addEventListener("click", () => {
        state.settings.theme = b.dataset.themeSet; saveSettings(); applySettings(); updateHero();
      }));
    document.querySelectorAll("[data-accent-set]").forEach((b) =>
      b.addEventListener("click", () => {
        state.settings.accent = b.dataset.accentSet; saveSettings(); applySettings();
      }));
    document.querySelectorAll("[data-motion-set]").forEach((b) =>
      b.addEventListener("click", () => {
        state.settings.motion = b.dataset.motionSet; saveSettings(); applySettings();
        startHeroTimer();
      }));
    document.querySelectorAll("[data-density-set]").forEach((b) =>
      b.addEventListener("click", () => {
        state.settings.density = b.dataset.densitySet; saveSettings(); applySettings();
      }));

    $("#resetSettings").addEventListener("click", () => {
      state.settings = { ...DEFAULTS };
      saveSettings();
      applySettings();
      startHeroTimer();
      toast("Configurações restauradas");
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
