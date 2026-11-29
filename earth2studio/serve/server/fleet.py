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

"""In-memory registry for the Earth2Studio GPU and CPU worker fleet."""

from __future__ import annotations

import threading
import uuid
from collections.abc import Callable
from dataclasses import dataclass, replace
from datetime import datetime, timedelta, timezone
from typing import Any, Literal

from loguru import logger

WorkerKind = Literal["gpu", "cpu"]
WorkerStatus = Literal["idle", "running", "paused", "error"]

# Queue names match the RQ workers in ``earth2studio.serve.server.health``.
WORKER_ROLES: tuple[str, ...] = (
    "inference",
    "result_zip",
    "object_storage",
    "geocatalog_ingestion",
    "finalize_metadata",
)

_STALE_AFTER = timedelta(seconds=60)
_MAX_NAME = 80
_MAX_ROLE = 64
_MAX_TASK = 280
_MAX_WORKERS = 64


class FleetError(Exception):
    """Invalid fleet operation.

    Parameters
    ----------
    message : str
        Explanation returned to the caller.
    status_code : int, optional
        HTTP status that best matches the failure, by default 400.
    """

    def __init__(self, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.status_code = status_code


def _bounded(value: str, limit: int, label: str) -> str:
    if len(value) > limit:
        raise FleetError(f"{label} must be {limit} characters or fewer.", 400)
    return value


@dataclass
class Worker:
    """One GPU or CPU worker in the inference fleet.

    Parameters
    ----------
    id : str
        Stable worker identifier.
    name : str
        Name shown in the console.
    kind : WorkerKind
        ``gpu`` or ``cpu``.
    role : str
        Serve queue this worker consumes.
    status : WorkerStatus
        ``idle``, ``running``, ``paused``, or ``error``.
    task : str
        Job description currently assigned to the worker.
    heartbeat_at : datetime
        Time of the last heartbeat.
    job_id : str | None, optional
        Identifier of the assigned job, by default None.
    """

    id: str
    name: str
    kind: WorkerKind
    role: str
    status: WorkerStatus
    task: str
    heartbeat_at: datetime
    job_id: str | None = None


def _job_id() -> str:
    return f"job-{uuid.uuid4().hex[:8]}"


class FleetRegistry:
    """Register workers, record heartbeats, and assign jobs.

    The registry is the status source for the local fleet console. It is not
    mounted on the inference server. State stays in this process so the
    console can run without Redis or a GPU.
    """

    def __init__(
        self,
        stale_after: timedelta = _STALE_AFTER,
        now: Callable[[], datetime] | None = None,
        max_workers: int = _MAX_WORKERS,
    ) -> None:
        self._stale_after = stale_after
        self._max_workers = max_workers
        self._now = now or (lambda: datetime.now(timezone.utc))
        self._lock = threading.Lock()
        self._workers: dict[str, Worker] = {}
        self.reset()

    def register(
        self,
        name: str,
        kind: str,
        role: str,
        task: str = "",
    ) -> dict[str, Any]:
        """Register a GPU or CPU worker.

        Parameters
        ----------
        name : str
            Display name. Blank names are rejected.
        kind : str
            ``gpu`` or ``cpu``.
        role : str
            Serve queue this worker consumes, such as ``inference``.
        task : str, optional
            Initial job description, by default "".

        Returns
        -------
        dict[str, Any]
            The registered worker.

        Raises
        ------
        FleetError
            If the name, kind, or role is invalid.
        """
        worker_name = _bounded(name.strip(), _MAX_NAME, "Name")
        worker_role = _bounded(role.strip(), _MAX_ROLE, "Role")
        worker_task = _bounded(task.strip(), _MAX_TASK, "Task")
        if not worker_name or not worker_role:
            raise FleetError("Name and role are required.", 400)
        if kind not in ("gpu", "cpu"):
            raise FleetError("Kind must be gpu or cpu.", 400)
        worker_kind: WorkerKind = "gpu" if kind == "gpu" else "cpu"
        worker = Worker(
            id=f"{worker_kind}-{uuid.uuid4().hex[:8]}",
            name=worker_name,
            kind=worker_kind,
            role=worker_role,
            status="idle",
            task=worker_task,
            heartbeat_at=self._now(),
            job_id=_job_id() if worker_task else None,
        )
        with self._lock:
            if len(self._workers) >= self._max_workers:
                raise FleetError("The fleet is full.", 400)
            self._workers[worker.id] = worker
            view = self._view(worker)
        logger.info(f"Registered {worker.kind} worker {worker.name} ({worker.role})")
        return view

    def heartbeat(self, worker_id: str) -> dict[str, Any]:
        """Record a heartbeat for a worker.

        Parameters
        ----------
        worker_id : str
            Worker identifier.

        Returns
        -------
        dict[str, Any]
            The worker after the heartbeat.

        Raises
        ------
        FleetError
            If the worker does not exist.
        """
        with self._lock:
            worker = self._require(worker_id)
            updated = replace(worker, heartbeat_at=self._now())
            self._workers[worker_id] = updated
            return self._view(updated)

    def assign(self, worker_id: str, task: str) -> dict[str, Any]:
        """Assign a job description to a worker.

        Parameters
        ----------
        worker_id : str
            Worker identifier.
        task : str
            Job the worker should run. An empty string clears the job.

        Returns
        -------
        dict[str, Any]
            The worker after assignment.

        Raises
        ------
        FleetError
            If the worker does not exist.
        """
        job_task = _bounded(task.strip(), _MAX_TASK, "Task")
        with self._lock:
            worker = self._require(worker_id)
            updated = replace(
                worker,
                task=job_task,
                job_id=_job_id() if job_task else None,
                heartbeat_at=self._now(),
            )
            self._workers[worker_id] = updated
            logger.info(f"Assigned job to {worker.name}: {job_task or '(none)'}")
            return self._view(updated)

    def start(self, worker_id: str) -> dict[str, Any]:
        """Mark a worker running and refresh its heartbeat.

        Parameters
        ----------
        worker_id : str
            Worker identifier.

        Returns
        -------
        dict[str, Any]
            The worker after it is started.

        Raises
        ------
        FleetError
            If the worker does not exist.
        """
        with self._lock:
            worker = self._require(worker_id)
            updated = replace(worker, status="running", heartbeat_at=self._now())
            self._workers[worker_id] = updated
            logger.info(f"Started worker {worker.name}")
            return self._view(updated)

    def pause(self, worker_id: str) -> dict[str, Any]:
        """Pause a running worker.

        Parameters
        ----------
        worker_id : str
            Worker identifier.

        Returns
        -------
        dict[str, Any]
            The worker after it is paused.

        Raises
        ------
        FleetError
            If the worker does not exist or is not running.
        """
        with self._lock:
            worker = self._require(worker_id)
            if worker.status != "running":
                raise FleetError("Only a running worker can be paused.", 409)
            updated = replace(worker, status="paused", heartbeat_at=self._now())
            self._workers[worker_id] = updated
            logger.info(f"Paused worker {worker.name}")
            return self._view(updated)

    def remove(self, worker_id: str) -> None:
        """Remove a worker from the fleet.

        Parameters
        ----------
        worker_id : str
            Worker identifier.

        Raises
        ------
        FleetError
            If the worker does not exist.
        """
        with self._lock:
            worker = self._require(worker_id)
            del self._workers[worker_id]
        logger.info(f"Removed worker {worker.name}")

    def reset(self) -> dict[str, Any]:
        """Restore the sample GPU and CPU workers.

        Returns
        -------
        dict[str, Any]
            Fleet snapshot after the sample workers are restored.
        """
        with self._lock:
            self._workers = {worker.id: worker for worker in self._sample_workers()}
            return self._snapshot_locked()

    def snapshot(self) -> dict[str, Any]:
        """Return every worker plus status counts.

        A running worker whose heartbeat is older than the stale window is
        counted as stale. Idle, paused, and error workers are not stale.

        Returns
        -------
        dict[str, Any]
            Keys ``workers`` and ``counts``.
        """
        with self._lock:
            return self._snapshot_locked()

    def _snapshot_locked(self) -> dict[str, Any]:
        workers = [self._view(worker) for worker in self._workers.values()]
        counts = {"idle": 0, "running": 0, "paused": 0, "error": 0, "stale": 0}
        for worker in workers:
            counts[str(worker["status"])] += 1
            if worker["stale"]:
                counts["stale"] += 1
        return {"workers": workers, "counts": counts}

    def _require(self, worker_id: str) -> Worker:
        worker = self._workers.get(worker_id)
        if worker is None:
            raise FleetError(f"Worker '{worker_id}' was not found.", 404)
        return worker

    def _view(self, worker: Worker) -> dict[str, Any]:
        age = self._now() - worker.heartbeat_at
        stale = worker.status == "running" and age > self._stale_after
        heartbeat = worker.heartbeat_at.astimezone(timezone.utc).isoformat()
        return {
            "id": worker.id,
            "name": worker.name,
            "kind": worker.kind,
            "role": worker.role,
            "status": worker.status,
            "task": worker.task,
            "heartbeatAt": heartbeat,
            "stale": stale,
            "jobId": worker.job_id,
        }

    def _sample_workers(self) -> list[Worker]:
        now = self._now()
        return [
            Worker(
                id="gpu-inference",
                name="Inference GPU",
                kind="gpu",
                role="inference",
                status="running",
                task="10-step deterministic run",
                heartbeat_at=now - timedelta(seconds=5),
                job_id="job-inference",
            ),
            Worker(
                id="cpu-zip",
                name="Result zip",
                kind="cpu",
                role="result_zip",
                status="idle",
                task="Wait for the next cycle",
                heartbeat_at=now - timedelta(minutes=2),
            ),
            Worker(
                id="cpu-storage",
                name="Object storage",
                kind="cpu",
                role="object_storage",
                status="paused",
                task="2025 campaign upload",
                heartbeat_at=now - timedelta(minutes=30),
                job_id="job-storage",
            ),
            Worker(
                id="cpu-catalog",
                name="Geocatalog",
                kind="cpu",
                role="geocatalog_ingestion",
                status="running",
                task="Ingest observation catalog",
                heartbeat_at=now - timedelta(minutes=10),
                job_id="job-catalog",
            ),
            Worker(
                id="cpu-finalize",
                name="Finalize",
                kind="cpu",
                role="finalize_metadata",
                status="error",
                task="Redis connection lost",
                heartbeat_at=now - timedelta(hours=1),
                job_id="job-finalize",
            ),
        ]


_registry: FleetRegistry | None = None
_registry_lock = threading.Lock()


def get_fleet() -> FleetRegistry:
    """Return the process-wide worker fleet.

    Returns
    -------
    FleetRegistry
        Shared registry used by the fleet API.
    """
    global _registry
    with _registry_lock:
        if _registry is None:
            _registry = FleetRegistry()
        return _registry
