import { REMINDER_DAY } from "@readaloud/core/plan";
import * as Notifications from "expo-notifications";

const DAY_MS = 86_400_000;
const REMINDER_ID = "trial-reminder";

/**
 * A local notification on day 5 of the trial, asking for permission when the trial starts. Email
 * reminders come with the backend. A refused permission leaves the trial as it is.
 */
export async function scheduleTrialReminder(trialStartedAt: number): Promise<void> {
    const at = trialStartedAt + REMINDER_DAY * DAY_MS;
    if (at <= Date.now()) return;
    const permission = await Notifications.requestPermissionsAsync();
    if (!permission.granted) return;
    await Notifications.cancelScheduledNotificationAsync(REMINDER_ID).catch(() => undefined);
    await Notifications.scheduleNotificationAsync({
        identifier: REMINDER_ID,
        content: {
            title: "Your free trial ends in two days",
            body: "You can cancel in Settings.",
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(at) },
    });
}

export async function cancelTrialReminder(): Promise<void> {
    await Notifications.cancelScheduledNotificationAsync(REMINDER_ID);
}
