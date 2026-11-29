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

"""Start the fleet API without importing the full serve package."""

from __future__ import annotations

import sys
import types
from pathlib import Path


def _install_package_stubs() -> None:
    root = Path(__file__).resolve().parents[2]
    packages = {
        "earth2studio": root / "earth2studio",
        "earth2studio.serve": root / "earth2studio" / "serve",
        "earth2studio.serve.server": root / "earth2studio" / "serve" / "server",
    }
    for name, path in packages.items():
        if name in sys.modules:
            continue
        module = types.ModuleType(name)
        module.__path__ = [str(path)]  # type: ignore[attr-defined]
        module.__package__ = name
        sys.modules[name] = module
    root_text = str(root)
    if root_text not in sys.path:
        sys.path.insert(0, root_text)


def main() -> None:
    """Load the fleet routes and serve them on the local port."""
    _install_package_stubs()
    from earth2studio.serve.server.fleet_api import main as serve

    serve()


if __name__ == "__main__":
    main()
