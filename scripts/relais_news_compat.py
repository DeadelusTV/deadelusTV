"""Adaptation ciblée du validateur de clé publique de discord-news.py."""

import ast
import re


_MESSAGE = "Clé Supabase publique sb_publishable_ attendue."
_PREFIX = "sb_publishable_"
_HELPER_NAME = "_deadelustv_jwt_anon"
_HELPER = '''def _deadelustv_jwt_anon(value):
    import base64
    import json
    import re

    def unique_object(pairs):
        result = dict(pairs)
        if len(result) != len(pairs):
            raise ValueError("Clé JSON du JWT dupliquée")
        return result

    def decode(part):
        padded = part + "=" * (-len(part) % 4)
        return base64.b64decode(padded, altchars=b"-_", validate=True)

    if not isinstance(value, str):
        return False
    parts = value.split(".")
    if len(parts) != 3 or any(not re.fullmatch(r"[A-Za-z0-9_-]+", part) for part in parts):
        return False
    try:
        header = json.loads(decode(parts[0]).decode("utf-8"), object_pairs_hook=unique_object)
        claims = json.loads(decode(parts[1]).decode("utf-8"), object_pairs_hook=unique_object)
        signature = decode(parts[2])
    except (ValueError, RecursionError):
        return False

    algorithm = header.get("alg") if isinstance(header, dict) else None
    return (
        isinstance(algorithm, str)
        and bool(algorithm)
        and algorithm.lower() != "none"
        and bool(signature)
        and isinstance(claims, dict)
        and claims.get("role") == "anon"
    )


'''
_HELPER_AST = ast.dump(ast.parse(_HELPER).body[0])


def _literal_string(node):
    if isinstance(node, ast.Constant) and isinstance(node.value, str):
        return node.value
    return None


def _key_expression(node):
    if isinstance(node, ast.Name):
        return True
    if isinstance(node, ast.BoolOp) and isinstance(node.op, ast.Or) and len(node.values) == 2:
        value, fallback = node.values
        return _literal_string(fallback) == "" and _key_expression(value)
    if isinstance(node, ast.Attribute):
        return isinstance(node.value, ast.Name)
    if isinstance(node, ast.Subscript):
        return isinstance(node.value, ast.Name) and _literal_string(node.slice) is not None
    if isinstance(node, ast.Call) and not node.keywords:
        if isinstance(node.func, ast.Name) and node.func.id == "str":
            return len(node.args) == 1 and _key_expression(node.args[0])
        if isinstance(node.func, ast.Attribute) and node.func.attr == "strip" and not node.args:
            return _key_expression(node.func.value)
        return (
            isinstance(node.func, ast.Attribute)
            and isinstance(node.func.value, ast.Name)
            and node.func.attr == "get"
            and 1 <= len(node.args) <= 2
            and all(_literal_string(arg) is not None for arg in node.args)
        )
    return False


def _named_binding(node, name):
    if isinstance(node, ast.Name):
        return node.id == name and isinstance(node.ctx, (ast.Store, ast.Del))
    if isinstance(node, ast.arg):
        return node.arg == name
    if isinstance(node, ast.alias):
        return (node.asname or node.name.partition(".")[0]) == name
    if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef, ast.ExceptHandler, ast.MatchAs, ast.MatchStar)):
        return node.name == name
    return isinstance(node, ast.MatchMapping) and node.rest == name


def _constant_value(node, module):
    if not isinstance(node, ast.Name):
        return node
    bindings = [item for item in ast.walk(module) if _named_binding(item, node.id)]
    if len(bindings) == 1:
        for item in module.body:
            if isinstance(item, ast.Assign) and item.targets == bindings:
                return item.value
            if isinstance(item, ast.AnnAssign) and item.target is bindings[0]:
                return item.value
    return None


def _regex_has_publishable_prefix(pattern):
    if pattern is None:
        return False
    if pattern.startswith("\\A"):
        pattern = pattern[2:]
    else:
        pattern = pattern.removeprefix("^")
    if not pattern.startswith(_PREFIX):
        return False

    # Allow conventional token character classes and quantifiers without
    # opening the prefix to alternatives, optional letters, or inline flags.
    suffix = pattern[len(_PREFIX):]
    return re.fullmatch(
        r"(?:\[[A-Za-z0-9_\\-]+\]|\\w|\.)?(?:[+*?]|\{[0-9]+(?:,[0-9]*)?\})?(?:\$|\\Z)?",
        suffix,
    ) is not None and not suffix.startswith(("+", "*", "?", "{"))


def _re_call(call, method):
    return (
        isinstance(call, ast.Call)
        and not call.keywords
        and isinstance(call.func, ast.Attribute)
        and call.func.attr == method
        and isinstance(call.func.value, ast.Name)
        and call.func.value.id == "re"
    )


def _publishable_test(node, module):
    if not isinstance(node, ast.Call) or node.keywords or not isinstance(node.func, ast.Attribute):
        return None
    if node.func.attr == "startswith" and len(node.args) == 1:
        prefix = _literal_string(_constant_value(node.args[0], module))
        key = node.func.value
        if prefix == _PREFIX and _key_expression(key):
            return key
    if node.func.attr in {"match", "fullmatch"}:
        if _re_call(node, node.func.attr) and len(node.args) == 2:
            pattern, key = node.args
        elif len(node.args) == 1:
            compiled = _constant_value(node.func.value, module)
            if not _re_call(compiled, "compile") or len(compiled.args) != 1:
                return None
            pattern, key = compiled.args[0], node.args[0]
        else:
            return None
        if _regex_has_publishable_prefix(_literal_string(_constant_value(pattern, module))) and _key_expression(key):
            return key
    return None


