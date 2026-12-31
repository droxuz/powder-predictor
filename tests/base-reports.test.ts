import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LayoutChanged, REPORT_SOURCES, parseDepth } from "@/lib/base-reports";
import { robotsAllow } from "@/lib/robots";

const page = (name: string) => readFileSync(`tests/fixtures/${name}.html`, "utf8");
const parse = (hill: string, html: string) => REPORT_SOURCES.find((s) => s.hill === hill)!.parse(html);

describe.each([
    // hill, saved page, reading, the base text to blank out, the label a redesign would drop
    ["Mount St. Louis Moonstone", "mount-st-louis-moonstone", { low: 30, high: 55, isOpen: true }, "30-55cm", "Base Depth"],
    ["Glen Eden", "glen-eden", { low: 0, high: 0, isOpen: false }, "0cm", "Base Depth"],
    ["Lakeridge Ski Resort", "lakeridge", { low: 30, high: 30, isOpen: true }, "30cm", "Average base depth"],
])("%s", (hill, file, reading, baseText, label) => {
    it("reads the saved page", () => expect(parse(hill, page(file))).toEqual(reading));

    it.each(["", "N/A", "TBD"])("reports no base when the page says %j", (blank) => {
        const html = page(file).replace(baseText, blank);
        expect(html).not.toBe(page(file));
        expect(parse(hill, html)).toEqual({ low: null, high: null, isOpen: reading.isOpen });
    });

    it("throws instead of guessing when the layout changes", () => {
        expect(() => parse(hill, page(file).replaceAll(label, "Snowpack"))).toThrow(LayoutChanged);
        expect(() => parse(hill, "<html><body>We have a new website!</body></html>")).toThrow(LayoutChanged);
    });

    it.each(["450cm", "30-900cm"])("rejects a base of %s", (depth) => {
        expect(() => parse(hill, page(file).replace(baseText, depth))).toThrow(RangeError);
    });
});

describe("Boler Mountain", () => {
    it("ignores the stale depth the page hides while closed", () => {
        expect(page("boler")).toContain("30 cm");
        expect(parse("Boler Mountain", page("boler"))).toEqual({ low: null, high: null, isOpen: false });
    });
    it("reads the depth once the page shows it", () => {
        const html = page("boler").replaceAll(' style="display:none;"', "").replace("0/4", "3/4");
        expect(parse("Boler Mountain", html)).toEqual({ low: 30, high: 30, isOpen: true });
    });
    it("throws when the layout changes", () => {
        expect(() => parse("Boler Mountain", page("boler").replace("Base Depth", "Snow"))).toThrow(LayoutChanged);
    });
});

describe("Brimacombe", () => {
    it("reads only the open status", () => {
        expect(parse("Brimacombe", page("brimacombe"))).toEqual({ low: null, high: null, isOpen: false });
        expect(parse("Brimacombe", page("brimacombe").replace("CLOSED", "9:00 am - 9:00 pm")).isOpen).toBe(true);
    });
    it("throws when the layout changes", () => {
        expect(() => parse("Brimacombe", page("brimacombe").replace("Today:", "Hours"))).toThrow(LayoutChanged);
    });
});

it.each(["-5 cm", "12 inches", "about 40cm"])("does not guess at %j", (text) => {
    expect(() => parseDepth(text)).toThrow(LayoutChanged);
});

it.each([
    ["User-agent: *\nDisallow:", "/status/", true],
    ["User-agent: *", "/status/", true],
    ["User-agent: *\nDisallow: /", "/status/", false],
    ["User-agent: *\nDisallow: /\nAllow: /status/", "/status/", true],
    ["User-agent: GPTBot\nUser-agent: CCBot\nDisallow: /\n\nUser-agent: *\nDisallow: /wp-admin/", "/status/", true],
    ["User-agent: *\nDisallow:\n\nUser-agent: PowderPredictor\nDisallow: /", "/status/", false],
    ["User-agent: *\nDisallow: /*report$", "/snow-report", false],
    ["User-agent: *\nDisallow: /*report$", "/snow-report/today", true],
])("follows robots.txt %j for %s", (txt, path, allowed) => {
    expect(robotsAllow(txt, "PowderPredictor", path)).toBe(allowed);
});
