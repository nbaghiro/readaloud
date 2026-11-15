import { describe, expect, it } from "vitest";
import { bylineFor, shortBylineFor, shortTitleFor, surname } from "./byline.ts";

describe("bylineFor", () => {
    const authors = (...names: string[]) => names.map((name) => ({ name }));

    it("writes one, two, three and more authors the way the library shows them", () => {
        expect(bylineFor(authors("Grisha Perelman"))).toBe("Perelman");
        expect(bylineFor(authors("Albert Gu", "Tri Dao"))).toBe("Gu and Dao");
        expect(bylineFor(authors("Jonathan Ho", "Ajay Jain", "Pieter Abbeel"))).toBe(
            "Ho, Jain and Abbeel",
        );
        expect(
            bylineFor(authors("Ashish Vaswani", "Noam Shazeer", "Niki Parmar", "Jakob Uszkoreit")),
        ).toBe("Vaswani, Shazeer, Parmar et al.");
        expect(bylineFor([])).toBe("");
    });

    it("keeps surname particles", () => {
        expect(surname("Aaron van den Oord")).toBe("van den Oord");
        expect(surname("Martin Luther King Jr.")).toBe("King");
    });
});

describe("shortBylineFor", () => {
    const authors = (...names: string[]) => names.map((name) => ({ name }));

    it("keeps up to three authors and shortens more to the first author et al.", () => {
        expect(shortBylineFor(authors("Albert Gu", "Tri Dao"))).toBe("Gu and Dao");
        expect(shortBylineFor(authors("Jonathan Ho", "Ajay Jain", "Pieter Abbeel"))).toBe(
            "Ho, Jain and Abbeel",
        );
        expect(
            shortBylineFor(
                authors("Ashish Vaswani", "Noam Shazeer", "Niki Parmar", "Jakob Uszkoreit"),
            ),
        ).toBe("Vaswani et al.");
        expect(shortBylineFor([])).toBe("");
    });
});

describe("shortTitleFor", () => {
    it("uses the part before a colon", () => {
        expect(
            shortTitleFor("Mamba: Linear-Time Sequence Modeling with Selective State Spaces"),
        ).toBe("Mamba");
        expect(shortTitleFor("Llama 2: Open Foundation and Fine-Tuned Chat Models")).toBe(
            "Llama 2",
        );
    });

    it("keeps short titles whole", () => {
        expect(shortTitleFor("Attention Is All You Need")).toBe("Attention Is All You Need");
        expect(shortTitleFor("Training Compute-Optimal Large Language Models")).toBe(
            "Training Compute-Optimal Large Language Models",
        );
    });

    it("cuts long titles before a joining word", () => {
        expect(
            shortTitleFor(
                "Efficient Memory Management for Large Language Model Serving with PagedAttention",
            ),
        ).toBe("Efficient Memory Management");
        expect(
            shortTitleFor("The entropy formula for the Ricci flow and its geometric applications"),
        ).toBe("The entropy formula");
    });
});
