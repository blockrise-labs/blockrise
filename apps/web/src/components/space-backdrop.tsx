"use client";
import { ShaderCanvas } from "./fx/shader-canvas";
import { SPACE } from "./fx/shaders";

/**
 * The night sky behind the site. `fixed` sits under every page in the dark theme;
 * `local` fills its parent and only shows in the light theme (the hero keeps its sky there).
 */
export function SpaceBackdrop({ local = false }: { local?: boolean }) {
  return (
    <div className={local ? "space-local pointer-events-none absolute inset-0" : "space-fixed pointer-events-none fixed inset-0 -z-10"} aria-hidden>
      <ShaderCanvas
        frag={SPACE}
        ratio={1}
        fps={30}
        time0={20}
        className="bg-[#0b0a09] bg-[radial-gradient(70%_40%_at_60%_40%,rgba(120,80,50,0.16),transparent_70%),radial-gradient(40%_30%_at_15%_20%,rgba(110,30,5,0.14),transparent_70%)]"
      />
    </div>
  );
}
