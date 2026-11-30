"""Simple in-memory sliding-window rate limiter for authentication endpoints.

Limits are per client IP and per endpoint scope. State lives in process memory,
so limits are per worker process and reset on restart; a shared store (e.g.
Redis) would be needed for multi-instance deployments.
"""

import threading
import time
from collections import defaultdict, deque
from collections.abc import Callable

from fastapi import Request

from app.core.config import get_settings
from app.core.exceptions import RateLimitError

WINDOW_SECONDS = 60


class SlidingWindowLimiter:
    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def hit(self, key: str, limit: int, window: int = WINDOW_SECONDS) -> int | None:
        """Record a hit. Returns seconds to wait if the limit is exceeded, else None."""
        now = time.monotonic()
        with self._lock:
            hits = self._hits[key]
            while hits and hits[0] <= now - window:
                hits.popleft()
            if len(hits) >= limit:
                return max(1, int(window - (now - hits[0])) + 1)
            hits.append(now)
            return None

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


limiter = SlidingWindowLimiter()


def rate_limit(scope: str, multiplier: int = 1) -> Callable[[Request], None]:
    """FastAPI dependency factory limiting requests per client IP for ``scope``."""

    def dependency(request: Request) -> None:
        settings = get_settings()
        if not settings.rate_limit_enabled:
            return
        client_ip = request.client.host if request.client else "unknown"
        retry_after = limiter.hit(
            f"{scope}:{client_ip}", settings.auth_rate_limit_per_minute * multiplier
        )
        if retry_after is not None:
            raise RateLimitError(
                f"Too many requests. Try again in {retry_after} seconds.",
                headers={"Retry-After": str(retry_after)},
            )

    return dependency
