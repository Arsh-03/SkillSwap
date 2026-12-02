from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app.api.v1.routes import router as v1_router
from app.core.config import settings
from app.core.exceptions import APIError
from app.db.database import AsyncSessionLocal, engine, init_db_and_seed
from app.schemas.schemas import HealthResponse
from app.services.gemini_pool import contract_pool, voice_pool


@asynccontextmanager
async def lifespan(_: FastAPI):
    await init_db_and_seed()
    try:
        yield
    finally:
        await engine.dispose()


app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_origin_regex=r"https://.*\.netlify\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(APIError)
async def api_error_handler(_: Request, exc: APIError) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": exc.detail, "code": exc.code},
    )


@app.exception_handler(HTTPException)
async def http_exception_handler(_: Request, exc: HTTPException) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": str(exc.detail), "code": f"HTTP_{exc.status_code}"},
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
    return JSONResponse(
        status_code=422,
        content={"detail": str(exc.errors()), "code": "VALIDATION_ERROR"},
    )


@app.get("/health", response_model=HealthResponse, tags=["health"])
async def health_check() -> HealthResponse:
    """Healthcheck, DB readiness & AI key pool status."""
    async with AsyncSessionLocal() as session:
        await session.execute(text("SELECT 1"))
    return HealthResponse(
        status="ok",
        database="connected",
        ai_pools={
            "voice": voice_pool.pool_status(),
            "contract": contract_pool.pool_status(),
        },
    )


app.include_router(v1_router, prefix=settings.API_V1_PREFIX, tags=["v1"])
