#!/usr/bin/env python3
"""Package the calm boards (the six apps and the Usage page) as standalone pages that run outside the design canvas.

    python3 standalone.py                 # prototype: build with --flag=deploy, write deploy/calm-*.html
    python3 standalone.py --no-build      # package whatever is already in out/deploy
    python3 standalone.py --live [--out=DIR]
                                          # the apps themselves: build with --flag=live (broker data, the
                                          # Hub sign-in, the suite's own browser keys) and write
                                          # planning_app.html, execution_app.html, sales_app.html,
                                          # product_designer.html, my_projects.html, orders_app.html and
                                          # usage_app.html into DIR (default: live/), and version.json beside
                                          # them: each page's version, which an open page compares with its
                                          # own to know a newer one is out (kit/version.js, December 21)
    python3 standalone.py --practice [--out=DIR]
                                          # the practice copies (help's patch 2, board W3): build with
                                          # --flag=practice (the sample data, the practice banner and
                                          # exercises, no simulations, no broker, no usage counts) and write
                                          # the six apps under the live pages' names into DIR (default:
                                          # practice/), their browser storage prefixed calm-practice:.
                                          # The root build.py puts them in practice/ beside the live pages.

Each page is one self-contained file: React 18.3.1 (the same builds the canvas loads, checked against the
canvas's integrity hashes), standalone/runtime.js, the board's template and the board's code. Pages link to
each other by their new names, keep their browser storage apart from the live apps (runtime.js), and read
the Hub's sign-in when they share its origin (kit/core.js).
"""
import base64, hashlib, json, os, re, subprocess, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
LIVE = '--live' in sys.argv
PRACTICE = '--practice' in sys.argv and not LIVE
NAMED = LIVE or PRACTICE   # the pages keep the live apps' names (the practice copies sit in practice/ beside them)
BUILT = os.path.join(ROOT, 'out', 'live' if LIVE else 'practice' if PRACTICE else 'deploy')
DEPLOY = os.path.join(ROOT, 'live' if LIVE else 'practice' if PRACTICE else 'deploy')
for _a in sys.argv[1:]:
    if _a.startswith('--out='):
        DEPLOY = os.path.abspath(_a.split('=', 1)[1])
BOARDS = [  # (built board, deployed page, app name)
    ('Main.dc.html', 'execution_app.html' if NAMED else 'calm-execution.html', 'Execution'),
    ('Sales-A.dc.html', 'sales_app.html' if NAMED else 'calm-sales.html', 'Sales'),
    ('Plan-A.dc.html', 'planning_app.html' if NAMED else 'calm-planning.html', 'Planning'),
    ('Spec-A.dc.html', 'product_designer.html' if NAMED else 'calm-product-spec.html', 'Product spec'),
    ('Mine-A.dc.html', 'my_projects.html' if NAMED else 'calm-my-projects.html', 'My Projects'),
    ('Orders-A.dc.html', 'orders_app.html' if NAMED else 'calm-orders.html', 'Orders'),
    ('Usage-A.dc.html', 'usage_app.html' if NAMED else 'calm-usage.html', 'Usage'),   # the CTO's usage page (November 30): linked from nowhere
]
if PRACTICE:   # the Usage page has no practice copy
    BOARDS = [b for b in BOARDS if b[2] != 'Usage']
PRACTICE_TITLES = {'Execution': 'Practice: R&amp;D Execution', 'Sales': 'Practice: Sales', 'Planning': 'Practice: R&amp;D Planning',
                   'Product spec': 'Practice: Product Specification', 'My Projects': 'Practice: My Projects', 'Orders': 'Practice: Orders'}
LIVE_TITLES = {'Execution': 'R&amp;D Execution', 'Sales': 'Sales', 'Planning': 'R&amp;D Planning', 'Product spec': 'Product Specification',
               'My Projects': 'My Projects', 'Orders': 'Orders', 'Usage': 'Usage'}
