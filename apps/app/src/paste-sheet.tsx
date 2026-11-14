import { EMPTY_PASTE } from "@readaloud/core/ingest-route";
import { useState } from "react";
import { StyleSheet, Text } from "react-native";
import { Button } from "./button.tsx";
import { Field } from "./field.tsx";
import { SERIF_ITALIC } from "./fonts.ts";
import { SheetPage } from "./sheet-page.tsx";
import { startIngest } from "./start-ingest.ts";
import { usePalette } from "./use-palette.ts";

/** Paste text: parsed on the phone into sections and sentences, then read like any paper. */
export function PasteSheet() {
    const palette = usePalette();
    const [text, setText] = useState("");
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState<string | null>(null);

    const add = async () => {
        if (text.trim() === "") {
            setMessage(EMPTY_PASTE);
            return;
        }
        setBusy(true);
        setMessage(await startIngest({ kind: "paste", text }, "replace"));
        setBusy(false);
    };

    return (
        <SheetPage title="Paste text">
            <Field
                value={text}
                onChangeText={(next) => {
                    setText(next);
                    setMessage(null);
                }}
                placeholder="Paste or type here"
                accessibilityLabel="Text to add"
                multiline
                textAlignVertical="top"
                style={styles.field}
            />
            {message !== null ? (
                <Text style={[styles.message, { color: palette.ink2 }]}>{message}</Text>
            ) : null}
            <Button
                label="Add to library"
                busy={busy}
                onPress={() => {
                    add().catch(() => setBusy(false));
                }}
            />
        </SheetPage>
    );
}

const styles = StyleSheet.create({
    field: {
        height: 150,
        marginHorizontal: 0,
        marginVertical: 14,
        alignItems: "flex-start",
        paddingTop: 12,
        paddingBottom: 12,
    },
    message: { ...SERIF_ITALIC, fontSize: 15, lineHeight: 21, marginTop: -4, marginBottom: 12 },
});
