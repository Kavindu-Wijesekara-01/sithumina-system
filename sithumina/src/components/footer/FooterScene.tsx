import Image from "next/image";
import { Cloud, Palm } from "@/components/Scenery";
import { BrushLettering } from "./BrushLettering";

// Nearest truck last, so it stands in front. The outer two only fit on wide screens.
const TRUCKS = [
  { src: "/vehicles/heavy-20ft-box-v2.webp", height: 618, className: "hidden lg:block lg:w-[25%] lg:left-[76%]" },
  { src: "/vehicles/freezer-box.webp", height: 547, className: "left-[64%] w-[40%] lg:left-[57%] lg:w-[22%]" },
  { src: "/vehicles/leyland-box.webp", height: 570, className: "left-[31%] w-[38%] lg:left-[38%] lg:w-[21%]" },
  { src: "/vehicles/maximo-box.webp", height: 576, className: "left-[1%] w-[33%] lg:left-[20%] lg:w-[19%]" },
  { src: "/vehicles/dimo-batta.webp", height: 574, className: "hidden lg:block lg:w-[18%] lg:left-[2%]" },
];

/** The fleet in line under the evening sky; the footer below it is the road. */
export function FooterScene() {
  return (
    <div className="pointer-events-none relative w-full select-none overflow-hidden pt-7 bg-[linear-gradient(to_bottom,var(--bg)_0%,#FFE9A8_38%,#FFC20E_100%)] lg:pt-10">
      <BrushLettering className="mx-auto block h-auto w-[86%] max-w-[350px] lg:max-w-[480px]" />
      <div aria-hidden="true" className="relative mx-auto h-[190px] w-full max-w-[600px] sm:h-[250px] lg:h-[270px] lg:max-w-6xl">
        <div className="absolute left-1/2 top-[16%] aspect-square w-[62%] -translate-x-1/2 rounded-full bg-[linear-gradient(to_bottom,#FFD84D_15%,rgba(255,216,77,0)_80%)] lg:w-[38%]" />
        <Cloud className="left-[6%] top-[14%] w-[19%] lg:w-[10%]" />
        <Cloud className="right-[5%] top-[7%] w-[23%] lg:w-[12%]" />
        <Palm className="bottom-[20%] left-[25%] w-[15%] lg:left-[15%] lg:w-[9%]" />
        <Palm className="bottom-[20%] left-[84%] w-[17%] lg:left-[72%] lg:w-[10%]" />
        {TRUCKS.map((truck) => (
          <Image
            key={truck.src}
            src={truck.src}
            alt=""
            width={900}
            height={truck.height}
            sizes="(min-width: 1024px) 280px, 240px"
            className={`absolute bottom-[13px] h-auto lg:bottom-[19px] ${truck.className}`}
          />
        ))}
      </div>
      {/* Road edge */}
      <div className="absolute inset-x-0 bottom-0 h-[13px] rounded-t-[50%_100%] bg-[#1D1B16] lg:h-[18px]" />
    </div>
  );
}