VENDOR = [  # the canvas runtime loads exactly these builds, with these integrity hashes
    ('standalone/vendor/react.production.min.js', 'sha384-DGyLxAyjq0f9SPpVevD6IgztCFlnMF6oW/XQGmfe+IsZ8TqEiDrcHkMLKI6fiB/Z'),
    ('standalone/vendor/react-dom.production.min.js', 'sha384-gTGxhz21lVGYNMcdJOyq01Edg0jhn/c22nsx0kyqP0TxaV5WVdsSH1fSDUf5YJj1'),
]
BUILD_MARK = '@@BUILD@@'
VERSIONS = {}   # page -> its version, as version.json has it
STORAGE_PREFIX = '' if LIVE else 'calm-practice:' if PRACTICE else 'calm-prototype:'
# the loading card's words on a live page's first paint (December 17, kit/load.js: the same as LOAD's, which
# test/load.js checks): the app takes this copy over when it mounts, so nothing moves
LOAD_TITLES = {'Execution': 'Getting Execution ready', 'Sales': 'Getting Sales ready', 'Planning': 'Getting Planning ready',
               'Product spec': 'Getting Product spec ready', 'My Projects': 'Getting your projects ready', 'Orders': 'Getting Orders ready',
               'Usage': 'Getting Usage ready'}
LOAD_LOGO = ('<svg viewBox="0 0 96 96" aria-hidden="true" focusable="false"><rect width="96" height="96" rx="33" fill="#FFFFFF"></rect>'
             '<g transform="translate(18.95 19) scale(0.9625)" fill="#000000" fill-rule="evenodd">'
             '<path class="lg-p lg-p1" d="M0 0H40V40H0Z M4 20A16 16 0 1 0 36 20A16 16 0 1 0 4 20Z"></path>'
             '<path class="lg-p lg-p2" d="M44 0H60V16H44Z M46.4 8A5.6 5.6 0 1 0 57.6 8A5.6 5.6 0 1 0 46.4 8Z"></path>'
             '<path class="lg-p lg-p3" d="M44 20H60V60H20V44H24.51A16 16 0 1 0 44 24.51Z"></path>'
             '<path class="lg-p lg-p4" d="M0 44H16V60H0Z M2.4 52A5.6 5.6 0 1 0 13.6 52A5.6 5.6 0 1 0 2.4 52Z"></path></g></svg>')
# the saved theme before anything draws (rd_theme, as the apps read it), on the card's copy and the page behind it
LOAD_THEME_JS = ("(function(){var t='light';try{var v=localStorage.getItem('rd_theme');if(v==='dark'||v==='light')t=v;"
                 "else if(v==='system')t=window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}catch(e){}"
                 "document.documentElement.setAttribute('data-calm-theme',t);var el=document.getElementById('calm-load-static');"
                 "if(el)el.setAttribute('data-theme',t)})();")


def load_static(app):
    """A live page's loading card from its first paint (kit/part-load.html's first state; kit/load.js takes it over)."""
    sk = ('<div class="cl-sk" aria-hidden="true"><div class="cl-sk-top"><i class="sk sk-t1"></i><i class="sk sk-t2"></i></div>'
          '<div class="cl-sk-tabs">' + '<i class="sk sk-tab"></i>' * 5 + '</div>'
          '<div class="cl-sk-cards">' + '<i class="sk sk-card"></i>' * 3 + '</div>'
          '<div class="cl-sk-rows"><i class="sk sk-h"></i>' + '<i class="sk sk-row"></i>' * 4 + '<i class="sk sk-row short"></i></div></div>')
    return ('<noscript><style>#calm-load-static{display:none}</style></noscript>\n'
            '<div id="calm-load-static" class="cw cl cl-static" data-theme="light">'
            '<div class="cl-side" aria-hidden="true"></div>' + sk + '<div class="cl-veil"></div>'
            '<section class="cl-card" role="status" aria-busy="true" aria-labelledby="calm-load-static-title">'
            '<span class="cl-mark is-building">' + LOAD_LOGO + '</span>'
            f'<h2 class="cl-title" id="calm-load-static-title">{LOAD_TITLES[app]}</h2>'
            '<div class="cl-say">Checking your access</div>'
            '<span class="cl-bar" aria-hidden="true"><span style="transform: scaleX(0.120)"></span></span>'
            '</section></div>\n'
            f'<script>{LOAD_THEME_JS}</script>\n')
