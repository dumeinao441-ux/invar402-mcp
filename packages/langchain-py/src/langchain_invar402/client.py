"""Invar402 HTTP client. Zero third-party dependencies.

Never holds a wallet or payment key. Never pays unless the developer
sets pay_with_x402=True AND passes a host-provided x402_fetch callable.
"""
from __future__ import annotations

import json
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Callable, Mapping, Optional

VERSION = "0.1.0"
DEFAULT_BASE = "https://invar402.com"

PAYMENT_NOTE = (
    "Payment required. This client never pays automatically and never stores keys. "
    "To settle a paid /verify or /services call, construct the client with "
    "pay_with_x402=True and a host-provided x402_fetch (for example a wrapper from "
    "the official x402 client). Alternatively, complete a 3-call weekly trial at /trial "
    "and pass trial_address plus trial_signature."
)

FetchFn = Callable[..., Any]


def _trim_base(url: str | None) -> str:
    return str(url or DEFAULT_BASE).rstrip("/")


def _is_payment_required(status: int, body: Any) -> bool:
    return status == 402 or (
        isinstance(body, dict) and (body.get("error") == "payment required" or bool(body.get("x402Version")))
    )


def _qs(params: Optional[Mapping[str, Any]]) -> str:
    items = []
    for k, v in (params or {}).items():
        if v is None or v == "":
            continue
        items.append((k, str(v)))
    return "?" + urllib.parse.urlencode(items) if items else ""


