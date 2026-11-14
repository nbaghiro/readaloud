import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { OptionRow } from "./option-row.tsx";
import { planLine, useEntitlement } from "./plan-status.ts";
import { useSession } from "./session.ts";
import { SheetPage } from "./sheet-page.tsx";

/** Who's signed in and their plan, from Settings' account row. */
export function AccountSheet() {
    const session = useSession();
    const entitlement = useEntitlement();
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
                    onPress={() => {
                        router.back();
                        router.navigate({ pathname: "/settings", params: { replay: "1" } });
                    }}
                />
            </View>
        </SheetPage>
    );
}

const styles = StyleSheet.create({ rows: { marginTop: 10 } });
