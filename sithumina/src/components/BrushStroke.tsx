/** Underline painted with one brush stroke: heavy where the brush lands, thin where it lifts. */
export function BrushStroke({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 300 22" preserveAspectRatio="none" fill="#1D1B16" aria-hidden="true">
      <path
        fillRule="evenodd"
        d="M3 8C1.500 5 6 2.800 13 3.200 60 1.200 130 2.600 190 4.600c45 1.500 80 1.400 108-.9 1.800.1 1.800 1.500 0 2-36 3.600-73 4.600-113 5.600-55 1.500-115 3.200-169 7.200-6 .5-11-.3-9.500-2.800C7.500 14.200.800 13.400 1.500 11.600 2 10.100 4 9.600 3 8Zm84-.2c40-.9 80-.6 116 .5-36 .5-76 .6-116 .5Zm-52 4.600c34-1.300 66-1.900 98-2.200-32 1.400-64 2.400-98 3.300Z"
      />
      <path d="M52 18.600c60-3.900 124-5.500 186-6.800-60 2.900-124 5-186 8Z" />
    </svg>
  );
}
