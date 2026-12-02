"use client";

import React from "react";
import { MAX_HELPERS, helpersCountInput } from "@/lib/helpers-needed";

/**
 * "Helpers Needed? (ගෝලයෝ ඕනෙද?)": a Yes/No choice, and the number of helpers
 * once Yes is chosen. No placeholder text in either input.
 */
export default function HelpersField({
  needed,
  count,
  onChange,
  label = "text-sm font-medium text-gray-800",
}: {
  needed: boolean;
  count: string;
  onChange: (next: { helpersNeeded: boolean; helpersCount: string }) => void;
  label?: string;
}) {
  const choice = (yes: boolean) => (
    <button
      type="button"
      role="radio"
      aria-checked={needed === yes}
      onClick={() => onChange({ helpersNeeded: yes, helpersCount: yes ? count || "1" : count })}
      className={`px-4 py-2 text-sm font-semibold cursor-pointer border ${
        needed === yes ? "bg-gray-900 text-white border-gray-900" : "bg-white text-gray-800 border-gray-300 hover:bg-gray-50"
      } ${yes ? "rounded-r-md -ml-px" : "rounded-l-md"}`}
    >
      {yes ? "Yes" : "No"}
    </button>
  );

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <div>
        <span id="helpers-needed-label" className={`block mb-1 ${label}`}>
          Helpers Needed? (ගෝලයෝ ඕනෙද?)
        </span>
        <div role="radiogroup" aria-labelledby="helpers-needed-label" className="inline-flex">
          {choice(false)}
          {choice(true)}
        </div>
      </div>
      {needed && (
        <div>
          <label htmlFor="helpers-count" className={`block mb-1 ${label}`}>
            Number of Helpers
          </label>
          <input
            id="helpers-count"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            maxLength={2}
            value={count}
            onChange={(e) => onChange({ helpersNeeded: true, helpersCount: helpersCountInput(e.target.value) })}
            onBlur={() => {
              if (!count || Number(count) < 1) onChange({ helpersNeeded: true, helpersCount: "1" });
            }}
            aria-describedby="helpers-count-limit"
            className="w-full px-3 py-2 rounded-md border border-gray-300 bg-white text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
          />
          <span id="helpers-count-limit" className="sr-only">
            From 1 to {MAX_HELPERS}
          </span>
        </div>
      )}
    </div>
  );
}
