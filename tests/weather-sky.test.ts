import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HillDetail, HillOverview, Weather } from "@/lib/hills";

const mockUseApi = vi.hoisted(() => vi.fn());
const mockUseParams = vi.hoisted(() => vi.fn());

vi.mock("next/link", async () => {
    const { createElement: h } = await import("react");
    return {
        default: ({ href, className, children }: { href: string; className?: string; children?: ReactNode }) =>
            h("a", { href, className }, children),
    };
});

vi.mock("next/navigation", () => ({ useParams: mockUseParams }));
vi.mock("@/lib/useApi", () => ({ useApi: mockUseApi }));

vi.mock("@/components/SiteNav", async () => {
    const { createElement: h } = await import("react");
    return { default: () => h("nav", { "data-testid": "site-nav" }) };
});

vi.mock("@/components/HillForecastCharts", () => ({ default: () => null }));
vi.mock("@/components/ConditionReports", () => ({ default: () => null }));

import WeatherSky from "@/components/WeatherSky";
import Home from "@/app/page";
import HillsPage from "@/app/hills/page";
import HillDetailPage from "@/app/hills/[id]/page";

const VIEWPORT_WIDTHS = [320, 375, 768, 1024, 1440, 1920] as const;
const NOON_TORONTO = new Date("2026-01-15T17:00:00Z"); // 12:00 EST
const NIGHT_TORONTO = new Date("2026-01-16T03:00:00Z"); // 22:00 EST
const LONG_NAME = "Mount Very Long Ontario Ski Resort Name That Wraps Multiple Lines";

const css = readFileSync(path.resolve(process.cwd(), "src/app/globals.css"), "utf8");

function extractRule(source: string, selector: string): string {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = source.match(new RegExp(`^${escaped}\\s*\\{([^}]*)\\}`, "m"));
    if (!match) throw new Error(`Missing CSS rule for ${selector}`);
    return match[1];
}

function parseClampWidth(rule: string): [number, number, number] {
    const match = rule.match(/width:\s*clamp\(\s*([\d.]+)px\s*,\s*([\d.]+)vw\s*,\s*([\d.]+)px\s*\)/);
    if (!match) throw new Error(`Missing clamp() width in rule: ${rule}`);
    return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function evalClamp([min, vw, max]: [number, number, number], viewportWidth: number): number {
    return Math.min(max, Math.max(min, (vw / 100) * viewportWidth));
}

function parsePathMinY(d: string): number {
    const tokens = d.match(/[a-zA-Z]|-?\d+(?:\.\d+)?/g) ?? [];
    let i = 0;
    let cmd = "";
    let y = 0;
    let minY = Infinity;
    while (i < tokens.length) {
        if (/^[a-zA-Z]$/.test(tokens[i])) {
            cmd = tokens[i++];
            if (cmd === "Z" || cmd === "z") continue;
        }
        if (cmd === "M" || cmd === "L") {
            i++;
            y = Number(tokens[i++]);
        } else if (cmd === "m" || cmd === "l") {
            i++;
            y += Number(tokens[i++]);
        } else if (cmd === "V") {
            y = Number(tokens[i++]);
        } else if (cmd === "v") {
            y += Number(tokens[i++]);
        } else {
            throw new Error(`Unsupported SVG path command: ${cmd}`);
        }
        minY = Math.min(minY, y);
    }
    return minY;
}

const makeOverview = (overrides: Partial<HillOverview> = {}): HillOverview => ({
    id: 1,
    name: "Blue Mountain",
    location: "Collingwood, ON",
    description: "Ontario resort",
    daily_snowfall: 0,
    daily_rain: 0,
    min_temp: -8,
    max_temp: -2,
    max_wind: 15,
    max_powder_score: 72,
    avg_powder_score: 64,
    lift_risk: "Low",
    best_window: "9am to 11am",
    why_bullets: null,
    open_time: "09:00",
    close_time: "21:00",
    ...overrides,
});

const makeDetail = (at: Date, overrides: Partial<HillDetail> = {}): HillDetail => ({
    id: 1,
    name: "Blue Mountain",
    location: "Collingwood, ON",
    description: "Ontario resort",
    daily_snowfall: 0,
    daily_rain: 0,
    min_temp: -8,
    max_temp: -2,
    max_wind: 15,
    max_powder_score: 72,
    avg_powder_score: 64,
    lift_risk: "Low",
    open_time: "09:00",
    close_time: "21:00",
    hourly: [
        {
            hour: 12,
            timestamp: at.toISOString(),
            powder_score: 64,
            temperature_2m: -4,
            wind_speed_10m: 12,
            wind_gusts_10m: 20,
            snowfall: 0,
            rain: 0,
            snow_depth: 50,
        },
    ],
    ...overrides,
});

const countMatches = (html: string, re: RegExp) => (html.match(re) ?? []).length;

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOON_TORONTO);
    mockUseParams.mockReturnValue({ id: "1" });
    mockUseApi.mockReturnValue({ data: null, error: null, loading: true });
});

