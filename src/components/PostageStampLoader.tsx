"use client";

import React from "react";
import { EditorialArt } from "./Artworks";

export function PostageStampLoader({
  title,
  stepText,
  artKey = "aiStamp",
}: {
  title: string;
  stepText: string;
  artKey?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center px-8 py-14">
      <div className="postage-stamp-outer animate-stamp-float w-28 h-28 mb-7 flex items-center justify-center">
        <div className="w-full h-full rounded-[4px] overflow-hidden border border-[#1A1916]/15">
          <EditorialArt artKey={artKey} />
        </div>
      </div>
      <h3 className="font-serif-en text-[22px] font-medium leading-snug text-[#1A1916] max-w-[280px] mb-3">
        {title}
      </h3>
      <p className="inline-flex items-center gap-2 text-[12.5px] font-medium text-[#6B675E]">
        <span className="inline-block w-2 h-2 rounded-full bg-[#1D4D4F] animate-pulse" />
        <span>{stepText}</span>
      </p>
    </div>
  );
}
