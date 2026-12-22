import base64
import importlib.util
import json
from pathlib import Path
import unittest


path = Path(__file__).resolve().parents[1] / "scripts" / "relais_news_compat.py"
spec = importlib.util.spec_from_file_location("relais_news_compat", path)
compat = importlib.util.module_from_spec(spec)
spec.loader.exec_module(compat)


def jwt(role, algorithm="HS256", signature="c2ln"):
    def segment(value):
        return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip("=")

    return ".".join((segment({"alg": algorithm}), segment({"role": role}), signature))


class PublicKeyCompatibilityTest(unittest.TestCase):
    def test_only_public_key_formats_pass(self):
        for check in (
            'not isinstance(key, str) or not key.startswith("sb_publishable_")',
            're.fullmatch(r"sb_publishable_[A-Za-z0-9_-]+", key) is None',
        ):
            with self.subTest(check=check):
                source = (
                    "import re\n\ndef validate(key):\n"
                    f"    if {check}:\n"
                    '        raise ValueError("Clé Supabase publique sb_publishable_ attendue.")\n'
                    "    return key\n"
                )
                patched = compat.adapter_validateur(source)
                self.assertEqual(compat.adapter_validateur(patched), patched)
                namespace = {}
                exec(patched, namespace)
                validate = namespace["validate"]

                for key in ("sb_publishable_example", jwt("anon")):
                    self.assertEqual(validate(key), key)
                for key in (
                    "sb_secret_example", jwt("service_role"), jwt("authenticated"),
                    jwt("anon", "none"), jwt("anon", signature=""),
                ):
                    with self.assertRaises(ValueError):
                        validate(key)

    def test_unknown_validator_is_left_untouched(self):
        with self.assertRaises(ValueError):
            compat.adapter_validateur(
                'if not policy(key):\n    raise ValueError("Clé Supabase publique sb_publishable_ attendue.")\n'
            )
