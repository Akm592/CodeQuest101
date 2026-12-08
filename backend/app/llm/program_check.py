"""Static checks on a trace program, before it is sent to the browser.

A trace program is Python the model writes; the browser runs it in Pyodide,
in a Web Worker with no network (see frontend/src/lib/scene/trace). Nothing
here executes it: the program is only parsed. Catching a syntax error or a
forbidden construct here lets the backend ask the model to fix it in the
same request, instead of the browser downloading Python first to find out.

The same rules are enforced again in the browser by ``check`` in
frontend/src/lib/scene/trace/viz.py, which is the real gate (this server
can't be trusted to have been asked). tests/test_viz_runtime.py keeps the two
in agreement.
"""

import ast
from typing import Optional

MAX_PROGRAM_CHARS = 10000

ALLOWED_MODULES = frozenset({
    "viz", "math", "heapq", "collections", "itertools", "functools", "bisect", "string",
    "typing", "dataclasses", "re", "operator", "copy", "fractions", "enum", "random", "__future__",
})

# Introspection is how sandboxed Python reaches what it was denied
# (`().__class__.__base__.__subclasses__()`), and algorithms never need it.
ALLOWED_DUNDERS = frozenset({"__init__", "__name__", "__main__"})
BLOCKED_NAMES = frozenset({
    "eval", "exec", "compile", "open", "input", "globals", "locals", "vars", "getattr", "setattr",
    "delattr", "breakpoint", "memoryview", "help", "exit", "quit",
})


def _dunder(name: str) -> bool:
    return name.startswith("__") and name.endswith("__") and name not in ALLOWED_DUNDERS


def problem(source: str) -> Optional[str]:
    """Why this program can't be run, in one line for the model; None if it can."""
    if len(source) > MAX_PROGRAM_CHARS:
        return f"the program is {len(source)} characters; keep it under {MAX_PROGRAM_CHARS}"
    try:
        tree = ast.parse(source)
    except SyntaxError as e:
        return f"SyntaxError on line {e.lineno}: {e.msg}"
    calls_step = False
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            names = [a.name for a in node.names]
        elif isinstance(node, ast.ImportFrom):
            names = [node.module or ""] if node.level == 0 else ["."]
        else:
            names = []
        for name in names:
            if name.split(".")[0] not in ALLOWED_MODULES:
                allowed = ", ".join(sorted(ALLOWED_MODULES))
                return f"line {node.lineno}: import of {name!r} is not allowed (only {allowed})"
        if isinstance(node, ast.Attribute) and _dunder(node.attr):
            return f"line {node.lineno}: `{node.attr}` is not allowed"
        # A module's private names lead out of the sandbox (random._os,
        # collections._sys, viz._builtins), so `_name` is only for an object's
        # own attributes, through self or cls.
        private = node.attr.startswith("_") and not (node.attr.startswith("__") and node.attr.endswith("__")) \
            if isinstance(node, ast.Attribute) else False
        if private:
            owner = node.value
            if not (isinstance(owner, ast.Name) and owner.id in ("self", "cls")):
                return f"line {node.lineno}: `.{node.attr}` is not allowed (private names only on self)"
        if isinstance(node, ast.ImportFrom) and any(a.name.startswith("_") for a in node.names):
            return f"line {node.lineno}: importing private names is not allowed"
        if isinstance(node, ast.Name) and (_dunder(node.id) or node.id in BLOCKED_NAMES):
            return f"line {node.lineno}: `{node.id}` is not allowed"
        if isinstance(node, ast.Call):
            f = node.func
            if (isinstance(f, ast.Attribute) and f.attr == "step") or (isinstance(f, ast.Name) and f.id == "step"):
                calls_step = True
    if not calls_step:
        return "the program never calls viz.step"
    return None
