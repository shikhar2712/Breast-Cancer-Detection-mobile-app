#!/usr/bin/env python3
"""Build the .ipynb from the jupytext percent-format source.

The .py file is the source of truth (it diffs cleanly in review); the .ipynb is
generated. Run this after editing the .py:

    python build_notebook.py medthinkvqa_finetune.py medthinkvqa_finetune.ipynb
"""
from __future__ import annotations

import json
import sys
from pathlib import Path


def split_cells(src: str) -> list[tuple[str, str]]:
    cells: list[tuple[str, str]] = []
    kind, buf = None, []

    def flush() -> None:
        if kind is None:
            return
        body = "\n".join(buf).strip("\n")
        if body.strip():
            cells.append((kind, body))

    for line in src.splitlines():
        if line.startswith("# %% [markdown]"):
            flush()
            kind, buf = "markdown", []
        elif line.startswith("# %%"):
            flush()
            kind, buf = "code", []
        elif kind == "markdown":
            # Markdown cells are written as comments; strip the leading "# ".
            buf.append(line[2:] if line.startswith("# ") else line.lstrip("#"))
        elif kind is not None:
            buf.append(line)
    flush()
    return cells


def to_notebook(cells: list[tuple[str, str]]) -> dict:
    out = []
    for i, (kind, body) in enumerate(cells):
        lines = [l + "\n" for l in body.split("\n")]
        lines[-1] = lines[-1].rstrip("\n")
        # nbformat >= 4.5 requires a stable cell id.
        cell = {"cell_type": kind, "id": f"cell-{i:02d}", "metadata": {}, "source": lines}
        if kind == "code":
            cell["execution_count"] = None
            cell["outputs"] = []
        out.append(cell)
    return {
        "cells": out,
        "metadata": {
            "kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"},
            "language_info": {"name": "python", "version": "3.10"},
        },
        "nbformat": 4,
        "nbformat_minor": 5,
    }


def main() -> None:
    src_path = Path(sys.argv[1] if len(sys.argv) > 1 else "medthinkvqa_finetune.py")
    dst_path = Path(sys.argv[2] if len(sys.argv) > 2 else src_path.with_suffix(".ipynb"))
    cells = split_cells(src_path.read_text())
    dst_path.write_text(json.dumps(to_notebook(cells), indent=1) + "\n")
    n_md = sum(1 for k, _ in cells if k == "markdown")
    print(f"{src_path} -> {dst_path}: {len(cells)} cells ({n_md} markdown, {len(cells) - n_md} code)")


if __name__ == "__main__":
    main()
