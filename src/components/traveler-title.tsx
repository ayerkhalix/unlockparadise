"use client";

import Image from "next/image";
import type { CSSProperties } from "react";
import {
  interestKeys,
  normalizeInterests,
  type Interest,
} from "@/lib/traveler";
import { useAmbientMotion } from "@/lib/use-ambient-motion";

type Scene = Interest | "wildcard" | "neutral";
type MotionLayer = {
  file: string;
  duration: number;
  x: number;
  y: number;
  opacity: number;
  delay?: number;
};
type BadgeStyle = {
  night: string;
  trim: string;
  font: "Script" | "Alpine" | "Heritage" | "Outfit";
  size: number;
  tracking: number;
  uppercase?: true;
  layers?: MotionLayer[];
};

// The frames and scenery match the Android traveler badges.
const frames: Record<Scene, BadgeStyle> = {
  beach: {
    night: "#052b31",
    trim: "#7be2dd",
    font: "Script",
    size: 24,
    tracking: 0,
    layers: [{ file: "surf", duration: 2100, x: 2, y: 6, opacity: 0.88 }],
  },
  river: {
    night: "#071e2c",
    trim: "#8bc9d8",
    font: "Script",
    size: 24,
    tracking: 0,
    layers: [
      { file: "falls", duration: 1150, x: -3, y: 12, opacity: 1 },
      { file: "pool", duration: 1700, x: 0, y: 4, opacity: 0.72, delay: 450 },
    ],
  },
  mountain: {
    night: "#12291e",
    trim: "#bdcaa1",
    font: "Alpine",
    size: 25,
    tracking: 1.1,
    uppercase: true,
    layers: [{ file: "haze", duration: 2700, x: 14, y: -2, opacity: 0.62 }],
  },
  culture: {
    night: "#27170f",
    trim: "#ecbd8b",
    font: "Heritage",
    size: 25,
    tracking: 0.3,
    layers: [{ file: "lantern", duration: 2100, x: 0, y: 0, opacity: 0.72 }],
  },
  food: {
    night: "#2d190c",
    trim: "#ecc583",
    font: "Heritage",
    size: 25,
    tracking: 0,
    layers: [
      { file: "food-heat", duration: 2750, x: -8, y: -8, opacity: 0.78 },
    ],
  },
  coffee: {
    night: "#2a190f",
    trim: "#dcbca2",
    font: "Script",
    size: 24,
    tracking: 0,
    layers: [{ file: "steam", duration: 2350, x: 3, y: -12, opacity: 0.85 }],
  },
  wildcard: {
    night: "#092a31",
    trim: "#ebcf93",
    font: "Alpine",
    size: 25,
    tracking: 1,
    uppercase: true,
    layers: [
      { file: "wildcard-falls", duration: 1200, x: -2, y: 7, opacity: 0.91 },
      {
        file: "wildcard-lagoon",
        duration: 2200,
        x: -3,
        y: 5,
        opacity: 0.82,
        delay: 180,
      },
    ],
  },
  neutral: {
    night: "#151e35",
    trim: "#b7bad9",
    font: "Outfit",
    size: 24,
    tracking: -0.32,
  },
};

export function TravelerTitle({
  selected,
  compact = false,
  disclosure = false,
  children,
}: {
  selected: readonly string[];
  compact?: boolean;
  disclosure?: boolean;
  children: string;
}) {
  const motifs = normalizeInterests(selected);
  const scene =
    motifs.length === interestKeys.length
      ? "wildcard"
      : (motifs[0] ?? "neutral");
  const frame = frames[scene];
  const accent =
    scene !== "wildcard" && motifs[1] ? frames[motifs[1]].trim : frame.trim;
  const strongScrim = compact || children.length > 31;
  const ref = useAmbientMotion<HTMLSpanElement>();
  const style = {
    "--nameplate-surface": frame.night,
    "--nameplate-trim": frame.trim,
    "--nameplate-accent": accent,
    "--nameplate-font":
      frame.font === "Outfit"
        ? "Outfit"
        : '"Traveler ' + frame.font + '", Outfit',
    "--nameplate-weight": frame.font === "Script" ? 400 : 600,
    "--nameplate-size": (compact ? 14 : frame.size) / 16 + "rem",
    "--nameplate-tracking": frame.tracking * (compact ? 0.7 : 1) + "px",
  } as CSSProperties;
  return (
    <span
      ref={ref}
      className={"traveler-nameplate traveler-nameplate--" + scene}
      data-compact={compact || undefined}
      data-strong-scrim={strongScrim || undefined}
      data-uppercase={frame.uppercase}
      data-playing="false"
      style={style}
    >
      <span className="traveler-nameplate__art" aria-hidden="true">
        <Image
          src={"/traveler/scenes/" + scene + ".svg"}
          width={288}
          height={128}
          alt=""
          unoptimized
        />
        {frame.layers?.map(({ file, duration, x, y, opacity, delay }) => (
          <Image
            key={file}
            className="traveler-nameplate__motion"
            src={"/traveler/scenes/motion/" + file + ".svg"}
            width={288}
            height={128}
            alt=""
            unoptimized
            style={
              {
                "--nameplate-drift-x": x + "px",
                "--nameplate-drift-y": y + "px",
                "--nameplate-drift-opacity": opacity,
                animationDuration: duration + "ms",
                animationDelay: (delay ?? 0) + "ms",
              } as CSSProperties
            }
          />
        ))}
      </span>
      <span className="traveler-nameplate__scrim" aria-hidden="true" />
      <span className="traveler-nameplate__text">{children}</span>
      {disclosure && (
        <span className="traveler-nameplate__chevron" aria-hidden="true" />
      )}
    </span>
  );
}
