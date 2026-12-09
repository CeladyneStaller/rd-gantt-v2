#!/usr/bin/env python3
"""Put data-help keys on every button and link of the given folders' templates (December 8, 2026;
claude/help-rollout-plan.md, CONTRACT.md §10). Kept so the keys can go in again on another base (the Freeze rule).

    python3 help/keys.py                      report what it would do, patch 1's folders (run from calm/)
    python3 help/keys.py --write              and do it
    python3 help/keys.py --write mods/kb      only these folders
    python3 help/keys.py --report keys.csv    the report as a table (file, line, key, how, label, title)

A tag that has a key keeps it. For one that hasn't, in this order:
  1. the table below (KEYS): a file, a piece of the tag, the key, and data-hid for a button that acts on one item;
  2. a backdrop (aria-label Close menu or Close panel): data-help="none";
  3. the shared buttons by their name: Close, Cancel, Back, Done, Save, Dismiss, More actions, Move up, Move down (ui.*);
  4. a button in a segmented group (role="group" aria-label="X"): the folder's name and X;
  5. its words (the text on it, else its aria-label), when they are written out;
  6. its handler ({{a.b.c}}: the last two parts).
Titles come off keyed buttons: an icon-only one without an aria-label takes the title as its aria-label; a title built
in the view model that says more than the aria-label becomes data-off (on a button that can be disabled) or data-note;
a written-out title goes (the words say it). Keys built in the view model (data-help="{{x.help}}") are written in the
JS, item by item."""
import csv, os, re, sys

CALM = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PATCH1 = ['apps/exec', 'apps/mine'] + ['mods/' + m for m in 'kpi pull kr gates kb ord fmea raid step etb initm review okrl xokr plk'.split()]
SKIP_FILES = {'mods/plk/slot-overview.html'}   # Planning's own Plan locks panel: patch 2
UI = {'Close': 'ui.close', 'Cancel': 'ui.cancel', 'Back': 'ui.back', 'Done': 'ui.done', 'Save': 'ui.save', 'Dismiss': 'ui.dismiss',
      'More actions': 'ui.more', 'Move up': 'ui.up', 'Move down': 'ui.down'}
BACKDROPS = ('Close menu', 'Close panel')
SMALL = {'a', 'an', 'the', 'to', 'of', 'for', 'this', 'it', 'in', 'on', 'and', 'or', 'its', 'with', 'from', 'by'}

# (file, a piece of the opening tag, key, data-hid hole or None, which: 'all' or the n-th match)
KEYS = []


def K(file, anchor, key, hid=None, which='all'):
    KEYS.append((file, anchor, key, hid, which))


def name_of(folder):
    return folder.split('/')[1]


def camel(words):
    ws = [w for w in re.split(r'[^A-Za-z0-9]+', words) if w]
    ws = [w for w in ws if w.lower() not in SMALL] or ws
    ws = ws[:4]
    if not ws:
        return ''
    return ws[0][0].lower() + ws[0][1:] + ''.join(w[0].upper() + w[1:] for w in ws[1:])


def attr(tag, n):
    m = re.search(r'\s' + re.escape(n) + r'="([^"]*)"', tag)
    return m.group(1) if m else None


def visible(src, end, tagname):
    close = src.find('</' + tagname + '>', end)
    inner = src[end:close] if close >= 0 else ''
    inner = re.sub(r'<svg.*?</svg>', '', inner, flags=re.S)
    inner = re.sub(r'<sc-if[^>]*>|</sc-if>|<sc-for[^>]*>|</sc-for>', '', inner)
    inner = re.sub(r'<[^>]+>', ' ', inner)
    return re.sub(r'\s+', ' ', inner).strip()


def seg_group(src, pos):
    """the aria-label of the segmented group (role="group") the tag sits in, if it does"""
    at = src.rfind('role="group"', 0, pos)
    while at >= 0:
        t0 = src.rfind('<', 0, at)
        t1 = src.find('>', at)
        m = re.match(r'<([a-z]+)\b', src[t0:t1])
        if m:
            name = m.group(1)
            depth = 1
            for x in re.finditer(r'<(/?)' + name + r'\b', src[t1 + 1:pos]):
                depth += -1 if x.group(1) else 1
                if depth == 0:
                    break
            if depth >= 1:
                lab = re.search(r'aria-label="([^"{]+)"', src[t0:t1])
                return lab.group(1) if lab else None
        at = src.rfind('role="group"', 0, t0)
    return None


def derive(folder, src, m, tag, text):
    aria = attr(tag, 'aria-label')
    if aria in BACKDROPS:
        return 'none', 'backdrop'
    label = text if text and '{{' not in text else (aria if aria and '{{' not in aria else '')
    if label in UI:
        return UI[label], 'shared'
    title = attr(tag, 'title')
    if not label and title in UI:
        return UI[title], 'shared'
    g = seg_group(src, m.start())
    if g:
        return name_of(folder) + '.' + camel(g) + ('Pick' if camel(g) in ('answer',) else ''), 'group'
    if label:
        return name_of(folder) + '.' + camel(label), 'words'
    on = attr(tag, 'onClick') or ''
    h = re.match(r'\{\{([^}]+)\}\}', on)
    if h:
        parts = [p for p in h.group(1).split('.') if p and not p.startswith('$')]
        return name_of(folder) + '.' + camel(' '.join(parts[-2:])), 'handler'
    href = attr(tag, 'href') or ''
    return name_of(folder) + '.' + camel(href.split('/')[-1].split('.')[0] or 'link'), 'href'


