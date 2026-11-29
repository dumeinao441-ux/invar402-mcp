"""Live free-route smoke test. Labeled seed/test. Never pays."""
import os

import pytest

from langchain_invar402.client import Invar402Client

pytestmark = pytest.mark.live


@pytest.mark.skipif(os.environ.get("INVAR402_LIVE") == "0", reason="live smoke disabled")
def test_live_free_routes():
    client = Invar402Client(user_agent="langchain-invar402/0.1.0 (seed/test live-smoke)")
    health = client.health()
    assert health["status"] == 200
    assert health["body"]["service"] == "Invar402"
    rec = client.recommend(need="btc-fees", limit=1)
    assert rec["status"] == 200
    assert rec["body"]["count"] >= 1
    unpaid = client.verify(id=rec["body"]["services"][0]["id"])
    assert unpaid["paymentRequired"] is True
    assert unpaid["paid"] is False
    assert "quote" in unpaid["body"]
