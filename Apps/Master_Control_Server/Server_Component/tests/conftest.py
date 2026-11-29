"""Pytest configuration for Master Control Server tests.

Run pytest from Apps/Master_Control_Server/Server_Component/ so the
package root is importable.

    cd Apps/Master_Control_Server/Server_Component
    pytest
"""
import sys
from pathlib import Path

# Make the Server_Component package importable.
_root = Path(__file__).parent.parent
if str(_root) not in sys.path:
    sys.path.insert(0, str(_root))

import pytest
from fastapi.testclient import TestClient

import event_details
from main import app, _active_event, _config, _last_fanout, _peers

# Token used in every test that needs auth.
TEST_TOKEN = "test-secret-token"


@pytest.fixture(autouse=True)
def reset_config():
    """Reset MCS runtime config before each test to a known state."""
    _config["central_primary"] = "http://primary.example.com"
    _config["central_secondary"] = "http://secondary.example.com"
    _config["api_token"] = TEST_TOKEN
    for key in list(_peers.keys()):
        _peers[key] = ""
    _last_fanout.clear()
    _active_event.update(
        {"id": None, "name": None, "venue_name": None, "created_at": None, "set_at": None}
    )
    yield
    # restore to empty after test
    _config["central_primary"] = ""
    _config["central_secondary"] = ""
    _config["api_token"] = ""
    for key in list(_peers.keys()):
        _peers[key] = ""
    _last_fanout.clear()
    _active_event.update(
        {"id": None, "name": None, "venue_name": None, "created_at": None, "set_at": None}
    )


@pytest.fixture(autouse=True)
def details_store():
    """Fresh in-memory event-details store per test (never touches /opt/mcs)."""
    store = event_details.DetailsStore(":memory:")
    event_details.set_store(store)
    yield store
    event_details.set_store(None)


@pytest.fixture
def client() -> TestClient:
    """Synchronous FastAPI TestClient."""
    return TestClient(app, raise_server_exceptions=True)


@pytest.fixture
def auth_headers() -> dict[str, str]:
    return {"Authorization": f"Bearer {TEST_TOKEN}"}
