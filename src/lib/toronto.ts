const clock = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
});

function parts(at: Date) {
    const found = clock.formatToParts(at);
    return (type: Intl.DateTimeFormatPartTypes) => found.find((p) => p.type === type)?.value ?? "00";
}

/** Minutes since midnight, Ontario time. */
export function torontoMinutes(at = new Date()) {
    const get = parts(at);
    return Number(get("hour")) * 60 + Number(get("minute"));
}

/** The Ontario calendar day, as YYYY-MM-DD. */
export function torontoDay(at = new Date()) {
    const get = parts(at);
    return `${get("year")}-${get("month")}-${get("day")}`;
}

/** "09:00" or "09:00:00" as minutes since midnight. */
export function clockMinutes(time: string) {
    const [h, m] = time.split(":").map(Number);
    return h * 60 + m;
}