# titles built in the view model that only name the action and the item, or say open or closed (which
# aria-expanded says): they go, and the words say it. The rest that differ from the name become data-note.
DROP_NOTES = {
    '{{sh.pickTitle}}', '{{sh.vw.openTitle}}', '{{initm.toggleAria}}', '{{kb.bl.togTitle}}', '{{kpi_l.aria}}',
    '{{kpi_r.openTitle}}', '{{kpi_r.valTitle}}', '{{rvg.toggleLabel}}', '{{rvr.subToggleLabel}}',
    '{{r.tgtTitle}}', '{{sh.due.title}}', '{{fm.caretTitle}}', '{{fe.caretTitle}}', '{{fc.caretTitle}}',
}


def fix_title(src, m, tag, tagname, key):
    """the title off a keyed button: to aria-label, data-off or data-note, or gone"""
    nm = re.search(r'\sdata-note="([^"]*)"', tag)
    if nm and nm.group(1) in DROP_NOTES:   # a note written by an earlier run that this table now drops
        return tag.replace(nm.group(0), '', 1), 'note off'
    tm = re.search(r'\stitle="([^"]*)"', tag)
    if not tm:
        return tag, ''
    val = tm.group(1)
    aria = attr(tag, 'aria-label')
    text = visible(src, m.end(), tagname)
    if aria is None and not text:
        return tag.replace(tm.group(0), ' aria-label="' + val + '"', 1), 'title to aria-label'
    if '{{' in val and val != aria and val not in DROP_NOTES:
        a = 'data-off' if re.search(r'\sdisabled="', tag) else 'data-note'
        return tag.replace(tm.group(0), ' ' + a + '="' + val + '"', 1), 'title to ' + a
    return tag.replace(tm.group(0), '', 1), 'title off'


def run(folders, write, report):
    rows, keyed = [], 0
    used = set()
    for folder in folders:
        d = os.path.join(CALM, folder)
        for fn in sorted(os.listdir(d)):
            rel = folder + '/' + fn
            if not fn.endswith('.html') or rel in SKIP_FILES:
                continue
            p = os.path.join(d, fn)
            src = open(p, encoding='utf-8').read()
            table = [(a, k, h, w, i) for i, (f, a, k, h, w) in enumerate(KEYS) if f == rel]
            hits = {}
            out, last = [], 0
            for m in re.finditer(r'<(button|a)\b[^>]*>', src):
                tag, tagname = m.group(0), m.group(1)
                line = src.count('\n', 0, m.start()) + 1
                text = visible(src, m.end(), tagname)
                key = attr(tag, 'data-help')
                how = 'kept'
                hid = None
                if key is not None:   # keyed by an earlier run: count the table rows that keyed it as used
                    for a, k, h, w, i in table:
                        if k == key:
                            used.add(i)
                if key is None:
                    seen = []
                    probe = tag + ' ' + text   # a piece of the tag, or of the words on it
                    for a, k, h, w, i in table:
                        if a in probe:
                            seen.append((i, hits.get(i, 0), k, h, w))
                            hits[i] = hits.get(i, 0) + 1
                    for i, n, k, h, w in seen:
                        if w == 'all' or w == n:
                            key, hid, how = k, h, 'table'
                            used.add(i)
                            break
                    if key is None:
                        key, how = derive(folder, src, m, tag, text)
                    extra = ' data-help="' + key + '"' + (' data-hid="' + hid + '"' if hid else '')
                    tag = tag[:len(tagname) + 1] + extra + tag[len(tagname) + 1:]
                    keyed += 1
                tag, tdone = fix_title(src, m, tag, tagname, key) if key != 'none' else (tag, '')
                out.append(src[last:m.start()])
                out.append(tag)
                last = m.end()
                rows.append((rel, line, key, how, (text or attr(tag, 'aria-label') or '')[:60], tdone))
            out.append(src[last:])
            new = ''.join(out)
            if write and new != src:
                with open(p, 'w', encoding='utf-8', newline='\n') as f:
                    f.write(new)
    unused = [KEYS[i] for i in range(len(KEYS)) if i not in used and any(KEYS[i][0].startswith(f + '/') for f in folders)]
    if report:
        with open(report, 'w', newline='', encoding='utf-8') as f:
            w = csv.writer(f)
            w.writerow(['file', 'line', 'key', 'how', 'label', 'title'])
            w.writerows(rows)
    by = {}
    for r in rows:
        by[r[3]] = by.get(r[3], 0) + 1
    print(f'{len(rows)} buttons and links in {len(folders)} folders; {keyed} keyed now' + ('' if write else ' (not written: --write)') + '; by how: ' + ', '.join(f'{k} {v}' for k, v in sorted(by.items())))
    for u in unused:
        print('  table row matched nothing: ' + ' | '.join(str(x) for x in u[:3]))
    return rows


if __name__ == '__main__':
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from keys_table import fill   # the table, kept beside this file
    fill(K)
    args = sys.argv[1:]
    report = args[args.index('--report') + 1] if '--report' in args else None
    folders = [a for a in args if not a.startswith('--') and a != report] or PATCH1
    run(folders, '--write' in args, report)
