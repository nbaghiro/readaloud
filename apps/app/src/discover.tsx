import type { ArxivEntry } from "@readaloud/arxiv/atom-feed";
import {
    forYouCategories,
    listeningMinutes,
    newestIn,
    searchArxiv,
    shortReads,
} from "@readaloud/arxiv/listing";
import { fieldCategories } from "@readaloud/core/fields";
import { isServiceError } from "@readaloud/core/service-error";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useArxivAdd, type AddState } from "./arxiv-add.ts";
import { BRAND } from "./brand.ts";
import { IconButton } from "./button.tsx";
import { Chip } from "./chip.tsx";
import { SearchField } from "./field.tsx";
import { FONT, SERIF_ITALIC } from "./fonts.ts";
import { Icon, ICON_SIZE } from "./icons.tsx";
import { useLibraryItems } from "./library.ts";
import { PageThumbnail } from "./page-thumbnail.tsx";
import { useSettings } from "./settings.ts";
import { SectionLabel } from "./section-label.tsx";
import { StatusBackdrop } from "./status-backdrop.tsx";
import { Toast, useToast } from "./toast.tsx";
import { Display } from "./type.tsx";
import { usePalette } from "./use-palette.ts";

/**
 * Open-access papers from arXiv's public API, read on the phone. "For you" follows the fields
 * chosen in onboarding until the library has a few papers, then the categories of those papers.
 * The chips list the chosen fields' categories first. Adding one starts an arXiv ingest like a
 * pasted link.
 */

const FOR_YOU = "For you";
const CATEGORIES = ["cs.CL", "cs.LG", "stat.ML", "q-bio.NC", "econ.EM"];
const LISTING_SIZE = 100;
const SHORT_CARDS = 6;
/** Four pages is about 15 minutes at the pace `listeningMinutes` assumes. */
const SHORT_PAGES = 4;
const NEW_ROWS = 3;
const MORE_ROWS = 5;
const REQUEST = { userAgent: `${BRAND.name}/0.1` };

type Listing =
    | { status: "loading" }
    | { status: "error"; message: string }
    | { status: "ready"; entries: ArxivEntry[] };

function message(error: unknown): string {
    return isServiceError(error) ? error.message : "arXiv didn't answer. Try again in a minute.";
}

/** The categories for "For you" from the synced items and the chosen fields, and the chips. */
function useCategories(): { forYou: string[]; chips: string[] } {
    const items = useLibraryItems();
    const { fields } = useSettings();
    return useMemo(() => {
        const chosen = fieldCategories(fields);
        return {
            forYou: forYouCategories(
                items
                    .filter((item) => item.sourceKind === "arxiv")
                    .slice(0, 8)
                    .map((item) => item.categories),
                chosen,
            ),
            chips: [...new Set([...chosen, ...CATEGORIES])],
        };
    }, [items, fields]);
}

// arXiv asks clients to go easy on its API, so each listing is kept for a while.
const CACHE_MS = 10 * 60_000;
const listings = new Map<string, { at: number; entries: ArxivEntry[] }>();

async function cachedNewest(key: string): Promise<ArxivEntry[]> {
    const cached = listings.get(key);
    if (cached !== undefined && Date.now() - cached.at < CACHE_MS) return cached.entries;
    const entries = await newestIn(key.split(","), LISTING_SIZE, REQUEST);
    listings.set(key, { at: Date.now(), entries });
    return entries;
}

function useListing(categories: readonly string[] | null, attempt: number): Listing {
    const key = categories?.join(",") ?? null;
    const [state, setState] = useState<{ key: string; listing: Listing } | null>(null);
    useEffect(() => {
        if (key === null) return;
        let live = true;
        cachedNewest(key).then(
            (entries) => {
                if (live) setState({ key, listing: { status: "ready", entries } });
            },
            (error: unknown) => {
                if (live) setState({ key, listing: { status: "error", message: message(error) } });
            },
        );
        return () => {
            live = false;
        };
    }, [key, attempt]);
    if (key === null || state === null || state.key !== key) return { status: "loading" };
    return state.listing;
}

function minutesNote(entry: ArxivEntry, tail: string): string {
    return entry.pageCount === null
        ? tail
        : `about ${listeningMinutes(entry.pageCount)} min · ${tail}`;
}