def _helper_call(node, key):
    return (
        isinstance(node, ast.Call)
        and isinstance(node.func, ast.Name)
        and node.func.id == _HELPER_NAME
        and len(node.args) == 1
        and not node.keywords
        and ast.dump(node.args[0]) == ast.dump(key)
    )


def _positive_tests(node, module):
    if isinstance(node, ast.BoolOp) and isinstance(node.op, ast.And):
        for part in node.values:
            yield from _positive_tests(part, module)
    else:
        key = _publishable_test(node, module)
        if key is not None:
            yield node, node, key, False
        elif isinstance(node, ast.BoolOp) and isinstance(node.op, ast.Or) and len(node.values) == 2:
            original, fallback = node.values
            key = _publishable_test(original, module)
            if key is not None and _helper_call(fallback, key):
                yield node, original, key, False


def _failure_tests(node, module):
    if isinstance(node, ast.BoolOp) and isinstance(node.op, ast.Or):
        for part in node.values:
            yield from _failure_tests(part, module)
    elif isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.Not):
        yield from _positive_tests(node.operand, module)
    elif (
        isinstance(node, ast.Compare)
        and len(node.ops) == 1
        and isinstance(node.ops[0], ast.Is)
        and isinstance(node.comparators[0], ast.Constant)
        and node.comparators[0].value is None
        and isinstance(node.left, ast.Call)
        and isinstance(node.left.func, ast.Attribute)
        and node.left.func.attr in {"match", "fullmatch"}
    ):
        key = _publishable_test(node.left, module)
        if key is not None:
            yield node, node.left, key, True


def _is_key_error(node):
    return (
        isinstance(node, ast.Raise)
        and isinstance(node.exc, ast.Call)
        and any(_literal_string(arg) == _MESSAGE for arg in node.exc.args)
    )


def _source_tree(source):
    try:
        compile(source, "<discord-news.py>", "exec", dont_inherit=True)
        return ast.parse(source)
    except SyntaxError:
        raise ValueError("Le code Python du relais est invalide.") from None


def _byte_bounds(node, starts):
    return (
        starts[node.lineno - 1] + node.col_offset,
        starts[node.end_lineno - 1] + node.end_col_offset,
    )


def adapter_validateur(source: str) -> str:
    """Étend la garde de format à un JWT public legacy. L’API vérifie le jeton."""
    module = _source_tree(source)
    diagnostics = [item for item in ast.walk(module) if _is_key_error(item)]
    guards = [
        (host, item)
        for host in module.body
        for item in ast.walk(host)
        if isinstance(item, ast.If) and any(_is_key_error(part) for part in item.body)
    ]
    if len(diagnostics) != 1 or len(guards) != 1:
        raise ValueError("Garde unique de la clé publique du relais introuvable.")

    host, guard = guards[0]
    tests = list(_failure_tests(guard.test, module))
    if len(tests) != 1:
        raise ValueError("Condition de validation de la clé publique du relais inconnue ou ambiguë.")
    target, original, key, uses_none = tests[0]

    helpers = [
        item for item in ast.walk(module)
        if isinstance(item, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)) and item.name == _HELPER_NAME
    ]
    reserved_names = [
        item for item in ast.walk(module)
        if item not in helpers and (
            (isinstance(item, ast.Name) and item.id == _HELPER_NAME)
            or _named_binding(item, _HELPER_NAME)
        )
    ]
    if target is not original and not uses_none:
        if len(helpers) == len(reserved_names) == 1 and helpers[0] in module.body:
            if ast.dump(helpers[0]) == _HELPER_AST and module.body.index(helpers[0]) < module.body.index(host):
                return source
        raise ValueError("Adaptation existante du relais incomplète ou modifiée.")
    if helpers or reserved_names:
        raise ValueError("Nom de la fonction de compatibilité déjà utilisé dans le relais.")

    raw = source.encode("utf-8")
    line_breaks = list(re.finditer(rb"\r\n|\n|\r", raw))
    starts = [0, *(line.end() for line in line_breaks)]
    newline = line_breaks[0].group() if line_breaks else b"\n"
    host_line = min([host.lineno, *(item.lineno for item in getattr(host, "decorator_list", []))])
    insert_at = starts[host_line - 1]
    start, end = _byte_bounds(target, starts)
    original_start, original_end = _byte_bounds(original, starts)
    key_start, key_end = _byte_bounds(key, starts)
    replacement = (
        b"(" + raw[original_start:original_end] + b" or " + _HELPER_NAME.encode("ascii")
        + b"(" + raw[key_start:key_end] + b"))"
    )
    if uses_none:
        replacement = b"not " + replacement

    helper = _HELPER.encode("utf-8").replace(b"\n", newline)
    adapted = (raw[:insert_at] + helper + raw[insert_at:start] + replacement + raw[end:]).decode("utf-8")
    _source_tree(adapted)
    return adapted
