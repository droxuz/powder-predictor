/** Rules shared by the sign-up form and the API, so both reject the same input. */

export const USERNAME_PATTERN = "[a-z0-9_]{3,24}";
const USERNAME_RULE = new RegExp(`^${USERNAME_PATTERN}$`);

// Any character is allowed: queries are parameterized and passwords are hashed,
// so password text never reaches SQL. The max keeps scrypt cheap on huge input.
export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 128;

export const CONDITIONS = ["powder", "packed", "groomed", "icy", "slushy"] as const;
export type Condition = (typeof CONDITIONS)[number];

/** A rider's own 1 to 10 rating of the day. */
export const USER_SCORES = Array.from({ length: 10 }, (_, i) => i + 1);
export const isUserScore = (value: unknown): value is number => USER_SCORES.includes(value as number);

export function credentialsError(username: string, password: string): string | null {
    if (!USERNAME_RULE.test(username)) return "Usernames are 3 to 24 lowercase letters, numbers or underscores.";
    if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX)
        return `Passwords are ${PASSWORD_MIN} to ${PASSWORD_MAX} characters.`;
    return null;
}
