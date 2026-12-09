import Link from "next/link";

export default function SiteNav() {
    return (
        <nav className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
            <Link href="/" className="font-display text-xl">Powder Predictor</Link>
            <Link href="/hills" className="rounded-full bg-white/80 px-4 py-2 text-sm font-bold text-ink hover:bg-white">
                All hills
            </Link>
        </nav>
    );
}
