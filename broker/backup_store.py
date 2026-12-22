"""
backup_store.py: a copy of every document each night, kept on the broker's Railway volume (December 22, 2026; N-2 in
the project doc claude/suite-audit.md). The routes, the nightly run and putting a document back: backup_routes.py.

JSONBin keeps one version of each document, so a deletion or a bad save can't be undone there. Here each night's copy
is one zip file holding every /state document as the broker answers it, the roster (names and roles, never a PIN) and
manifest.json. That is the folder ops/backup_docs.py makes, so a copy downloaded and unzipped can also be put back
with `python ops/backup_docs.py --restore DIR --yes`.

    <folder>/2026-12-23.zip                  a night's copy
    <folder>/2026-12-23-171502-asked.zip     Back up now
    <folder>/2026-12-23-171502-before.zip    kept just before something was put back (its manifest says what, from
                                             which copy, and by whom)
    <folder>/status.json                     a night that failed: how many tries, why, and when the next one is

Kept: every night's for 30 nights, then each month's first for a year; the asked and before ones for 30 days. Only a
copy that was taken lets older ones go, so nights that fail never thin out what there is.
A copy is written beside its name, read back and compared, and only then given its name: a file with a copy's name is
a whole one.

Nothing here reads a document or knows a route: it is given the documents and the time, so all of it is tested in a
temporary folder.
"""
import datetime
import hashlib
import json
import os
import re
import secrets
import threading
import zipfile
import zlib

NIGHT_HOUR = 9            # 09:00 UTC: 2 in the morning in Boise, 3 in summer
KEEP_DAYS = 30
KEEP_MONTHS = 12
RETRY_MIN = (10, 20, 40, 60)   # minutes to the next try after a failed one; the last again and again, until the next night
MANIFEST = "manifest.json"
ROSTER = "roster.json"
STATUS = "status.json"
KINDS = ("night", "asked", "before")
ID = re.compile(r"^(\d{4}-\d{2}-\d{2})(?:-(\d{6})-(asked|before))?\Z")
UTC = datetime.timezone.utc

LOCK = threading.RLock()       # one writer of the folder at a time
_READ = {}                     # path -> (mtime, size, its manifest): a manifest is read once, not at every list
_HELD = {}                     # the last night's failure, for a folder that can't be written (status.json's place)


class Missing(Exception):
    """No such copy, or no such document in it."""


class Broken(Exception):
    """A copy that can't be read back as it was written."""


def _env(name):
    return (os.environ.get(name) or "").strip()


# ---- where ----------------------------------------------------------------------------------------------------------
def folder():
    """Where the copies are kept: BACKUP_DIR; else `backups` on the volume Railway attached to this service (it sets
    RAILWAY_VOLUME_MOUNT_PATH itself); else beside the usage counts (USAGE_DB). '' with none of them: backups are off."""
    if _env("BACKUP_DIR"):
        return _env("BACKUP_DIR")
    if _env("RAILWAY_VOLUME_MOUNT_PATH"):
        return os.path.join(_env("RAILWAY_VOLUME_MOUNT_PATH"), "backups")
    beside = os.path.dirname(_env("USAGE_DB"))
    return os.path.join(beside, "backups") if beside else ""


def enabled():
    return bool(folder())


def on_volume():
    """Whether the copies outlive a redeploy: the folder is on the volume Railway attached, or on a mount of its own.
    A folder in the container itself goes with it, and copies there would only look safe."""
    if not enabled():
        return False
    d = os.path.realpath(folder())
    v = _env("RAILWAY_VOLUME_MOUNT_PATH")
    if v and os.path.commonpath([os.path.realpath(v), d]) == os.path.realpath(v):
        return True
    while d != os.path.dirname(d):
        if os.path.ismount(d):
            return True
        d = os.path.dirname(d)
    return False


def _path(copy_id):
    if not isinstance(copy_id, str) or not ID.match(copy_id):
        raise Missing(copy_id)
    return os.path.join(folder(), copy_id + ".zip")


# ---- when -----------------------------------------------------------------------------------------------------------
def _at(now):
    return datetime.datetime.fromtimestamp(now, UTC)


def night_of(now):
    """The last night that should have its copy by now: (the copy's id, when it was due)."""
    t = _at(now)
    due = t.replace(hour=NIGHT_HOUR, minute=0, second=0, microsecond=0)
    if due > t:
        due -= datetime.timedelta(days=1)
    return due.date().isoformat(), due.timestamp()


def next_night(now):
    """When the next night's copy is due."""
    return night_of(now)[1] + 24 * 60 * 60


def new_id(kind, now):
    """The id of a copy taken now: a night's is its date, the others' their second, the next free one."""
    if kind == "night":
        return night_of(now)[0]
    t = _at(now)
    while True:
        copy_id = t.strftime("%Y-%m-%d-%H%M%S-") + kind
        if not os.path.exists(_path(copy_id)):
            return copy_id
        t += datetime.timedelta(seconds=1)


