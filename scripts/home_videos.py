"""Installation par GitHub et exécution horaire des vidéos de l'accueil sur OVH."""
import argparse
from contextlib import contextmanager
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import time


BASE = Path("/var/www/deadelustv/accueil")
OPS = BASE / ".home-videos"
USER = "deploy-web"
HERE = Path(__file__).resolve().parent
MARKER = "# deadelustv-home-videos"
MAX_AGE = 90 * 60


def check(ok, message):
    if not ok:
        raise RuntimeError(message)


def now():
    return int(time.time())


def active_data(base):
    current = base / "current"
    root = current.resolve(strict=True)
    check(current.is_symlink() and root.parent == (base / "releases").resolve(strict=True)
          and (root / "index.html").is_file(), "Version active OVH invalide")
    data = root / "data"
    check(data.is_dir() and not data.is_symlink() and os.access(data, os.W_OK),
          "Dossier de données non disponible")
    return data


@contextmanager
def lock(path):
    # Même verrou sur le dossier de l'accueil pour la capture, la bascule et l'écriture.
    import fcntl
    fd = os.open(path, os.O_RDONLY | os.O_DIRECTORY)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX)
        yield
    finally:
        os.close(fd)


def read_cron():
    result = subprocess.run(["crontab", "-l"], capture_output=True, timeout=10,
                            env={**os.environ, "LC_ALL": "C"})
    if result.returncode == 1 and result.stderr.strip() == b"no crontab for deploy-web":
        return b""
    check(result.returncode == 0, "Lecture de la crontab refusée, planning conservé")
    return result.stdout


def cron_line(folder, trial_until=None):
    command = f"/usr/bin/timeout 150 /usr/bin/python3 -I -B {folder.as_posix()}/home_videos.py"
    if trial_until:
        return f"* * * * * {command} trial {trial_until} {MARKER}".encode()
    return f"17 * * * * {command} tick {MARKER}".encode()


def edit_cron(original, entry):
    # Conserver jusqu'aux commentaires et caractères non UTF-8 des autres tâches.
    lines = original.splitlines(keepends=True)
    own = [line for line in lines if line.rstrip().endswith(MARKER.encode())]
    check(len(own) <= 1, "Plusieurs entrées de vidéos, contrôle manuel requis")
    if own:
        check(OPS.as_posix().encode() + b"/" in own[0] and b"/home_videos.py " in own[0],
              "Entrée inconnue, planning conservé")
    keep = b"".join(line for line in lines if line not in own)
    if entry is None:
        return keep
    return keep + (b"\n" if keep and not keep.endswith(b"\n") else b"") + entry + b"\n"


def replace_cron(before, after):
    check(read_cron() == before, "La crontab a changé entre-temps")
    if before != after:
        res = subprocess.run(["crontab", "-"], input=after, capture_output=True, timeout=10)
        check(res.returncode == 0, "Installation de la crontab refusée")
        check(read_cron() == after, "La relecture du planning a échoué")


def daemon_running():
    return any(subprocess.run(["systemctl", "is-active", "--quiet", name], timeout=10,
                              capture_output=True).returncode == 0 for name in ("cron", "crond"))


def audit():
    active_data(BASE)
    for name in ("crontab", "systemctl", "timeout", "flock", "logger"):
        check(shutil.which(name), "Programme absent sur OVH : " + name)
    check(daemon_running(), "Service cron inactif")
    read_cron()
    print("Planning accessible, service cron actif et version OVH accessible.")


def stamp(file):
    try:
        return int(file.read_text("ascii").strip())
    except (FileNotFoundError, ValueError):
        return 0


def record(file, value):
    with tempfile.NamedTemporaryFile(mode="w", dir=file.parent, delete=False) as out:
        out.write(str(value) + "\n")
    os.replace(out.name, file)


def alert(reason):
    print("ALERTE vidéos : " + reason, file=sys.stderr)
    if shutil.which("logger"):
        subprocess.run(["logger", "-p", "user.err", "-t", "deadelustv-videos", "--", reason],
                       timeout=5, check=False)


