# Saved arXiv pages

Pages saved from arXiv for the parser's tests, one folder per paper. They're test data only:
nothing here is bundled into the app.

| File                                  | What it tests                                                                  |
| ------------------------------------- | ------------------------------------------------------------------------------ |
| `1706.03762/ar5iv.html`               | An older paper from ar5iv: numbered citations, footnotes, tables, a notice     |
| `1706.03762/api.xml`                  | arXiv's API (Atom) answer for the same paper                                   |
| `2312.00752/page.html`                | A recent paper from arxiv.org/html: author-year citations, algorithms, panels |
| `2312.00752/oai.xml`                  | The OAI-PMH record with its CC BY 4.0 licence                                  |
| `math_0211159/page.html`              | Maths-heavy (Perelman, 2002): theorems, split derivations, a plain reference list, no abstract |
| `1412.6980/page-v9.html`              | A page that only links to its PDF, so the fetch falls back                     |

Saved on 13 November 2026. Refresh one with `curl -A "readaloud-demo-build/1.0" -o <file> <url>`,
then fix any test that changes because arXiv's HTML did.
