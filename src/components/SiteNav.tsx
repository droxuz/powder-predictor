import Image from "next/image";
import Link from "next/link";
import sunSkier from "../../public/sun-skier-8bit.svg";

export default function SiteNav() {
    return (
        <nav className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-5">
            <Link href="/" className="flex items-center gap-3 font-display text-2xl sm:text-5xl">
                <Image src={sunSkier} alt="" className="size-9 sm:size-12" priority />
                Powder Predictor
            </Link>
            <div className="flex shrink-0 flex-wrap justify-end gap-2 text-sm font-bold text-ink">
                <Link href="/hills" className="rounded-full bg-white/80 px-4 py-2 hover:bg-white">All hills</Link>
                <Link href="/account" className="rounded-full bg-white/80 px-4 py-2 hover:bg-white">Account</Link>
            </div>
        </nav>
    );
}
