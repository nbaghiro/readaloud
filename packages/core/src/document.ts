/**
 * The document model every paper is parsed into, whatever its source. Shown text and spoken text
 * live side by side: spans say what's drawn on the page, and the speech functions derive what's
 * read from the same spans, so a word that's spoken can always be found on the page.
 *
 * Ids are deterministic for one parse: sections `S<n>`, blocks `S<n>.B<m>`, sentences
 * `S<n>.B<m>.<k>` (heading, caption and announcement sentences use the same pattern). A float's
 * second and later captioned panels add a letter (`S<n>.B<m>b`) so later blocks keep their ids. Progress,
 * notes and the narration cache refer to sentences by these ids, so a parser change that renumbers
 * them must raise `DOCUMENT_MODEL_VERSION`.
 */

export const DOCUMENT_MODEL_VERSION = 1;

export type Author = {
    name: string;
    affiliation?: string;
};

export type ArxivLicense =
    | "arxiv-nonexclusive-1.0"
    | "cc-by-4.0"
    | "cc-by-sa-4.0"
    | "cc-by-nc-sa-4.0"
    | "cc-by-nc-nd-4.0"
    | "cc0-1.0"
    | "none";

export type DocumentSource =
    | {
          kind: "arxiv";
          arxivId: string;
          version: string | null;
          /** The page the text was parsed from: arxiv.org/html or ar5iv. */
          htmlUrl: string;
          license: ArxivLicense;
          categories: string[];
      }
    | { kind: "paste" }
    | { kind: "url"; url: string }
    | { kind: "doi"; doi: string }
    | { kind: "pdf"; fileName: string }
    | { kind: "scan"; pages: number }
    | { kind: "email"; from: string; subject: string };

/**
 * An image the app can show. `uri` is one of:
 * - `fixture:<path>`: a demo fixture bundled in development builds (`apps/app/fixtures/demo/`),
 * - `file:<path>`: relative to the app's document directory,
 * - `https://...`: remote, cached by the image view.
 */
export type ImageRef = {
    uri: string;
    width: number;
    height: number;
};

/** What a sentence is, for the skip rules. Body sentences are never skipped by a rule. */
export type SentenceRole = "body" | "heading" | "caption" | "footnote" | "reference" | "pageHeader";

export type Span =
    | { kind: "text"; text: string }
    | { kind: "emphasis"; text: string; style: "italic" | "bold" }
    | { kind: "code"; text: string }
    | { kind: "link"; text: string; href: string }
    /** Inline maths. Shown from `tex`, read with `texToSpeech(tex)` unless `spoken` is set. */
    | { kind: "math"; tex: string; spoken?: string }
    /** Shown small and struck through while citations are skipped; read as `spoken` otherwise. */
    | { kind: "citation"; text: string; referenceIds: string[]; spoken: string }
    /** A superscript marker. Never read; the footnote itself is read after the paragraph. */
    | { kind: "footnoteMark"; mark: string; footnoteId: string };

/** One line of an algorithm: its spans (text, bold keywords, maths) and its nesting depth. */
export type AlgorithmLine = { depth: number; spans: Span[] };

export type Sentence = {
    id: string;
    role: SentenceRole;
    spans: Span[];
    /** Replaces the spoken text derived from spans: announcements, equations, headings. */
    spoken?: string;
};

export type Block =
    | { type: "paragraph"; id: string; sentences: Sentence[] }
    /** A subsection heading inside a top-level section ("2.1 Routing"). */
    | { type: "heading"; id: string; level: 2 | 3; number: string; sentence: Sentence }
    | {
          type: "equation";
          id: string;
          tex: string;
          /** "(1)", or null when unnumbered. */
          number: string | null;
          /** One sentence whose `spoken` is the equation in words. */
          sentence: Sentence;
      }
    | {
          type: "figure";
          id: string;
          /** "Figure 2". */
          label: string;
          image: ImageRef | null;
          caption: Sentence[];
      }
    | {
          type: "table";
          id: string;
          label: string;
          /** Cells as shown. Tables are announced, never read cell by cell. */
          rows: Span[][][];
          caption: Sentence[];
          announcement: Sentence;
      }
    | {
          type: "algorithm";
          id: string;
          /** "Algorithm 1". */
          label: string;
          title: string;
          /** Each line as plain text, with its maths as Unicode. */
          lines: string[];
          /**
           * The same lines as drawn: keywords in bold, maths as TeX, and how deep each line is
           * nested. Documents parsed before it existed don't have it and show `lines`.
           */
          layout?: AlgorithmLine[];
          announcement: Sentence;
      }
    | {
          type: "code";
          id: string;
          language: string | null;
          lines: string[];
          announcement: Sentence;
      }
    | { type: "list"; id: string; ordered: boolean; items: Sentence[][] };

export type SectionKind = "abstract" | "body" | "acknowledgements" | "appendix";

/** A top-level section. Deeper levels are heading blocks inside it. */
export type Section = {
    id: string;
    kind: SectionKind;
    /** "2", "A", or "" for the abstract. */
    number: string;
    title: string;
    /** Two or three characters for the section strip under the dock ("Abs", "1", "A"). */
    short: string;
    heading: Sentence;
    blocks: Block[];
};

export type Footnote = {
    id: string;
    mark: string;
    sentences: Sentence[];
};

export type Reference = {
    id: string;
    /** As cited in the text: "[14]" or "Arora & Lin, 2023". */
    label: string;
    sentence: Sentence;
    doi?: string;
    arxivId?: string;
    url?: string;
};

export type Document = {
    id: string;
    modelVersion: number;
    title: string;
    /** For the running head, in small capitals. */
    shortTitle: string;
    authors: Author[];
    /** "Vaswani, Shazeer, Parmar et al." for bylines and Now Playing. */
    byline: string;
    /** ISO date of first publication, when known. */
    published: string | null;
    abstract: string | null;
    source: DocumentSource;
    /** Page count of the original, used to estimate the page shown in the running head. */
    pageCount: number | null;
    cover: ImageRef | null;
    sections: Section[];
    footnotes: Footnote[];
    references: Reference[];
};

/** A place in a document. Progress, notes and playback events all point at a sentence. */
export type SentenceRef = {
    sectionId: string;
    blockId: string;
    sentenceId: string;
};
