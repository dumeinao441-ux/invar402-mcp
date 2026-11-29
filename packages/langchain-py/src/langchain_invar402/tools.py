"""LangChain tool factory for Invar402."""
from __future__ import annotations

import json
from typing import Any, Optional

from .client import FetchFn, Invar402Client

try:
    from langchain_core.tools import StructuredTool
except ImportError:  # pragma: no cover - optional during unit tests of the client
    try:
        from langchain.tools import StructuredTool  # type: ignore
    except ImportError as exc:  # pragma: no cover
        raise ImportError(
            "langchain-invar402 requires langchain-core (or langchain). "
            "Install with: pip install langchain-invar402"
        ) from exc


def _text(result: dict[str, Any]) -> str:
    return json.dumps(result, indent=2)


def get_invar402_tools(
    client: Invar402Client | None = None,
    *,
    base_url: str | None = None,
    user_agent: str | None = None,
    pay_with_x402: bool = False,
    x402_fetch: FetchFn | None = None,
    trial_address: str | None = None,
    trial_signature: str | None = None,
) -> list[Any]:
    """Return LangChain tools for Invar402 free routes and unpaid /verify.

    Payment is never automatic. Pass pay_with_x402=True and a host-provided
    x402_fetch to allow /verify to settle $0.002 USDC on Base.
    """
    client = client or Invar402Client(
        base_url=base_url or "https://invar402.com",
        user_agent=user_agent or "langchain-invar402/0.1.0",
        pay_with_x402=pay_with_x402,
        x402_fetch=x402_fetch,
        trial_address=trial_address,
        trial_signature=trial_signature,
    )

    def search(q: str, limit: Optional[int] = None) -> str:
        """Free keyword search over the Invar402 rated catalog of x402 data APIs."""
        return _text(client.search(q=q, limit=limit))

    def recommend(need: str, limit: Optional[int] = None) -> str:
        """Free need-based Invar402 recommendations. Example need: btc-fees."""
        return _text(client.recommend(need=need, limit=limit))

    def preview() -> str:
        """Free sample of three Invar402 /verify reports in the paid shape."""
        return _text(client.preview())

    def leaderboard(limit: Optional[int] = None, offset: Optional[int] = None) -> str:
        """Free host-level mean Invar402 scores. Informational, not a 24-hour SLA."""
        return _text(client.leaderboard(limit=limit, offset=offset))

    def check(id: Optional[int] = None, url: Optional[str] = None) -> str:
        """Free coarse pre-check for one x402 service by id or url. No trust score."""
        return _text(client.check(id=id, url=url))

    def trial(address: Optional[str] = None) -> str:
        """Get the free weekly trial challenge (3 /verify calls). Does not sign or pay."""
        return _text(client.trial(address=address))

    def verify(id: Optional[int] = None, url: Optional[str] = None, pay: Optional[bool] = None) -> str:
        """Look up a paid-delivery trust record. Does not pay unless the client was opted in."""
        return _text(client.verify(id=id, url=url, pay=pay))

    return [
        StructuredTool.from_function(search, name="invar402_search"),
        StructuredTool.from_function(recommend, name="invar402_recommend"),
        StructuredTool.from_function(preview, name="invar402_preview"),
        StructuredTool.from_function(leaderboard, name="invar402_leaderboard"),
        StructuredTool.from_function(check, name="invar402_check"),
        StructuredTool.from_function(trial, name="invar402_trial"),
        StructuredTool.from_function(verify, name="invar402_verify"),
    ]
