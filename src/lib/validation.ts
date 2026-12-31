/** Rules shared by the forms and the API, so both reject the same input. */

export const NAME_PATTERN = "[a-z0-9_]{3,24}";
export const NAME_ERROR = "Usernames are 3 to 24 lowercase letters, numbers or underscores.";
const NAME_RULE = new RegExp(`^${NAME_PATTERN}$`);
export const isName = (value: unknown) => typeof value === "string" && NAME_RULE.test(value);

/** The longest address email can deliver to. */
export const EMAIL_MAX = 254;

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 16;
// String.raw keeps the backslashes, which a plain string would drop.
export const PASSWORD_PATTERN = String.raw`(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9\s])\S{${PASSWORD_MIN},${PASSWORD_MAX}}`;
export const PASSWORD_ERROR = `Passwords must be ${PASSWORD_MIN}-${PASSWORD_MAX} characters, with a lowercase letter, an uppercase letter, a number and a symbol, and no spaces.`;
const PASSWORD_RULE = new RegExp(`^${PASSWORD_PATTERN}$`, "u");
export const isPassword = (value: unknown) => typeof value === "string" && PASSWORD_RULE.test(value);

/** PASSWORD_PATTERN one requirement at a time, for the checklist. A test keeps the two in step. */
export const PASSWORD_RULES = [
    { label: `${PASSWORD_MIN} to ${PASSWORD_MAX} characters`, test: new RegExp(`^[^]{${PASSWORD_MIN},${PASSWORD_MAX}}$`, "u") },
    { label: "A lowercase letter", test: /[a-z]/ },
    { label: "An uppercase letter", test: /[A-Z]/ },
    { label: "A number", test: /\d/ },
    { label: "A symbol, like ! or #", test: /[^A-Za-z0-9\s]/ },
    { label: "No spaces", test: /^\S+$/ },
];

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
