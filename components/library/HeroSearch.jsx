"use client";
import { Search } from "lucide-react";
import { openCommandPalette } from "./CommandPalette";

export default function HeroSearch() {
  return (
    <button type="button" className="lx-top-search" onClick={openCommandPalette}>
      <Search size={17} /> <span>Search a section, judgment, term or template…</span> <span className="lx-kbd">Ctrl K</span>
    </button>
  );
}
