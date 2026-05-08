import Link from "next/link";
import Image from "next/image";
import HeaderNav from "@/components/HeaderNav";
import NotificationBell from "@/components/NotificationBell";

export default function Header() {
  return (
    <header className="bg-[var(--pawapro-navy)] text-white border-b-4 border-[var(--pawapro-gold)] sticky top-0 z-10">
      <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-3 min-w-0">
          <Image
            src="/logo.jpg"
            alt="Satta Nixons"
            width={40}
            height={40}
            className="rounded-full ring-2 ring-[var(--pawapro-gold)] flex-shrink-0"
          />
          <span className="team-logo-text-sm text-lg sm:text-2xl truncate">
            SATTA NIXONS
          </span>
        </Link>

        <nav className="flex items-center gap-2">
          <HeaderNav />
          <NotificationBell />
        </nav>
      </div>
    </header>
  );
}
