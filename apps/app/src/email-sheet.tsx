import type { EmailInAddress } from "@readaloud/core/email-in";
import { toServiceError } from "@readaloud/core/service-error";
import { setStringAsync } from "expo-clipboard";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { backend } from "./backend.ts";
import { FONT } from "./fonts.ts";
import { SheetPage } from "./sheet-page.tsx";
import { Toast, useToast } from "./toast.tsx";
import { usePalette } from "./use-palette.ts";

type Loaded =
    | { state: "loading" }
    | { state: "ready"; address: EmailInAddress }
    | { state: "error"; message: string };

/** The account's private forwarding address, from the email-in service. */
export function EmailSheet() {
    const palette = usePalette();
    const toast = useToast();
    const [attempt, setAttempt] = useState(0);
    const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });

    useEffect(() => {
        let live = true;
        backend.emailIn.getAddress().then(
            (address) => {
                if (live) setLoaded({ state: "ready", address });
            },
            (error: unknown) => {
                if (live) setLoaded({ state: "error", message: toServiceError(error).message });
            },
        );
        return () => {
            live = false;
        };
    }, [attempt]);

    const copy = (address: string) => {
        setStringAsync(address).then(
            () => toast.show("Address copied", "check"),
            () => toast.show("The address couldn't be copied."),
        );
    };

    const receiving = loaded.state === "ready" && loaded.address.receiving;
    const action =
        loaded.state === "ready"
            ? receiving
                ? { label: "Copy", onPress: () => copy(loaded.address.address) }
                : null
            : loaded.state === "error"
              ? {
                    label: "Try again",
                    onPress: () => {
                        setLoaded({ state: "loading" });
                        setAttempt((n) => n + 1);
                    },
                }
              : null;

    return (
        <View>
            <SheetPage title="Forward an email">
                <Text style={[styles.intro, { color: palette.ink2 }]}>
                    {loaded.state !== "ready"
                        ? "Your private address for newsletters and articles."
                        : receiving
                          ? "Send any newsletter or article to your private address. It shows up in your library within a minute."
                          : "This is your private forwarding address. Forwarding isn't switched on yet, so mail sent here won't reach your library."}
                </Text>
                <View
                    style={[
                        styles.field,
                        { backgroundColor: palette.surface, borderColor: palette.line2 },
                    ]}
                >
                    <Text
                        selectable
                        numberOfLines={1}
                        style={[
                            styles.address,
                            { color: loaded.state === "ready" ? palette.ink : palette.ink3 },
                        ]}
                    >
                        {loaded.state === "ready"
                            ? loaded.address.address
                            : loaded.state === "error"
                              ? loaded.message
                              : "Finding your address"}
                    </Text>
                    {action !== null ? (
                        <Pressable accessibilityRole="button" hitSlop={10} onPress={action.onPress}>
                            <Text style={[styles.link, { color: palette.accent }]}>
                                {action.label}
                            </Text>
                        </Pressable>
                    ) : null}
                </View>
                {receiving && loaded.state === "ready" ? (
                    <Text style={[styles.note, { color: palette.ink3 }]}>
                        {senderNote(loaded.address.allowedSenders)}
                    </Text>
                ) : null}
            </SheetPage>
            <Toast state={toast} bottom={24} />
        </View>
    );
}

function senderNote(senders: string[]): string {
    if (senders.length === 0) return "Mail from any address is accepted.";
    const last = senders[senders.length - 1];
    const list = senders.length === 1 ? last : `${senders.slice(0, -1).join(", ")} and ${last}`;
    return `Only mail from ${list} is accepted.`;
}

const styles = StyleSheet.create({
    intro: {
        fontFamily: FONT.sans,
        fontSize: 15.5,
        lineHeight: 23,
        marginTop: 6,
        marginBottom: 16,
    },
    field: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        height: 48,
        paddingHorizontal: 14,
        borderRadius: 4,
        borderWidth: 1.5,
    },
    address: { flex: 1, minWidth: 0, fontFamily: FONT.sans, fontSize: 13.5 },
    link: { fontFamily: FONT.sansMedium, fontSize: 13.5 },
    note: { fontFamily: FONT.sans, fontSize: 13, lineHeight: 18, marginTop: 10 },
});
