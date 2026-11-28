# dekurs-compiler

Validates the course in `../content` and builds the JSON bundles the DEKurs
app downloads. Format: [`docs/CONTENT_FORMAT.md`](../docs/CONTENT_FORMAT.md).

## Install (virtual environment)

```bash
cd compiler
python3 -m venv .venv
source .venv/bin/activate
pip install -e '.[test]'
```

## Use

```bash
# from the repository root
dekurs-compile --check                 # validate only
dekurs-compile --out dist              # validate + build into dist/
dekurs-compile --out dist --online     # also fetch oEmbed metadata for external media
dekurs-compile --check --strict        # warnings count as errors
dekurs-compile --lookup dürfen         # does this word / grammar topic exist already?
dekurs-compile --check --verbose       # also list words combined from several units
```

Exit code `0` = OK, `1` = errors. Messages look like:

```
content/units/a1-01/nouns.yaml: error: noun.tasse: plurl: Extra inputs are not permitted
```

## Test

```bash
pytest
```