# a live page's background from the first paint, in the saved theme (the loading card's copy sits on it)
LIVE_PAGE_CSS = 'html{background:#F2F4F7}html[data-calm-theme="dark"]{background:#0F141A}\n'
PAGE_CSS = """html,body{height:100%;margin:0}
#dc-root,#dc-root>.sc-host{height:100%}
#dc-root>.sc-host{position:relative}
.sc-logic-error,.calm-boot-error{position:fixed;top:12px;left:12px;right:12px;z-index:2147483647;max-width:72ch;padding:10px 14px;border-radius:8px;background:#9A2C22;color:#fff;font:13px/1.45 system-ui,sans-serif;white-space:pre-wrap}"""


class PackError(Exception):
    pass


def read(path):
    with open(path, encoding='utf-8') as f:
        return f.read()


def sri(path):
    with open(path, 'rb') as f:
        return 'sha384-' + base64.b64encode(hashlib.sha384(f.read()).digest()).decode()


def between(src, start, end, what):
    i = src.find(start)
    j = src.find(end, i + len(start)) if i >= 0 else -1
    if i < 0 or j < 0:
        raise PackError(f'{what}: could not find {start} … {end}')
    return src[i + len(start):j]


def script_safe(js, what):
    if re.search(r'</script', js, re.I):
        raise PackError(f'{what}: contains "</script"')
    if '<!--' in js:
        raise PackError(f'{what}: contains "<!--"')
    return js


def rename_links(text):
    """Main.dc.html -> calm-execution.html, and so on (template hrefs and the code's own links)."""
    names = {b[:-len('.dc.html')]: page for b, page, _ in BOARDS}
    if PRACTICE:   # the practice copies have no Usage page: a link to it goes to the real one
        names['Usage-A'] = '../usage_app.html'
    return re.sub(r'\b(' + '|'.join(re.escape(n) for n in names) + r')\.dc\.html\b', lambda m: names[m.group(1)], text)


