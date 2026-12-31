// Parsers for hills' own report pages. Checked on 2026-12-31: robots.txt and site terms allow each one.
// Left out: Blue Mountain (its terms ban automated access) and Snow Valley (it blocks automated clients).
// Horseshoe, Hockley Valley and Sir Sam's could not be reached to read their rules.
// Chicopee, Batawa, Dagmar, Hidden Valley and Earl Bales publish no base or open status in their HTML.

export type ReportReading = { low: number | null; high: number | null; isOpen: boolean | null };

export type ReportSource = { hill: string; url: string; parse: (html: string) => ReportReading };

/** The page no longer has the markup its parser was written for. */
export class LayoutChanged extends Error {}

const MAX_CM = 400;

function find(html: string, pattern: RegExp, what: string) {
    const match = html.match(pattern);
    if (!match) throw new LayoutChanged(`Could not find the ${what}`);
    return match;
}

/** "30-55cm", "0 cm" or "30" as a range. Text with no digits, such as "N/A", means no base was given. */
export function parseDepth(text: string): Pick<ReportReading, "low" | "high"> {
    const value = text.replace(/&nbsp;/g, " ").trim();
    if (!/\d/.test(value)) return { low: null, high: null };

    const match = value.match(/^(\d+(?:\.\d+)?)(?:\s*(?:-|–|—|to)\s*(\d+(?:\.\d+)?))?\s*(?:cm)?$/i);
    if (!match) throw new LayoutChanged(`Could not read "${value.slice(0, 40)}" as a depth`);
    const low = Number(match[1]);
    const high = Number(match[2] ?? match[1]);
    if (high > MAX_CM || low > high) throw new RangeError(`Base of ${low} to ${high} cm is out of range`);
    return { low, high };
}

export const REPORT_SOURCES: ReportSource[] = [
    {
        hill: "Mount St. Louis Moonstone",
        url: "https://www.mountstlouis.com/status/",
        parse: (html) => ({
            ...parseDepth(find(html, /<strong>\s*Base Depth:\s*<\/strong>([^<]*)</i, "base depth")[1]),
            isOpen: Number(find(html, /(\d+)\/\d+\s*Open Slopes/i, "open slopes")[1]) > 0,
        }),
    },
    {
        hill: "Glen Eden",
        url: "https://gleneden.on.ca/at-glen-eden/slope-conditions/",
        parse: (html) => ({
            ...parseDepth(find(html, /Base Depth<\/div>\s*<div class="value">([^<]*)</i, "base depth")[1]),
            isOpen: Number(find(html, /Open:<\/span>\s*<span class="value">\s*(\d+) lifts?/i, "open lifts")[1]) > 0,
        }),
    },
    {
        hill: "Lakeridge Ski Resort",
        url: "https://ski-lakeridge.com/skiing-snowboarding/trail-status/",
        parse: (html) => ({
            ...parseDepth(find(
                html,
                /<div class="top">\s*([^<]*)<span class="small">cm<\/span>\s*<\/div>\s*<div class="text">\s*Average base depth/i,
                "base depth",
            )[1]),
            isOpen: Number(find(
                html,
                /(\d+)<span class="small">\/\d+<\/span>\s*<\/div>\s*<div class="text">\s*Lifts/i,
                "open lifts",
            )[1]) > 0,
        }),
    },
    {
        hill: "Boler Mountain",
        url: "https://www.bolermountain.com/",
        parse: (html) => {
            const base = find(
                html,
                /<div class="conditionSection"([^>]*)>\s*<div class="conditions-line">\s*Base Depth -\s*<strong>([^<]*)</i,
                "base depth",
            );
            // Out of season the page keeps last winter's number in its markup and hides it.
            const hidden = /display:\s*none/i.test(base[1]);
            return {
                ...(hidden ? { low: null, high: null } : parseDepth(base[2])),
                isOpen: Number(find(html, /Lifts Open -\s*<strong>(\d+)\/\d+/i, "open lifts")[1]) > 0,
            };
        },
    },
    {
        // Brimacombe publishes whether it is open, but no base depth.
        hill: "Brimacombe",
        url: "https://brimacombe.ca/at-the-brim/snow-conditions-and-trails/",
        parse: (html) => ({
            low: null,
            high: null,
            isOpen: !/closed/i.test(find(html, /Today:[\s\S]{0,120}?<span class="label">([^<]+)</i, "status for today")[1]),
        }),
    },
];
