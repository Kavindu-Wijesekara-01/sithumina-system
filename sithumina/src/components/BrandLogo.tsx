import Image from "next/image";
import Link from "next/link";
import { PhoneLinks } from "./PhoneLinks";

/** The common logo: bird, name, two numbers and the 365/24 badge. Sizes are multiples of --u, which the parent sets. */
export function BrandLogo({ priority = false }: { priority?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-[calc(var(--u)*6)]">
      <Link href="/" className="flex flex-none items-center" aria-label="Sithumina Transport">
        <Image src="/logo.png" alt="" width={56} height={43} className="h-[calc(var(--u)*38)] w-auto object-contain" unoptimized priority={priority} />
      </Link>
      <div className="flex flex-none flex-col justify-center">
        <Link href="/" className="no-underline">
          <span
            className="block whitespace-nowrap text-[length:calc(var(--u)*15.5)] font-black leading-tight tracking-tight text-[#C51616]"
            style={{ WebkitTextStroke: "0.9px #ffffff", paintOrder: "stroke fill" }}
          >
            SITHUMINA TRANSPORT
          </span>
        </Link>
        <PhoneLinks
          size="xs"
          limit={2}
          className="mt-[calc(var(--u)*2)] flex w-full items-center justify-between gap-[calc(var(--u)*8)]"
          itemClassName="!text-[length:calc(var(--u)*10.5)]"
        />
      </div>
      <Image src="/service-badge.png" alt="දින 365 පැය 24 පුරා" width={50} height={125} className="h-[calc(var(--u)*38)] w-auto flex-none select-none object-contain" priority={priority} />
    </div>
  );
}
