"""Provider tests, skipped if coinbase-agentkit is not installed. Labeled seed/test."""
from __future__ import annotations

import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlparse, parse_qs

import pytest

pytest.importorskip("coinbase_agentkit")

from invar402_agentkit import invar402_action_provider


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
            return self._send(402, {"x402Version": 2, "error": "payment required"})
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


def test_provider_unpaid_verify(base_url):
    provider = invar402_action_provider(base_url=base_url, user_agent="invar402-agentkit-py/0.1.0 (seed/test)")
    rec = json.loads(provider.recommend({"need": "btc-fees"}))
    assert rec["body"]["services"][0]["id"] == 19
    verify = json.loads(provider.verify({"id": 19}))
    assert verify["paymentRequired"] is True
    assert verify["paid"] is False
    assert "never pays automatically" in verify["body"]["note"]
    assert provider.supports_network(None) is True
