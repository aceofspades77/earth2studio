# SPDX-FileCopyrightText: Copyright (c) 2024-2026 NVIDIA CORPORATION & AFFILIATES.
# SPDX-FileCopyrightText: All rights reserved.
# SPDX-License-Identifier: Apache-2.0
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
# http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.

from datetime import datetime, timedelta, timezone

import pytest

from earth2studio.serve.server.fleet import FleetError, FleetRegistry, get_fleet


def _registry() -> FleetRegistry:
    now = datetime(2026, 1, 1, tzinfo=timezone.utc)
    return FleetRegistry(now=lambda: now)


def _worker(snapshot: dict, worker_id: str) -> dict:
    return next(worker for worker in snapshot["workers"] if worker["id"] == worker_id)


def test_snapshot_marks_old_running_heartbeat_stale():
    fleet = _registry()
    snapshot = fleet.snapshot()

    assert _worker(snapshot, "cpu-catalog")["stale"] is True
    assert _worker(snapshot, "gpu-inference")["stale"] is False
    assert _worker(snapshot, "cpu-finalize")["stale"] is False
    assert snapshot["counts"]["stale"] == 1
    assert snapshot["counts"]["running"] == 2


def test_heartbeat_clears_stale_flag():
    fleet = _registry()

    view = fleet.heartbeat("cpu-catalog")

    assert view["stale"] is False
    assert view["status"] == "running"


def test_register_start_pause_assign_and_remove():
    fleet = _registry()

    created = fleet.register(
        name="Tide watch",
        kind="cpu",
        role="result_zip",
        task="Check gauge",
    )
    assert created["status"] == "idle"
    assert created["jobId"]

    started = fleet.start(created["id"])
    assert started["status"] == "running"
    assert started["stale"] is False

    paused = fleet.pause(created["id"])
    assert paused["status"] == "paused"

    assigned = fleet.assign(created["id"], "Replay January")
    assert assigned["task"] == "Replay January"
    assert assigned["jobId"]
    assert assigned["jobId"] != created["jobId"]

    fleet.remove(created["id"])
    with pytest.raises(FleetError) as exc:
        fleet.heartbeat(created["id"])
    assert exc.value.status_code == 404


def test_register_rejects_blank_name_and_unknown_kind():
    fleet = _registry()

    with pytest.raises(FleetError):
        fleet.register(name="  ", kind="gpu", role="inference")
    with pytest.raises(FleetError):
        fleet.register(name="Extra", kind="tpu", role="inference")


def test_pause_rejects_worker_that_is_not_running():
    fleet = _registry()

    with pytest.raises(FleetError) as exc:
        fleet.pause("cpu-zip")

    assert exc.value.status_code == 409


def test_reset_restores_removed_sample_worker():
    fleet = _registry()
    fleet.remove("gpu-inference")

    snapshot = fleet.reset()

    assert _worker(snapshot, "gpu-inference")["name"] == "Inference GPU"


def test_assign_refreshes_heartbeat_inside_stale_window():
    now = datetime(2026, 1, 1, tzinfo=timezone.utc)
    fleet = FleetRegistry(stale_after=timedelta(seconds=60), now=lambda: now)

    view = fleet.assign("cpu-catalog", "Refresh the catalog")

    assert view["stale"] is False
    assert view["task"] == "Refresh the catalog"


def test_fleet_routes_round_trip():
    pytest.importorskip("fastapi")
    from fastapi.testclient import TestClient

    from earth2studio.serve.server.fleet_api import app

    get_fleet().reset()
    client = TestClient(app)

    listed = client.get("/v1/fleet")
    assert listed.status_code == 200
    names = {worker["name"] for worker in listed.json()["workers"]}
    assert "Inference GPU" in names

    created = client.post(
        "/v1/fleet/workers",
        json={
            "name": "Tide watch",
            "kind": "gpu",
            "role": "inference",
            "task": "Run",
        },
    )
    assert created.status_code == 200
    created_worker = next(
        worker for worker in created.json()["workers"] if worker["name"] == "Tide watch"
    )
    worker_id = created_worker["id"]

    started = client.post(f"/v1/fleet/workers/{worker_id}/start")
    assert started.status_code == 200
    paused = client.post(f"/v1/fleet/workers/{worker_id}/pause")
    assert paused.status_code == 200
    rejected = client.post("/v1/fleet/workers/missing/pause")
    assert rejected.status_code == 404

    blank = client.post(
        "/v1/fleet/workers",
        json={"name": " ", "kind": "cpu", "role": "result_zip"},
    )
    assert blank.status_code == 400

    get_fleet().reset()


def test_register_rejects_overlong_fields_and_a_full_fleet():
    now = datetime(2026, 1, 1, tzinfo=timezone.utc)
    fleet = FleetRegistry(now=lambda: now, max_workers=6)

    with pytest.raises(FleetError):
        fleet.register(name="n" * 81, kind="gpu", role="inference")
    with pytest.raises(FleetError):
        fleet.assign("gpu-inference", "t" * 281)

    fleet.register(name="One more", kind="cpu", role="inference")
    with pytest.raises(FleetError) as exc:
        fleet.register(name="Past the cap", kind="cpu", role="inference")
    assert exc.value.status_code == 400


def test_inference_server_does_not_mount_fleet_routes():
    pytest.importorskip("fastapi")
    try:
        from earth2studio.serve.server.main import app
    except ImportError as exc:
        pytest.skip(str(exc))

    paths = {getattr(route, "path", "") for route in app.routes}
    assert not any(path.startswith("/v1/fleet") for path in paths)
