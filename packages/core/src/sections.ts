import type { Document, Section } from "./document.ts";
import type { SectionSelection } from "./library-sync.ts";

/** Every section on. A section missing from a selection counts as on. */
export function defaultSelection(doc: Pick<Document, "sections">): SectionSelection {
    return Object.fromEntries(doc.sections.map((section) => [section.id, true]));
}

export function isSectionOn(selection: SectionSelection, sectionId: string): boolean {
    return selection[sectionId] !== false;
}

/** Flips one section. Turning off the last section that's on does nothing, as in the design. */
export function toggleSection(
    doc: Pick<Document, "sections">,
    selection: SectionSelection,
    sectionId: string,
): SectionSelection {
    const turningOff = isSectionOn(selection, sectionId);
    if (turningOff) {
        const othersOn = doc.sections.some(
            (section) => section.id !== sectionId && isSectionOn(selection, section.id),
        );
        if (!othersOn) return selection;
    }
    return { ...selection, [sectionId]: !turningOff };
}

export function selectedSections(
    doc: Pick<Document, "sections">,
    selection: SectionSelection,
): Section[] {
    const on = doc.sections.filter((section) => isSectionOn(selection, section.id));
    // A stored selection can't leave nothing on; if it does, the document is read whole.
    return on.length > 0 ? on : doc.sections;
}

/** A selection with the sections whose titles match `titles` (any case) switched off. */
export function selectionWithout(
    doc: Pick<Document, "sections">,
    titles: readonly string[],
): SectionSelection {
    const off = new Set(titles.map((title) => title.trim().toLowerCase()));
    let selection = defaultSelection(doc);
    for (const section of doc.sections) {
        if (off.has(section.title.trim().toLowerCase())) {
            selection = toggleSection(doc, selection, section.id);
        }
    }
    return selection;
}
