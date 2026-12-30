"""Optional same-origin, loopback-only edition of ResumeMatch."""

from typing import Annotated

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .related import ROOT, related_examples

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])
MAX_BODY = 256 * 1024
Excerpt = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=420)]


class Comparison(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    requirements: list[Excerpt] = Field(min_length=1, max_length=32)
    examples: list[Excerpt] = Field(min_length=1, max_length=100)
    excluded: list[int | None] = Field(min_length=1, max_length=32)

    @model_validator(mode="after")
    def valid_indices(self):
        if len(self.requirements) != len(self.excluded):
            raise ValueError("Each requirement needs one exclusion")
        if any(i is not None and not 0 <= i < len(self.examples) for i in self.excluded):
            raise ValueError("Unknown example")
        return self


@app.middleware("http")
async def local_requests(request: Request, call_next):
    if request.method == "POST":
        origin = request.headers.get("origin")
        if origin is not None and origin != str(request.base_url).rstrip("/"):
            return JSONResponse({"error": "Use the local app."}, status_code=403)
        if request.headers.get("content-type", "").partition(";")[0].strip() != "application/json":
            return JSONResponse({"error": "Expected JSON."}, status_code=415)
        size = request.headers.get("content-length", "")
        if not size.isdecimal() or len(size) > 6 or int(size) > MAX_BODY:
            return JSONResponse({"error": "Check the excerpt size."}, status_code=413)
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Content-Security-Policy"] = "frame-ancestors 'none'; base-uri 'none'; object-src 'none'"
    return response


@app.exception_handler(RequestValidationError)
async def invalid_excerpts(_request: Request, _exc: RequestValidationError):
    # FastAPI's default validation body may echo the text that failed validation.
    return JSONResponse({"error": "Check the selected excerpts."}, status_code=422)


@app.get("/", response_class=HTMLResponse)
@app.get("/index.html", response_class=HTMLResponse)
def home():
    page = (ROOT / "index.html").read_text(encoding="utf-8")
    return page.replace("</head>", '<meta name="resumematch-local" content="python"></head>', 1)


@app.get("/career-tools.json")
def career_tools():
    return FileResponse(ROOT / "career-tools.json", media_type="application/json")


@app.get("/pdf-reader.json")
def pdf_reader():
    return FileResponse(ROOT / "pdf-reader.json", media_type="application/json")


@app.get("/firebase.web.json")
def device_only():
    return {}


@app.get("/api/health")
def health():
    return {"status": "ok", "mode": "local-python"}


@app.post("/api/related-experience")
def compare(payload: Comparison):
    return {"matches": related_examples(payload.requirements, payload.examples, payload.excluded)}
