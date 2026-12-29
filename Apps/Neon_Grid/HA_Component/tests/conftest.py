"""Pytest configuration for Neon Grid HA tests."""
from __future__ import annotations

import sys
from pathlib import Path

import pytest

_ha_component_dir = Path(__file__).parent.parent
_repo_root = _ha_component_dir.parent.parent.parent
for path in [
    _ha_component_dir,
    _repo_root / "Apps" / "Galactic_Bounty_Network" / "HA_Component",
    _repo_root / "Apps" / "Game_Master" / "HA_Component",
    _repo_root / "Apps" / "Core_Configurator" / "HA_Component",
    _repo_root / "Libraries" / "Shared_HA_Helpers" / "HA_Component",
]:
    if str(path) not in sys.path:
        sys.path.insert(0, str(path))

pytest_plugins = "pytest_homeassistant_custom_component"


@pytest.fixture(autouse=True)
def auto_enable_custom_integrations(enable_custom_integrations):
    yield


@pytest.fixture(autouse=True)
async def stub_dependencies(hass, auto_enable_custom_integrations):
    from homeassistant import loader as ha_loader
    from pytest_homeassistant_custom_component.common import MockModule, mock_integration

    await ha_loader.async_get_custom_components(hass)
    mock_integration(hass, MockModule("network"))
    for domain in ("core_configurator", "shared_libraries"):
        mock_integration(hass, MockModule(domain), built_in=False)
    yield
