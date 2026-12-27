"use client";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { Shuffle } from "lucide-react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
const Artwork = dynamic(() => import("./artwork"), { ssr: false });
export type Motion = {
  x: number;
  y: number;
  scroll: number;
  variant: number;
  redraw: () => void;
  reduced: boolean;
};
export default function Stage() {
  const motion = useRef<Motion>({
    x: 0,
    y: 0,
    scroll: 0,
    variant: 0,
    redraw: () => {},
    reduced: false,
  });
  const area = useRef<HTMLDivElement>(null);
  const [enabled, enable] = useState(false),
    [ready, show] = useState(false),
    [variant, setVariant] = useState(0);
  const drag = useRef<number | null>(null);
  useEffect(() => {
    const m = motion.current;
    try {
      const device = document.createElement("canvas").getContext("webgl2");
      if (device) {
        device.getExtension("WEBGL_lose_context")?.loseContext();
        enable(true);
      }
    } catch {}
    gsap.registerPlugin(ScrollTrigger);
    const mq = gsap.matchMedia();
    mq.add(
      {
        reduce: "(prefers-reduced-motion: reduce)",
        normal: "(prefers-reduced-motion: no-preference)",
      },
      (ctx) => {
        m.reduced = !!ctx.conditions?.reduce;
        m.x = m.y = 0;
        if (m.reduced) {
          m.scroll = 0;
          m.redraw();
          return;
        }
        const lenis = new Lenis({ anchors: true, duration: 0.78 });
        const tick = (t: number) => lenis.raf(t * 1000);
        lenis.on("scroll", ScrollTrigger.update);
        gsap.ticker.add(tick);
        const st = ScrollTrigger.create({
          trigger: area.current!.closest(".hero"),
          start: "top top",
          end: "bottom top",
          onUpdate: (s) => {
            m.scroll = s.progress;
            m.redraw();
          },
        });
        return () => {
          st.kill();
          gsap.ticker.remove(tick);
          lenis.destroy();
        };
      },
    );
    return () => mq.revert();
  }, []);
  function shuffle() {
    const m = motion.current;
    m.variant = (m.variant + 1) % 3;
    setVariant(m.variant);
    m.redraw();
  }
  const m = motion.current;
  return (
    <div className="stage" ref={area}>
      <div
        className="art"
        role="button"
        tabIndex={0}
        aria-label="Сменить композицию наклеек"
        onKeyDown={(e) => {
          if (["Enter", " "].includes(e.key)) {
            e.preventDefault();
            shuffle();
          }
        }}
        onPointerDown={(e) => {
          drag.current = e.clientX;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (m.reduced) return;
          const r = e.currentTarget.getBoundingClientRect();
          m.x = (e.clientX - r.left) / r.width - 0.5;
          m.y = (e.clientY - r.top) / r.height - 0.5;
          m.redraw();
        }}
        onPointerUp={(e) => {
          if (drag.current !== null) shuffle();
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
        onPointerLeave={() => {
          m.x = m.y = 0;
          m.redraw();
        }}
      >
        {!ready && (
          <img
            src={"/pack" + variant + ".webp"}
            alt="Наклейки с тигром, планетой, смайликом, молнией и логотипом MaxPrint"
          />
        )}
        {enabled && <Artwork motion={m} show={show} />}
      </div>
      <button type="button" className="shuffle" onClick={shuffle}>
        <Shuffle size={16} />
        Перемешать
      </button>
    </div>
  );
}
