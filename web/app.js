(() => {
  "use strict";

  const DEFAULT_API_BASE =
    window.location.protocol.startsWith("http") && window.location.port !== "5500"
      ? window.location.origin
      : "http://127.0.0.1:8000";

  const STORAGE_KEYS = {
    apiBase: "kino_api_base_v1",
    limit: "kino_rec_limit_v1",
    watchlist: "kino_watchlist_v2",
    history: "kino_history_v1",
    addedMovies: "kino_added_v1",
    wikiCache: "kino_wiki_v2",
  };

  const STARTER_MOVIES = [
    "Inception",
    "Interstellar",
    "The Dark Knight",
    "The Matrix",
    "Whiplash",
    "Mad Max: Fury Road",
    "Toy Story",
    "Avatar",
    "Shutter Island",
    "Guardians of the Galaxy",
  ];

  const PALETTES = [
    ["#12243a", "#090c17", "rgba(77, 184, 255, 0.30)"],
    ["#321719", "#0b0c12", "rgba(229, 91, 77, 0.34)"],
    ["#2d2212", "#0b0c12", "rgba(245, 180, 81, 0.32)"],
    ["#192229", "#080a0f", "rgba(116, 173, 198, 0.28)"],
    ["#231e2c", "#0a0b11", "rgba(182, 149, 248, 0.26)"],
    ["#152b2b", "#090d12", "rgba(67, 217, 189, 0.30)"],
    ["#241836", "#090a12", "rgba(196, 130, 255, 0.32)"],
    ["#2b1014", "#07070b", "rgba(224, 59, 69, 0.34)"],
  ];

  // ==========================================================
  // Storage & State
  // ==========================================================
  function readJsonStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeJsonStorage(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {
      // Ignore storage quota errors
    }
  }

  function getSavedApiBase() {
    try {
      return (localStorage.getItem(STORAGE_KEYS.apiBase) || "").trim();
    } catch {
      return "";
    }
  }

  function isRemoteBase(baseUrl) {
    try {
      const parsed = new URL(baseUrl);
      return parsed.hostname !== "127.0.0.1" && parsed.hostname !== "localhost";
    } catch {
      return false;
    }
  }

  const state = {
    mode: "recommend",
    apiBase: getSavedApiBase() || DEFAULT_API_BASE,
    apiLive: false,
    apiCheckDetail: "Connecting to FastAPI...",
    seedTitle: "Inception",
    limit: Math.min(25, Math.max(5, Number(localStorage.getItem(STORAGE_KEYS.limit)) || 10)),
    recommendations: [],
    lastFound: true,
    lastHttpStatus: 200,
    didYouMean: [],
    loading: false,
    reqSeq: 0,
    checkSeq: 0,
    titleCheckResult: { query: "", exists: false, matchedTitle: null },
    watchlist: new Set(readJsonStorage(STORAGE_KEYS.watchlist, [])),
    history: readJsonStorage(STORAGE_KEYS.history, [...STARTER_MOVIES]),
    addedMovies: readJsonStorage(STORAGE_KEYS.addedMovies, {}),
    wikiCache: readJsonStorage(STORAGE_KEYS.wikiCache, {}),
    catalogLoaded: false,
    catalogTitles: [],
    dropdownItems: [],
    dropdownActive: -1,
    dropdownKeyboardUsed: false,
  };

  // In-memory catalog indices for fast accent/punctuation-tolerant search
  const catalogSeen = new Set();
  const catalogExactMap = new Map();
  const catalogFoldMap = new Map();
  const catalogCompactMap = new Map();
  const catalogDedupMap = new Map();
  const catalogDedupCompactMap = new Map();
  const catalogEntries = [];

  const wikiPending = new Map();
  const wikiQueue = [];
  let activeWikiFetches = 0;

  // ==========================================================
  // DOM References
  // ==========================================================
  const el = {
    brandHome: document.getElementById("brandHome"),
    modeTabs: document.querySelectorAll(".mode-tab"),
    apiStatusBtn: document.getElementById("apiStatusBtn"),
    apiStatusLabel: document.getElementById("apiStatusLabel"),
    watchlistToggleBtn: document.getElementById("watchlistToggleBtn"),
    watchlistCount: document.getElementById("watchlistCount"),
    surpriseBtn: document.getElementById("surpriseBtn"),

    heroStage: document.getElementById("heroStage"),
    recommendForm: document.getElementById("recommendForm"),
    searchInput: document.getElementById("movieSearchInput"),
    searchClearBtn: document.getElementById("searchClearBtn"),
    searchDropdown: document.getElementById("searchDropdown"),
    starterChips: document.getElementById("starterChips"),

    panelRecommend: document.getElementById("panelRecommend"),
    panelAdd: document.getElementById("panelAdd"),

    offlineBanner: document.getElementById("offlineBanner"),
    offlineBannerDetail: document.getElementById("offlineBannerDetail"),
    retryConnectBtn: document.getElementById("retryConnectBtn"),
    openApiConfigBtn: document.getElementById("openApiConfigBtn"),

    seedSpotlight: document.getElementById("seedSpotlight"),
    recentBar: document.getElementById("recentBar"),
    recentList: document.getElementById("recentList"),
    similarHeading: document.getElementById("similarHeading"),
    similarCountPill: document.getElementById("similarCountPill"),
    recommendLimitSelect: document.getElementById("recommendLimitSelect"),
    similarGrid: document.getElementById("similarGrid"),

    addMovieForm: document.getElementById("addMovieForm"),
    addTitleInput: document.getElementById("addTitleInput"),
    addTitleCheckStatus: document.getElementById("addTitleCheckStatus"),
    addTaglineInput: document.getElementById("addTaglineInput"),
    addOverviewInput: document.getElementById("addOverviewInput"),
    addGenresInput: document.getElementById("addGenresInput"),
    addGenreQuickPills: document.getElementById("addGenreQuickPills"),
    addRecommendLimitSelect: document.getElementById("addRecommendLimitSelect"),
    addMovieStatus: document.getElementById("addMovieStatus"),
    addMovieSubmitBtn: document.getElementById("addMovieSubmitBtn"),

    movieModal: document.getElementById("movieModal"),
    modalCloseBtn: document.getElementById("modalCloseBtn"),
    modalBody: document.getElementById("modalBody"),

    apiModal: document.getElementById("apiModal"),
    apiModalCloseBtn: document.getElementById("apiModalCloseBtn"),
    apiBaseInput: document.getElementById("apiBaseInput"),
    apiTestBtn: document.getElementById("apiTestBtn"),
    apiResetBtn: document.getElementById("apiResetBtn"),
    apiDiagnosticBox: document.getElementById("apiDiagnosticBox"),

    watchlistDrawer: document.getElementById("watchlistDrawer"),
    watchlistCloseBtn: document.getElementById("watchlistCloseBtn"),
    watchlistActions: document.getElementById("watchlistActions"),
    watchlistList: document.getElementById("watchlistList"),

    toastStack: document.getElementById("toastStack"),
  };

  // ==========================================================
  // Helpers & Catalog Indexing
  // ==========================================================
  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function hashTitle(str) {
    let h = 0;
    for (let i = 0; i < str.length; i++) {
      h = (h * 31 + str.charCodeAt(i)) >>> 0;
    }
    return h;
  }

  function getPosterStyle(title) {
    const [a, b, accent] = PALETTES[hashTitle(title) % PALETTES.length];
    return `--poster-a:${a};--poster-b:${b};--poster-accent:${accent};`;
  }

  function toSmartTitleCase(text) {
    const minor = new Set(["a", "an", "and", "at", "by", "for", "in", "of", "on", "or", "the", "to", "with"]);
    const words = String(text || "").trim().split(/\s+/);
    return words
      .map((word, idx) => {
        const low = word.toLowerCase();
        if (idx > 0 && idx < words.length - 1 && minor.has(low)) return low;
        return low.charAt(0).toUpperCase() + low.slice(1);
      })
      .join(" ");
  }

  function foldTitle(text) {
    return String(text || "")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/['’\u2018\u2019`]/g, "")
      .replace(/&/g, " and ")
      .replace(/[^a-zA-Z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  function compactFold(text) {
    return foldTitle(text).replace(/\s+/g, "");
  }

  function dedupFold(text) {
    return foldTitle(text).replace(/(.)\1+/g, "$1");
  }

  function editDistance(a, b, maxDist = 2) {
    const m = a.length;
    const n = b.length;
    if (Math.abs(m - n) > maxDist) return maxDist + 1;
    let prev = new Array(n + 1);
    let curr = new Array(n + 1);
    for (let j = 0; j <= n; j++) prev[j] = j;
    for (let i = 1; i <= m; i++) {
      curr[0] = i;
      let rowMin = curr[0];
      const ca = a.charCodeAt(i - 1);
      for (let j = 1; j <= n; j++) {
        const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
        const val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
        curr[j] = val;
        if (val < rowMin) rowMin = val;
      }
      if (rowMin > maxDist) return maxDist + 1;
      const tmp = prev;
      prev = curr;
      curr = tmp;
    }
    return prev[n];
  }

  function extractDigits(text) {
    return (String(text || "").match(/\d+/g) || []).join(",");
  }

  function indexTitles(titles, priorityFront = false) {
    if (!Array.isArray(titles)) return;
    for (const raw of titles) {
      const title = String(raw || "").trim();
      if (!title || catalogSeen.has(title)) continue;
      catalogSeen.add(title);
      state.catalogTitles.push(title);

      const exactKey = title.replace(/\s+/g, " ").toLowerCase();
      const folded = foldTitle(title);
      const compact = folded.replace(/\s+/g, "");
      const dedup = folded.replace(/(.)\1+/g, "$1");
      const dedupCompact = dedup.replace(/\s+/g, "");
      const dedupWords = dedup ? dedup.split(" ") : [];

      if (!catalogExactMap.has(exactKey)) catalogExactMap.set(exactKey, title);
      if (folded && !catalogFoldMap.has(folded)) catalogFoldMap.set(folded, title);
      if (compact.length >= 3 && !catalogCompactMap.has(compact)) catalogCompactMap.set(compact, title);
      if (dedup && !catalogDedupMap.has(dedup)) catalogDedupMap.set(dedup, title);
      if (dedupCompact.length >= 3 && !catalogDedupCompactMap.has(dedupCompact)) {
        catalogDedupCompactMap.set(dedupCompact, title);
      }

      const entry = {
        title,
        lower: title.toLowerCase(),
        folded,
        compact,
        dedup,
        dedupCompact,
        dedupWords,
        digits: extractDigits(folded),
        order: priorityFront ? -1 : catalogEntries.length,
      };
      if (priorityFront) {
        catalogEntries.unshift(entry);
      } else {
        catalogEntries.push(entry);
      }
    }
  }

  function findCatalogSuggestions(rawQuery, limit = 10, includeTypoFallback = true) {
    const raw = String(rawQuery || "").trim();
    if (!raw) return [];

    const qLower = raw.toLowerCase();
    const qFold = foldTitle(raw);
    const qCompact = qFold.replace(/\s+/g, "");
    const qDedup = qFold.replace(/(.)\1+/g, "$1");
    const qDedupCompact = qDedup.replace(/\s+/g, "");
    if (!qFold && !qLower) return [];

    const scored = [];
    const seenTitles = new Set();

    for (let i = 0; i < catalogEntries.length; i++) {
      const item = catalogEntries[i];
      let tier = -1;

      if (
        item.lower === qLower ||
        (qFold && (item.folded === qFold || item.folded === `the ${qFold}` || item.folded === `a ${qFold}` || item.folded === `an ${qFold}`)) ||
        (qCompact.length >= 3 && item.compact === qCompact)
      ) {
        tier = 0;
      } else if (
        item.lower.startsWith(qLower) ||
        (qFold && (item.folded.startsWith(qFold) || item.folded.startsWith(`the ${qFold}`)))
      ) {
        tier = 1;
      } else if (
        qFold &&
        (item.folded.includes(` ${qFold}`) || (qCompact.length >= 3 && item.compact.startsWith(qCompact)))
      ) {
        tier = 2;
      } else if (
        item.lower.includes(qLower) ||
        (qFold && item.folded.includes(qFold)) ||
        (qCompact.length >= 3 && item.compact.includes(qCompact))
      ) {
        tier = 3;
      } else if (
        qDedup.length >= 3 &&
        (item.dedup === qDedup ||
          item.dedup.startsWith(qDedup) ||
          item.dedup.startsWith(`the ${qDedup}`) ||
          item.dedup.includes(` ${qDedup}`) ||
          item.dedupCompact.includes(qDedupCompact))
      ) {
        tier = 4;
      }

      if (tier === -1) continue;

      seenTitles.add(item.title);
      const isCustom = state.addedMovies[item.title] ? 0 : 1;
      scored.push({ title: item.title, tier, dist: 0, isCustom, idx: i });
    }

    // Typo tolerance (Tier 5) when direct/phonetic matches are scarce
    if (includeTypoFallback && scored.length < limit && qDedupCompact.length >= 4) {
      const maxDist = qDedupCompact.length >= 6 ? 2 : 1;
      const qWords = qDedup.split(" ").filter((w) => w.length >= 4);
      for (let i = 0; i < catalogEntries.length; i++) {
        const item = catalogEntries[i];
        if (seenTitles.has(item.title)) continue;

        let best = editDistance(qDedupCompact, item.dedupCompact, maxDist);
        if (best > maxDist && qWords.length === 1) {
          for (const w of item.dedupWords) {
            if (w.length < 4) continue;
            const d = editDistance(qWords[0], w, maxDist);
            if (d < best) best = d;
            if (best === 0) break;
          }
        }
        if (best <= maxDist) {
          const isCustom = state.addedMovies[item.title] ? 0 : 1;
          scored.push({ title: item.title, tier: 5, dist: best, isCustom, idx: i });
        }
      }
    }

    scored.sort((a, b) => a.tier - b.tier || a.dist - b.dist || a.isCustom - b.isCustom || a.idx - b.idx);
    return scored.slice(0, limit).map((s) => s.title);
  }

  function resolveCatalogTitle(rawQuery) {
    const cleaned = String(rawQuery || "").replace(/\s+/g, " ").trim();
    if (!cleaned) return null;

    const exactHit = catalogExactMap.get(cleaned.toLowerCase());
    if (exactHit) return exactHit;

    const qFold = foldTitle(cleaned);
    if (qFold) {
      const foldHit = catalogFoldMap.get(qFold);
      if (foldHit) return foldHit;

      for (const prefix of ["the ", "a ", "an "]) {
        const articleHit = catalogFoldMap.get(prefix + qFold);
        if (articleHit) return articleHit;
      }

      const qCompact = qFold.replace(/\s+/g, "");
      if (qCompact.length >= 3) {
        const compactHit = catalogCompactMap.get(qCompact);
        if (compactHit) return compactHit;
      }

      const qDedup = qFold.replace(/(.)\1+/g, "$1");
      const dedupHit = catalogDedupMap.get(qDedup);
      if (dedupHit) return dedupHit;

      for (const prefix of ["the ", "a ", "an "]) {
        const articleDedupHit = catalogDedupMap.get(prefix + qDedup);
        if (articleDedupHit) return articleDedupHit;
      }

      const qDedupCompact = qDedup.replace(/\s+/g, "");
      if (qDedupCompact.length >= 3) {
        const dedupCompactHit = catalogDedupCompactMap.get(qDedupCompact);
        if (dedupCompactHit) return dedupCompactHit;
      }
    }

    // Auto-resolve only if there is a single unambiguous direct/repeat-folded match (no digit mismatch)
    const qDigits = extractDigits(qFold);
    const directMatches = findCatalogSuggestions(cleaned, 2, false);
    if (directMatches.length === 1 && cleaned.length >= 4) {
      const candidateDigits = extractDigits(foldTitle(directMatches[0]));
      if (qDigits === candidateDigits) {
        return directMatches[0];
      }
    }

    return null;
  }

  async function loadCatalogIndex() {
    indexTitles(Object.keys(state.addedMovies), true);
    indexTitles(STARTER_MOVIES, false);

    try {
      const res = await fetch("./catalog.json?v=2", { cache: "no-cache" });
      if (!res.ok) return;
      const titles = await res.json();
      if (Array.isArray(titles)) {
        indexTitles(titles, false);
        state.catalogLoaded = true;
      }
    } catch {
      // Non-fatal fallback to starter & history lists
    }
  }

  function recordHistory(title) {
    if (!title) return;
    const updated = [title, ...state.history.filter((t) => t !== title)].slice(0, 24);
    state.history = updated;
    writeJsonStorage(STORAGE_KEYS.history, updated);
    renderRecentBar();
  }

  function showToast(message) {
    const node = document.createElement("div");
    node.className = "toast";
    node.textContent = message;
    el.toastStack.appendChild(node);
    setTimeout(() => {
      node.style.opacity = "0";
      node.style.transform = "translateY(8px)";
      node.style.transition = "opacity 200ms ease, transform 200ms ease";
      setTimeout(() => node.remove(), 220);
    }, 2600);
  }

  // ==========================================================
  // FastAPI Client (Strict Backend Integration)
  // ==========================================================
  async function checkApiHealth(baseUrl = state.apiBase) {
    const clean = (baseUrl || DEFAULT_API_BASE).replace(/\/+$/, "");
    const remote = isRemoteBase(clean);
    if (remote) {
      el.apiStatusLabel.textContent = "Waking FastAPI...";
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), remote ? 25000 : 5000);
    try {
      let res = await fetch(`${clean}/health`, { signal: controller.signal });
      if (res.status === 404) {
        res = await fetch(`${clean}/`, { signal: controller.signal });
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const contentType = res.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) {
        throw new Error("Non-JSON health response");
      }
      const payload = await res.json();
      state.apiBase = clean;
      state.apiLive = true;
      state.apiCheckDetail = `Connected: ${payload?.message || "OK"} (${clean})`;
    } catch (err) {
      state.apiLive = false;
      state.apiCheckDetail = `Cannot reach FastAPI at ${clean} (${err?.name === "AbortError" ? "timeout" : "offline"
        }). Start FastAPI or check your API URL.`;
    } finally {
      clearTimeout(timer);
      updateApiStatusUI();
    }
    return state.apiLive;
  }

  function updateApiStatusUI() {
    el.apiStatusBtn.classList.toggle("is-live", state.apiLive);
    el.apiStatusLabel.textContent = state.apiLive ? "FastAPI Live" : "FastAPI Offline";
    el.offlineBanner.hidden = state.apiLive;
    if (!state.apiLive) {
      el.offlineBannerDetail.innerHTML = `Could not reach <code>${escapeHtml(
        state.apiBase
      )}</code>. If on Render Free tier, wait a few seconds for cold wake-up and click Retry.`;
    }
    if (el.apiDiagnosticBox) {
      el.apiDiagnosticBox.textContent = state.apiCheckDetail;
    }
  }

  async function fetchCheckMovie(title) {
    const clean = state.apiBase.replace(/\/+$/, "");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), isRemoteBase(clean) ? 15000 : 4000);
    try {
      const res = await fetch(`${clean}/check-movie/${encodeURIComponent(title)}`, {
        signal: controller.signal,
      });
      if (res.status === 404) return { exists: false, matched_title: null, httpStatus: 404 };
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (error) {
      console.error("FastAPI Check Movie Error:", error);
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchFastApiRecommendations(title, limit = state.limit) {
    const clean = state.apiBase.replace(/\/+$/, "");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), isRemoteBase(clean) ? 25000 : 8000);
    try {
      const res = await fetch(
        `${clean}/recommend/${encodeURIComponent(title)}?n=${encodeURIComponent(limit)}`,
        { signal: controller.signal }
      );
      if (res.status === 404) {
        return {
          found: false,
          httpStatus: 404,
          message: "Route did not match title path",
          recommendations: [],
        };
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (error) {
      console.error("FastAPI Error:", error);
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async function postAddMovie(title, overview, tagline = "", genres = [], limit = state.limit) {
    const clean = state.apiBase.replace(/\/+$/, "");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), isRemoteBase(clean) ? 30000 : 12000);
    try {
      const res = await fetch(`${clean}/add-movie`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, overview, tagline, genres, n: limit }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (error) {
      console.error("FastAPI Add Movie Error:", error);
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  // ==========================================================
  // Wikipedia Visual Enrichment (Posters & Plot Extracts Only)
  // ==========================================================
  function getMovieMeta(title) {
    const custom = state.addedMovies[title];
    const wiki = state.wikiCache[title];
    return {
      title,
      poster: wiki?.poster || null,
      overview: custom?.overview || wiki?.extract || "",
      tagline: custom?.tagline || "",
      genres: Array.isArray(custom?.genres) ? custom.genres : [],
      year: wiki?.year || "",
      addedViaApp: Boolean(custom),
    };
  }

  function requestWikiEnrichment(title) {
    if (!title) return Promise.resolve(null);
    if (Object.prototype.hasOwnProperty.call(state.wikiCache, title)) {
      return Promise.resolve(state.wikiCache[title]);
    }
    if (wikiPending.has(title)) return wikiPending.get(title);

    const promise = new Promise((resolve) => {
      wikiQueue.push({ title, resolve });
      pumpWikiQueue();
    });
    wikiPending.set(title, promise);
    return promise;
  }

  function pumpWikiQueue() {
    while (activeWikiFetches < 4 && wikiQueue.length > 0) {
      const task = wikiQueue.shift();
      activeWikiFetches++;
      fetchWikipediaInfo(task.title)
        .then((meta) => {
          state.wikiCache[task.title] = meta;
          writeJsonStorage(STORAGE_KEYS.wikiCache, state.wikiCache);
          task.resolve(meta);
        })
        .catch(() => task.resolve(null))
        .finally(() => {
          activeWikiFetches--;
          wikiPending.delete(task.title);
          pumpWikiQueue();
        });
    }
  }

  async function fetchWikipediaInfo(title) {
    const params = new URLSearchParams({
      origin: "*",
      action: "query",
      generator: "search",
      gsrsearch: `${title} film`,
      gsrlimit: "2",
      prop: "pageimages|extracts",
      exintro: "1",
      explaintext: "1",
      exsentences: "2",
      pithumbsize: "460",
      pilicense: "any",
      format: "json",
    });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(`https://en.wikipedia.org/w/api.php?${params}`, {
        signal: controller.signal,
      });
      if (!res.ok) return { poster: null, extract: "", year: "" };
      const data = await res.json();
      const pages = Object.values(data?.query?.pages || {}).sort(
        (a, b) => (a.index || 99) - (b.index || 99)
      );

      let poster = null;
      let extract = "";
      let year = "";
      for (const p of pages) {
        if (!extract && p.extract) {
          extract = p.extract.trim();
          const ym = extract.match(/\b(19\d{2}|20\d{2})\b/);
          if (ym) year = ym[1];
        }
        const thumb = p.thumbnail;
        if (!poster && thumb?.source) {
          const src = thumb.source;
          const validRatio = !thumb.width || !thumb.height || thumb.height >= thumb.width * 0.8;
          if (!src.endsWith(".svg") && !src.includes("Disambig") && validRatio) {
            poster = src;
          }
        }
      }
      return { poster, extract, year };
    } catch {
      return { poster: null, extract: "", year: "" };
    } finally {
      clearTimeout(timer);
    }
  }

  function hydratePostersAndDescriptions(rootEl) {
    rootEl.querySelectorAll("img[data-movie-title]").forEach((img) => {
      if (img.dataset.hydrated) return;
      img.dataset.hydrated = "1";
      const title = img.dataset.movieTitle;

      img.addEventListener("load", () => img.classList.add("is-loaded"), { once: true });
      img.addEventListener(
        "error",
        () => {
          img.removeAttribute("src");
          img.classList.remove("is-loaded");
        },
        { once: true }
      );

      const meta = getMovieMeta(title);
      if (meta.poster) {
        img.src = meta.poster;
        return;
      }

      requestWikiEnrichment(title).then((info) => {
        if (!info || !img.isConnected) return;
        if (info.poster) img.src = info.poster;
        const container = img.closest("[data-enrich-title]");
        if (container) {
          const descEl = container.querySelector("[data-enrich-desc]");
          if (descEl && !descEl.dataset.locked && info.extract) {
            descEl.textContent = info.extract;
          }
          const yearEl = container.querySelector("[data-enrich-year]");
          if (yearEl && info.year) {
            yearEl.textContent = info.year;
            yearEl.hidden = false;
          }
        }
      });
    });
  }

  // ==========================================================
  // Card & Spotlight Builders
  // ==========================================================
  function buildPosterHTML(title, rankLabel = "") {
    const meta = getMovieMeta(title);
    return `
      <div class="poster-art" style="${getPosterStyle(title)}">
        <div class="poster-art__top">
          <span data-enrich-year>${escapeHtml(meta.year || "FILM")}</span>
          <span>${escapeHtml(rankLabel || "FASTAPI")}</span>
        </div>
        <div class="poster-art__center">
          <div class="poster-art__title">${escapeHtml(title)}</div>
        </div>
        <div class="poster-art__bottom">
          <span>TF-IDF MATCH</span>
          <span>KINO</span>
        </div>
      </div>
      <img
        class="poster-img"
        data-movie-title="${escapeHtml(title)}"
        alt="${escapeHtml(title)} poster"
        referrerpolicy="no-referrer"
      />
    `;
  }

  function buildMovieCardHTML(title, rank) {
    const isSaved = state.watchlist.has(title);
    const meta = getMovieMeta(title);
    const subtitle = meta.overview || "Fetched live from FastAPI TF-IDF cosine engine";

    return `
      <article class="movie-card" data-card-title="${escapeHtml(title)}" data-enrich-title="${escapeHtml(title)}" tabindex="0">
        <div class="movie-card__poster">
          ${buildPosterHTML(title, `#${rank}`)}
          <div class="poster-scrim"></div>
          <span class="card-badge-match">#${rank} Pick</span>
          <button
            class="card-save-btn ${isSaved ? "is-saved" : ""}"
            data-save-title="${escapeHtml(title)}"
            type="button"
            aria-label="${isSaved ? "Remove from watchlist" : "Save to watchlist"}"
            title="${isSaved ? "Remove from watchlist" : "Save to watchlist"}"
          >
            <svg viewBox="0 0 20 20" fill="none">
              <path d="M5 3.5C5 2.95 5.45 2.5 6 2.5H14C14.55 2.5 15 2.95 15 3.5V17.2L10 14.1L5 17.2V3.5Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
            </svg>
          </button>
          <div class="card-hover-actions">
            <button class="card-action-btn card-action-btn--primary" data-seed-title="${escapeHtml(title)}" type="button">Find Similar</button>
            <button class="card-action-btn" data-modal-title="${escapeHtml(title)}" data-modal-rank="${rank}" type="button">Details</button>
          </div>
        </div>
        <div class="movie-card__body">
          <h3 class="movie-card__title">${escapeHtml(title)}</h3>
          <div class="movie-card__meta">
            <span data-enrich-year>${escapeHtml(meta.year || "Recommended")}</span>
            <span class="star-rating">Rank #${rank}</span>
          </div>
          <div class="movie-card__dna">
            <span data-enrich-desc title="${escapeHtml(subtitle)}">${escapeHtml(subtitle)}</span>
          </div>
        </div>
      </article>
    `;
  }

  // ==========================================================
  // Core FastAPI Recommendation Flow
  // ==========================================================
  async function queryRecommendations(rawTitle, switchMode = true) {
    const title = (rawTitle || "").trim();
    if (!title) return;

    const reqId = ++state.reqSeq;
    const catalogMatch = resolveCatalogTitle(title);
    const queryTitle = catalogMatch || title;

    state.seedTitle = queryTitle;
    state.didYouMean = [];
    state.lastHttpStatus = 200;

    if (switchMode && state.mode !== "recommend") {
      setMode("recommend");
    }

    renderLoadingState(queryTitle);

    if (!state.apiLive) {
      await checkApiHealth();
    }

    if (!state.apiLive) {
      renderOfflineState(queryTitle);
      return;
    }

    let resolvedTitle = queryTitle;
    let payload = await fetchFastApiRecommendations(queryTitle);

    // Retry with smart Title Case if not in local index and exact query missed
    if (payload && payload.found === false && payload.httpStatus !== 404) {
      const titled = toSmartTitleCase(queryTitle);
      if (titled !== queryTitle) {
        const retry = await fetchFastApiRecommendations(titled);
        if (retry && retry.found) {
          payload = retry;
          resolvedTitle = retry.movie || titled;
        }
      }
    }

    if (reqId !== state.reqSeq) return;

    if (!payload) {
      state.apiLive = false;
      updateApiStatusUI();
      renderOfflineState(queryTitle);
      return;
    }

    const canonicalTitle = (payload.found && payload.movie) ? payload.movie : resolvedTitle;
    state.seedTitle = canonicalTitle;
    state.lastFound = Boolean(payload.found);
    state.lastHttpStatus = payload.httpStatus || 200;
    state.recommendations = Array.isArray(payload.recommendations) ? payload.recommendations : [];
    state.didYouMean = state.lastFound ? [] : findCatalogSuggestions(title, 10);

    if (state.lastFound) {
      indexTitles([canonicalTitle, ...state.recommendations], false);
      recordHistory(canonicalTitle);
      state.recommendations.slice(0, 5).forEach((t) => {
        if (!state.history.includes(t)) {
          state.history = [...state.history, t].slice(0, 24);
        }
      });
      writeJsonStorage(STORAGE_KEYS.history, state.history);
    }

    renderSeedSpotlight(canonicalTitle, state.lastFound);
    renderRecommendationsGrid();
  }

  function renderLoadingState(title) {
    el.similarHeading.textContent = `Querying FastAPI for “${title}”...`;
    el.similarCountPill.textContent = "Loading...";
    el.seedSpotlight.innerHTML = `
      <div class="seed-spotlight__poster">
        ${buildPosterHTML(title, "SEED")}
      </div>
      <div class="seed-spotlight__content">
        <div>
          <div class="seed-badges">
            <span class="pill-badge pill-badge--gold">QUERYING FASTAPI</span>
          </div>
          <h2 class="seed-spotlight__title">${escapeHtml(title)}</h2>
          <p class="seed-spotlight__overview">Running TF-IDF cosine similarity on your FastAPI server...</p>
        </div>
      </div>
    `;
    el.similarGrid.innerHTML = Array.from({ length: 5 }, () => `<div class="skeleton-card"></div>`).join("");
    hydratePostersAndDescriptions(el.seedSpotlight);
  }

  function renderOfflineState(title) {
    el.similarHeading.textContent = `FastAPI required for “${title}”`;
    el.similarCountPill.textContent = "Backend Offline";
    el.seedSpotlight.innerHTML = `
      <div class="seed-spotlight__poster">
        ${buildPosterHTML(title, "OFFLINE")}
      </div>
      <div class="seed-spotlight__content">
        <div>
          <div class="seed-badges">
            <span class="pill-badge">FASTAPI OFFLINE</span>
          </div>
          <h2 class="seed-spotlight__title">${escapeHtml(title)}</h2>
          <p class="seed-spotlight__overview">
            Unable to reach <code>${escapeHtml(state.apiBase)}</code>. If using Render Free tier, the server may be waking up — wait a few seconds and click Retry FastAPI.
          </p>
        </div>
        <div class="seed-spotlight__actions">
          <button class="btn-gold" data-retry-title="${escapeHtml(title)}" type="button">Retry FastAPI</button>
        </div>
      </div>
    `;
    el.similarGrid.innerHTML = `<div class="empty-state">Waiting for FastAPI backend at <strong>${escapeHtml(state.apiBase)}</strong>.</div>`;
  }

  function renderSeedSpotlight(title, found) {
    const isSaved = state.watchlist.has(title);
    const meta = getMovieMeta(title);
    let overviewText = "Live match loaded from your FastAPI TF-IDF recommender.";
    if (found) {
      overviewText = meta.overview || overviewText;
    } else if (state.lastHttpStatus === 404 && title.includes("/")) {
      overviewText = `“${title}” contains a '/' character, which cannot be matched by the current backend URL route without a backend route update.`;
    } else if (state.didYouMean.length > 0) {
      overviewText = `Multiple matching films were found for “${title}” in the catalog. Pick a specific movie below to see recommendations.`;
    } else {
      overviewText = `“${title}” was not found in FastAPI's indices.pkl. Check spelling or add this movie directly using Add Movie.`;
    }

    el.seedSpotlight.dataset.enrichTitle = title;
    el.seedSpotlight.innerHTML = `
      <div class="seed-spotlight__poster">
        ${buildPosterHTML(title, found ? "SEED" : "MISSING")}
      </div>
      <div class="seed-spotlight__content">
        <div>
          <div class="seed-spotlight__top">
            <div class="seed-badges">
              <span class="pill-badge pill-badge--gold">${found ? "ACTIVE FASTAPI SEED" : "NOT IN INDEX"}</span>
              ${meta.year ? `<span class="pill-badge" data-enrich-year>${escapeHtml(meta.year)}</span>` : `<span class="pill-badge" data-enrich-year hidden></span>`}
              ${meta.addedViaApp ? `<span class="pill-badge">ADDED VIA API</span>` : ""}
            </div>
            ${meta.genres.length > 0
        ? `<div class="seed-badges">${meta.genres
          .slice(0, 4)
          .map((g) => `<span class="pill-badge">${escapeHtml(g)}</span>`)
          .join("")}</div>`
        : ""
      }
          </div>

          <h2 class="seed-spotlight__title">${escapeHtml(title)}</h2>
          ${meta.tagline ? `<p class="seed-spotlight__tagline">“${escapeHtml(meta.tagline)}”</p>` : ""}
          <p class="seed-spotlight__overview" data-enrich-desc ${meta.addedViaApp || !found ? 'data-locked="1"' : ""}>${escapeHtml(overviewText)}</p>
        </div>

        <div class="seed-spotlight__actions">
          ${found
        ? `<button class="btn-outline ${isSaved ? "is-saved" : ""}" data-save-title="${escapeHtml(title)}" type="button">
                  ${isSaved ? "✓ Saved in Watchlist" : "+ Save to Watchlist"}
                </button>`
        : `<button class="btn-gold" data-prefill-add="${escapeHtml(title)}" type="button">+ Add “${escapeHtml(title)}” to Model</button>`
      }
          <button class="btn-outline" data-modal-title="${escapeHtml(title)}" data-modal-rank="0" type="button">
            Open Details
          </button>
        </div>
      </div>
    `;
    if (found) {
      hydratePostersAndDescriptions(el.seedSpotlight);
    }
  }

  function renderRecommendationsGrid() {
    if (!state.lastFound) {
      el.similarHeading.textContent = `No FastAPI match for “${state.seedTitle}”`;
      el.similarCountPill.textContent = "0 films";

      if (state.lastHttpStatus === 404 && state.seedTitle.includes("/")) {
        el.similarGrid.innerHTML = `
          <div class="empty-state">
            Titles containing <code>/</code> (such as <strong>${escapeHtml(state.seedTitle)}</strong>) return HTTP 404 on the current backend URL route. Try another title from the catalog.
          </div>`;
        return;
      }

      if (state.didYouMean.length > 0) {
        const chipsHtml = state.didYouMean
          .map(
            (t) =>
              `<button class="chip" data-seed-title="${escapeHtml(t)}" type="button">${escapeHtml(t)}</button>`
          )
          .join("");
        el.similarGrid.innerHTML = `
          <div class="empty-state">
            <div>Matching movies found in the catalog for <strong>“${escapeHtml(state.seedTitle)}”</strong> — choose one below:</div>
            <div class="suggestion-chips">${chipsHtml}</div>
          </div>`;
        return;
      }

      el.similarGrid.innerHTML = `
        <div class="empty-state">
          Movie not found in your FastAPI index. Try a title from search autocomplete, or
          <button class="filter-pill is-active" data-prefill-add="${escapeHtml(state.seedTitle)}" type="button">Add “${escapeHtml(state.seedTitle)}”</button>
        </div>`;
      return;
    }

    el.similarHeading.textContent = `Because you chose “${state.seedTitle}”`;
    el.similarCountPill.textContent = `${state.recommendations.length} films · FastAPI Live`;

    if (state.recommendations.length === 0) {
      el.similarGrid.innerHTML = `<div class="empty-state">FastAPI returned no recommendations for this movie.</div>`;
      return;
    }

    el.similarGrid.innerHTML = state.recommendations
      .map((title, idx) => buildMovieCardHTML(title, idx + 1))
      .join("");
    hydratePostersAndDescriptions(el.similarGrid);
  }

  function renderRecentBar() {
    const customRecent = state.history.filter((t) => !STARTER_MOVIES.includes(t)).slice(0, 6);
    if (customRecent.length === 0) {
      el.recentBar.hidden = true;
      return;
    }
    el.recentBar.hidden = false;
    el.recentList.innerHTML = customRecent
      .map(
        (t) =>
          `<button class="chip" data-seed-title="${escapeHtml(t)}" type="button">${escapeHtml(t)}</button>`
      )
      .join("");
  }

  // ==========================================================
  // Add Movie Flow (POST /add-movie)
  // ==========================================================
  function parseGenresInput(raw) {
    return Array.from(
      new Set(
        String(raw || "")
          .split(/[,;|]+/)
          .map((g) => g.trim())
          .filter(Boolean)
      )
    );
  }

  function syncAddGenrePills() {
    if (!el.addGenreQuickPills || !el.addGenresInput) return;
    const selected = new Set(parseGenresInput(el.addGenresInput.value).map((g) => g.toLowerCase()));
    el.addGenreQuickPills.querySelectorAll("[data-add-genre]").forEach((btn) => {
      btn.classList.toggle("is-active", selected.has(btn.dataset.addGenre.toLowerCase()));
    });
  }

  function setRecommendLimit(newLimit, refresh = true) {
    const clamped = Math.min(25, Math.max(5, Number(newLimit) || 10));
    state.limit = clamped;
    localStorage.setItem(STORAGE_KEYS.limit, String(clamped));
    if (el.recommendLimitSelect) el.recommendLimitSelect.value = String(clamped);
    if (el.addRecommendLimitSelect) el.addRecommendLimitSelect.value = String(clamped);
    if (refresh && state.mode === "recommend" && state.seedTitle) {
      queryRecommendations(state.seedTitle, false);
    }
  }

  async function runLiveTitleCheck(rawTitle) {
    const clean = (rawTitle || "").trim().replace(/\s+/g, " ");
    const seq = ++state.checkSeq;

    if (!clean) {
      state.titleCheckResult = { query: "", exists: false, matchedTitle: null };
      if (el.addTitleCheckStatus) el.addTitleCheckStatus.hidden = true;
      el.addMovieSubmitBtn.disabled = false;
      return null;
    }

    if (el.addTitleCheckStatus) {
      el.addTitleCheckStatus.hidden = false;
      el.addTitleCheckStatus.className = "title-check title-check--checking";
      el.addTitleCheckStatus.textContent = "Checking if title already exists in model...";
    }

    if (!state.apiLive) {
      await checkApiHealth();
    }

    if (seq !== state.checkSeq) return null;

    if (!state.apiLive) {
      if (el.addTitleCheckStatus) el.addTitleCheckStatus.hidden = true;
      el.addMovieSubmitBtn.disabled = false;
      return null;
    }

    const check = await fetchCheckMovie(clean);
    if (seq !== state.checkSeq) return null;
    if (!check) {
      if (el.addTitleCheckStatus) el.addTitleCheckStatus.hidden = true;
      el.addMovieSubmitBtn.disabled = false;
      return null;
    }

    state.titleCheckResult = {
      query: clean,
      exists: Boolean(check.exists),
      matchedTitle: check.matched_title || clean,
    };

    if (el.addTitleCheckStatus) {
      el.addTitleCheckStatus.hidden = false;
      if (check.exists) {
        const matched = check.matched_title || clean;
        el.addTitleCheckStatus.className = "title-check title-check--exists";
        el.addTitleCheckStatus.innerHTML = `
          <span>⚠ <strong>${escapeHtml(matched)}</strong> already exists in the model.</span>
          <button class="filter-pill is-active" data-seed-title="${escapeHtml(matched)}" type="button">View Recommendations</button>
        `;
        el.addMovieSubmitBtn.disabled = true;
      } else {
        el.addTitleCheckStatus.className = "title-check title-check--ok";
        el.addTitleCheckStatus.textContent = `✓ “${clean}” is not in the model yet — ready to add.`;
        el.addMovieSubmitBtn.disabled = false;
      }
    }

    return check;
  }

  async function handleAddMovieSubmit(e) {
    e.preventDefault();
    const title = el.addTitleInput.value.trim().replace(/\s+/g, " ");
    const overview = el.addOverviewInput.value.trim();
    const tagline = el.addTaglineInput ? el.addTaglineInput.value.trim() : "";
    const genres = el.addGenresInput ? parseGenresInput(el.addGenresInput.value) : [];
    if (!title || !overview) return;

    el.addMovieSubmitBtn.disabled = true;
    el.addMovieStatus.textContent = "Checking if movie already exists...";

    if (!state.apiLive) {
      await checkApiHealth();
    }

    if (!state.apiLive) {
      el.addMovieStatus.textContent = "FastAPI is offline. Ensure backend server is running.";
      el.addMovieSubmitBtn.disabled = false;
      showToast("FastAPI server is offline");
      return;
    }

    const preCheck = await runLiveTitleCheck(title);
    if (preCheck?.exists) {
      const matched = preCheck.matched_title || title;
      el.addMovieStatus.textContent = `“${matched}” already exists in FastAPI.`;
      showToast(`“${matched}” already exists in model`);
      return;
    }

    el.addMovieStatus.textContent = "Sending to FastAPI POST /add-movie...";
    const res = await postAddMovie(title, overview, tagline, genres, state.limit);
    el.addMovieSubmitBtn.disabled = false;

    if (!res) {
      el.addMovieStatus.textContent = "Request failed. Check FastAPI server console.";
      showToast("Failed to reach POST /add-movie");
      return;
    }

    if (res.message === "Movie already exists" || res.exists) {
      const matched = res.matched_title || title;
      el.addMovieStatus.textContent = `“${matched}” already exists in FastAPI.`;
      showToast(`“${matched}” already exists — loading recommendations`);
      queryRecommendations(matched, true);
      return;
    }

    const addedTitle = res.movie || title;
    state.addedMovies[addedTitle] = { title: addedTitle, overview, tagline, genres, addedAt: Date.now() };
    writeJsonStorage(STORAGE_KEYS.addedMovies, state.addedMovies);
    indexTitles([addedTitle], true);
    recordHistory(addedTitle);

    el.addMovieForm.reset();
    syncAddGenrePills();
    if (el.addTitleCheckStatus) el.addTitleCheckStatus.hidden = true;
    el.addMovieStatus.textContent = `Added “${addedTitle}” to FastAPI model!`;
    showToast(`Added “${addedTitle}” to model`);

    state.seedTitle = addedTitle;
    state.lastFound = true;
    state.didYouMean = [];
    state.recommendations = Array.isArray(res.recommendations) ? res.recommendations : [];
    indexTitles(state.recommendations, false);
    setMode("recommend");
    renderSeedSpotlight(state.seedTitle, true);
    renderRecommendationsGrid();
  }

  // ==========================================================
  // Search Dropdown (Full Catalog + History Suggestions)
  // ==========================================================
  function performSearchSuggestions(query) {
    const trimmed = String(query || "").trim();
    el.searchClearBtn.hidden = trimmed.length === 0;

    if (!trimmed) {
      el.searchDropdown.hidden = true;
      el.searchInput.setAttribute("aria-expanded", "false");
      state.dropdownItems = [];
      state.dropdownActive = -1;
      state.dropdownKeyboardUsed = false;
      return;
    }

    const matches = findCatalogSuggestions(trimmed, 12);
    state.dropdownItems = matches;
    state.dropdownActive = -1;
    state.dropdownKeyboardUsed = false;

    if (matches.length === 0) {
      el.searchDropdown.innerHTML = `
        <div class="search-item" data-search-pick="${escapeHtml(trimmed)}" role="option">
          <div class="search-item__main">
            <div class="search-item__title">Query FastAPI for “${escapeHtml(trimmed)}”</div>
            <div class="search-item__sub"><span>Press Enter or click Recommend</span></div>
          </div>
          <div class="search-item__meta"><span>GET /recommend</span></div>
        </div>`;
      el.searchDropdown.hidden = false;
      el.searchInput.setAttribute("aria-expanded", "true");
      return;
    }

    el.searchDropdown.innerHTML = matches
      .map(
        (t) => `
          <div class="search-item" data-search-pick="${escapeHtml(t)}" role="option">
            <div class="search-item__main">
              <div class="search-item__title">${escapeHtml(t)}</div>
              <div class="search-item__sub"><span>${state.addedMovies[t] ? "Added via API" : "In KINO catalog"}</span></div>
            </div>
            <div class="search-item__meta"><span>Recommend →</span></div>
          </div>
        `
      )
      .join("");
    el.searchDropdown.hidden = false;
    el.searchInput.setAttribute("aria-expanded", "true");
  }

  function closeSearchDropdown() {
    el.searchDropdown.hidden = true;
    el.searchInput.setAttribute("aria-expanded", "false");
    state.dropdownActive = -1;
    state.dropdownKeyboardUsed = false;
  }

  // ==========================================================
  // Watchlist & Modals
  // ==========================================================
  function toggleWatchlist(title) {
    if (!title) return;
    if (state.watchlist.has(title)) {
      state.watchlist.delete(title);
      showToast(`Removed “${title}” from Watchlist`);
    } else {
      state.watchlist.add(title);
      showToast(`Saved “${title}” to Watchlist`);
    }
    writeJsonStorage(STORAGE_KEYS.watchlist, Array.from(state.watchlist));
    syncWatchlistBadges();
    renderWatchlistDrawer();

    document.querySelectorAll("[data-save-title]").forEach((btn) => {
      if (btn.dataset.saveTitle !== title) return;
      const saved = state.watchlist.has(title);
      btn.classList.toggle("is-saved", saved);
      if (btn.classList.contains("btn-outline")) {
        btn.textContent = saved ? "✓ Saved in Watchlist" : "+ Save to Watchlist";
      }
    });
  }

  function syncWatchlistBadges() {
    el.watchlistCount.textContent = String(state.watchlist.size);
  }

  function renderWatchlistDrawer() {
    const items = Array.from(state.watchlist);
    if (items.length === 0) {
      el.watchlistActions.innerHTML = "";
      el.watchlistList.innerHTML = `<div class="empty-state">Your watchlist is empty. Tap the bookmark icon on any film card to save it here.</div>`;
      return;
    }

    el.watchlistActions.innerHTML = `<button class="btn-outline" id="clearWatchlistBtn" type="button">Clear All</button>`;
    el.watchlistList.innerHTML = items
      .map(
        (title) => `
        <div class="drawer-item">
          <div class="drawer-item__main" data-modal-title="${escapeHtml(title)}" data-modal-rank="0">
            <div class="drawer-item__title">${escapeHtml(title)}</div>
            <div class="drawer-item__sub">Click Similar to query FastAPI</div>
          </div>
          <div class="drawer-item__btns">
            <button class="filter-pill" data-seed-title="${escapeHtml(title)}" type="button">Similar</button>
            <button class="blend-slot__remove" data-save-title="${escapeHtml(title)}" type="button" aria-label="Remove">✕</button>
          </div>
        </div>
      `
      )
      .join("");
  }

  function openMovieModal(title, rank = 0) {
    if (!title) return;
    const isSaved = state.watchlist.has(title);
    const meta = getMovieMeta(title);

    el.modalBody.dataset.enrichTitle = title;
    el.modalBody.innerHTML = `
      <div class="modal-poster">
        ${buildPosterHTML(title, rank > 0 ? `#${rank}` : "FILM")}
      </div>
      <div class="modal-info">
        <div>
          <div class="seed-badges">
            ${rank > 0 ? `<span class="pill-badge pill-badge--gold">FASTAPI RANK #${rank}</span>` : `<span class="pill-badge pill-badge--gold">FASTAPI FILM</span>`}
            ${meta.year ? `<span class="pill-badge" data-enrich-year>${escapeHtml(meta.year)}</span>` : `<span class="pill-badge" data-enrich-year hidden></span>`}
            ${meta.genres.slice(0, 4).map((g) => `<span class="pill-badge">${escapeHtml(g)}</span>`).join("")}
          </div>
          <h2 id="modalTitle" class="modal-title">${escapeHtml(title)}</h2>
          ${meta.tagline ? `<p class="seed-spotlight__tagline">“${escapeHtml(meta.tagline)}”</p>` : ""}
        </div>

        <p class="seed-spotlight__overview" data-enrich-desc ${meta.addedViaApp ? 'data-locked="1"' : ""}>${escapeHtml(
      meta.overview || "Loading film summary from Wikipedia..."
    )}</p>

        <div class="seed-spotlight__actions">
          <button class="btn-gold" data-seed-title="${escapeHtml(title)}" type="button">Find Movies Like This</button>
          <button class="btn-outline ${isSaved ? "is-saved" : ""}" data-save-title="${escapeHtml(title)}" type="button">
            ${isSaved ? "✓ Saved in Watchlist" : "+ Save to Watchlist"}
          </button>
        </div>
      </div>
    `;
    el.movieModal.hidden = false;
    hydratePostersAndDescriptions(el.modalBody);
  }

  function closeAllOverlays() {
    el.movieModal.hidden = true;
    el.apiModal.hidden = true;
    el.watchlistDrawer.hidden = true;
    closeSearchDropdown();
  }

  function setMode(mode) {
    state.mode = mode;
    el.modeTabs.forEach((tab) => {
      tab.classList.toggle("is-active", tab.dataset.mode === mode);
    });
    if (el.heroStage) el.heroStage.hidden = mode !== "recommend";
    el.panelRecommend.hidden = mode !== "recommend";
    el.panelAdd.hidden = mode !== "add";
  }

  // ==========================================================
  // Event Listeners
  // ==========================================================
  function bindEvents() {
    el.brandHome.addEventListener("click", (e) => {
      e.preventDefault();
      setMode("recommend");
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    el.modeTabs.forEach((tab) => {
      tab.addEventListener("click", () => setMode(tab.dataset.mode));
    });

    // Direct FastAPI Recommend Form
    el.recommendForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const q = el.searchInput.value.trim();
      if (!q) return;
      closeSearchDropdown();
      el.searchInput.value = "";
      el.searchClearBtn.hidden = true;
      queryRecommendations(q, true);
    });

    el.searchInput.addEventListener("input", () => {
      performSearchSuggestions(el.searchInput.value);
    });

    el.searchInput.addEventListener("focus", () => {
      if (el.searchInput.value.trim()) performSearchSuggestions(el.searchInput.value);
    });

    el.searchClearBtn.addEventListener("click", () => {
      el.searchInput.value = "";
      performSearchSuggestions("");
      el.searchInput.focus();
    });

    el.searchInput.addEventListener("keydown", (e) => {
      if (el.searchDropdown.hidden || state.dropdownItems.length === 0) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        state.dropdownKeyboardUsed = true;
        state.dropdownActive =
          state.dropdownActive < 0 ? 0 : (state.dropdownActive + 1) % state.dropdownItems.length;
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        state.dropdownKeyboardUsed = true;
        state.dropdownActive =
          state.dropdownActive <= 0
            ? state.dropdownItems.length - 1
            : state.dropdownActive - 1;
      } else if (e.key === "Escape") {
        closeSearchDropdown();
        return;
      } else if (e.key === "Enter" && state.dropdownKeyboardUsed && state.dropdownActive >= 0) {
        const picked = state.dropdownItems[state.dropdownActive];
        if (picked) {
          e.preventDefault();
          closeSearchDropdown();
          el.searchInput.value = "";
          el.searchClearBtn.hidden = true;
          queryRecommendations(picked, true);
          return;
        }
      } else {
        return;
      }

      const nodes = el.searchDropdown.querySelectorAll(".search-item");
      nodes.forEach((item, idx) => {
        const active = idx === state.dropdownActive;
        item.classList.toggle("is-highlighted", active);
        if (active) item.scrollIntoView({ block: "nearest" });
      });
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeAllOverlays();
      } else if (
        (e.key === "/" || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")) &&
        document.activeElement !== el.searchInput &&
        document.activeElement !== el.addTitleInput &&
        document.activeElement !== el.addTaglineInput &&
        document.activeElement !== el.addOverviewInput &&
        document.activeElement !== el.addGenresInput &&
        document.activeElement !== el.apiBaseInput
      ) {
        e.preventDefault();
        el.searchInput.focus();
      }
    });

    document.addEventListener("click", (e) => {
      if (!e.target.closest("#searchStage")) {
        closeSearchDropdown();
      }
    });

    // Surprise Me (samples across full catalog, skipping titles with '/' due to backend path routing)
    el.surpriseBtn.addEventListener("click", () => {
      const sourcePool = state.catalogTitles.length > 0 ? state.catalogTitles : [...STARTER_MOVIES, ...state.history];
      const candidates = sourcePool.filter((t) => t !== state.seedTitle && !t.includes("/"));
      const chosen = candidates[Math.floor(Math.random() * candidates.length)] || STARTER_MOVIES[0];
      queryRecommendations(chosen, true);
      showToast(`Querying FastAPI for “${chosen}”`);
    });

    // Add Movie Form, Live Duplicate Title Check & Quick Genre Pills
    el.addMovieForm.addEventListener("submit", handleAddMovieSubmit);
    let titleCheckTimer = null;
    el.addTitleInput.addEventListener("input", () => {
      clearTimeout(titleCheckTimer);
      titleCheckTimer = setTimeout(() => runLiveTitleCheck(el.addTitleInput.value), 260);
    });
    if (el.recommendLimitSelect) {
      el.recommendLimitSelect.addEventListener("change", () => {
        setRecommendLimit(el.recommendLimitSelect.value, true);
      });
    }
    if (el.addRecommendLimitSelect) {
      el.addRecommendLimitSelect.addEventListener("change", () => {
        setRecommendLimit(el.addRecommendLimitSelect.value, false);
      });
    }
    if (el.addGenresInput) {
      el.addGenresInput.addEventListener("input", syncAddGenrePills);
    }
    if (el.addGenreQuickPills) {
      el.addGenreQuickPills.addEventListener("click", (e) => {
        const pill = e.target.closest("[data-add-genre]");
        if (!pill || !el.addGenresInput) return;
        const genre = pill.dataset.addGenre;
        const current = parseGenresInput(el.addGenresInput.value);
        const exists = current.some((g) => g.toLowerCase() === genre.toLowerCase());
        const next = exists
          ? current.filter((g) => g.toLowerCase() !== genre.toLowerCase())
          : [...current, genre];
        el.addGenresInput.value = next.join(", ");
        syncAddGenrePills();
      });
    }

    // Offline Banner Retry
    el.retryConnectBtn.addEventListener("click", async () => {
      const ok = await checkApiHealth();
      if (ok) {
        showToast("Connected to FastAPI!");
        queryRecommendations(state.seedTitle, false);
      }
    });
    el.openApiConfigBtn.addEventListener("click", () => el.apiStatusBtn.click());

    // Delegated Global Click Handler
    document.addEventListener("click", (e) => {
      const searchPick = e.target.closest("[data-search-pick]");
      if (searchPick) {
        const title = searchPick.dataset.searchPick;
        closeSearchDropdown();
        el.searchInput.value = "";
        el.searchClearBtn.hidden = true;
        queryRecommendations(title, true);
        return;
      }

      const saveBtn = e.target.closest("[data-save-title]");
      if (saveBtn) {
        e.stopPropagation();
        toggleWatchlist(saveBtn.dataset.saveTitle);
        return;
      }

      const retryBtn = e.target.closest("[data-retry-title]");
      if (retryBtn) {
        queryRecommendations(retryBtn.dataset.retryTitle, true);
        return;
      }

      const prefillAdd = e.target.closest("[data-prefill-add]");
      if (prefillAdd) {
        el.addTitleInput.value = prefillAdd.dataset.prefillAdd;
        setMode("add");
        runLiveTitleCheck(el.addTitleInput.value);
        el.addOverviewInput.focus();
        return;
      }

      const seedBtn = e.target.closest("[data-seed-title]");
      if (seedBtn) {
        e.stopPropagation();
        el.movieModal.hidden = true;
        el.watchlistDrawer.hidden = true;
        queryRecommendations(seedBtn.dataset.seedTitle, true);
        el.seedSpotlight.scrollIntoView({ behavior: "smooth", block: "nearest" });
        return;
      }

      const modalBtn = e.target.closest("[data-modal-title]");
      if (modalBtn) {
        e.stopPropagation();
        openMovieModal(modalBtn.dataset.modalTitle, Number(modalBtn.dataset.modalRank) || 0);
        return;
      }

      const card = e.target.closest("[data-card-title]");
      if (card) {
        openMovieModal(card.dataset.cardTitle);
      }
    });

    // Watchlist Drawer
    el.watchlistToggleBtn.addEventListener("click", () => {
      renderWatchlistDrawer();
      el.watchlistDrawer.hidden = false;
    });
    el.watchlistCloseBtn.addEventListener("click", () => {
      el.watchlistDrawer.hidden = true;
    });
    el.watchlistDrawer.addEventListener("click", (e) => {
      if (e.target === el.watchlistDrawer) el.watchlistDrawer.hidden = true;
      if (e.target.id === "clearWatchlistBtn") {
        state.watchlist.clear();
        writeJsonStorage(STORAGE_KEYS.watchlist, []);
        syncWatchlistBadges();
        renderWatchlistDrawer();
        showToast("Watchlist cleared");
      }
    });

    // Movie Modal Close
    el.modalCloseBtn.addEventListener("click", () => {
      el.movieModal.hidden = true;
    });
    el.movieModal.addEventListener("click", (e) => {
      if (e.target === el.movieModal) el.movieModal.hidden = true;
    });

    // API Settings Modal
    el.apiStatusBtn.addEventListener("click", () => {
      el.apiBaseInput.value = state.apiBase;
      updateApiStatusUI();
      el.apiModal.hidden = false;
    });
    el.apiModalCloseBtn.addEventListener("click", () => {
      el.apiModal.hidden = true;
    });
    el.apiModal.addEventListener("click", (e) => {
      if (e.target === el.apiModal) el.apiModal.hidden = true;
    });
    el.apiTestBtn.addEventListener("click", async () => {
      const nextBase = el.apiBaseInput.value.trim() || DEFAULT_API_BASE;
      localStorage.setItem(STORAGE_KEYS.apiBase, nextBase);
      el.apiDiagnosticBox.textContent = "Testing connection...";
      const ok = await checkApiHealth(nextBase);
      if (ok) {
        showToast("Connected to FastAPI backend!");
        queryRecommendations(state.seedTitle, false);
      }
    });
    if (el.apiResetBtn) {
      el.apiResetBtn.addEventListener("click", async () => {
        localStorage.removeItem(STORAGE_KEYS.apiBase);
        el.apiBaseInput.value = DEFAULT_API_BASE;
        el.apiDiagnosticBox.textContent = "Resetting to default origin...";
        const ok = await checkApiHealth(DEFAULT_API_BASE);
        if (ok) {
          showToast("Reset to default FastAPI backend!");
          queryRecommendations(state.seedTitle, false);
        }
      });
    }
  }

  // ==========================================================
  // Boot Application
  // ==========================================================
  async function init() {
    setRecommendLimit(state.limit, false);
    syncWatchlistBadges();
    renderRecentBar();
    bindEvents();
    await Promise.all([loadCatalogIndex(), checkApiHealth()]);
    await queryRecommendations(state.seedTitle, false);
  }

  init();
})();
