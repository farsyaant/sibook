"use client";

export function OwlMascot({ className = "w-16 h-16" }: { className?: string }) {
  return (
    <img
      src="/images/sibook-mascot.png"
      alt="Maskot SiBook"
      className={`${className} object-contain select-none`}
    />
  );
}


export function BookCoverThumb({
  title,
  coverUrl,
  size = "md",
}: {
  title: string;
  coverUrl?: string | null;
  size?: "sm" | "md";
}) {
  const isAtomic = title.toLowerCase().includes("atomic");
  const isLaut = title.toLowerCase().includes("laut");

  const dims = size === "sm" ? "w-11 h-14" : "w-14 h-20";

  return (
    <div
      className={`${dims} relative rounded-lg border-2 border-[#e2e8f0] shadow-[0_2px_0_0_#cbd5e1] shrink-0 flex flex-col items-center justify-center p-1.5 text-center overflow-hidden ${isAtomic
          ? "bg-[#f8fafc] text-[#121c28]"
          : isLaut
            ? "bg-[#0e7490] text-white"
            : "bg-[#ebf8ff] text-[#006590]"
        }`}
    >
      <span className="font-display font-bold text-[8px] leading-tight uppercase line-clamp-3">
        {title}
      </span>

      {isAtomic && (
        <span className="w-4 h-4 rounded-full bg-[#38bdf8]/30 border border-[#1cb0f6] mt-1" />
      )}

      {coverUrl && (
        <img
          src={coverUrl}
          alt={`Sampul ${title}`}
          loading="lazy"
          className="absolute inset-0 w-full h-full object-cover"
          onError={(event) => {
            event.currentTarget.style.display = "none";
          }}
        />
      )}
    </div>
  );
}
