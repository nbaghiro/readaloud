import { router } from "expo-router";
import { useState } from "react";
import { Modal, StyleSheet, View } from "react-native";
import { Onboarding } from "./onboarding.tsx";
import { OptionRow } from "./option-row.tsx";
import { planLine, useEntitlement } from "./plan-status.ts";
import { useSession } from "./session.ts";
import { SheetPage } from "./sheet-page.tsx";

/** Who's signed in and their plan, from Settings' account row. */
export function AccountSheet() {
    const session = useSession();
    const entitlement = useEntitlement();
    const [replaying, setReplaying] = useState(false);
    const email = session.status === "signedIn" ? session.email : "";
    return (
        <SheetPage title="Your account" subtitle={`Signed in as ${email}.`}>
            <View style={styles.rows}>
                <OptionRow
                    first
                    title="Plan"
                    note={planLine(entitlement)}
                    chevron
                    onPress={() => {
                        router.back();
                        router.push("/paywall");
                    }}
                />
                <OptionRow
                    title="See the introduction again"
                    chevron
                    onPress={() => setReplaying(true)}
                />
            </View>
            <Modal
                visible={replaying}
                animationType="slide"
                presentationStyle="pageSheet"
                onRequestClose={() => setReplaying(false)}
            >
                <Onboarding replay onClose={() => setReplaying(false)} />
            </Modal>
        </SheetPage>
    );
}

const styles = StyleSheet.create({ rows: { marginTop: 10 } });
