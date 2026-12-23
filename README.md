# SKOS editor

A standalone SKOS and XKOS vocabulary editor that runs entirely in the browser. No server, no database, no installation: the vocabulary stays in the user's browser until it is exported.

## Viewer

Press **View** for a read-only display of the vocabulary: overview of the scheme, concept pages (labels, notes, hierarchy, mappings, identifiers) and correspondences. Press **Edit** to go back.

- `?view` opens the page in the viewer.
- `?view&file=examples/xkos_example.ttl` opens a Turtle file in the viewer: a file of this repository, or a full web address (the other site must allow it with CORS).
- The viewer saves nothing. A file opened in it does not replace the vocabulary saved by the editor, unless you press Edit and confirm.
- `?view&codelist=AGRAREA` opens the latest version of a Eurostat code list in the viewer.
- `?view&scheme=http://data.europa.eu/ux2/nace2.1/nace2.1` opens a classification of Cellar in the viewer (the address of classif-mcp must be saved in this browser).

## Eurostat code lists

Press **Open**, then type a code list identifier (`AGRAREA`) or words of its name in English, French or German (`time use`) under "Get from Eurostat or Cellar". The page gets the latest version from the Eurostat SDMx 2.1 dissemination API, converts it to SKOS/XKOS and opens it. Use **Export Turtle** to save the .ttl file.

- Eurostat (ESTAT) code lists only. Only the request for the list goes to Eurostat.
- Without a namespace, the URIs are local placeholders (`http://classif-mcp.local/estat/<ID>/`): do not publish them as official URIs.
- The API gives no parent codes, so the lists are flat. Levels are created when the list has a plain LEVEL annotation; otherwise one level holds every code.
- Annotations that the mapping does not cover are named in the message after loading.
- The conversion is in `estat-codelist.js`.

## Classifications in Cellar, through classif-mcp

Press **Open**, choose **Classification in Cellar**, then search by name (`NACE`, `CN 2026`). All the classifications published in Cellar with XKOS levels are listed.

- Cellar does not allow calls from a web page (CORS), so the page asks a classif-mcp server, which has the routes `/skos/schemes` and `/skos/scheme`. Give the address of your connector once; it is saved in this browser only.
- The classification keeps the URIs of the publisher: scheme, levels, concepts, explanatory notes and mappings. Only the skos-xl copies of the labels, and the languages that you did not ask for, are left out.
- The Combined Nomenclature has about 280,000 triples per language: open it in the viewer.
- The code is in `cellar.js`.

## Labels of outside resources

General rule: every resource that a vocabulary points to (mappings, concept associations, schemes, any other object) is shown with a label:

1. the label in the file itself;
2. otherwise the label of its publisher: Cellar (data.europa.eu classifications such as NACE, CPA, CN, PRODCOM, NUTS, GEONOM; Publications Office authority lists; EuroVoc) or Caliper (ISIC, CPC and FAO classifications);
3. otherwise the URI.

Browsers cannot query these endpoints from another site (CORS), so the labels are stored in `labels/`, one file per namespace. The page loads only the files it needs, and sends nothing about the vocabulary. The labels are only displayed: they are never added to the vocabulary or to the export.

Refresh them with `python3 build/labels.py`. New schemes of Cellar and Caliper are found automatically. The prototype keeps the English labels, and the labels without a language (NUTS). Other languages can be added in `LANGS`, in that script.

## Features

- Get a Eurostat code list by identifier or name, converted from SDMx to SKOS/XKOS, or a classification published in Cellar, through classif-mcp.
- Open a SKOS vocabulary from a Turtle file, by pasting Turtle, or load the bundled example (Eurostat authoritative domains, 288 concepts).
- Browse concepts as a list or a tree (skos:broader / skos:narrower), search by label, notation or URI, choose the display language.
- Edit a concept:
  - labels and notes with language tags: prefLabel, altLabel, hiddenLabel, definition, scopeNote, note, example, editorialNote, changeNote, historyNote
  - skos:notation, with an optional datatype
  - adms:identifier (value, datatype, schema agency)
  - relations and mappings: broader, narrower, related, exactMatch, closeMatch, broadMatch, narrowMatch, relatedMatch, with optional inverse maintenance
  - scheme membership, top concept, owl:deprecated
  - any other property, as prefixed name or IRI
