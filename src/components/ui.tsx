import type { ComponentProps, ReactNode } from "react";

export function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

const buttonBase =
  "inline-flex items-center justify-center gap-2 rounded-[10px] font-semibold text-sm transition-colors disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose";

export const buttonStyles = {
  primary: cx(buttonBase, "bg-ink text-white px-4 py-2.5 hover:bg-ink-2"),
  secondary: cx(buttonBase, "bg-white text-ink border border-[#BCCCDC] px-4 py-2.5 hover:bg-surface"),
  rose: cx(buttonBase, "bg-rose-text text-white px-4 py-2.5 hover:bg-rose-deep"),
  ghost: cx(buttonBase, "text-rose-text px-2 py-1.5 hover:bg-rose-soft"),
  danger: cx(buttonBase, "bg-[#FFF5F5] text-[#C92A2A] border border-[#FFC9C9] px-4 py-2.5 hover:bg-[#FFE3E3]"),
  success: cx(buttonBase, "bg-ok text-white px-4 py-2.5 hover:bg-[#2B8A3E]"),
};

export function Button({
  variant = "primary",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: keyof typeof buttonStyles }) {
  return <button {...props} className={cx(buttonStyles[variant], className)} />;
}

export function Field({
  label,
  hint,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
      {label}
      {children}
      {hint ? <span className="text-xs font-normal text-slate">{hint}</span> : null}
    </label>
  );
}

export const inputStyles =
  "w-full rounded-[10px] border border-[#BCCCDC] bg-white px-3.5 py-2.5 text-[15px] font-normal text-ink placeholder:text-muted focus:border-ink focus:outline-none focus:ring-2 focus:ring-rose-soft";

export function Input(props: ComponentProps<"input">) {
  return <input {...props} className={cx(inputStyles, props.className)} />;
}

const chipTones = {
  green: "bg-[#EBFBEE] text-[#2B8A3E]",
  amber: "bg-[#FFF4E6] text-[#B35C00]",
  red: "bg-[#FFF5F5] text-[#C92A2A]",
  rose: "bg-rose-soft text-rose-deep",
  grey: "bg-line-soft text-ink-3",
  blue: "bg-[#E7F5FF] text-[#1864AB]",
  violet: "bg-[#F3F0FF] text-[#5F3DC4]",
};

export function Chip({
  tone = "grey",
  dot,
  children,
  className,
}: {
  tone?: keyof typeof chipTones;
  dot?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const dotColor = { green: "#2F9E44", amber: "#F08C00", red: "#E03131" } as Record<string, string>;
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold",
        chipTones[tone],
        className,
      )}
    >
      {dot ? <span className="h-[7px] w-[7px] rounded-full" style={{ background: dotColor[tone] ?? "#627D98" }} /> : null}
      {children}
    </span>
  );
}

export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div {...props} className={cx("rounded-[14px] border border-line bg-white", className)} />;
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-[26px] font-extrabold">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-slate">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2.5">{actions}</div> : null}
    </div>
  );
}

export function Stat({ label, value, note, noteTone }: { label: string; value: ReactNode; note?: ReactNode; noteTone?: "green" | "rose" | "amber" }) {
  const tone = { green: "text-[#2B8A3E]", rose: "text-rose-text", amber: "text-[#B35C00]" };
  return (
    <Card className="p-4">
      <div className="text-[13px] text-slate">{label}</div>
      <div className="mt-1.5 font-heading text-[28px] font-extrabold leading-tight">{value}</div>
      {note ? <div className={cx("text-xs", noteTone ? tone[noteTone] : "text-slate")}>{note}</div> : null}
    </Card>
  );
}
