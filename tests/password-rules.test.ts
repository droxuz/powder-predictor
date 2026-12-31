import { describe, expect, it } from "vitest";
import { PASSWORD_PATTERN, PASSWORD_RULES, isPassword } from "@/lib/validation";

const unmet = (value: string) => PASSWORD_RULES.filter((r) => !r.test.test(value)).map((r) => r.label);

const CASES: [value: string, missing: string[]][] = [
    ["Snow-Day7", []],
    ["Aa1!aaaa", []],
    ["Aa1!aaaaaaaaaaaa", []],
    ["Aa1!aaa", ["8 to 16 characters"]],
    ["Aa1!aaaaaaaaaaaaa", ["8 to 16 characters"]],
    ["SNOW-DAY7", ["A lowercase letter"]],
    ["snow-day7", ["An uppercase letter"]],
    ["Snow-Days", ["A number"]],
    ["SnowDays7", ["A symbol, like ! or #"]],
    ["Snow Day-7", ["No spaces"]],
    ["", PASSWORD_RULES.map((r) => r.label)],
];

describe("password rules", () => {
    it.each(CASES)("checks %j the same way in the checklist, the form and the API", (value, missing) => {
        expect(unmet(value)).toEqual(missing);
        expect(isPassword(value)).toBe(missing.length === 0);
        // Browsers compile the pattern attribute with the v flag.
        expect(new RegExp(`^(?:${PASSWORD_PATTERN})$`, "v").test(value)).toBe(missing.length === 0);
    });
});
