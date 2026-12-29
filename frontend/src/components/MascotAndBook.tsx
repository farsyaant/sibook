"use client";

export function OwlMascot({ className = "w-16 h-16" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 160 160"
      className={`${className} select-none`}
      role="img"
      aria-label="Maskot SiBook"
      fill="none"
    >
      {/* Lingkaran biru lembut latar belakang */}
      <circle
        cx="80"
        cy="82"
        r="68"
        fill="#dff1ff"
        stroke="#bfe3ff"
        strokeWidth="4"
      />

      {/* Kuping / jambul miring */}
      <rect
        x="38"
        y="22"
        width="20"
        height="22"
        rx="5"
        transform="rotate(8 38 22)"
        fill="#1494d4"
      />
      <rect
        x="102"
        y="25"
        width="20"
        height="22"
        rx="5"
        transform="rotate(-10 102 25)"
        fill="#1494d4"
      />

      {/* Bodi burung hantu 3D bevel */}
      <rect x="30" y="34" width="100" height="106" rx="28" fill="#1494d4" />
      <rect x="30" y="30" width="100" height="102" rx="28" fill="#1cb0f6" />

      {/* Mata kiri */}
      <circle cx="57" cy="64" r="18" fill="#ffffff" />
      <circle cx="57" cy="64" r="9.5" fill="#121c28" />
      <circle cx="60.5" cy="60.5" r="3" fill="#ffffff" />

      {/* Mata kanan */}
      <circle cx="103" cy="64" r="18" fill="#ffffff" />
      <circle cx="103" cy="64" r="9.5" fill="#121c28" />
      <circle cx="106.5" cy="60.5" r="3" fill="#ffffff" />

      {/* Garis kecil di antara mata */}
      <rect x="75.5" y="61" width="9" height="4" rx="2" fill="#121c28" />

      {/* Paruh wajik kuning */}
      <path
        d="M80 73L89 83L80 93L71 83L80 73Z"
        fill="#ffc800"
        stroke="#f4bf00"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />

      {/* Buku terbuka kuning */}
      <rect x="44" y="100" width="72" height="32" rx="8" fill="#f4bf00" />
      <rect x="44" y="96" width="72" height="32" rx="8" fill="#ffe39b" />
      {/* Halaman kiri */}
      <rect x="50" y="102" width="27" height="20" rx="3" fill="#ffffff" />
      <rect x="54" y="108" width="18" height="2.8" rx="1.4" fill="#d9e3f4" />
      <rect x="54" y="114" width="14" height="2.8" rx="1.4" fill="#d9e3f4" />
      {/* Halaman kanan */}
      <rect x="83" y="102" width="27" height="20" rx="3" fill="#ffffff" />
      <rect x="87" y="108" width="18" height="2.8" rx="1.4" fill="#d9e3f4" />
      <rect x="87" y="114" width="14" height="2.8" rx="1.4" fill="#d9e3f4" />
    </svg>
  );
}


export function BookCoverThumb({
  title,
  coverUrl,
  size = "md",
}: {
  title: string;
  coverUrl?: string | null;
  size?: "sm" | "md" | "lg";
}) {
  const isAtomic = title.toLowerCase().includes("atomic");
  const isLaut = title.toLowerCase().includes("laut");

  const dims =
    size === "sm"
      ? "w-11 h-14"
      : size === "lg"
        ? "w-16 h-24"
        : "w-14 h-20";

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
