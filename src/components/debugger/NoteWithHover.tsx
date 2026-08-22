"use client";

import { useState } from "react";

interface NoteWithHoverProps {
  text: string;
  label?: string; // Optional bold label prefix (e.g. "Divergence Model:")
}

export function NoteWithHover({ text, label }: NoteWithHoverProps) {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      className="relative"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Compact default display */}
      <p className="font-mono text-[9px] text-[var(--text-muted)] leading-relaxed cursor-default">
        {label && (
          <strong className="text-[var(--text-secondary)]">{label} </strong>
        )}
        {text}
      </p>

      {/* Expanded hover overlay */}
      {hovered && (
        <div
          className="absolute bottom-full left-0 right-0 z-30 mb-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-elevated)] p-4 shadow-xl shadow-black/40 transition-all duration-150 ease-out"
          style={{ maxWidth: "500px", minWidth: "300px" }}
        >
          <p className="font-mono text-sm text-[var(--text-primary)] leading-relaxed">
            {label && (
              <strong className="text-[var(--accent-cyan)]">{label} </strong>
            )}
            {text}
          </p>
        </div>
      )}
    </div>
  );
}
