import { ActionSheetIOS, Alert } from "react-native";

/**
 * The system's own menus and prompts: an action sheet, a one-line text prompt and a confirmation.
 * iOS only today; an Android version would replace this file.
 */

export type MenuOption = { label: string; destructive?: boolean };

/** Shows an action sheet and resolves with the chosen index, or null for Cancel. */
export function chooseAction(
    title: string,
    options: readonly MenuOption[],
    message?: string,
): Promise<number | null> {
    return new Promise((resolve) => {
        const destructive = options
            .map((option, i) => (option.destructive === true ? i : -1))
            .filter((i) => i >= 0);
        ActionSheetIOS.showActionSheetWithOptions(
            {
                title,
                ...(message !== undefined ? { message } : {}),
                options: [...options.map((option) => option.label), "Cancel"],
                cancelButtonIndex: options.length,
                destructiveButtonIndex: destructive,
            },
            (index) => resolve(index >= options.length ? null : index),
        );
    });
}

/** Asks for one line of text. Resolves with the trimmed text, or null when cancelled or empty. */
export function askText(
    title: string,
    options: { message?: string; initial?: string; action: string },
): Promise<string | null> {
    return new Promise((resolve) => {
        Alert.prompt(
            title,
            options.message,
            [
                { text: "Cancel", style: "cancel", onPress: () => resolve(null) },
                {
                    text: options.action,
                    isPreferred: true,
                    onPress: (value?: string) => {
                        const text = value?.trim() ?? "";
                        resolve(text === "" ? null : text);
                    },
                },
            ],
            "plain-text",
            options.initial ?? "",
        );
    });
}

/** Asks before something that can't be undone. Resolves true when the person goes ahead. */
export function confirm(
    title: string,
    message: string,
    action: string,
    destructive = true,
): Promise<boolean> {
    return new Promise((resolve) => {
        Alert.alert(title, message, [
            { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
            {
                text: action,
                style: destructive ? "destructive" : "default",
                onPress: () => resolve(true),
            },
        ]);
    });
}

/** A plain notice with one OK button. */
export function notice(title: string, message: string): void {
    Alert.alert(title, message);
}
