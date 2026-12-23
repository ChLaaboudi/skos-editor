#!/usr/bin/env python3
"""Refresh the label files in labels/ from Cellar (Publications Office) and Caliper (FAO).

    python3 build/labels.py

Browsers cannot query these endpoints from another site (CORS), so the labels are stored
next to the editor. Every concept scheme under the prefixes in SOURCES is covered, found
automatically: a new classification needs no change here, only a new run.

One file per namespace of concepts; small namespaces are together in misc.json. The page
loads only the files that a vocabulary points to. Standard library only, a few minutes.
"""
import csv
import datetime
import io
import json
import pathlib
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

SOURCES = [
    # name, endpoint, prefixes of the schemes, schemes to leave out (internal form lists, parts of authority lists)
    ("Cellar", "https://publications.europa.eu/webapi/rdf/sparql",
     ("http://data.europa.eu/", "http://publications.europa.eu/resource/authority/", "http://eurovoc.europa.eu/100141"),
     r"/authority/fd_|/resource/authority/[^/]+/."),
    ("Caliper", "https://caliper.integratedmodelling.org/caliper/sparql",
     ("https://unstats.un.org/", "http://unstats.un.org/", "https://stats.fao.org/"), r"$^"),
]
LANGS = ("en", "")  # "" = labels without a language, such as NUTS. Add "fr", "de"... for more
BATCH = 4000   # concepts per query
SMALL = 300    # namespaces below this size go to misc.json
SKOS = "PREFIX skos: <http://www.w3.org/2004/02/skos/core#> "


class Slow(Exception):
    pass


def query(endpoint, q, tries=3, timeout=90):
    body = urllib.parse.urlencode({"query": SKOS + q}).encode()
    for attempt in range(tries):  # the endpoints are sometimes slow
        try:
            req = urllib.request.Request(endpoint, body, {"Accept": "text/csv"})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return list(csv.DictReader(io.StringIO(r.read().decode("utf-8"))))
        except (OSError, urllib.error.URLError) as e:
            print(f"  retry {attempt + 1}: {e}", file=sys.stderr, flush=True)
            time.sleep(5 * (attempt + 1))
    raise Slow(f"{endpoint} did not answer")


def add(out, rows):
    for r in sorted(rows, key=lambda r: (r["c"], r["g"], r["l"])):
        text = " ".join(r["l"].split())
        if text:
            out.setdefault(r["c"], {}).setdefault(r["g"], text)


def grouped(endpoint, pattern):
    """One label per resource and language. Grouping is much faster: Cellar repeats its lists in many graphs."""
    rows = []
    for g in LANGS:
        rows += [{**r, "g": g} for r in query(endpoint, "SELECT ?c (MIN(STR(?x)) AS ?l) WHERE { GRAPH ?graph { " + pattern
                                              + f" ; skos:prefLabel ?x FILTER(LANG(?x) = '{g}') }} }} GROUP BY ?c")]
    return rows


def concepts(endpoint, schemes):
    """Labels of the concepts of some schemes. A query that is too slow is cut into smaller ones."""
    try:
        return grouped(endpoint, "VALUES ?s { " + " ".join(f"<{s}>" for s in schemes) + " } ?c skos:inScheme ?s")
    except Slow:
        if len(schemes) > 1:
            half = len(schemes) // 2
            return concepts(endpoint, schemes[:half]) + concepts(endpoint, schemes[half:])
        print(f"  LEFT OUT, no answer: {schemes[0]}", file=sys.stderr, flush=True)
        return []


def collect(name, endpoint, prefixes, skip):
    schemes = [(r["s"], int(r["n"])) for r in
               query(endpoint, "SELECT ?s (COUNT(DISTINCT ?k) AS ?n) WHERE { ?k skos:inScheme ?s } GROUP BY ?s")
               if r["s"].startswith(prefixes) and not re.search(skip, r["s"])]
    schemes.sort(key=lambda x: x[1])
    batches, size = [[]], 0
    for s, n in schemes:
        if batches[-1] and (size + n > BATCH or len(batches[-1]) >= 20):
            batches.append([])
            size = 0
        batches[-1].append(s)
        size += n
    data = {}
    for i, b in enumerate(batches, 1):
        add(data, concepts(endpoint, b))
        print(f"{name} {i}/{len(batches)} {b[0]}{' ...' if len(b) > 1 else ''}: {len(data)}", flush=True)
    # levels, zones and the schemes themselves
    for cls in ("skos:Collection", "skos:ConceptScheme"):
        found = {}
        add(found, grouped(endpoint, f"?c a {cls}"))
        data.update({u: v for u, v in found.items() if u.startswith(prefixes) and u not in data})
    print(f"{name}: {len(schemes)} schemes, {len(data)} resources", flush=True)
    return data


def main():
    folder = pathlib.Path(__file__).resolve().parent.parent / "labels"
    data = {}
    for source in SOURCES:
        data.update(collect(*source))

    groups = {}
    for u, v in data.items():
        ns = re.match(r".*[/#]", u).group()
        groups.setdefault(ns, {})[u[len(ns):]] = v
    files, sets, misc = {}, {}, {}
    for ns, g in sorted(groups.items()):
        if len(g) < SMALL:
            misc.update({ns + k: v for k, v in g.items()})
            continue
        name = re.sub(r"[^A-Za-z0-9.]+", "-", re.sub(r"^https?://(www\.)?|(data|publications)\.europa\.eu/|resource/authority/", "", ns)).strip("-") + ".json"
        while name in files:  # http and https, or / and #, of the same address
            name = name[:-5] + "-b.json"
        files[name], sets[ns] = g, name
    files["misc.json"] = misc
    if len(data) < 100000:
        raise SystemExit(f"Only {len(data)} labels: the answers look incomplete. No file was changed.")
    folder.mkdir(exist_ok=True)
    for old in folder.glob("*.json"):
        old.unlink()
    for name, g in files.items():
        (folder / name).write_text(json.dumps(dict(sorted(g.items())), ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    index = {"sources": [x[0] for x in SOURCES], "date": datetime.date.today().isoformat(), "count": len(data), "sets": sets}
    (folder / "index.json").write_text(json.dumps(index, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{len(data)} resources in {len(files)} files")


if __name__ == "__main__":
    main()
