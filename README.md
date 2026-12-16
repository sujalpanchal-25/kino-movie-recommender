<div align="center">

<img src="assets/banner.svg" alt="KINO — FastAPI Cinema Discovery Engine" width="100%" />

<br />
<br />

[![Live Demo](https://img.shields.io/badge/Live_Demo-Render-08090E?style=for-the-badge&logo=render&logoColor=34D399)](https://kino-movie-recommender.onrender.com/)
[![Python](https://img.shields.io/badge/Python-3.10%2B-08090E?style=for-the-badge&logo=python&logoColor=F5B451)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-REST_API-08090E?style=for-the-badge&logo=fastapi&logoColor=34D399)](https://fastapi.tiangolo.com/)
[![scikit-learn](https://img.shields.io/badge/scikit--learn-TF--IDF_Cosine-08090E?style=for-the-badge&logo=scikitlearn&logoColor=F5B451)](https://scikit-learn.org/)
[![NLTK](https://img.shields.io/badge/NLTK-WordNet_NLP-08090E?style=for-the-badge&logo=python&logoColor=9DA4B8)](https://www.nltk.org/)
[![Frontend](https://img.shields.io/badge/Studio_UI-HTML5_%C2%B7_CSS3_%C2%B7_ES6-08090E?style=for-the-badge&logo=javascript&logoColor=F5B451)](web/index.html)
[![Catalog](https://img.shields.io/badge/Indexed_Films-4%2C773_Movies-08090E?style=for-the-badge&labelColor=10121B&color=34D399)](#-dataset--model-artifacts)
[![License](https://img.shields.io/badge/License-MIT-08090E?style=for-the-badge&labelColor=10121B&color=F5B451)](LICENSE)

<p align="center">
  <strong>Content-based movie recommendation engine and live ML catalog studio</strong><br />
  Powered by <strong>FastAPI</strong>, <strong>50,000-dimensional TF-IDF cosine similarity</strong>, <strong>NLTK lemmatization</strong>, and a zero-build dark cinema web interface.
</p>

<p align="center">
  <strong>Live App:</strong> <a href="https://kino-movie-recommender.onrender.com/">KINO — FastAPI Movie Recommendation Studio</a> •
  <a href="https://kino-movie-recommender.onrender.com/docs">Swagger API Docs</a>
</p>

<p align="center">
  <a href="https://kino-movie-recommender.onrender.com/">Live Demo</a> •
  <a href="#-overview">Overview</a> •
  <a href="#-video-demo">Video Demo</a> •
  <a href="#-screenshots">Screenshots</a> •
  <a href="#-architecture--ml-pipeline">Architecture</a> •
  <a href="#-project-file-structure">File Structure</a> •
  <a href="#-api-reference">API Reference</a> •
  <a href="#-quick-start">Quick Start</a> •
  <a href="#-author">Author</a> •
  <a href="#-license">License</a>
</p>

</div>

---

## ✦ Overview

**KINO** is an end-to-end content-based movie discovery system combining a serialized **TF-IDF + Cosine Similarity** recommender with a live **FastAPI** backend and a sleek, responsive **Cinema Discovery Studio** UI.

Unlike static recommendation notebooks, KINO supports **runtime model expansion** — users can check whether a film already exists in the index, ingest new titles with custom plot overviews, taglines, and genres, append sparse TF-IDF vectors directly to the live matrix (`scipy.sparse.vstack`), persist updated artifacts to disk, and immediately receive Top-*N* recommendations for newly added movies.

### Core Highlights

| Capability | Implementation Details |
| :--- | :--- |
| **Semantic Plot Matching** | `TfidfVectorizer` (`50,000` max features, `1–2` word n-grams, English stop-words) paired with `linear_kernel` cosine similarity across **4,773 indexed films**. |
| **Runtime Catalog Expansion** | `POST /add-movie` preprocesses new plot + tagline + genres with **NLTK WordNet** lemmatization, vectorizes via the fitted vocabulary, stacks into `tfidf_matrix.pkl`, and persists updates. |
| **Smart Duplicate Guard** | `GET /check-movie/{movie_name}` performs case- and whitespace-insensitive title lookup (`_NORM_TITLE_MAP`) before allowing ingestion. |
| **Cinema Studio Frontend** | Zero-build `web/` SPA featuring `Plus Jakarta Sans`, `Instrument Serif`, and `JetBrains Mono` typography, glassmorphic navigation, `/` & `Ctrl+K` quick search, and Watchlist drawer. |
| **Automatic Poster & Plot Enrichment** | Concurrent client-side Wikipedia MediaWiki API queue (`4` workers + `localStorage` caching) with procedural gradient poster fallbacks when artwork is unavailable. |

---

## ◈ Video Demo

Watch the **41-second end-to-end walkthrough** ([`assets/kino-linkedin-demo.mp4`](assets/kino-linkedin-demo.mp4)) showcasing fuzzy autocomplete search, live TF-IDF cosine recommendations, film modal & Watchlist sync, and runtime movie ingestion without retraining.

<div align="center">

<video src="assets/kino-linkedin-demo.mp4" controls width="100%" poster="assets/kino-hero.png"></video>

[![Watch Demo Video](https://img.shields.io/badge/Watch_Demo_Video-41s_MP4_Walkthrough-08090E?style=for-the-badge&labelColor=10121B&color=F5B451)](assets/kino-linkedin-demo.mp4)

<p align="center">
  <sub><strong>Video File:</strong> <a href="assets/kino-linkedin-demo.mp4"><code>assets/kino-linkedin-demo.mp4</code></a> · Duration: <code>0:41</code></sub>
</p>

</div>

### Walkthrough Highlights

| Timestamp | Feature Demonstrated | Technical Path |
| :--- | :--- | :--- |
| `0:00 – 0:04` | **Instant Fuzzy Search** across 4,773 indexed films (`Interstellar`) | FastAPI fuzzy autocomplete & seed lookup |
| `0:04 – 0:12` | **Top-10 Recommendations** via 50k TF-IDF cosine similarity | `GET /recommend/{title}` · `linear_kernel` |
| `0:12 – 0:20` | **Film Detail Modal & Watchlist Sync** (`Gattaca`) | Wikipedia poster queue + `localStorage` |
| `0:20 – 0:34` | **Live Duplicate Check & New Film Ingestion** (`Dune: Part Two`) | `GET /check-movie` + `POST /add-movie` |
| `0:34 – 0:41` | **Instant Sparse Vector Recommendations** (no full retrain) | NLTK + `scipy.sparse.vstack` persisted live |

---

## ◈ Screenshots

<div align="center">
<table>
  <tr>
    <td width="50%" align="center">
      <img src="assets/kino-hero.png" alt="KINO Hero Search & Seed Spotlight" width="100%" />
      <br />
      <sub><strong>1 · Discovery Hero & Seed Film Spotlight</strong><br />Live FastAPI status pill, keyboard-first search (<code>/</code> or <code>Ctrl+K</code>), quick starter chips, and enriched active seed card.</sub>
    </td>
    <td width="50%" align="center">
      <img src="assets/kino-recommendations.png" alt="KINO Recommendations Grid" width="100%" />
      <br />
      <sub><strong>2 · Live TF-IDF Recommendations Grid</strong><br />Ranked Top-<em>N</em> matches (5–25 configurable) with Wikipedia poster art, synopsis excerpts, Watchlist bookmarking, and instant re-seeding.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="assets/kino-add-movie.png" alt="KINO Add Movie Studio" width="100%" />
      <br />
      <sub><strong>3 · Add Movie Studio & Live Title Validation</strong><br />Real-time duplicate detection via <code>GET /check-movie</code>, interactive genre quick-pills, and live <code>POST /add-movie</code> ingestion.</sub>
    </td>
    <td width="50%" align="center">
      <img src="assets/kino-movie-modal.png" alt="KINO Movie Detail Modal" width="100%" />
      <br />
      <sub><strong>4 · Film Detail Modal & Watchlist Sync</strong><br />Glassmorphic detail view displaying rank badge, release year, plot overview, Watchlist toggle, and one-click similarity pivot.</sub>
    </td>
  </tr>
</table>
</div>

---

## ◈ Architecture & ML Pipeline

KINO separates lightweight static presentation from stateful vector similarity inference and persistence:

```mermaid
flowchart LR
    subgraph UI["Frontend Studio (web/)"]
        A["index.html + styles.css<br/>Dark Cinema UI"]
        B["app.js<br/>State, Watchlist & History"]
        W["Wikipedia API<br/>Poster & Intro Queue"]
    end

    subgraph API["FastAPI Server (main.py)"]
        E1["GET /health<br/>Health Check"]
        E2["GET /check-movie/{title}<br/>Duplicate Guard"]
        E3["GET /recommend/{title}?n=10<br/>Top-N Similarity"]
        E4["POST /add-movie<br/>Live Ingestion"]
    end

    subgraph ML["ML Engine (model_utility.py)"]
        P["NLTK Preprocess<br/>Regex + Stopwords + Lemmatize"]
        V["TfidfVectorizer<br/>50k features · (1,2) n-grams"]
        K["linear_kernel<br/>Cosine Similarity Ranking"]
        S[("Serialized Artifacts<br/>df.pkl · indices.pkl<br/>tfidf.pkl · tfidf_matrix.pkl")]
    end

    A --> B
    B <-->|"Thumbnails & Extracts"| W
    B <-->|"JSON over HTTP + CORS"| API
    E2 --> ML
    E3 --> K
    E4 --> P --> V --> S
    S --> K
```

### NLP & Similarity Workflow

1. **Text Normalization (`preprocess_text`)**
   - Converts text to lowercase and strips non-alphanumeric characters (`re.sub(r"[^a-zA-Z0-9\s]", " ", text)`).
   - Filters English stop-words (`nltk.corpus.stopwords`) and lemmatizes tokens (`nltk.stem.WordNetLemmatizer`).
2. **Feature Representation (`tfidf.pkl` & `tfidf_matrix.pkl`)**
   - Pre-fitted `TfidfVectorizer(max_features=50000, ngram_range=(1, 2), stop_words="english")` over movie `overview`, `tagline`, and `genres` tags.
   - Produces a `(4773, 50000)` CSR sparse matrix containing **197,148** non-zero weights.
3. **Similarity Scoring (`recommend`)**
   - Resolves exact or normalized title via `find_existing_title()` (`_NORM_TITLE_MAP`).
   - Computes `sklearn.metrics.pairwise.linear_kernel(tfidf_matrix[idx], tfidf_matrix)` (equivalent to cosine similarity on L2-normalized TF-IDF rows), sorts descending, excludes the query film itself, and slices the top `n` (`1–50`) results.
4. **Incremental Persistence (`add_movie` + `save_models`)**
   - Transforms the new film's preprocessed tags with `tfidf.transform(...)`, stacks the row via `scipy.sparse.vstack([tfidf_matrix, new_vector]).tocsr()`, appends to `df` and `indices`, updates `_NORM_TITLE_MAP`, and writes `df.pkl`, `indices.pkl`, and `tfidf_matrix.pkl` back to disk.

---

## ◈ Project File Structure

```text
Movie_Recommdation_system/
├── main.py                         # FastAPI application, CORS setup & REST endpoints
├── model_utility.py                # NLTK preprocessing, TF-IDF cosine engine & .pkl persistence
├── movies.csv                      # Source TMDB movie metadata dataset (4,803 rows × 24 cols)
├── df.pkl                          # Cleaned & indexed movie DataFrame (4,773 rows × 7 cols)
├── indices.pkl                     # Title-to-row-index lookup Series (4,773 entries)
├── tfidf.pkl                       # Fitted scikit-learn TfidfVectorizer (50k vocab, 1–2 n-grams)
├── tfidf_matrix.pkl                # Sparse CSR TF-IDF matrix (4,773 × 50,000 · 197,148 nnz)
├── web/                            # Zero-build frontend web studio
│   ├── index.html                  # Semantic UI shell, modals, Watchlist drawer & fonts
│   ├── styles.css                  # Dark cinema theme, glassmorphism, animations & responsive grid
│   └── app.js                      # FastAPI client, live title check, Wikipedia queue & localStorage
├── assets/                         # README visual assets, screenshots & demo video
│   ├── banner.svg                  # Custom vector hero banner for README
│   ├── kino-hero.png               # Discovery hero & seed spotlight screenshot
│   ├── kino-recommendations.png    # Top-N TF-IDF recommendation grid screenshot
│   ├── kino-add-movie.png          # Add Movie Studio form & live title validation screenshot
│   ├── kino-movie-modal.png        # Film detail modal & Watchlist state screenshot
│   └── kino-linkedin-demo.mp4      # 41-second end-to-end walkthrough demo video
├── LICENSE                         # MIT License
└── README.md                       # Project documentation
```

### Dataset & Model Artifacts

| File | Format | Size | Role in System |
| :--- | :--- | ---: | :--- |
| `movies.csv` | CSV (`4,803 × 24`) | `22.3 MB` | Raw TMDB movie dataset (`genres`, `keywords`, `overview`, `tagline`, `cast`, `crew`, `director`, etc.). |
| `df.pkl` | Pandas Pickle (`4,773 × 7`) | `3.0 MB` | Runtime catalog storing `title`, `overview`, `genres`, `tagline`, `vote_average`, `popularity`, and `tags`. |
| `tfidf.pkl` | Pickle (`TfidfVectorizer`) | `2.0 MB` | Fitted vectorizer transforming new movie descriptions into the existing 50,000-term space. |
| `tfidf_matrix.pkl` | Pickle (`csr_matrix`) | `2.3 MB` | Sparse `(4,773 × 50,000)` feature matrix queried during cosine similarity ranking. |
| `indices.pkl` | Pickle (`pd.Series`) | `146 KB` | Maps canonical movie titles to matrix row indices for O(1) lookup. |

---

## ◈ API Reference

Base URL (live): `https://kino-movie-recommender.onrender.com` · Base URL (local): `http://127.0.0.1:8000` — interactive OpenAPI / Swagger docs are auto-generated at `/docs`.

| Method | Endpoint | Description | Parameters / Body |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Serves the KINO Web Studio frontend (`web/index.html`) | — |
| `GET` | `/health` | Health check confirming API status | — |
| `GET` | `/check-movie/{movie_name}` | Case/whitespace-insensitive check if title exists | Path: `movie_name` (`str`) |
| `GET` | `/recommend/{movie_name}` | Returns Top-*N* content-similar movie titles | Path: `movie_name` (`str`), Query: `n` (`1–50`, default `10`) |
| `POST` | `/add-movie` | Ingests a new movie, persists artifacts, returns matches | JSON `MovieInput` body |

<details>
<summary><strong>▸ Example Requests & Responses</strong></summary>

#### `GET /recommend/Inception?n=5`

```json
{
  "found": true,
  "movie": "Inception",
  "count": 5,
  "recommendations": [
    "Cypher",
    "The Helix... Loaded",
    "Minority Report",
    "Gattaca",
    "Renaissance"
  ]
}
```

#### `GET /check-movie/inception`

```json
{
  "exists": true,
  "matched_title": "Inception"
}
```

#### `POST /add-movie`

```json
{
  "title": "Dune: Part Two",
  "overview": "Paul Atreides unites with Chani and the Fremen while seeking revenge against the conspirators who destroyed his family.",
  "tagline": "Long live the fighters.",
  "genres": ["Science Fiction", "Adventure", "Drama"],
  "n": 10
}
```

Response (`200 OK`):

```json
{
  "added": true,
  "exists": false,
  "message": "Movie added successfully",
  "movie": "Dune: Part Two",
  "recommendations": [
    "..."
  ]
}
```

</details>

---

## ◈ Quick Start

### 1 · Prerequisites

- **Python 3.10+** *(verified on Python 3.13)*
- **pip** package manager

Install the required Python dependencies:

```bash
pip install fastapi uvicorn pandas scikit-learn scipy nltk pydantic
```

> [!NOTE]
> On first import, `model_utility.py` automatically downloads NLTK's `stopwords` and `wordnet` corpora if they are not already cached locally.

### 2 · Start the Server (Backend + Web Studio)

From the project root (`Movie_Recommdation_system/`), launch Uvicorn:

```bash
uvicorn main:app --reload
```

- **KINO Web Studio:** `http://127.0.0.1:8000`
- **API Health Check:** `http://127.0.0.1:8000/health`
- **Swagger UI:** `http://127.0.0.1:8000/docs`

### 3 · Optional Standalone Frontend Server

If you want to serve the `web/` directory separately:

```bash
python -m http.server 5500 --directory web
```

Then open **`http://127.0.0.1:5500`** in your browser. Once connected, the topbar status pill automatically switches to **`FastAPI Live`**.

> [!TIP]
> Running the API on a different host or port? Click the **`FastAPI Live / Offline`** status pill in the top navigation bar to configure and test any custom FastAPI base URL (`localStorage` persisted).

---

## ◈ Studio Shortcuts & Browser Storage

<details>
<summary><strong>▸ Keyboard Shortcuts & Client Persistence Keys</strong></summary>

### Keyboard Shortcuts

| Key | Action |
| :--- | :--- |
| `/` or `Ctrl+K` / `Cmd+K` | Focus the movie search input |
| `↑` / `↓` | Navigate search suggestions dropdown |
| `Enter` | Query highlighted movie or submitted title |
| `Esc` | Close active modal, Watchlist drawer, or dropdown |

### `localStorage` Keys (`web/app.js`)

| Key | Purpose |
| :--- | :--- |
| `kino_api_base_v1` | Custom FastAPI server URL (`http://127.0.0.1:8000` default) |
| `kino_rec_limit_v1` | Selected recommendation count (`5`–`25`) |
| `kino_watchlist_v2` | Saved Watchlist film titles |
| `kino_history_v1` | Recent search & discovery history |
| `kino_added_v1` | Metadata cache for films added via the studio |
| `kino_wiki_v2` | Cached Wikipedia poster URLs, release years, and extracts |

</details>

---

## ◈ Author

<div align="left">

**Sujal Panchal** — Machine Learning & Python Developer

[![Email](https://img.shields.io/badge/Email-sujalpanchal257%40gmail.com-08090E?style=for-the-badge&logo=gmail&logoColor=F5B451)](mailto:sujalpanchal257@gmail.com)

</div>

---

## ◈ License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for complete terms and conditions.

---

<div align="center">
  <sub>Made with ♥ by <strong>Sujal Panchal</strong> · Powered by <strong>FastAPI</strong> · <strong>scikit-learn</strong> · <strong>NLTK</strong> · <strong>Pandas</strong> · <strong>SciPy</strong> · <strong>Vanilla JS</strong></sub>
</div>
