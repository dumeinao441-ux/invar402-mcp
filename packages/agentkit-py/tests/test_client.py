"""Offline client tests. Labeled seed/test."""
from __future__ import annotations

import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlparse, parse_qs

import pytest

from invar402_agentkit.client import Invar402Client


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):  # noqa: ARG002
        return

    def _send(self, code, obj):
        body = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        parsed = urlparse(self.path)
        q = parse_qs(parsed.query)
        if parsed.path == "/recommend":
            return self._send(200, {"need": q.get("need", [""])[0], "services": [{"id": 19}]})
        if parsed.path == "/verify":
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


def test_no_autopay(base_url):
    calls = {"n": 0}

    def x402_fetch(*args, **kwargs):
        calls["n"] += 1
        raise AssertionError("should not pay")

    client = Invar402Client(base_url=base_url, user_agent="invar402-agentkit-py/0.1.0 (seed/test)")
    unpaid = client.verify(id=19)
    assert unpaid["paymentRequired"] is True
    assert unpaid["paid"] is False
    flagged = Invar402Client(base_url=base_url, x402_fetch=x402_fetch)
    assert flagged.verify(id=19)["paid"] is False
    assert calls["n"] == 0
