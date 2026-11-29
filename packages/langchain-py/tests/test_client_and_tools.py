"""Offline tests against a local mock HTTP server. Labeled seed/test."""
from __future__ import annotations

import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlparse, parse_qs

import pytest

from langchain_invar402.client import Invar402Client
from langchain_invar402.tools import get_invar402_tools


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):  # noqa: ARG002
        return

    def _send(self, code, obj):
        body = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        parsed = urlparse(self.path)
        q = parse_qs(parsed.query)
        if parsed.path == "/health":
            return self._send(200, {"ok": True, "service": "Invar402", "seed": "test"})
        if parsed.path == "/search":
            return self._send(200, {"count": 1, "q": q.get("q", [""])[0], "services": [{"id": 19}]})
        if parsed.path == "/recommend":
            return self._send(200, {"need": q.get("need", [""])[0], "count": 1, "services": [{"id": 19}]})
        if parsed.path == "/preview":
            return self._send(200, {"samples": 3})
        if parsed.path == "/leaderboard":
            return self._send(200, {"hosts": []})
        if parsed.path == "/check":
            return self._send(200, {"known": True, "id": 19})
        if parsed.path == "/trial":
            return self._send(200, {"message": "sign me", "address": q.get("address", [None])[0]})
        if parsed.path == "/verify":
            if self.headers.get("X-Invar402-Trial-Address") == "0xabc":
                return self._send(200, {"id": 19, "grade": "A", "trial": True})
            if self.headers.get("X-Paid") == "1":
                return self._send(200, {"id": 19, "grade": "A", "paid": True})
            return self._send(402, {"x402Version": 2, "error": "payment required", "accepts": [{"amount": "2000"}]})
        return self._send(404, {"error": "not_found"})


@pytest.fixture()
def base_url():
    server = HTTPServer(("127.0.0.1", 0), Handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield f"http://127.0.0.1:{server.server_address[1]}"
    finally:
        server.shutdown()
        server.server_close()


def test_client_free_and_no_autopay(base_url):
    calls = {"n": 0}

    def x402_fetch(url, init=None):
        calls["n"] += 1
        # unpaid path should never get here
        raise AssertionError("x402_fetch should not be called")

    client = Invar402Client(base_url=base_url, user_agent="langchain-invar402/0.1.0 (seed/test)")
    assert client.health()["body"]["ok"] is True
    assert client.search(q="btc")["body"]["services"][0]["id"] == 19
    assert client.recommend(need="btc-fees")["body"]["services"][0]["id"] == 19
    unpaid = client.verify(id=19)
    assert unpaid["paymentRequired"] is True
    assert unpaid["paid"] is False
    assert "never pays automatically" in unpaid["body"]["note"]
    assert unpaid["body"]["quote"]["accepts"][0]["amount"] == "2000"

    flagged = Invar402Client(base_url=base_url, x402_fetch=x402_fetch, user_agent="seed/test")
    still = flagged.verify(id=19)
    assert still["paymentRequired"] is True
    assert calls["n"] == 0

    def paying_fetch(url, init=None):
        calls["n"] += 1
        headers = dict((init or {}).get("headers") or {})
        headers["X-Paid"] = "1"
        # reuse unpaid urllib via a nested client-less request
        import urllib.request
        req = urllib.request.Request(url, headers={**headers, "Accept": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=10) as res:
                raw = res.read().decode()
                return res.status, raw
        except Exception as exc:  # pragma: no cover
            if hasattr(exc, "code"):
                return exc.code, exc.read().decode()
            raise

    opted = Invar402Client(
        base_url=base_url,
        pay_with_x402=True,
        x402_fetch=paying_fetch,
        user_agent="seed/test",
    )
    paid = opted.verify(id=19)
    assert calls["n"] == 1
    assert paid["paid"] is True
    assert paid["body"]["grade"] == "A"
    dumped = json.dumps(unpaid)
    assert "PRIVATE_KEY" not in dumped
    assert "WALLET_PRIVATE_KEY" not in dumped


def test_langchain_tools(base_url):
    tools = get_invar402_tools(base_url=base_url, user_agent="langchain-invar402/0.1.0 (seed/test)")
    names = [t.name for t in tools]
    assert names == [
        "invar402_search",
        "invar402_recommend",
        "invar402_preview",
        "invar402_leaderboard",
        "invar402_check",
        "invar402_trial",
        "invar402_verify",
    ]
    rec = json.loads(tools[1].invoke({"need": "btc-fees"}))
    assert rec["body"]["services"][0]["id"] == 19
    verify = json.loads(tools[-1].invoke({"id": 19}))
    assert verify["paymentRequired"] is True
    assert verify["paid"] is False
