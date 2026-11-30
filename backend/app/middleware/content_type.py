"""Reject API requests whose body is not JSON with 415 Unsupported Media Type.

Applies only to POST/PUT/PATCH requests under the API prefix that actually send
a body. Requests without a body (e.g. PATCH /notifications/read-all) pass.
"""

import json

from starlette.types import ASGIApp, Receive, Scope, Send

from app.core.responses import error_payload

BODY_METHODS = {"POST", "PUT", "PATCH"}


class JSONContentTypeMiddleware:
    def __init__(self, app: ASGIApp, path_prefix: str) -> None:
        self.app = app
        self.path_prefix = path_prefix

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if (
            scope["type"] == "http"
            and scope["method"] in BODY_METHODS
            and scope["path"].startswith(self.path_prefix)
        ):
            headers = {k.lower(): v for k, v in scope.get("headers", [])}
            has_body = (
                int(headers.get(b"content-length", b"0") or 0) > 0
                or b"transfer-encoding" in headers
            )
            content_type = headers.get(b"content-type", b"").decode("latin-1").lower()
            media_type = content_type.split(";")[0].strip()
            if has_body and media_type != "application/json":
                body = json.dumps(
                    error_payload(
                        "Unsupported media type. Use 'Content-Type: application/json'.",
                        "UNSUPPORTED_MEDIA_TYPE",
                    )
                ).encode()
                await send(
                    {
                        "type": "http.response.start",
                        "status": 415,
                        "headers": [
                            (b"content-type", b"application/json"),
                            (b"content-length", str(len(body)).encode()),
                        ],
                    }
                )
                await send({"type": "http.response.body", "body": body})
                return
        await self.app(scope, receive, send)
