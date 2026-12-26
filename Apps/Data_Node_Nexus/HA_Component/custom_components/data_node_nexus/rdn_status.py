"""RDN and LDN status reports — ``mc/{kind}/status/{id}/pb`` → RdnStatus fields.

Reports are protobuf only, as defined by docs/rdn_status.proto (copied from the
firmware repo).
"""
from __future__ import annotations

from typing import Any

from custom_components.shared_libraries.mc_codec import WIRE_MAGIC, decode_message


def parse_rdn_status(payload: bytes | str) -> dict[str, Any] | None:
    """Return the decoded report, or None if it is not an RdnStatus.

    Takes the plain encoded message, or one with the fabric's ``MC\\x01`` prefix.
    """
    if isinstance(payload, str):
        return None
    if not payload.startswith(WIRE_MAGIC):
        payload = WIRE_MAGIC + payload
    try:
        report = decode_message(payload, "RdnStatus", fill_defaults=True)
    except ValueError:  # truncated or mistyped, UnicodeDecodeError included
        return None
    # Plain protobuf has no signature, so stray bytes can decode to nothing.
    # Every real report names its node (2 to 99).
    return report if report["node_id"] else None
