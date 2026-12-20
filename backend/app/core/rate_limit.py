"""In-process sliding-window rate limiting.

Small deployments run as a single FastAPI process (see AGENT.md: no
broker/worker), so an in-memory limiter is enough. Counters are keyed per
client IP (unauthenticated routes) or per user id (authenticated, LLM-backed
routes) and reset automatically as the window slides.

For multi-worker/multi-instance deployments swap ``SlidingWindowLimiter`` for
a Redis-backed implementation behind the same ``check`` interface.
"""

import threading
import time
from collections import deque
from typing import Callable

from fastapi import Depends, HTTPException, Request, status

from app.api.deps import get_current_user
from app.config import settings
from app.models.database import User

WINDOW_SECONDS = 60
_MAX_KEYS = 10_000  # opportunistic cleanup bound


class SlidingWindowLimiter:
    """Thread-safe fixed-window-per-key hit counter."""

    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def check(self, key: str, limit: int, window: int = WINDOW_SECONDS) -> float | None:
        """Record one hit.

        Returns ``None`` when allowed, or the seconds until the oldest hit
        leaves the window when the limit is exceeded (hit not recorded).
        """
        now = time.monotonic()
        with self._lock:
            if len(self._hits) > _MAX_KEYS:
                self._prune(now, window)
            hits = self._hits.setdefault(key, deque())
            while hits and hits[0] <= now - window:
                hits.popleft()
            if len(hits) >= limit:
                return window - (now - hits[0])
            hits.append(now)
            return None

    def reset(self, key: str | None = None) -> None:
        with self._lock:
            if key is None:
                self._hits.clear()
            else:
                self._hits.pop(key, None)

    def _prune(self, now: float, window: int) -> None:
        stale = [k for k, v in self._hits.items() if not v or v[-1] <= now - window]
        for k in stale:
            del self._hits[k]


limiter = SlidingWindowLimiter()


def _client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def _enforce(key: str, limit: int) -> None:
    retry_after = limiter.check(key, limit)
    if retry_after is not None:
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "Terlalu banyak permintaan. Coba lagi sebentar lagi.",
            headers={"Retry-After": str(max(1, int(retry_after)))},
        )


def rate_limit_ip(bucket: str, limit_getter: Callable[[], int]):
    """Dependency: limit an unauthenticated route per client IP."""

    def _dependency(request: Request) -> None:
        _enforce(f"{bucket}:ip:{_client_ip(request)}", limit_getter())

    return Depends(_dependency)


def rate_limit_user(bucket: str, limit_getter: Callable[[], int]):
    """Dependency: limit an authenticated route per user id."""

    def _dependency(user: User = Depends(get_current_user)) -> None:
        _enforce(f"{bucket}:user:{user.id}", limit_getter())

    return Depends(_dependency)