afterEach(() => {
    vi.useRealTimers();
    mockUseApi.mockReset();
    mockUseParams.mockReset();
});

describe("WeatherSky layout and weather states", () => {
    it.each([
        ["sun", "sun", 0],
        ["night", "moon", 45],
    ] as const)("places .%s in its own non-interactive row between SiteNav and children for %s", (weather, cls, fxCount) => {
        const html = renderToStaticMarkup(
            createElement(WeatherSky, { weather, wind: 20, children: createElement("header", null, "Heading") }),
        );

        expect(html).toContain(`<section class="sky sky-${weather}"`);
        expect(html).toContain('<div class="relative z-10"><nav data-testid="site-nav"></nav></div>');
        expect(html).toMatch(
            new RegExp(
                `<div class="pointer-events-none mx-auto flex max-w-6xl justify-end px-6 pb-2"><div class="${cls}" aria-hidden="true"></div></div>`,
            ),
        );
        expect(countMatches(html, /class="sun"/g)).toBe(weather === "sun" ? 1 : 0);
        expect(countMatches(html, /class="moon"/g)).toBe(weather === "night" ? 1 : 0);
        expect(countMatches(html, /<i\b/g)).toBe(fxCount);

        const navIdx = html.indexOf('data-testid="site-nav"');
        const bodyIdx = html.indexOf(`class="${cls}"`);
        const fxIdx = html.indexOf('class="fx"');
        const ridgeIdx = html.indexOf('class="ridge"');
        const childrenIdx = html.indexOf('<div class="relative z-10"><header>');
        expect(navIdx).toBeGreaterThan(-1);
        expect(bodyIdx).toBeGreaterThan(navIdx);
        expect(fxIdx).toBeGreaterThan(bodyIdx);
        expect(ridgeIdx).toBeGreaterThan(fxIdx);
        expect(childrenIdx).toBeGreaterThan(ridgeIdx);
    });

    it.each([
        ["snow", 80],
        ["rain", 110],
    ] as Array<[Weather, number]>)(
        "omits sun/moon row and preserves SiteNav and children wrappers for %s",
        (weather, fxCount) => {
            const html = renderToStaticMarkup(
                createElement(WeatherSky, { weather, wind: 10, children: createElement("header", null, "Heading") }),
            );

            expect(html).toContain(`<section class="sky sky-${weather}"`);
            expect(html).toContain('<div class="relative z-10"><nav data-testid="site-nav"></nav></div>');
            expect(html).toContain('<div class="relative z-10"><header>Heading</header></div>');
            expect(html).not.toContain('class="sun"');
            expect(html).not.toContain('class="moon"');
            expect(html).not.toContain("pointer-events-none");
            expect(countMatches(html, /<i\b/g)).toBe(fxCount);
        },
    );

    it("keeps the highest SVG ridge peak below the sun/moon row at 1920px", () => {
        const html = renderToStaticMarkup(
            createElement(WeatherSky, { weather: "sun", children: createElement("header", null, "H") }),
        );
        const paths = [...html.matchAll(/<path[^>]*d="([^"]+)"/g)].map((m) => m[1]);
        expect(paths.length).toBeGreaterThanOrEqual(3);

        const minY = Math.min(...paths.map(parsePathMinY));
        const maxPeakFromBottom1920 = ((300 - minY) / 1440) * 1920 - 1;

        // Minimum vertical space from bottom of sun/moon row to bottom of .sky at 1920px:
        // /hills: pb-2 (8) + pt-6 (24) + h1 (88) + mt-4 (16) + p (28) + pb-[15rem] (240) = 404px
        // /hills/[id] loading: pb-2 (8) + pt-6 (24) + p (24) + h1 (96 * 0.95) + pb-[16rem] (256) = 403.2px
        expect(maxPeakFromBottom1920).toBeLessThan(404);
        expect(maxPeakFromBottom1920).toBeLessThan(403.2);
    });
});

