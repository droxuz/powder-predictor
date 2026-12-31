/** Rules shared by the forms and the API, so both reject the same input. */

export const NAME_PATTERN = "[a-z0-9_]{3,24}";
export const NAME_ERROR = "Usernames are 3 to 24 lowercase letters, numbers or underscores.";
const NAME_RULE = new RegExp(`^${NAME_PATTERN}$`);
export const isName = (value: unknown) => typeof value === "string" && NAME_RULE.test(value);

export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 128;

export const CONDITIONS = ["powder", "packed", "groomed", "icy", "slushy"] as const;
export type Condition = (typeof CONDITIONS)[number];

const isWhole = (value: unknown, min: number, max: number): value is number =>
    Number.isInteger(value) && (value as number) >= min && (value as number) <= max;

/** A rider's own 1 to 10 score in a condition report. */
export const USER_SCORES = Array.from({ length: 10 }, (_, i) => i + 1);
export const isUserScore = (value: unknown) => isWhole(value, 1, 10);

/** A member's 1 to 5 rating of a day. */
export const RATINGS = [1, 2, 3, 4, 5];
export const isRating = (value: unknown) => isWhole(value, 1, 5);

export const isThreshold = (value: unknown) => isWhole(value, 1, 100);

/** True for a real YYYY-MM-DD date from 30 days ago up to `today`. */
export function isRatableDay(day: unknown, today: string): day is string {
    if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
    const at = Date.parse(day);
    if (Number.isNaN(at) || new Date(at).toISOString().slice(0, 10) !== day) return false;
    const daysAgo = (Date.parse(today) - at) / 86_400_000;
    return daysAgo >= 0 && daysAgo <= 30;
}
