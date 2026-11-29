"""Coinbase AgentKit action provider for Invar402.

The AgentKit wallet is not used to pay. Paid /verify requires both
pay_with_x402=True and a host-provided x402_fetch wrapper.
"""
from __future__ import annotations

import json
from typing import Any, Optional

from pydantic import BaseModel, Field

from .client import FetchFn, Invar402Client

try:
    from coinbase_agentkit import ActionProvider, create_action
    from coinbase_agentkit.network import Network
except ImportError as exc:  # pragma: no cover
    raise ImportError(
        "invar402-agentkit requires coinbase-agentkit. "
        "Install with: pip install invar402-agentkit"
    ) from exc


def _text(result: dict[str, Any]) -> str:
    return json.dumps(result, indent=2)


class SearchSchema(BaseModel):
    q: str = Field(..., description="Keyword query over the rated Invar402 catalog")
    limit: Optional[int] = Field(None, description="Max results, 1-25")


class RecommendSchema(BaseModel):
    need: str = Field(..., description="Need to satisfy, for example btc-fees")
    limit: Optional[int] = Field(None, description="Max results, 1-10")


class CheckSchema(BaseModel):
    id: Optional[int] = Field(None, description="Invar402 service id")
    url: Optional[str] = Field(None, description="Service URL")


class LeaderboardSchema(BaseModel):
    limit: Optional[int] = Field(None)
    offset: Optional[int] = Field(None)


class EmptySchema(BaseModel):
    pass


class TrialSchema(BaseModel):
    address: Optional[str] = Field(None, description="0x wallet address to bind the weekly trial to")


class VerifySchema(BaseModel):
    id: Optional[int] = Field(None, description="Invar402 service id")
    url: Optional[str] = Field(None, description="Service URL")
    pay: Optional[bool] = Field(
        None,
        description="Attempt payment only if the provider was constructed with pay_with_x402 and x402_fetch.",
    )


class Invar402ActionProvider(ActionProvider):
    def __init__(
        self,
        *,
        base_url: str | None = None,
        user_agent: str | None = None,
        pay_with_x402: bool = False,
        x402_fetch: FetchFn | None = None,
        trial_address: str | None = None,
        trial_signature: str | None = None,
        client: Invar402Client | None = None,
    ) -> None:
        super().__init__("invar402", [])
        self.client = client or Invar402Client(
            base_url=base_url or "https://invar402.com",
            user_agent=user_agent or "invar402-agentkit-py/0.1.0",
            pay_with_x402=pay_with_x402,
            x402_fetch=x402_fetch,
            trial_address=trial_address,
            trial_signature=trial_signature,
        )

    def supports_network(self, network: Network) -> bool:  # noqa: ARG002
        return True

    @create_action(
        name="invar402_search",
        description="Free keyword search over the Invar402 rated catalog of x402 data APIs.",
        schema=SearchSchema,
    )
    def search(self, args: dict[str, Any]) -> str:
        return _text(self.client.search(q=args["q"], limit=args.get("limit")))

    @create_action(
        name="invar402_recommend",
        description="Free need-based Invar402 recommendations. Example need: btc-fees.",
        schema=RecommendSchema,
    )
    def recommend(self, args: dict[str, Any]) -> str:
        return _text(self.client.recommend(need=args["need"], limit=args.get("limit")))

    @create_action(
        name="invar402_preview",
        description="Free sample of three Invar402 /verify reports in the paid shape.",
        schema=EmptySchema,
    )
    def preview(self, args: dict[str, Any]) -> str:  # noqa: ARG002
        return _text(self.client.preview())

    @create_action(
        name="invar402_leaderboard",
        description="Free host-level mean Invar402 scores. Informational, not a 24-hour SLA.",
        schema=LeaderboardSchema,
    )
    def leaderboard(self, args: dict[str, Any]) -> str:
        return _text(self.client.leaderboard(limit=args.get("limit"), offset=args.get("offset")))

    @create_action(
        name="invar402_check",
        description="Free coarse pre-check for one x402 service by id or url. No trust score.",
        schema=CheckSchema,
    )
    def check(self, args: dict[str, Any]) -> str:
        return _text(self.client.check(id=args.get("id"), url=args.get("url")))

    @create_action(
        name="invar402_trial",
        description="Get the free weekly trial challenge (3 /verify calls). Does not sign or pay. Does not use the AgentKit wallet.",
        schema=TrialSchema,
    )
    def trial(self, args: dict[str, Any]) -> str:
        return _text(self.client.trial(address=args.get("address")))

    @create_action(
        name="invar402_verify",
        description=(
            "Look up an Invar402 paid-delivery trust record by id or url. By default this does not pay: "
            "it returns the $0.002 USDC x402 quote on Base. It settles a payment only if the provider "
            "was constructed with pay_with_x402=True and a host-provided x402_fetch. "
            "The AgentKit wallet is never used to pay."
        ),
        schema=VerifySchema,
    )
    def verify(self, args: dict[str, Any]) -> str:
        return _text(self.client.verify(id=args.get("id"), url=args.get("url"), pay=args.get("pay")))


def invar402_action_provider(**kwargs: Any) -> Invar402ActionProvider:
    return Invar402ActionProvider(**kwargs)
