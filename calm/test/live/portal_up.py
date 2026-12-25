#!/usr/bin/env python3
"""
portal_up.py: run the REAL Analysis Portal server (analysis-portal-lite, app.main) on 127.0.0.1, for the browser
test of its usage counts (e2e.js, "Analysis Portal" section; December 1, 2026).

    python3 -I portal_up.py PORTAL_DIR [--usage-url URL --usage-token TOKEN] [--jobs-dir DIR] [--admin-code CODE]
                            [--signin-token TOKEN --session-secret SECRET] [--signin off] [--frame-ancestors ORIGINS]
                            [--store-url URL --store-key KEY --store-index BIN] [--execution-url URL] [--exit-with-parent]

PORTAL_DIR is the analysis-portal-lite folder (the one holding app/ and scripts/). Its app is imported from there
by path; run this with -I, from another folder, so nothing else is picked up on the way. When it answers it prints,
flushed:

    PORTAL_URL=http://127.0.0.1:<port>

Its environment: USAGE_URL and USAGE_TOKEN from --usage-url and --usage-token (where it passes the page's usage
counts on to, and with what; unset without them, as on the test portal), JOBS_DIR=--jobs-dir (default a new
temporary folder), ADMIN_CODE=--admin-code (unset without it), MAX_WORKERS=2. Every other JSONBIN_* or USAGE_*
variable and every proxy variable is removed, so analyses run and nothing is stored or read elsewhere, and the
process refuses to connect to any host but this one. The portal's own sign-in (December 3): SIGNIN_TOKEN and
SESSION_SECRET from --signin-token and --session-secret (it asks the broker at USAGE_URL about PINs), SIGNIN from
--signin (off: no sign-in, as a test portal), FRAME_ANCESTORS from --frame-ancestors; any other SIGNIN*,
SESSION_SECRET or FRAME_ANCESTORS is removed too, so without them the portal opens nothing.

With --store-url (this run's fakebin, broker.fakebinUrl) it stores what it analyzes there as it does in JSONBin, with
--store-key, listing it in the bin --store-index: the one this run's broker reads as the portal's list. So a sample
analyzed here reaches the objectives that follow the portal (December 24, 2026), and the line under it links to
--execution-url. Its list is packed from the first entry on, as the live one is by its size.
"""

import argparse
import importlib.util
import ipaddress
import os
import socket
import sys
import tempfile
import threading
import time


def main():
    p = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    p.add_argument("portal_dir")
    p.add_argument("--usage-url", default="")
    p.add_argument("--usage-token", default="")
    p.add_argument("--jobs-dir", default="")
    p.add_argument("--admin-code", default="")
    p.add_argument("--signin-token", default="")
    p.add_argument("--session-secret", default="")
    p.add_argument("--signin", default="")
    p.add_argument("--frame-ancestors", default="")
    p.add_argument("--store-url", default="")
    p.add_argument("--store-key", default="")
    p.add_argument("--store-index", default="")
    p.add_argument("--execution-url", default="")
    p.add_argument("--exit-with-parent", action="store_true")
    args = p.parse_args()

    root = os.path.abspath(args.portal_dir)
    if not os.path.isfile(os.path.join(root, "app", "main.py")):
        sys.exit("portal_up: no app/main.py under " + root)

    for k in list(os.environ):
        if k.startswith(("JSONBIN", "USAGE_", "SIGNIN", "SESSION_SECRET", "FRAME_ANCESTORS", "EXECUTION_URL")) or k.lower() in ("http_proxy", "https_proxy", "all_proxy", "no_proxy"):
            del os.environ[k]
    if args.usage_url:
        os.environ["USAGE_URL"] = args.usage_url
    if args.usage_token:
        os.environ["USAGE_TOKEN"] = args.usage_token
    os.environ["JOBS_DIR"] = args.jobs_dir or tempfile.mkdtemp(prefix="portal-jobs-")
    os.environ["MAX_WORKERS"] = "2"
    os.environ.pop("ADMIN_CODE", None)
    if args.admin_code:
        os.environ["ADMIN_CODE"] = args.admin_code
    for k, v in (("SIGNIN_TOKEN", args.signin_token), ("SESSION_SECRET", args.session_secret), ("SIGNIN", args.signin),
                 ("FRAME_ANCESTORS", args.frame_ancestors), ("EXECUTION_URL", args.execution_url)):
        if v:
            os.environ[k] = v
    if args.store_url:
        os.environ.update(JSONBIN_API_KEY=args.store_key, JSONBIN_INDEX_BIN_ID=args.store_index, JSONBIN_COLLECTION_ID="e2e-collection", JSONBIN_INDEX_PACK_OVER="1")

    # nothing leaves this machine: a connection to any host but this one is refused
    real_connect = socket.socket.connect

    def local_only(self, address):
        if self.family in (socket.AF_INET, socket.AF_INET6):
            host = address[0]
            try:
                ok = ipaddress.ip_address(host).is_loopback
            except ValueError:
                ok = host == "localhost"
            if not ok:
                raise ConnectionRefusedError("portal_up: no connections leave this machine (" + str(host) + ")")
        return real_connect(self, address)

    socket.socket.connect = local_only

    if args.store_url:
        # fakebin.py, beside this file, by its path: this runs isolated (-I), so its folder isn't searched
        spec = importlib.util.spec_from_file_location("fakebin", os.path.join(os.path.dirname(os.path.abspath(__file__)), "fakebin.py"))
        fakebin = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(fakebin)
        fakebin.install_redirect(args.store_url)

    sys.path.insert(0, root)
    import uvicorn
    from app.main import app

    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    sock.bind(("127.0.0.1", 0))
    sock.listen(64)
    server = uvicorn.Server(uvicorn.Config(app, log_level="warning", lifespan="on"))

    def announce():
        while not server.started:
            time.sleep(0.05)
        print("PORTAL_URL=http://127.0.0.1:%d" % sock.getsockname()[1], flush=True)

    threading.Thread(target=announce, name="announce", daemon=True).start()

    if args.exit_with_parent:
        ppid = os.getppid()

        def watch():
            while True:
                time.sleep(0.5)
                if os.getppid() != ppid:
                    server.should_exit = True
                    time.sleep(5)
                    os._exit(0)

        threading.Thread(target=watch, name="parent-watch", daemon=True).start()

    server.run(sockets=[sock])


if __name__ == "__main__":
    main()