describe("page integration via shared WeatherSky", () => {
    it.each([
        ["day", NOON_TORONTO, "sun"],
        ["night", NIGHT_TORONTO, "night"],
    ] as const)("home page renders SiteNav once and puts %s body before header and Best bet card", (_label, at, cls) => {
        vi.setSystemTime(at);
        mockUseApi.mockReturnValue({ data: [makeOverview()], error: null, loading: false });

        const html = renderToStaticMarkup(createElement(Home));
        expect(countMatches(html, /data-testid="site-nav"/g)).toBe(1);
        expect(countMatches(html, new RegExp(`class="${cls}"`, "g"))).toBe(1);
        expect(html).toContain("Best bet today");

        const bodyIdx = html.indexOf(`class="${cls}"`);
        expect(bodyIdx).toBeLessThan(html.indexOf("<header"));
        expect(bodyIdx).toBeLessThan(html.indexOf("Best bet today"));
    });

    it("home page defaults to snow without sun/moon while loading", () => {
        const html = renderToStaticMarkup(createElement(Home));
        expect(countMatches(html, /data-testid="site-nav"/g)).toBe(1);
        expect(html).toContain("sky-snow");
        expect(html).not.toContain('class="sun"');
        expect(html).not.toContain('class="moon"');
        expect(html).not.toContain("Best bet today");
    });

    it.each([
        ["loading", null, true, NOON_TORONTO, "sun"],
        ["loaded day", [makeOverview()], false, NOON_TORONTO, "sun"],
        ["loaded night", [makeOverview()], false, NIGHT_TORONTO, "night"],
    ] as const)("/hills (%s) renders SiteNav once and places %s before header", (_state, data, loading, at, cls) => {
        vi.setSystemTime(at);
        mockUseApi.mockReturnValue({ data, error: null, loading });

        const html = renderToStaticMarkup(createElement(HillsPage));
        expect(countMatches(html, /data-testid="site-nav"/g)).toBe(1);
        expect(countMatches(html, new RegExp(`class="${cls}"`, "g"))).toBe(1);
        expect(html.indexOf(`class="${cls}"`)).toBeLessThan(html.indexOf("<header"));
    });

    it.each([
        ["loading day", true, false, NOON_TORONTO, "sun"],
        ["loading night", true, false, NIGHT_TORONTO, "night"],
        ["long name day", false, true, NOON_TORONTO, "sun"],
        ["long name night", false, true, NIGHT_TORONTO, "night"],
    ] as const)("/hills/[id] (%s) renders SiteNav once and places %s before header and ScoreSticker", (_state, loading, withLongName, at, cls) => {
        vi.setSystemTime(at);
        mockUseApi.mockReturnValue({
            data: withLongName ? makeDetail(at, { name: LONG_NAME }) : null,
            error: null,
            loading,
        });

        const html = renderToStaticMarkup(createElement(HillDetailPage));
        expect(countMatches(html, /data-testid="site-nav"/g)).toBe(1);
        expect(countMatches(html, new RegExp(`class="${cls}"`, "g"))).toBe(1);
        expect(html.indexOf(`class="${cls}"`)).toBeLessThan(html.indexOf("<header"));
        if (withLongName) {
            expect(html).toContain(LONG_NAME);
            expect(html).toContain("Right now it");
            expect(html).toContain("Powder score");
            expect(html.indexOf(`class="${cls}"`)).toBeLessThan(html.indexOf("Powder score"));
        } else {
            expect(html).toContain("Loading…");
        }
    });

    it("/hills/[id] error state renders fallback without WeatherSky", () => {
        mockUseApi.mockReturnValue({ data: null, error: "Not found", loading: false });
        const html = renderToStaticMarkup(createElement(HillDetailPage));
        expect(html).not.toContain('class="sky');
        expect(html).not.toContain('class="sun"');
        expect(html).not.toContain('class="moon"');
        expect(html).toContain("Back to all hills");
    });
});

