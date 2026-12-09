#!/usr/bin/env python3
"""Vérifie puis raccorde la source Supabase du relais Discord Phasmophobia."""

import argparse
import base64
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import tempfile
from urllib import error, parse, request


CONFIG = Path("/etc/deadelustv-news/config.json")
NEWS_JS = "https://www.deadelustv.com/modules/phasmophobia/news.js"
CLOUD = "https://eodtxlhnfzyapkyvvxdi.supabase.co"
VPS = "https://supabase.deadelustv.com"
TIMER = "deadelustv-news.timer"
SENDER = "deadelustv-news.service"


class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def get(url, headers=None):
    opener = request.build_opener(request.ProxyHandler({}), NoRedirect())
    with opener.open(request.Request(url, headers=headers or {}), timeout=12) as response:
        return response.read(1024 * 1024)


def public_key():
    source = get(NEWS_JS).decode("utf-8")
    endpoint = re.search(r"""\bSUPABASE_URL\s*=\s*['"]([^'"]+)['"]""", source)
    key = re.search(r"""\bSUPABASE_PUBLISHABLE_KEY\s*=\s*['"]([^'"]+)['"]""", source)
    if not endpoint or endpoint[1] != VPS or not key:
        raise ValueError("Le module News public ne fournit pas la configuration VPS attendue.")

    token = key[1].split(".")
    if len(token) != 3 or not re.fullmatch(r"[A-Za-z0-9._-]+", key[1]):
        raise ValueError("Le relais attend le JWT public utilisé par le module News.")
    claims = json.loads(base64.urlsafe_b64decode(token[1] + "=" * (-len(token[1]) % 4)))
    if not isinstance(claims, dict) or claims.get("role") != "anon":
        raise ValueError("La clé du module News doit correspondre au rôle anon.")
    return key[1]


def articles(endpoint, key):
    query = parse.urlencode({
        "select": "slug,published_on",
        "stage": "eq.production",
        "status": "eq.published",
        "order": "published_on.desc,slug.asc",
        "limit": 500,
    })
    rows = json.loads(get(f"{endpoint}/rest/v1/phasmo_news_articles?{query}", {"apikey": key}))
    if not isinstance(rows, list) or not rows or len(rows) >= 500:
        raise ValueError("Le flux des articles publiés est vide, invalide ou incomplet.")
    result = {row["slug"]: row["published_on"] for row in rows}
    if len(result) != len(rows):
        raise ValueError("Le flux contient des slugs en double.")
    return result


def sauvegarder_et_remplacer(original, config, metadata):
    with tempfile.NamedTemporaryFile(dir=CONFIG.parent, prefix=".config-avant-vps-", delete=False) as saved:
        saved.write(original)
        saved.flush()
        os.fsync(saved.fileno())
        backup = Path(saved.name)

    staged = None
    try:
        with tempfile.NamedTemporaryFile(dir=CONFIG.parent, prefix=".config-vps-", delete=False) as target:
            staged = Path(target.name)
            target.write((json.dumps(config, ensure_ascii=False, indent=2) + "\n").encode())
            target.flush()
            os.fchown(target.fileno(), metadata.st_uid, metadata.st_gid)
            os.fchmod(target.fileno(), stat.S_IMODE(metadata.st_mode))
            os.fsync(target.fileno())
        if CONFIG.read_bytes() != original:
            raise ValueError("La configuration a changé pendant le contrôle. Relancer le relevé.")
        os.replace(staged, CONFIG)
    finally:
        if staged is not None:
            staged.unlink(missing_ok=True)
    return backup


def main(apply):
    metadata = CONFIG.lstat()
    if not stat.S_ISREG(metadata.st_mode):
        raise ValueError("Le fichier de configuration doit être un fichier ordinaire.")
    original = CONFIG.read_bytes()
    config = json.loads(original)
    if not isinstance(config, dict) or not isinstance(config.get("supabase_url"), str):
        raise ValueError("Configuration Supabase inattendue pour ce relais.")
    endpoint = config["supabase_url"].rstrip("/")
    if endpoint not in (CLOUD, VPS) or not isinstance(config.get("publishable_key"), str):
        raise ValueError("Configuration Supabase inattendue pour ce relais.")

    key = public_key()
    destination = articles(VPS, key)
    print(f"Source actuelle → {endpoint}")
    print(f"Supabase VPS → {len(destination)} articles publiés")
    if endpoint == CLOUD:
        cloud = articles(CLOUD, config["publishable_key"])
        print(f"Supabase Cloud → {len(cloud)} articles publiés")
        for slug in sorted(destination.keys() - cloud.keys()):
            print(f"Uniquement sur le VPS → {slug}")

    if endpoint == VPS and config["publishable_key"] == key:
        print("Le relais est déjà raccordé au VPS.")
        return
    if not apply:
        print("Contrôle terminé. L’option --apply applique le raccordement.")
        return

    for unit in (TIMER, SENDER):
        state = subprocess.check_output(
            ["systemctl", "show", unit, "-p", "ActiveState", "--value"], text=True
        ).strip()
        if state != "inactive":
            raise ValueError(f"{unit} doit être à l’état inactive avant l’application.")

    config.update(supabase_url=VPS, publishable_key=key)
    backup = sauvegarder_et_remplacer(original, config, metadata)
    print(f"Raccordement enregistré. Sauvegarde → {backup}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="Enregistrer la configuration validée.")
    try:
        main(parser.parse_args().apply)
    except error.HTTPError as failure:
        raise SystemExit(f"Lecture HTTP interrompue (HTTP {failure.code}).") from None
    except (OSError, ValueError, KeyError, TypeError, subprocess.SubprocessError) as failure:
        if type(failure) is ValueError:
            raise SystemExit(str(failure)) from None
        raise SystemExit("Vérification interrompue. Vérifier le fichier du relais et l’accès HTTPS.") from None
