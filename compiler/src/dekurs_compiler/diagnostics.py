"""Collected errors and warnings, reported with the file they come from."""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Literal


@dataclass(frozen=True)
class Diagnostic:
    level: Literal["error", "warning"]
    file: str
    message: str

    def __str__(self) -> str:
        return f"{self.file}: {self.level}: {self.message}"


@dataclass
class Diagnostics:
    root: Path
    items: list[Diagnostic] = field(default_factory=list)

    def _rel(self, file: Path | str) -> str:
        path = Path(file)
        try:
            return str(path.relative_to(self.root))
        except ValueError:
            return str(path)

    def error(self, file: Path | str, message: str) -> None:
        self.items.append(Diagnostic("error", self._rel(file), message))

    def warning(self, file: Path | str, message: str) -> None:
        self.items.append(Diagnostic("warning", self._rel(file), message))

    @property
    def errors(self) -> list[Diagnostic]:
        return [d for d in self.items if d.level == "error"]

    @property
    def warnings(self) -> list[Diagnostic]:
        return [d for d in self.items if d.level == "warning"]