export function Discover() {
    const palette = usePalette();
    const insets = useSafeAreaInsets();
    const toast = useToast();
    const { forYou, chips } = useCategories();
    const [chip, setChip] = useState(FOR_YOU);
    const [attempt, setAttempt] = useState(0);
    const [allShort, setAllShort] = useState(false);
    const [newCount, setNewCount] = useState(NEW_ROWS);
    const [query, setQuery] = useState("");
    const [search, setSearch] = useState<{ query: string; listing: Listing } | null>(null);

    const categories = chip === FOR_YOU ? forYou : [chip];
    const listing = useListing(categories, attempt);
    const short = useMemo(
        () => (listing.status === "ready" ? shortReads(listing.entries, SHORT_PAGES) : []),
        [listing],
    );

    const adding = useArxivAdd(toast);

    const runSearch = () => {
        const text = query.trim();
        if (text === "") {
            setSearch(null);
            return;
        }
        setSearch({ query: text, listing: { status: "loading" } });
        searchArxiv(text, 20, REQUEST).then(
            (entries) => {
                setSearch((current) =>
                    current?.query === text
                        ? { query: text, listing: { status: "ready", entries } }
                        : current,
                );
            },
            (error: unknown) => {
                setSearch((current) =>
                    current?.query === text
                        ? { query: text, listing: { status: "error", message: message(error) } }
                        : current,
                );
            },
        );
    };

    const addState = (entry: ArxivEntry): AddState => adding.state(entry.arxivId);
    const add = (entry: ArxivEntry) => adding.add(entry.arxivId);

    const row = (entry: ArxivEntry) => (
        <EntryRow
            key={entry.arxivId}
            entry={entry}
            state={addState(entry)}
            onAdd={() => {
                add(entry).catch(() => undefined);
            }}
        />
    );

    const newTitle =
        chip === FOR_YOU
            ? forYou.length === 1
                ? `New in ${forYou[0]} this week`
                : "New for you this week"
            : `New in ${chip} this week`;
    const newest = listing.status === "ready" ? listing.entries : [];

    return (
        <View style={styles.flex}>
            <ScrollView
                style={{ backgroundColor: palette.bg }}
                contentContainerStyle={{ paddingTop: insets.top + 50, paddingBottom: 16 }}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
            >
                <Display>Discover</Display>
                <SearchField
                    placeholder="Search arXiv"
                    value={query}
                    onChangeText={(text) => {
                        setQuery(text);
                        if (text.trim() === "") setSearch(null);
                    }}
                    onSubmitEditing={runSearch}
                    clearButtonMode="while-editing"
                    autoCorrect={false}
                    accessibilityLabel="Search arXiv"
                />

                {search !== null ? (
                    <>
                        <SectionLabel
                            title={`Results for “${search.query}”`}
                            link="Clear"
                            onLink={() => {
                                setQuery("");
                                setSearch(null);
                            }}
                        />
                        <ListingBody
                            listing={search.listing}
                            empty="No papers on arXiv match that search."
                            onRetry={runSearch}
                        >
                            {search.listing.status === "ready"
                                ? search.listing.entries.map((entry) => row(entry))
                                : null}
                        </ListingBody>
                    </>
                ) : (
                    <>
                        <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            style={styles.chipStrip}
                            contentContainerStyle={styles.hscroll}
                        >
                            {[FOR_YOU, ...chips].map((name) => (
                                <Chip
                                    key={name}
                                    label={name}
                                    selected={chip === name}
                                    onPress={() => {
                                        setChip(name);
                                        setAllShort(false);
                                        setNewCount(NEW_ROWS);
                                    }}
                                />
                            ))}
                        </ScrollView>

                        <SectionLabel
                            title="Under 15 minutes"
                            {...(short.length > 0
                                ? {
                                      link: allShort ? "Fewer" : "See all",
                                      onLink: () => setAllShort(!allShort),
                                  }
                                : {})}
                        />
                        <ListingBody
                            listing={listing}
                            empty="No short papers in these categories this week."
                            isEmpty={short.length === 0}
                            onRetry={() => setAttempt(attempt + 1)}
                        >
                            {allShort ? (
                                short.map((entry) => row(entry))
                            ) : (
                                <ScrollView
                                    horizontal
                                    showsHorizontalScrollIndicator={false}
                                    contentContainerStyle={styles.hscroll}
                                >
                                    {short.slice(0, SHORT_CARDS).map((entry, i) => (
                                        <EntryCard
                                            key={entry.arxivId}
                                            entry={entry}
                                            figure={i === 1}
                                            state={addState(entry)}
                                            onPress={() => {
                                                add(entry).catch(() => undefined);
                                            }}
                                        />
                                    ))}
                                </ScrollView>
                            )}
                        </ListingBody>

                        <SectionLabel
                            title={newTitle}
                            {...(newest.length > newCount
                                ? {
                                      link: "More",
                                      onLink: () => setNewCount(newCount + MORE_ROWS),
                                  }
                                : {})}
                        />
                        {listing.status === "ready" ? (
                            newest.slice(0, newCount).map((entry) => row(entry))
                        ) : listing.status === "loading" ? null : (
                            <Text style={[styles.note, { color: palette.ink3 }]}>
                                {listing.message}
                            </Text>
                        )}
                    </>
                )}
            </ScrollView>
            <StatusBackdrop />
            <Toast state={toast} bottom={24} />
        </View>
    );
}

