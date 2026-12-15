import os

from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from model_utility import recommend, add_movie, find_existing_title

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
WEB_DIR = os.path.join(BASE_DIR, "web")

app = FastAPI(title="KINO Movie Recommendation API")

# Allow frontend connection
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class MovieInput(BaseModel):
    title: str
    overview: str
    tagline: str = ""
    genres: list[str] | str = []
    n: int = 10


@app.get("/health")
def health():
    return {
        "message": "KINO Movie Recommendation API is running"
    }


@app.get("/check-movie/{movie_name}")
def check_movie_exists(movie_name: str):
    matched = find_existing_title(movie_name)
    return {
        "exists": matched is not None,
        "matched_title": matched,
    }


@app.get("/recommend/{movie_name}")
def get_recommendations(
    movie_name: str,
    n: int = Query(10, ge=1, le=50),
):
    matched = find_existing_title(movie_name)
    if matched is None:
        return {
            "found": False,
            "message": "Movie not found",
            "recommendations": []
        }

    movies = recommend(matched, n=n)
    return {
        "found": True,
        "movie": matched,
        "count": len(movies),
        "recommendations": movies
    }


@app.post("/add-movie")
def create_movie(movie: MovieInput):
    # First verify the title is not already present
    existing = find_existing_title(movie.title)
    if existing is not None:
        return {
            "added": False,
            "exists": True,
            "matched_title": existing,
            "message": "Movie already exists"
        }

    success = add_movie(
        movie.title,
        movie.overview,
        tagline=movie.tagline,
        genres=movie.genres,
    )

    if not success:
        return {
            "added": False,
            "exists": False,
            "message": "Invalid movie title or overview"
        }

    count = max(1, min(int(movie.n), 50))
    return {
        "added": True,
        "exists": False,
        "message": "Movie added successfully",
        "movie": movie.title.strip(),
        "recommendations": recommend(movie.title.strip(), n=count)
    }


# Serve frontend studio after API routes so API endpoints keep priority
if os.path.isdir(WEB_DIR):
    app.mount("/", StaticFiles(directory=WEB_DIR, html=True), name="frontend")
