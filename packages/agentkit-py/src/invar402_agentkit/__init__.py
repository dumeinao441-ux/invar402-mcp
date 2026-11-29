"""Coinbase AgentKit (Python) action provider for Invar402."""

from .client import Invar402Client, create_invar402_client

try:
    from .provider import Invar402ActionProvider, invar402_action_provider
except ImportError:  # pragma: no cover - coinbase-agentkit or one of its extras may be missing
    Invar402ActionProvider = None  # type: ignore
    invar402_action_provider = None  # type: ignore

__all__ = [
    "Invar402Client",
    "Invar402ActionProvider",
    "create_invar402_client",
    "invar402_action_provider",
]
__version__ = "0.1.0"
