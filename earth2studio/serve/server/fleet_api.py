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

"""HTTP routes for the Earth2Studio worker fleet."""

from __future__ import annotations

from collections.abc import Callable
from typing import Any, Literal

from fastapi import APIRouter, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from earth2studio.serve.server.fleet import FleetError, get_fleet

router = APIRouter(prefix="/v1/fleet", tags=["fleet"])

_LOCAL_ORIGINS = [
    "http://127.0.0.1:5173",
    "http://localhost:5173",
]


class RegisterWorkerRequest(BaseModel):
    """Body for registering a GPU or CPU worker."""

    name: str
    kind: Literal["gpu", "cpu"]
    role: str
    task: str = ""


class AssignJobRequest(BaseModel):
    """Body for assigning a job to a worker."""

    task: str = ""


def _call(action: Callable[[], Any]) -> Any:
    try:
        return action()
    except FleetError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc


@router.get("")
def read_fleet() -> dict[str, Any]:
    """Return the worker fleet and status counts.

    Returns
    -------
    dict[str, Any]
        Keys ``workers`` and ``counts``.
    """
    return get_fleet().snapshot()


@router.post("/reset")
def reset_fleet() -> dict[str, Any]:
    """Restore the sample GPU and CPU workers.

    Returns
    -------
    dict[str, Any]
        Fleet snapshot after the reset.
    """
    return get_fleet().reset()


@router.post("/workers")
def register_worker(body: RegisterWorkerRequest) -> dict[str, Any]:
    """Register a worker and return the fleet.

    Parameters
    ----------
    body : RegisterWorkerRequest
        Name, kind, role, and optional task.

    Returns
    -------
    dict[str, Any]
        Fleet snapshot including the new worker.

    Raises
    ------
    HTTPException
        400 if the name or role is blank.
    """

    def _register() -> dict[str, Any]:
        get_fleet().register(body.name, body.kind, body.role, body.task)
        return get_fleet().snapshot()

    return _call(_register)


@router.post("/workers/{worker_id}/heartbeat")
def heartbeat_worker(worker_id: str) -> dict[str, Any]:
    """Record a worker heartbeat and return the fleet.

    Parameters
    ----------
    worker_id : str
        Worker identifier.

    Returns
    -------
    dict[str, Any]
        Fleet snapshot after the heartbeat.

    Raises
    ------
    HTTPException
        404 if the worker does not exist.
    """

    def _heartbeat() -> dict[str, Any]:
        get_fleet().heartbeat(worker_id)
        return get_fleet().snapshot()

    return _call(_heartbeat)


@router.post("/workers/{worker_id}/assign")
def assign_worker(worker_id: str, body: AssignJobRequest) -> dict[str, Any]:
    """Assign a job to a worker and return the fleet.

    Parameters
    ----------
    worker_id : str
        Worker identifier.
    body : AssignJobRequest
        Job description. An empty task clears the job.

    Returns
    -------
    dict[str, Any]
        Fleet snapshot after the assignment.

    Raises
    ------
    HTTPException
        404 if the worker does not exist.
    """

    def _assign() -> dict[str, Any]:
        get_fleet().assign(worker_id, body.task)
        return get_fleet().snapshot()

    return _call(_assign)


@router.post("/workers/{worker_id}/start")
def start_worker(worker_id: str) -> dict[str, Any]:
    """Mark a worker running and return the fleet.

    Parameters
    ----------
    worker_id : str
        Worker identifier.

    Returns
    -------
    dict[str, Any]
        Fleet snapshot after the worker starts.

    Raises
    ------
    HTTPException
        404 if the worker does not exist.
    """

    def _start() -> dict[str, Any]:
        get_fleet().start(worker_id)
        return get_fleet().snapshot()

    return _call(_start)


@router.post("/workers/{worker_id}/pause")
def pause_worker(worker_id: str) -> dict[str, Any]:
    """Pause a running worker and return the fleet.

    Parameters
    ----------
    worker_id : str
        Worker identifier.

    Returns
    -------
    dict[str, Any]
        Fleet snapshot after the worker pauses.

    Raises
    ------
    HTTPException
        404 if the worker does not exist, or 409 if it is not running.
    """

    def _pause() -> dict[str, Any]:
        get_fleet().pause(worker_id)
        return get_fleet().snapshot()

    return _call(_pause)


@router.delete("/workers/{worker_id}")
def remove_worker(worker_id: str) -> dict[str, Any]:
    """Remove a worker and return the fleet.

    Parameters
    ----------
    worker_id : str
        Worker identifier.

    Returns
    -------
    dict[str, Any]
        Fleet snapshot after the worker is removed.

    Raises
    ------
    HTTPException
        404 if the worker does not exist.
    """

    def _remove() -> dict[str, Any]:
        get_fleet().remove(worker_id)
        return get_fleet().snapshot()

    return _call(_remove)


app = FastAPI(title="Earth2Studio worker fleet")
app.add_middleware(
    CORSMiddleware,
    allow_origins=_LOCAL_ORIGINS,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(router)


def main() -> None:
    """Run the fleet API on 127.0.0.1 for the local console."""
    import os

    import uvicorn

    port = int(os.environ.get("FLEET_PORT", "8010"))
    uvicorn.run(app, host="127.0.0.1", port=port, log_level="info")
