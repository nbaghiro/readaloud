/**
 * Well-known papers onboarding offers as a first paper, in editorial order, each tagged with the
 * fields it belongs to. The first is the paper whose opening onboarding plays, so the person can
 * carry on from the page they heard. Every id, title, byline and year was taken from arXiv's API
 * or `apps/api/papers` on 15 November 2026. Add papers the same way, never from memory.
 */

export type FirstPaper = {
    arxivId: string;
    title: string;
    byline: string;
    year: number;
    fields: readonly string[];
};

/** The paper onboarding's sample comes from. */
export const SAMPLE_ARXIV_ID = "1706.03762";

function paper(
    arxivId: string,
    title: string,
    byline: string,
    year: number,
    fields: string[],
): FirstPaper {
    return { arxivId, title, byline, year, fields };
}

export const FIRST_PAPERS: readonly FirstPaper[] = [
    paper(SAMPLE_ARXIV_ID, "Attention Is All You Need", "Vaswani, Shazeer, Parmar et al.", 2017, [
        "language",
        "machine-learning",
    ]),
    paper(
        "2205.14135",
        "FlashAttention: Fast and Memory-Efficient Exact Attention with IO-Awareness",
        "Dao, Fu, Ermon et al.",
        2022,
        ["systems", "machine-learning"],
    ),
    paper(
        "2309.06180",
        "Efficient Memory Management for Large Language Model Serving with PagedAttention",
        "Kwon, Li, Zhuang et al.",
        2023,
        ["systems"],
    ),
    paper("1412.6980", "Adam: A Method for Stochastic Optimization", "Kingma and Ba", 2014, [
        "machine-learning",
    ]),
    paper(
        "2106.09685",
        "LoRA: Low-Rank Adaptation of Large Language Models",
        "Hu, Shen, Wallis et al.",
        2021,
        ["language"],
    ),
    paper(
        "1512.03385",
        "Deep Residual Learning for Image Recognition",
        "He, Zhang, Ren et al.",
        2015,
        ["vision"],
    ),
    paper("2006.11239", "Denoising Diffusion Probabilistic Models", "Ho, Jain and Abbeel", 2020, [
        "machine-learning",
    ]),
    paper(
        "2203.15556",
        "Training Compute-Optimal Large Language Models",
        "Hoffmann, Borgeaud, Mensch et al.",
        2022,
        ["language"],
    ),
    paper(
        "1910.02054",
        "ZeRO: Memory Optimizations Toward Training Trillion Parameter Models",
        "Rajbhandari, Rasley, Ruwase et al.",
        2019,
        ["systems"],
    ),
    paper(
        "2010.11929",
        "An Image is Worth 16x16 Words: Transformers for Image Recognition at Scale",
        "Dosovitskiy, Beyer, Kolesnikov et al.",
        2020,
        ["vision"],
    ),
    paper(
        "2112.10752",
        "High-Resolution Image Synthesis with Latent Diffusion Models",
        "Rombach, Blattmann, Lorenz et al.",
        2021,
        ["vision"],
    ),
    paper(
        "1810.04805",
        "BERT: Pre-training of Deep Bidirectional Transformers for Language Understanding",
        "Devlin, Chang, Lee et al.",
        2018,
        ["language"],
    ),
    paper("1512.03547", "Graph Isomorphism in Quasipolynomial Time", "Babai", 2015, ["theory"]),
    paper(
        "cs/0111050",
        "Smoothed Analysis of Algorithms: Why the Simplex Algorithm Usually Takes Polynomial Time",
        "Spielman and Teng",
        2001,
        ["theory"],
    ),
    paper("1405.4980", "Convex Optimization: Algorithms and Complexity", "Bubeck", 2014, [
        "theory",
        "mathematics",
    ]),
    paper(
        "math/0211159",
        "The entropy formula for the Ricci flow and its geometric applications",
        "Perelman",
        2002,
        ["mathematics"],
    ),
    paper("math/0303109", "Ricci flow with surgery on three-manifolds", "Perelman", 2003, [
        "mathematics",
    ]),
    paper(
        "hep-th/9711200",
        "The Large N Limit of Superconformal Field Theories and Supergravity",
        "Maldacena",
        1997,
        ["physics"],
    ),
    paper("hep-th/9503124", "String Theory Dynamics In Various Dimensions", "Witten", 1995, [
        "physics",
    ]),
    paper(
        "quant-ph/9508027",
        "Polynomial-Time Algorithms for Prime Factorization and Discrete Logarithms on a Quantum Computer",
        "Shor",
        1995,
        ["quantum", "theory"],
    ),
    paper(
        "quant-ph/9605043",
        "A fast quantum mechanical algorithm for database search",
        "Grover",
        1996,
        ["quantum"],
    ),
    paper("1801.00862", "Quantum Computing in the NISQ era and beyond", "Preskill", 2018, [
        "quantum",
    ]),
    paper(
        "1606.03813",
        "Towards an integration of deep learning and neuroscience",
        "Marblestone, Wayne and Kording",
        2016,
        ["neuroscience"],
    ),
    paper(
        "1411.0247",
        "Random feedback weights support learning in deep neural networks",
        "Lillicrap, Cownden, Tweed et al.",
        2014,
        ["neuroscience"],
    ),
    paper(
        "1608.00060",
        "Double/Debiased Machine Learning for Treatment and Causal Parameters",
        "Chernozhukov, Chetverikov, Demirer et al.",
        2016,
        ["economics"],
    ),
    paper(
        "1803.09015",
        "Difference-in-Differences with Multiple Time Periods",
        "Callaway and Sant'Anna",
        2018,
        ["economics"],
    ),
    paper(
        "1812.09970",
        "Synthetic Difference in Differences",
        "Arkhangelsky, Athey, Hirshberg et al.",
        2018,
        ["economics"],
    ),
];

/**
 * The papers to offer for the chosen fields: the sample's paper first, then the first papers in
 * editorial order that belong to any of them, `count` in all. With no fields chosen, the first
 * `count` of the list.
 */
export function firstPapers(fields: readonly string[], count = 4): FirstPaper[] {
    const [sample, ...rest] = FIRST_PAPERS;
    if (sample === undefined) return [];
    const matching =
        fields.length === 0
            ? rest
            : rest.filter((candidate) => candidate.fields.some((field) => fields.includes(field)));
    return [sample, ...matching.slice(0, count - 1)];
}