def kind_of(copy_id):
    return ID.match(copy_id).group(3) or "night"


# ---- writing ---------------------------------------------------------------------------------------------------------
def digest(doc):
    """A document's fingerprint: the same for the same content, whatever the order of its fields."""
    return hashlib.sha256(json.dumps(doc, sort_keys=True, separators=(",", ":")).encode("utf-8")).hexdigest()[:20]


def _file_of(name, taken):
    """A document's file name in the copy: never a path, never one already taken."""
    base = re.sub(r"[^A-Za-z0-9._-]", "_", name).lstrip(".") or "doc"
    out, n = base + ".json", 1
    while out in taken or out in (MANIFEST, ROSTER):
        n += 1
        out = f"{base}~{n}.json"
    taken.add(out)
    return out


def _bytes(value):
    # escaped to ASCII: a page can cut an emoji in half, and half of one has no UTF-8
    return json.dumps(value, separators=(",", ":")).encode("ascii")


def write(kind, docs, now, roster=None, missing=(), by="", about=None):
    """Keep a copy of `docs` ({name: {version, etag, updatedAt, doc}}, as GET /state answers) and return its id. The
    file gets its name only once it has been read back and compared, so a full disk or a crash leaves no half copy."""
    if not docs:
        raise ValueError("no documents to keep")
    with LOCK:
        os.makedirs(folder(), exist_ok=True)
        copy_id = new_id(kind, now)
        taken, files, listed = set(), {}, {}
        for name, body in docs.items():
            f = _file_of(name, taken)
            files[f] = _bytes(body)
            listed[name] = {"file": f, "version": body.get("version"), "etag": body.get("etag"),
                            "updatedAt": body.get("updatedAt"), "bytes": len(files[f]), "sum": digest(body.get("doc"))}
        if roster is not None:
            files[ROSTER] = _bytes(roster)
        manifest = {
            "tool": "broker/backup_store.py", "id": copy_id, "kind": kind, "by": by or "", "about": about,
            "at": now, "createdAt": _at(now).strftime("%Y-%m-%dT%H:%M:%SZ"), "docs": listed,
            "roster": {"file": ROSTER, "users": len((roster or {}).get("users") or [])} if roster is not None else None,
            "missing": sorted(missing),
        }
        files[MANIFEST] = json.dumps(manifest, indent=1).encode("ascii")
        tmp = os.path.join(folder(), ".writing-" + secrets.token_hex(6))
        try:
            with open(tmp, "wb") as fh:
                with zipfile.ZipFile(fh, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
                    for f, data in files.items():
                        z.writestr(f, data)
                fh.flush()
                os.fsync(fh.fileno())
            _compare(tmp, files)
            os.replace(tmp, _path(copy_id))
        finally:
            if os.path.exists(tmp):
                os.unlink(tmp)
        return copy_id


def _compare(path, files):
    """The file on the disk holds exactly what was to be kept."""
    try:
        with zipfile.ZipFile(path) as z:
            if sorted(z.namelist()) != sorted(files) or any(z.read(f) != data for f, data in files.items()):
                raise Broken("the copy read back is not what was written")
    except (zipfile.BadZipFile, OSError, EOFError, zlib.error) as e:
        raise Broken(f"the copy can't be read back ({type(e).__name__})") from e


# ---- reading ---------------------------------------------------------------------------------------------------------
def ids():
    """Every copy's id, by the time it was taken, newest first."""
    try:
        names = os.listdir(folder()) if enabled() else []
    except FileNotFoundError:
        names = []
    out = [n[:-4] for n in names if n.endswith(".zip") and ID.match(n[:-4])]
    return sorted(out, key=_due, reverse=True)


def _due(copy_id):
    """When a copy was taken, by its name: a night's, the hour it was due."""
    day, second, _ = ID.match(copy_id).groups()
    return datetime.datetime.strptime(day + (second or f"{NIGHT_HOUR:02d}0000"), "%Y-%m-%d%H%M%S").replace(tzinfo=UTC).timestamp()


def manifest(copy_id):
    """What a copy holds. Missing: no such copy; Broken: it can't be read."""
    path = _path(copy_id)
    try:
        st = os.stat(path)
    except OSError as e:
        raise Missing(copy_id) from e
    seen = _READ.get(path)
    if seen and seen[:2] == (st.st_mtime_ns, st.st_size):
        return seen[2]
    m = json.loads(_member(path, MANIFEST))
    if not isinstance(m, dict) or not isinstance(m.get("docs"), dict):
        raise Broken("no list of its documents")
    m = dict(m, id=copy_id, kind=kind_of(copy_id), size=st.st_size)
    _READ[path] = (st.st_mtime_ns, st.st_size, m)
    return m


def _member(path, name):
    try:
        with zipfile.ZipFile(path) as z:
            return z.read(name)
    except FileNotFoundError as e:
        raise Missing(name) from e
    except (KeyError, zipfile.BadZipFile, OSError, EOFError, zlib.error) as e:
        raise Broken(f"{name} can't be read ({type(e).__name__})") from e


def entries():
    """Every copy, newest first, as the page lists them: what each document's version was, never its content."""
    out = []
    for copy_id in ids():
        try:
            m = manifest(copy_id)
        except Missing:
            continue                      # let go between the list and the read
        except (Broken, ValueError):
            out.append({"id": copy_id, "kind": kind_of(copy_id), "at": _due(copy_id), "broken": True})
            continue
        at = m.get("at") if isinstance(m.get("at"), (int, float)) else _due(copy_id)
        out.append({"id": copy_id, "kind": m["kind"], "at": at, "by": m.get("by") or "", "about": m.get("about"),
                    "size": m["size"], "missing": m.get("missing") or [],
                    "docs": {n: d.get("version") for n, d in m["docs"].items()}})
    return sorted(out, key=lambda e: e["at"], reverse=True)       # a night's copy can be taken late


def document(copy_id, name):
    """A document as it was: {version, etag, updatedAt, doc}. Broken when it isn't what the copy says it is."""
    d = manifest(copy_id)["docs"].get(name)
    if d is None:
        raise Missing(name)
    try:
        body = json.loads(_member(_path(copy_id), d["file"]))
    except ValueError as e:
        raise Broken(f"{name} can't be read") from e
    if not isinstance(body, dict) or "doc" not in body or digest(body["doc"]) != d.get("sum"):
        raise Broken(f"{name} is not as it was kept")
    return body


def content(copy_id):
    """The copy's file, for a download."""
    path = _path(copy_id)
    try:
        with open(path, "rb") as fh:
            return fh.read()
    except FileNotFoundError as e:
        raise Missing(copy_id) from e


# ---- how long -------------------------------------------------------------------------------------------------------
def doomed(copy_ids, now):
    """The copies to let go at `now`: a night's after KEEP_DAYS nights, unless it is the first its month has; that one
    after KEEP_MONTHS months; the asked and before ones after KEEP_DAYS days."""
    today = _at(now).date()
    first = {}
    for i in sorted(i for i in copy_ids if kind_of(i) == "night"):
        first.setdefault(i[:7], i)
    out = []
    for i in copy_ids:
        day = datetime.date.fromisoformat(i[:10])
        months = (today.year - day.year) * 12 + today.month - day.month
        if (today - day).days < KEEP_DAYS or (first.get(i[:7]) == i and months <= KEEP_MONTHS):
            continue
        out.append(i)
    return sorted(out)


def prune(now):
    """Let the old copies go, and any half-written file a crash left behind. Returns what went."""
    gone = []
    with LOCK:
        for i in doomed(ids(), now):
            try:
                os.unlink(_path(i))
                gone.append(i)
            except OSError:
                pass                      # still there: the next night tries again
            _READ.pop(_path(i), None)
        for n in os.listdir(folder()) if os.path.isdir(folder()) else []:
            if n.startswith(".writing-"):
                try:
                    os.unlink(os.path.join(folder(), n))
                except OSError:
                    pass
    return gone


# ---- a night that failed ------------------------------------------------------------------------------------------
def status():
    """{night, tries, why, at, again} of the last night while it has failed; {} once it has its copy."""
    try:
        with open(os.path.join(folder(), STATUS), encoding="utf-8") as fh:
            s = json.load(fh)
        return s if isinstance(s, dict) else {}
    except (OSError, ValueError):
        return dict(_HELD)


def failed(night, why, now):
    """A try that failed: count it, and say when the next one is. The count starts over with a new night."""
    s = status()
    tries = (s.get("tries") or 0) + 1 if s.get("night") == night else 1
    s = {"night": night, "tries": tries, "why": str(why)[:200], "at": now,
         "again": now + 60 * RETRY_MIN[min(tries, len(RETRY_MIN)) - 1]}
    _HELD.clear()
    _HELD.update(s)
    with LOCK:
        try:
            os.makedirs(folder(), exist_ok=True)
            tmp = os.path.join(folder(), ".writing-" + secrets.token_hex(6))
            with open(tmp, "w", encoding="utf-8") as fh:
                json.dump(s, fh)
            os.replace(tmp, os.path.join(folder(), STATUS))
        except OSError:
            pass                          # a full or missing volume: this process still says so
    return s


def cleared():
    """The night has its copy: nothing to say about it any more."""
    _HELD.clear()
    try:
        os.unlink(os.path.join(folder(), STATUS))
    except OSError:
        pass
