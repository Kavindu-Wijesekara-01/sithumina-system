/** Drawn scenery shared by the home hero and the footer. */
export function Cloud({ className }: { className: string }) {
  return (
    <svg className={`absolute ${className}`} viewBox="0 -14 120 64" fill="#FFE17A" aria-hidden="true">
      <path d="M22 50a18 18 0 0 1-2.500-35.800A26 26 0 0 1 70 10a22 22 0 0 1 32 16 15 15 0 0 1-2 24z" />
    </svg>
  );
}

export function Palm({ className }: { className: string }) {
  return (
    <svg className={`absolute ${className}`} viewBox="0 0 120 160" fill="#E9A300" aria-hidden="true">
      <path d="M58 160c2-40 4-70 14-104h7c-8 34-10 64-11 104z" />
      <path d="M72 52C56 28 32 24 8 36c20-2 38 4 54 22z" />
      <path d="M72 52C60 24 38 10 14 12c22 6 36 20 46 44z" />
      <path d="M74 52c2-26 16-44 38-50-14 12-22 28-26 52z" />
      <path d="M76 54c20-14 38-14 54-4-18 0-34 6-46 14z" />
      <path d="M70 54C52 54 40 64 34 80c10-12 24-18 40-14z" />
      <circle cx="72" cy="56" r="5" />
    </svg>
  );
}
