import { addNotificationResponseReceivedListener } from "expo-notifications";
import { router } from "expo-router";
import { useEffect } from "react";

/** Tapping "Ready to listen" opens the paper it names. */
export function useNotificationOpens(enabled: boolean): void {
    useEffect(() => {
        if (!enabled) return;
        const subscription = addNotificationResponseReceivedListener((response) => {
            const documentId: unknown = response.notification.request.content.data?.documentId;
            if (typeof documentId === "string" && documentId !== "") {
                router.push({ pathname: "/reader/[id]", params: { id: documentId } });
            }
        });
        return () => subscription.remove();
    }, [enabled]);
}