def package(board, page, app, vendor_js, runtime_js):
    src = read(os.path.join(BUILT, board))
    title = between(src, '<title>', '</title>', board).strip()
    xdc = between(src, '<x-dc>', '</x-dc>', board)
    helmet = between(xdc, '<helmet>', '</helmet>', board).strip()
    template = xdc[xdc.index('</helmet>') + len('</helmet>'):].strip()
    m = re.search(r'<script type="text/x-dc" data-dc-script[^>]*>\n?(.*)</script>\s*</body>', src, re.S)
    if not m:
        raise PackError(f'{board}: no board script')
    js = m.group(1)
    if '{{' in helmet:
        raise PackError(f'{board}: the helmet has holes; standalone pages expect a static head')
    if '.dc.html' not in template:
        raise PackError(f'{board}: expected links to the other boards in the template')
    template, js = rename_links(template), rename_links(js)
    left = re.findall(r'[\w-]+\.dc\.html', template + js)
    if left:
        raise PackError(f'{board}: links left to canvas boards: {sorted(set(left))[:5]}')
    script_safe(js, board)
    tpl_json = json.dumps(template, ensure_ascii=False).replace('<', '\\u003c').replace('\u2028', '\\u2028').replace('\u2029', '\\u2029')
    page_title = LIVE_TITLES[app] if LIVE else PRACTICE_TITLES[app] if PRACTICE else re.sub(r', calm workspace$', '', title) + ', calm prototype'
    html = (
        '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
        + ('' if LIVE else '<meta name="robots" content="noindex">\n') +
        f'<title>{page_title}</title>\n'
        f'{helmet}\n<style>\n{PAGE_CSS}\n' + (LIVE_PAGE_CSS if LIVE else '') + '</style>\n</head>\n<body>\n'
        + (load_static(app) if LIVE else '') +
        '<div id="dc-root"><noscript>This prototype needs JavaScript.</noscript></div>\n'
        + ''.join(f'<script>\n{js_}\n</script>\n' for js_ in vendor_js)
        + f'<script>\n{runtime_js}\n</script>\n'
        '<script>\n'
        'CalmRuntime.boot({\n'
        f'  name: {json.dumps(board[:-len(".dc.html")])},\n'
        f'  storagePrefix: {json.dumps(STORAGE_PREFIX)},\n'
        f'  template: {tpl_json},\n'
        '  logic: function (DCLogic, StreamableLogic, React, window) {\n'
        f'{js}\n'
        ';return (typeof Component !== "undefined" && Component) || undefined;\n'
        '  }\n'
        '});\n'
        '</script>\n</body>\n</html>\n'
    )
    if LIVE:
        # the page's version: a hash of all it is made of, written into its own code (kit/version.js)
        if html.count(BUILD_MARK) != 1:
            raise PackError(f'{board}: expected {BUILD_MARK} once, for the page\'s version')
        VERSIONS[page] = hashlib.sha256(html.encode('utf-8')).hexdigest()[:10]
        html = html.replace(BUILD_MARK, VERSIONS[page])
    os.makedirs(DEPLOY, exist_ok=True)
    out = os.path.join(DEPLOY, page)
    with open(out, 'w', encoding='utf-8') as f:
        f.write(html)
    print(f'packaged {page:<24} {len(html.encode("utf-8")) / 1024:8.1f} KB  ({app}, from {board})')
    return out


def write_versions():
    """version.json, beside the live pages: { page: { v: its version, day: its newest release note's } }."""
    import importlib.util
    spec = importlib.util.spec_from_file_location('calm_build', os.path.join(ROOT, 'build.py'))
    cb = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(cb)
    notes = cb.read_notes(read(os.path.join(ROOT, 'RELEASES.md')))
    keys = {'Execution': 'exec', 'Sales': 'sales', 'Planning': 'plan', 'Product spec': 'spec', 'My Projects': 'mine', 'Orders': 'orders', 'Usage': 'usage'}
    out = {}
    for _, page, app in BOARDS:
        note = next(iter(cb.notes_for(keys[app], notes)), None)
        out[page] = {'v': VERSIONS[page], 'day': note['id'][:10] if note else ''}
    path = os.path.join(DEPLOY, 'version.json')
    with open(path, 'w', encoding='utf-8') as f:
        f.write(json.dumps(out, indent=2, sort_keys=True) + '\n')
    print('wrote version.json: ' + ', '.join(f'{p[:-5]} {VERSIONS[p]}' for p in sorted(VERSIONS)))


def main():
    if '--no-build' not in sys.argv:
        flag, out = ('--flag=live', '--out=out/live') if LIVE else ('--flag=practice', '--out=out/practice') if PRACTICE else ('--flag=deploy', '--out=out/deploy')
        r = subprocess.run([sys.executable, os.path.join(ROOT, 'build.py'), flag, out], cwd=ROOT)
        if r.returncode:
            sys.exit('build failed')
    vendor_js = []
    for rel, want in VENDOR:
        path = os.path.join(ROOT, rel)
        got = sri(path)
        if got != want:
            sys.exit(f'{rel}: integrity {got} does not match the canvas runtime\'s {want}')
        vendor_js.append(script_safe(read(path).strip(), rel))
    runtime_js = script_safe(read(os.path.join(ROOT, 'standalone', 'runtime.js')).strip(), 'standalone/runtime.js')
    try:
        for board, page, app in BOARDS:
            package(board, page, app, vendor_js, runtime_js)
        if LIVE:
            write_versions()
    except PackError as e:
        sys.exit(f'PACKAGE FAILED: {e}')


if __name__ == '__main__':
    main()
