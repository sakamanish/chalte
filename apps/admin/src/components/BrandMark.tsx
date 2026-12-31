interface BrandMarkProps {
  tone?: "dark" | "light";
}

export function BrandMark({ tone = "dark" }: BrandMarkProps) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span
        aria-hidden="true"
        className="relative flex h-9 w-9 items-center justify-center overflow-hidden rounded-[10px] bg-brand-orange"
      >
        <span className="h-[4px] w-[18px] -rotate-[38deg] rounded-full bg-white/90" />
        <span className="absolute top-[7px] left-[6px] h-[7px] w-[7px] rounded-full bg-white" />
        <span className="absolute right-[6px] bottom-[7px] h-[7px] w-[7px] rounded-full bg-brand-navy" />
      </span>
      <span
        className={`text-[21px] font-extrabold tracking-[-0.8px] ${
          tone === "light" ? "text-white" : "text-brand-navy"
        }`}
      >
        chalte
      </span>
    </span>
  );
}