class Invar402Client:
    def __init__(
        self,
        base_url: str = DEFAULT_BASE,
        user_agent: str | None = None,
        pay_with_x402: bool = False,
        x402_fetch: FetchFn | None = None,
        trial_address: str | None = None,
        trial_signature: str | None = None,
    ) -> None:
        self.base_url = _trim_base(base_url)
        self.user_agent = user_agent or f"invar402-client-py/{VERSION}"
        self.pay_with_x402 = pay_with_x402 is True
        self.x402_fetch = x402_fetch if callable(x402_fetch) else None
        self.trial_address = trial_address
        self.trial_signature = trial_signature

    def can_pay(self) -> bool:
        return self.pay_with_x402 is True and callable(self.x402_fetch)

    def payment_block_reason(self) -> str:
        if self.pay_with_x402 is True and self.x402_fetch is None:
            return (
                "pay_with_x402 is True, but no x402_fetch was provided. "
                "This client will not construct a payer from a wallet or private key; "
                "pass a host-provided x402 fetch wrapper."
            )
        if self.x402_fetch is not None and self.pay_with_x402 is not True:
            return (
                "An x402_fetch wrapper was provided, but pay_with_x402 is False. "
                "Both are required before this client will pay."
            )
        return "This client is not configured to pay. Pass pay_with_x402=True and x402_fetch, or use a trial token."

    def request(
        self,
        path: str,
        method: str = "GET",
        query: Optional[Mapping[str, Any]] = None,
        body: Any = None,
        headers: Optional[Mapping[str, str]] = None,
        pay: Optional[bool] = None,
        attach_trial: bool = True,
    ) -> dict[str, Any]:
        url = self.base_url + path + _qs(query)
        on_paid_route = path.rstrip("/").endswith(("/verify", "/services"))
        want_pay = pay is True or (pay is not False and on_paid_route and (self.can_pay() or self.pay_with_x402 is True))
        use_pay = want_pay and self.can_pay()

        req_headers = {
            "User-Agent": self.user_agent,
            "Accept": "application/json",
            **(dict(headers) if headers else {}),
        }
        if attach_trial and self.trial_address and self.trial_signature:
            req_headers["X-Invar402-Trial-Address"] = self.trial_address
            req_headers["X-Invar402-Trial-Signature"] = self.trial_signature

        data = None
        if body is not None and method.upper() not in {"GET", "HEAD"}:
            req_headers["Content-Type"] = req_headers.get("Content-Type", "application/json")
            data = body if isinstance(body, (bytes, bytearray)) else json.dumps(body).encode("utf-8")

        if use_pay:
            # Host wrapper may be a fetch-like callable (url, init) or a requests-like callable.
            result = self._call_x402_fetch(url, method=method, headers=req_headers, data=data)
            status, parsed = result
        else:
            status, parsed = self._call_urllib(url, method=method, headers=req_headers, data=data)

        payment_required = _is_payment_required(status, parsed)
        out: dict[str, Any] = {
            "status": status,
            "paymentRequired": payment_required,
            "paid": bool(use_pay and not payment_required and status < 400),
            "url": url,
            "body": parsed,
        }
        if payment_required and not use_pay:
            note = f"{PAYMENT_NOTE} ({self.payment_block_reason()})" if want_pay and not self.can_pay() else PAYMENT_NOTE
            out["body"] = {"note": note, "quote": parsed, "url": url}
        return out

    def _call_urllib(self, url: str, method: str, headers: dict[str, str], data: bytes | None) -> tuple[int, Any]:
        req = urllib.request.Request(url, data=data, headers=headers, method=method.upper())
        try:
            with urllib.request.urlopen(req, timeout=30) as res:
                raw = res.read().decode("utf-8", "replace")
                status = int(getattr(res, "status", 200))
        except urllib.error.HTTPError as exc:
            raw = exc.read().decode("utf-8", "replace")
            status = int(exc.code)
        try:
            parsed: Any = json.loads(raw) if raw else {}
        except json.JSONDecodeError:
            parsed = {"raw": raw[:2000]}
        return status, parsed

    def _call_x402_fetch(self, url: str, method: str, headers: dict[str, str], data: bytes | None) -> tuple[int, Any]:
        assert self.x402_fetch is not None
        try:
            res = self.x402_fetch(url, {"method": method.upper(), "headers": headers, "body": data})
        except TypeError:
            res = self.x402_fetch(url, method=method.upper(), headers=headers, data=data)
        # Support a fetch Response, a requests.Response, or a (status, body) tuple.
        if isinstance(res, tuple) and len(res) == 2:
            status, body = res
            if isinstance(body, (bytes, bytearray, str)):
                raw = body.decode("utf-8", "replace") if isinstance(body, (bytes, bytearray)) else body
                try:
                    return int(status), json.loads(raw) if raw else {}
                except json.JSONDecodeError:
                    return int(status), {"raw": raw[:2000]}
            return int(status), body
        status = int(getattr(res, "status", None) or getattr(res, "status_code", 200))
        if hasattr(res, "json") and callable(res.json):
            try:
                return status, res.json()
            except Exception:
                pass
        text_fn = getattr(res, "text", None)
        if callable(text_fn):
            raw = text_fn()
            if hasattr(raw, "__await__"):
                raise TypeError("async x402_fetch is not supported in the Python client")
        else:
            raw = text_fn if isinstance(text_fn, str) else (res.read() if hasattr(res, "read") else "")
            if isinstance(raw, (bytes, bytearray)):
                raw = raw.decode("utf-8", "replace")
        try:
            return status, json.loads(raw) if raw else {}
        except json.JSONDecodeError:
            return status, {"raw": str(raw)[:2000]}

    def health(self) -> dict[str, Any]:
        return self.request("/health")

    def check(self, id: int | str | None = None, url: str | None = None) -> dict[str, Any]:
        if id is None and not url:
            return {
                "status": 400,
                "paymentRequired": False,
                "paid": False,
                "url": self.base_url + "/check",
                "body": {"error": "pass id or url"},
            }
        return self.request("/check", query={"id": id, "url": url})

    def search(self, q: str, limit: int | None = None) -> dict[str, Any]:
        return self.request("/search", query={"q": q, "limit": limit})

    def recommend(self, need: str, limit: int | None = None) -> dict[str, Any]:
        return self.request("/recommend", query={"need": need, "limit": limit})

    def preview(self) -> dict[str, Any]:
        return self.request("/preview")

    def leaderboard(self, limit: int | None = None, offset: int | None = None) -> dict[str, Any]:
        return self.request("/leaderboard", query={"limit": limit, "offset": offset})

    def trial(self, address: str | None = None) -> dict[str, Any]:
        return self.request("/trial", query={"address": address})

    def start_trial(self, address: str, signature: str) -> dict[str, Any]:
        if not address or not signature:
            return {
                "status": 400,
                "paymentRequired": False,
                "paid": False,
                "url": self.base_url + "/trial",
                "body": {"error": "pass address and signature"},
            }
        return self.request(
            "/trial",
            method="POST",
            body={"address": address, "signature": signature},
            attach_trial=False,
            pay=False,
        )

    def verify(self, id: int | str | None = None, url: str | None = None, pay: Optional[bool] = None) -> dict[str, Any]:
        if id is None and not url:
            return {
                "status": 400,
                "paymentRequired": False,
                "paid": False,
                "url": self.base_url + "/verify",
                "body": {"error": "pass id or url"},
            }
        return self.request("/verify", query={"id": id, "url": url}, pay=pay)

    def services(
        self,
        category: str | None = None,
        level: str | None = None,
        q: str | None = None,
        limit: int | None = None,
        pay: Optional[bool] = None,
    ) -> dict[str, Any]:
        return self.request("/services", query={"category": category, "level": level, "q": q, "limit": limit}, pay=pay)


def create_invar402_client(**kwargs: Any) -> Invar402Client:
    return Invar402Client(**kwargs)