describe("globals.css invariants for .sun and .moon", () => {
    it("removes absolute positioning offsets from .sun and .moon while keeping look and reduced motion", () => {
        const skyRule = extractRule(css, ".sky");
        const ridgeRule = extractRule(css, ".ridge");
        const sunRule = extractRule(css, ".sun");
        const moonRule = extractRule(css, ".moon");

        expect(skyRule).toMatch(/position:\s*relative/);
        expect(skyRule).toMatch(/overflow:\s*hidden/);
        expect(ridgeRule).toMatch(/pointer-events:\s*none/);

        for (const rule of [sunRule, moonRule]) {
            expect(rule).not.toMatch(/position:\s*absolute/);
            expect(rule).not.toMatch(/\btop\s*:/);
            expect(rule).not.toMatch(/\bright\s*:/);
        }

        expect(sunRule).toContain("repeating-conic-gradient");
        expect(sunRule).toMatch(/mask:\s*radial-gradient/);
        expect(sunRule).toMatch(/animation:\s*spin\b/);
        expect(moonRule).toMatch(/box-shadow:\s*inset\b/);

        const reducedMotion = css.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?\})\s*\}/);
        expect(reducedMotion?.[1]).toMatch(/\.sun[^{]*\{[^}]*animation-play-state:\s*paused/);
    });

    it.each(VIEWPORT_WIDTHS)("keeps sun solid disc and moon >= 48px and inside max-w-6xl at %dpx wide", (width) => {
        const sunRule = extractRule(css, ".sun");
        const moonRule = extractRule(css, ".moon");
        const sunClamp = parseClampWidth(sunRule);
        const moonClamp = parseClampWidth(moonRule);

        const discStopMatch = sunRule.match(/radial-gradient\(\s*circle\s*,\s*var\(--sun\)\s+0\s+([\d.]+)%\s*,/);
        if (!discStopMatch) throw new Error("Missing solid sun disc stop in .sun radial-gradient");
        const discFraction = Number(discStopMatch[1]) / 100;

        const sunWidth = evalClamp(sunClamp, width);
        const sunDiscDiameter = 2 * discFraction * (sunWidth / Math.SQRT2);
        const moonDiameter = evalClamp(moonClamp, width);
        const innerContainerWidth = Math.min(width, 1152) - 48;

        expect(sunDiscDiameter).toBeGreaterThanOrEqual(48);
        expect(moonDiameter).toBeGreaterThanOrEqual(48);
        expect(sunWidth).toBeLessThanOrEqual(innerContainerWidth);
        expect(moonDiameter).toBeLessThanOrEqual(innerContainerWidth);
    });
});
