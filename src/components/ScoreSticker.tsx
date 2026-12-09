import { fmt, tier } from "@/lib/hills";

/** Round, slightly-tilted sticker showing a powder score and its tier. */
export default function ScoreSticker({ score, small = false }: { score: number | null; small?: boolean }) {
    const t = tier(score);
    return (
        <div
            className={`grid shrink-0 -rotate-6 place-content-center rounded-full border-4 border-white text-center shadow-[0_6px_0_rgba(27,42,74,0.18)] ${small ? "size-16" : "size-36 sm:size-44"}`}
            style={{ background: t.bg, color: t.fg }}
            aria-label={`Powder score ${fmt(score)}, ${t.label}`}
        >
            <span className={`font-display leading-none ${small ? "text-2xl" : "text-5xl sm:text-6xl"}`}>{fmt(score)}</span>
            {!small && <span className="mt-1 text-sm font-extrabold">{t.label}</span>}
        </div>
    );
}