def fetch_youtube(folder, output):
    # Aucune clé et aucun téléchargement de vidéo. Le collecteur refuse les directs.
    result = subprocess.run([sys.executable, "-I", "-B", str(folder / "update-youtube.py"),
                             "--output", str(output)], capture_output=True, timeout=95)
    check(result.returncode == 0, "Collecte YouTube refusée ou indisponible")
    data = json.loads(output.read_text("utf-8"))
    check(data.get("channelId") == "UCTHePQHat_CYO3tqRfxLFRw"
          and re.fullmatch(r"[a-zA-Z0-9_-]{11}", data.get("videoId", "")),
          "Réponse YouTube inattendue")
    return data["videoId"]


def publish(source, destination):
    check(not destination.is_symlink(), "Lien symbolique refusé dans les données")
    if destination.exists() and destination.read_bytes() == source.read_bytes():
        return False
    source.chmod(0o644)
    os.replace(source, destination)
    return True


def tick(trial=False):
    with lock(OPS):
        # Un essai ne doit pas tourner une deuxième fois si la connexion SSH est coupée.
        if trial and ((HERE / "trial.ok").exists() or (HERE / "trial.failed").exists()):
            return
        with tempfile.TemporaryDirectory(dir=OPS) as tmp:
            youtube = Path(tmp) / "latest-youtube.json"
            video_id = fetch_youtube(HERE, youtube)
            with lock(BASE):
                destination = active_data(BASE) / youtube.name
                changed = publish(youtube, destination)
                record(OPS / "youtube.ok", now())
                if trial:
                    record(HERE / "trial.ok", now())
                print("YouTube", video_id, "actualisé" if changed else "inchangé")


def install():
    audit()
    check(HERE.parent == OPS and re.fullmatch(r"[a-f0-9]{40}-[0-9]+-[0-9]+", HERE.name),
          "Dossier d'installation inattendu")
    check(not (HERE / "trial.ok").exists(), "Essai déjà effectué pour cette version")
    previous = read_cron()
    final = edit_cron(previous, cron_line(HERE))
    # Essai via le vrai service cron, limité dans le temps. Aucune sortie de crontab publiée.
    deadline = now() + 180
    trial = edit_cron(previous, cron_line(HERE, deadline))
    replace_cron(previous, trial)
    try:
        while now() < deadline and not stamp(HERE / "trial.ok"):
            check(not (HERE / "trial.failed").exists(), "Échec de la collecte YouTube par cron, planning précédent conservé")
            time.sleep(2)
        check(stamp(HERE / "trial.ok"), "Le test réel par cron n'a pas confirmé la collecte")
        replace_cron(trial, final)
    except BaseException:
        if read_cron() == trial:
            replace_cron(trial, previous)
        raise
    record(OPS / "enabled", now())
    print("Test cron réussi et lecture du planning confirmée. YouTube à chaque heure à la minute 17.")


def health():
    last = stamp(OPS / "youtube.ok")
    check(last and 0 <= now() - last <= MAX_AGE, "Dernier succès VPS absent ou antérieur à 90 minutes")
    check(daemon_running(), "Service cron arrêté")
    entries = [line for line in read_cron().splitlines() if line.endswith(MARKER.encode())]
    check(len(entries) == 1 and entries[0].startswith(b"17 * * * * ")
          and b"/home_videos.py tick " in entries[0], "Planning horaire absent ou invalide")
    print("Dernier succès du VPS il y a", now() - last, "secondes. Programmation horaire active.")


def main():
    import pwd
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=["audit", "install", "disable", "health", "tick", "trial"])
    parser.add_argument("deadline", nargs="?", type=int)
    args = parser.parse_args()
    check(pwd.getpwuid(os.geteuid()).pw_name == USER and not OPS.is_symlink(), "Compte ou répertoire OVH incorrect")
    if args.mode == "audit":
        audit()
    elif args.mode == "install":
        install()
    elif args.mode == "disable":
        original = read_cron()
        replace_cron(original, edit_cron(original, None))
        (OPS / "enabled").unlink(missing_ok=True)
        print("Tâche horaire retirée, les autres tâches restent inchangées.")
    elif args.mode == "health":
        health()
    elif args.mode == "trial":
        if args.deadline and now() < args.deadline:
            try:
                tick(trial=True)
            except Exception:
                record(HERE / "trial.failed", now())
                raise
    else:
        tick()


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        alert(str(error) if isinstance(error, RuntimeError) else type(error).__name__)
        sys.exit(1)