function ListingBody({
    listing,
    empty,
    isEmpty,
    onRetry,
    children,
}: {
    listing: Listing;
    empty: string;
    isEmpty?: boolean;
    onRetry: () => void;
    children: ReactNode;
}) {
    const palette = usePalette();
    if (listing.status === "loading") {
        return (
            <View style={styles.loading}>
                <ActivityIndicator color={palette.ink3} />
                <Text style={[styles.note, styles.inline, { color: palette.ink3 }]}>
                    Loading from arXiv
                </Text>
            </View>
        );
    }
    if (listing.status === "error") {
        return (
            <View>
                <Text style={[styles.note, { color: palette.ink3 }]}>{listing.message}</Text>
                <Pressable accessibilityRole="button" onPress={onRetry} hitSlop={8}>
                    <Text style={[styles.retry, { color: palette.accent }]}>Try again</Text>
                </Pressable>
            </View>
        );
    }
    if (isEmpty === true || (listing.entries.length === 0 && isEmpty === undefined)) {
        return <Text style={[styles.note, { color: palette.ink3 }]}>{empty}</Text>;
    }
    return <>{children}</>;
}

function AddMark({
    state,
    onPress,
    title,
}: {
    state: AddState;
    onPress: () => void;
    title: string;
}) {
    const palette = usePalette();
    if (state === "adding") {
        return (
            <View style={styles.mark}>
                <ActivityIndicator color={palette.accent} />
            </View>
        );
    }
    return (
        <IconButton
            icon={state === "added" ? "check" : "plus"}
            label={state === "added" ? `${title} is in your library` : `Add ${title}`}
            color={state === "added" ? palette.accent : palette.ink}
            size={ICON_SIZE.small}
            onPress={onPress}
        />
    );
}

function EntryRow({
    entry,
    state,
    onAdd,
}: {
    entry: ArxivEntry;
    state: AddState;
    onAdd: () => void;
}) {
    const palette = usePalette();
    return (
        <View style={[styles.row, { borderTopColor: palette.line }]}>
            <View style={styles.rowText}>
                <Text numberOfLines={2} style={[styles.rowTitle, { color: palette.ink }]}>
                    {entry.title}
                </Text>
                <Text numberOfLines={1} style={[styles.rowNote, { color: palette.ink3 }]}>
                    {minutesNote(entry, state === "added" ? "in your library" : "open access")}
                </Text>
            </View>
            <AddMark state={state} onPress={onAdd} title={entry.title} />
        </View>
    );
}

function EntryCard({
    entry,
    figure,
    state,
    onPress,
}: {
    entry: ArxivEntry;
    figure: boolean;
    state: AddState;
    onPress: () => void;
}) {
    const palette = usePalette();
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${entry.title}. ${state === "added" ? "In your library" : "Add to your library"}`}
            onPress={onPress}
            style={({ pressed }) => [styles.card, { opacity: pressed ? 0.6 : 1 }]}
        >
            <View>
                <PageThumbnail width={132} height={171} figure={figure} />
                {state !== "add" ? (
                    <View style={[styles.cardBadge, { backgroundColor: palette.fill }]}>
                        {state === "adding" ? (
                            <ActivityIndicator color={palette.onAccent} size="small" />
                        ) : (
                            <Icon name="check" color={palette.onAccent} size={14} />
                        )}
                    </View>
                ) : null}
            </View>
            <Text numberOfLines={3} style={[styles.cardTitle, { color: palette.ink }]}>
                {entry.title}
            </Text>
            <Text numberOfLines={1} style={[styles.cardNote, { color: palette.ink3 }]}>
                {minutesNote(entry, entry.categories[0] ?? "arXiv")}
            </Text>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    flex: { flex: 1 },
    chipStrip: { marginTop: 14, flexGrow: 0 },
    hscroll: { gap: 14, paddingHorizontal: 22, paddingBottom: 4 },
    loading: { flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: 22 },
    note: { ...SERIF_ITALIC, fontSize: 15, marginHorizontal: 22, paddingVertical: 6 },
    inline: { marginHorizontal: 0 },
    retry: { fontFamily: FONT.sansMedium, fontSize: 13.5, marginHorizontal: 22 },
    card: { width: 132 },
    cardBadge: {
        position: "absolute",
        right: 6,
        bottom: 6,
        width: 24,
        height: 24,
        borderRadius: 999,
        alignItems: "center",
        justifyContent: "center",
    },
    cardTitle: { fontFamily: FONT.serifMedium, fontSize: 15, lineHeight: 19, marginTop: 8 },
    cardNote: { fontFamily: FONT.sans, fontSize: 11.5, marginTop: 2 },
    row: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingVertical: 11,
        paddingHorizontal: 22,
        borderTopWidth: 1,
    },
    rowText: { flex: 1, minWidth: 0 },
    rowTitle: { fontFamily: FONT.serifMedium, fontSize: 16, lineHeight: 21 },
    rowNote: { fontFamily: FONT.sans, fontSize: 12, marginTop: 1 },
    mark: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
});
