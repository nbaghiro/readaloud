import { router, type Href } from "expo-router";
import { View } from "react-native";
import type { IconName } from "./icons.tsx";
import { OptionRow } from "./option-row.tsx";
import { SheetPage } from "./sheet-page.tsx";

const FILE: Href = { pathname: "/link", params: { mode: "file" } };

const SOURCES: { icon: IconName; title: string; href: Href }[] = [
    { icon: "upload", title: "Upload a file", href: FILE },
    { icon: "scan", title: "Scan pages", href: "/scan" },
    { icon: "link", title: "Paste a link", href: { pathname: "/link", params: { mode: "link" } } },
    { icon: "mail", title: "Forward an email", href: "/sheet/email" },
    { icon: "paste", title: "Paste text", href: "/sheet/paste" },
    { icon: "zotero", title: "Zotero", href: FILE },
    { icon: "drive", title: "Google Drive", href: FILE },
    { icon: "box", title: "Dropbox", href: FILE },
    { icon: "cloud", title: "iCloud Drive", href: FILE },
];

/** Every way to add something, opened by the add button in the tab bar and Home's "More". */
export function AddSheet() {
    return (
        <SheetPage
            title="Add to your library"
            subtitle="Everything you add is read aloud and kept in your library."
        >
            <View style={{ marginTop: 10 }}>
                {SOURCES.map((source, i) => (
                    <OptionRow
                        key={source.title}
                        icon={source.icon}
                        title={source.title}
                        chevron
                        first={i === 0}
                        // The sheet gives way to the source, as the design moves from it.
                        onPress={() => router.replace(source.href)}
                    />
                ))}
            </View>
        </SheetPage>
    );
}
