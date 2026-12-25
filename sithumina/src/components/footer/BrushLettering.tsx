"use client";

import { useEffect, useRef } from "react";
import lettering from "./lettering.json";

const { width, height, strokes } = lettering;
const LIFT = 90; // how far the brush travels in the air between two strokes
const WRITE = 6800; // ms to write the words, then to rest, fade and pause before starting again
const REST = 2400;
const FADE = 600;
const PAUSE = 350;

const starts: number[] = [];
let total = 0;
for (const stroke of strokes) {
  starts.push(total);
  total += stroke.length + LIFT;
}

/**
 * "Your companion on the journey", written with a brush, stroke by stroke, over and over while it
 * is on screen. The strokes come from design/lettering/strokes.py.
 */
export function BrushLettering({ className }: { className?: string }) {
  const ref = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = ref.current;
    if (!svg || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const shapes = [...svg.querySelectorAll<SVGPathElement>("[data-shape]")];
    const lines = [...svg.querySelectorAll<SVGPathElement>("[data-line]")];
    const shown = strokes.map(() => 1);
    let frame = 0;
    let begin = 0;

    const show = (i: number, part: number) => {
      if (shown[i] === part) return;
      shown[i] = part;
      shapes[i].style.visibility = part > 0 ? "visible" : "hidden";
      lines[i].style.strokeDashoffset = String(strokes[i].length * (1 - part));
    };
    const tick = (now: number) => {
      begin ||= now;
      const time = (now - begin) % (WRITE + REST + FADE + PAUSE);
      const distance = Math.min(1, time / WRITE) * total;
      strokes.forEach((stroke, i) => show(i, Math.min(1, Math.max(0, (distance - starts[i]) / stroke.length))));
      svg.style.opacity = String(1 - Math.min(1, Math.max(0, (time - WRITE - REST) / FADE)));
      frame = requestAnimationFrame(tick);
    };
    const watcher = new IntersectionObserver(
      ([entry]) => {
        cancelAnimationFrame(frame);
        begin = 0;
        if (entry.isIntersecting) frame = requestAnimationFrame(tick);
        else strokes.forEach((_, i) => show(i, 0));
      },
      { threshold: 0.4 }
    );
    watcher.observe(svg);
    return () => {
      watcher.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <svg ref={ref} className={className} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="ඔබගේ ගමනේ සගයා" lang="si">
      {strokes.map((stroke, i) => (
        <g key={i}>
          <mask id={`brush-${i}`} maskUnits="userSpaceOnUse" x="0" y="0" width={width} height={height}>
            <path data-line d={stroke.line} fill="none" stroke="#fff" strokeWidth="80" strokeLinejoin="round" strokeDasharray={`${stroke.length} ${stroke.length + 60}`} />
          </mask>
          <path data-shape d={stroke.shape} fill="#1D1B16" stroke="#1D1B16" strokeWidth="2" mask={`url(#brush-${i})`} />
        </g>
      ))}
    </svg>
  );
}
