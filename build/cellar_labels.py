#!/usr/bin/env python3
"""Refresh the label files in labels/ from Cellar (Publications Office SPARQL endpoint).

    python3 build/cellar_labels.py

Browsers cannot query Cellar from another site (its answers have no CORS header), so the
labels of the vocabularies that are often mapped to are stored next to the editor.
To add a vocabulary, add a line to SETS. Standard library only.
"""
import csv
import datetime
import io
import json
import pathlib
import time
import urllib.error
import urllib.parse
import urllib.request

ENDPOINT = "https://publications.europa.eu/webapi/rdf/sparql"
LANGS = ("en", "fr", "de", "")
SKOS = "PREFIX skos: <http://www.w3.org/2004/02/skos/core#> "
# file, name, URI prefix of the concepts, pattern that selects them
SETS = [
    ("countries", "Countries and territories", "http://publications.europa.eu/resource/authority/country/",
     "?c skos:inScheme <http://publications.europa.eu/resource/authority/country>"),
    ("nuts", "NUTS", "http://data.europa.eu/nuts/code/", "?c skos:inScheme <http://data.europa.eu/nuts>"),
    ("geonom", "GEONOM countries", "http://data.europa.eu/4j8/geonom/",
     "?c a skos:Concept FILTER(STRSTARTS(STR(?c), 'http://data.europa.eu/4j8/geonom/'))"),
    ("geonom2025", "GEONOM 2025 zones", "http://data.europa.eu/4j8/geonom2025/",
     "?c a skos:Collection FILTER(STRSTARTS(STR(?c), 'http://data.europa.eu/4j8/geonom2025/'))"),
]
SCHEMES = ["http://publications.europa.eu/resource/authority/country", "http://data.europa.eu/nuts",
           "http://data.europa.eu/4j8/geonom/geonom2025"]


def query(q):
    body = urllib.parse.urlencode({"query": SKOS + q}).encode()
    for attempt in range(3):  # Cellar is sometimes slow
        try:
            req = urllib.request.Request(ENDPOINT, body, {"Accept": "text/csv"})
            with urllib.request.urlopen(req, timeout=120) as r:
                return list(csv.DictReader(io.StringIO(r.read().decode("utf-8"))))
        except (TimeoutError, urllib.error.URLError) as e:
            if attempt == 2:
                raise SystemExit(f"Cellar did not answer: {e}")
            time.sleep(5)


def labels(pattern):
    out = {}
    langs = ", ".join(f"'{x}'" for x in LANGS)
    rows = query(f"SELECT DISTINCT ?c ?l (LANG(?l) AS ?g) WHERE {{ {pattern} . ?c skos:prefLabel ?l "
                 f"FILTER(LANG(?l) IN ({langs})) }} LIMIT 20000")
    for r in sorted(rows, key=lambda r: (r["c"], r["g"], r["l"])):
        out.setdefault(r["c"], {}).setdefault(r["g"], r["l"].strip())
    return out


def main():
    folder = pathlib.Path(__file__).resolve().parent.parent / "labels"
    files = {}
    index = {"source": ENDPOINT, "date": datetime.date.today().isoformat(), "sets": [],
             "schemes": labels("VALUES ?c { " + " ".join(f"<{s}>" for s in SCHEMES) + " }")}
    for name, title, prefix, pattern in SETS:
        data = {u[len(prefix):]: v for u, v in sorted(labels(pattern).items()) if u.startswith(prefix)}
        if not data:
            raise SystemExit(f"{title}: Cellar returned no label. No file was changed.")
        files[f"{name}.json"] = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
        index["sets"].append({"file": f"{name}.json", "name": title, "prefix": prefix, "count": len(data)})
        print(f"{title}: {len(data)} concepts", flush=True)
    files["index.json"] = json.dumps(index, ensure_ascii=False, indent=1)
    folder.mkdir(exist_ok=True)
    for name, text in files.items():
        (folder / name).write_text(text + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
