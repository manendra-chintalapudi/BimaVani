"""Vercel entry point. No request depends on a previous function invocation."""
from urllib.parse import parse_qs
from server import app as backend

async def app(scope, receive, send):
    if scope["type"] == "http":
        route = parse_qs(scope.get("query_string", b"").decode()).get("route", [""])[0]
        if route in {"config", "upload", "chat", "transcribe", "speak"}:
            path = "/api/" + route
            scope = {**scope, "path": path, "raw_path": path.encode()}
    await backend(scope, receive, send)
