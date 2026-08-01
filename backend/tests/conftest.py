"""Shared test fixtures.

Every test that touches calendar data works on a copy inside ``tmp_path`` so the
checked-in ``fixtures/calendar.json`` is never written by the test suite.
"""

from __future__ import annotations

import shutil
from pathlib import Path

import pytest

CHECKED_IN_CALENDAR = Path(__file__).resolve().parent.parent / "fixtures" / "calendar.json"


@pytest.fixture
def fixture_copy(tmp_path: Path) -> Path:
    """A throwaway copy of the checked-in calendar fixture."""
    destination = tmp_path / "calendar.json"
    shutil.copyfile(CHECKED_IN_CALENDAR, destination)
    return destination
