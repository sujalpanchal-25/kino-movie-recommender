
import os
import pickle
import re

import pandas as pd
from scipy.sparse import vstack
from sklearn.metrics.pairwise import linear_kernel

import nltk
from nltk.corpus import stopwords
from nltk.stem import WordNetLemmatizer


# ==========================================
# BASE DIRECTORY
# ==========================================

BASE_DIR = os.path.dirname(os.path.abspath(__file__))


# ==========================================
# NLTK SETUP
# ==========================================

try:
    stop_words = set(stopwords.words("english"))
except LookupError:
    nltk.download("stopwords")
    stop_words = set(stopwords.words("english"))

try:
    lemmatizer = WordNetLemmatizer()
    lemmatizer.lemmatize("movies")
except LookupError:
    nltk.download("wordnet")
    lemmatizer = WordNetLemmatizer()


# ==========================================
# LOAD SAVED MODELS
# ==========================================

df = pd.read_pickle(os.path.join(BASE_DIR, "df.pkl"))

with open(os.path.join(BASE_DIR, "indices.pkl"), "rb") as f:
    indices = pickle.load(f)

with open(os.path.join(BASE_DIR, "tfidf.pkl"), "rb") as f:
    tfidf = pickle.load(f)

with open(os.path.join(BASE_DIR, "tfidf_matrix.pkl"), "rb") as f:
    tfidf_matrix = pickle.load(f)

print("All models loaded successfully!")


def _normalize_title(title: str) -> str:
    return " ".join(str(title or "").split()).lower()


_NORM_TITLE_MAP = {}
for _t in df["title"]:
    _norm = _normalize_title(_t)
    if _norm and _norm not in _NORM_TITLE_MAP:
        _NORM_TITLE_MAP[_norm] = str(_t)


def find_existing_title(title: str):
    """Return canonical title if already present (exact or case/whitespace-insensitive), else None."""
    cleaned = " ".join(str(title or "").split())
    if not cleaned:
        return None
    if cleaned in indices:
        return cleaned
    return _NORM_TITLE_MAP.get(_normalize_title(cleaned))


# ==========================================
# TEXT PREPROCESSING
# ==========================================

def preprocess_text(text):

    text = str(text).lower()

    text = re.sub(r"[^a-zA-Z0-9\s]", " ", text)

    words = text.split()

    cleaned_words = [
        lemmatizer.lemmatize(word)
        for word in words
        if word not in stop_words
    ]

    return " ".join(cleaned_words)


# ==========================================
# SAVE UPDATED MODELS
# ==========================================

def save_models():

    df.to_pickle(os.path.join(BASE_DIR, "df.pkl"))

    with open(os.path.join(BASE_DIR, "indices.pkl"), "wb") as f:
        pickle.dump(indices, f)

    with open(os.path.join(BASE_DIR, "tfidf_matrix.pkl"), "wb") as f:
        pickle.dump(tfidf_matrix, f)


# ==========================================
# ADD NEW MOVIE
# ==========================================

def add_movie(title, overview, tagline="", genres=None):

    global df, indices, tfidf_matrix

    title = " ".join(str(title or "").split())
    overview = str(overview or "").strip()
    tagline = str(tagline or "").strip()

    if not title or not overview:
        return False

    if genres is None:
        genres = []

    # Convert genres into text
    if isinstance(genres, list):
        genre_text = " ".join(map(str, genres)).strip()
    else:
        genre_text = str(genres).strip()

    # First check duplicate movie (case- and whitespace-insensitive)
    if find_existing_title(title) is not None:
        return False

    # Prepare movie data
    new_movie = {
        "title": title,
        "overview": overview,
        "genres": genre_text,
        "tagline": tagline,
        "vote_average": 0.0,
        "popularity": 0.0
    }

    # Create tags
    new_movie["tags"] = preprocess_text(
        f"{overview} {tagline} {genre_text}"
    )

    # Convert text into TF-IDF vector
    new_vector = tfidf.transform([new_movie["tags"]])

    # Append vector to existing matrix
    tfidf_matrix = vstack([
        tfidf_matrix,
        new_vector
    ]).tocsr()

    # Add movie to DataFrame
    new_index = len(df)

    df.loc[new_index, list(new_movie.keys())] = list(
        new_movie.values()
    )

    # Update indices (supports both Series and dictionary)
    if isinstance(indices, pd.Series):
        indices.loc[title] = new_index
    else:
        indices[title] = new_index

    # Update lookup map and save updated files
    _NORM_TITLE_MAP[_normalize_title(title)] = title
    save_models()

    print(f"Movie added successfully: {title}")

    return True


# ==========================================
# RECOMMEND MOVIES
# ==========================================

def recommend(title, n=10):

    matched_title = find_existing_title(title)
    if matched_title is None:
        return []

    n = max(1, min(int(n), 50))
    idx = indices[matched_title]

    # Handle duplicate index values in a Series
    if isinstance(idx, pd.Series):
        idx = idx.iloc[0]

    idx = int(idx)

    # Calculate cosine similarity
    scores = linear_kernel(
        tfidf_matrix[idx],
        tfidf_matrix
    ).flatten()

    # Get top similar movie indices
    similar_idx = scores.argsort()[::-1]

    # Exclude the selected movie itself
    similar_idx = [
        i for i in similar_idx
        if i != idx
    ][:n]

    return df["title"].iloc[similar_idx].tolist()


# ==========================================
# TEST
# ==========================================

if __name__ == "__main__":

    print("\nTesting recommendation system...")

    movie_name = df["title"].iloc[0]

    print("Selected movie:", movie_name)

    print("Recommendations:")
    print(recommend(movie_name))
