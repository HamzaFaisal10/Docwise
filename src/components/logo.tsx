import Link from "next/link";

export function LogoMark({ size = 32, tone = "ink" }: { size?: number; tone?: "ink" | "rose" }) {
  return (
    <span
      className={`inline-flex items-center justify-center rounded-lg ${tone === "rose" ? "bg-rose" : "bg-ink"}`}
      style={{ width: size, height: size }}
    >
      <svg
        width={size * 0.56}
        height={size * 0.56}
        viewBox="0 0 24 24"
        fill="none"
        stroke={tone === "rose" ? "#fff" : "#FFE3EC"}
        strokeWidth="2.2"
        aria-hidden="true"
      >
        <path d="M6 3h9l4 4v14H6z" />
        <path d="M9 12h6M9 16h4" />
      </svg>
    </span>
  );
}

export function Logo({ href = "/", light = false }: { href?: string; light?: boolean }) {
  return (
    <Link href={href} className={`flex items-center gap-2.5 ${light ? "text-white" : "text-ink"}`}>
      <LogoMark tone={light ? "rose" : "ink"} />
      <span className="font-heading text-xl font-extrabold">Docwise</span>
    </Link>
  );
}