- XKOS, for statistical classifications:
  - explanatory notes: inclusionNote, coreContentNote, additionalContentNote, exclusionNote, caseLaw, as text or as xkos:ExplanatoryNote resources with xkos:plainText
  - levels (xkos:ClassificationLevel): create them from the hierarchy, order, describe, assign members. xkos:levels is written as an ordered rdf:List; xkos:depth and xkos:numberOfLevels follow the order
  - level checks: codes against xkos:notationPattern, concepts in no level or in several, parent not in the level just above, depth and number of levels
  - correspondences (xkos:Correspondence) and their associations, with one or more source and target concepts, entered as codes or URIs
  - Concept associations tab, in the editor and the viewer: every xkos:ConceptAssociation with its source, target and correspondence, with search, a filter by correspondence and a page for each association
  - relations: specializes, generalizes, isPartOf, hasPart, causal, sequential and temporal relations, disjoint. Inverses are kept only for the pairs declared as owl:inverseOf in the ontology
  - scheme properties (covers, follows, supersedes, variant, belongsTo...) under Schemes, with suggestions
- Add and delete concepts, edit concept schemes and prefixes.
- Undo (last 30 changes).
- SHACL validation in the browser, with editable shapes:
  - `shapes/skos-shapes.ttl`: generic SKOS integrity shapes (labels, uniqueness per language, scheme membership, relations)
  - `shapes/xkos-shapes.ttl`: XKOS domains, ranges and datatypes (violations) and good practices (warnings)
  - `shapes/authoritative-domains-profile.ttl`: example application profile (dc:identifier pattern, typed adms:identifier, English prefLabel)
  - any shapes file can be opened or pasted
- Export as Turtle (copy or download), with nested blank nodes for identifiers.
- Autosave of the vocabulary and the shapes in the browser (localStorage).

## Deploy on GitHub Pages

1. Create a repository and copy these files into it, keeping the folders:

```
index.html
skoskit.min.js
estat-codelist.js
cellar.js
shapes/skos-shapes.ttl
shapes/xkos-shapes.ttl
shapes/authoritative-domains-profile.ttl
examples/authoritative_domains.ttl
examples/xkos_example.ttl
labels/index.json (and the files it lists)
build/entry.mjs
README.md
```

2. In the repository, go to Settings > Pages, choose "Deploy from a branch", branch `main`, folder `/ (root)`, and save.
3. The editor is then available at `https://<user>.github.io/<repository>/`.

To change the default example, replace `examples/authoritative_domains.ttl` (and the file name in `index.html`). To change the default shapes, edit the files in `shapes/`.

## Limits

- The editor works on one Turtle file at a time. Very large vocabularies (above about 50,000 triples) will be slow.
- Blank nodes other than adms:identifier values, explanatory notes, level lists and concept associations are kept but not editable in the form.
- Data is kept only in the current browser. Export the Turtle file to keep or share a version.
- `examples/xkos_example.ttl` is a fictitious classification, made only to show the features.
- Code patterns are tested with JavaScript regular expressions, on the whole code.
- SHACL-SPARQL constraints are not supported (SHACL Core only).

## Third-party code

`skoskit.min.js` is a browser bundle of three MIT-licensed libraries:

- N3.js (Turtle parsing and writing) – https://github.com/rdfjs/N3.js
- rdf-validate-shacl (SHACL validation) – https://github.com/zazuko/rdf-validate-shacl
- @zazuko/env (RDF/JS environment) – https://github.com/zazuko/env

To rebuild it:

```
npm install n3@2.13.12 rdf-validate-shacl@0.5.10 @zazuko/env@3.0.6 esbuild
npx esbuild build/entry.mjs --bundle --minify --format=iife --platform=browser --target=es2020 --define:process.env.NODE_ENV='"production"' --outfile=skoskit.min.js
```

Specifications:

- SKOS Reference: https://www.w3.org/TR/skos-reference/
- XKOS: https://rdf-vocabulary.ddialliance.org/xkos.html
- SHACL: https://www.w3.org/TR/shacl/
- ADMS: https://www.w3.org/TR/vocab-adms/
