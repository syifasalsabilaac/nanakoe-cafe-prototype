"""
Layanan Gen AI NANAKOE (FastAPI).
Dokumentasi interaktif (Swagger/OpenAPI): http://localhost:8000/docs
Hanya dipanggil oleh backend (bukan langsung dari browser).
"""
import os
import time

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field, field_validator

from . import engine
from .knowledge import get_knowledge

API_KEY = os.getenv("AI_SERVICE_KEY", "")

app = FastAPI(
    title="NANAKOE AI Service",
    version="1.0.0",
    description="Chatbot Gen AI (RAG ringan + Gemini) dan klasifikasi intent untuk website NANAKOE Cafe & Pastry.",
)


def check_key(x_api_key: str | None = Header(default=None)):
    if API_KEY and x_api_key != API_KEY:
        raise HTTPException(status_code=401, detail="API key tidak valid")


class Turn(BaseModel):
    role: str = Field(pattern="^(user|assistant)$")
    content: str = Field(max_length=2000)


class ChatIn(BaseModel):
    message: str = Field(min_length=1, max_length=500, examples=["Rekomendasi minuman segar yang bukan kopi?"])
    history: list[Turn] = Field(default_factory=list, max_length=20)

    @field_validator("message")
    @classmethod
    def not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Pertanyaan kosong")
        return v.strip()


class ChatOut(BaseModel):
    answer: str
    intent: str
    confidence: float
    source: str = Field(description="gemini | fallback | rule")
    context_ids: list[str]
    suggestions: list[str]
    kb_source: str
    latency_ms: int


class IntentIn(BaseModel):
    text: str = Field(min_length=1, max_length=500)


@app.get("/health")
def health():
    kb = get_knowledge()
    return {"status": "ok", "model": engine._model["name"], "gemini": bool(engine.GEMINI_KEY), "gemini_model": engine.GEMINI_MODEL, "menu_items": len(kb.items), "kb_source": kb.source}


@app.post("/v1/chat", response_model=ChatOut, dependencies=[Depends(check_key)])
async def chat(body: ChatIn):
    t0 = time.perf_counter()
    out = await engine.answer(body.message, [t.model_dump() for t in body.history])
    return {**out, "latency_ms": int((time.perf_counter() - t0) * 1000)}


@app.post("/v1/intent", dependencies=[Depends(check_key)])
def intent(body: IntentIn):
    label, conf = engine.classify(body.text)
    return {"intent": label, "confidence": round(conf, 3)}
