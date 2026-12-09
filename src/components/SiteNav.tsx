import Image from "next/image";
import Link from "next/link";
import sunSkier from "../../public/sun-skier-8bit.svg";

export default function SiteNav() {
    return (
        <nav className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
            <Link href="/" className="flex items-center gap-3 font-display text-5xl">
                <Image src={sunSkier} alt="" className="size-12" priority />
                Powder Predictor
            </Link>
            <Link href="/hills" className="rounded-full bg-white/80 px-4 py-2 text-sm font-bold text-ink hover:bg-white">
                All hills
            </Link>
        </nav>
    );
}
