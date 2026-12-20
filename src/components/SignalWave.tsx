import { useEffect, useRef } from "react";

// A pair of folded data ribbons, rendered once at rest or at 24 fps in view.
export function SignalWave({ paused }: { paused: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const phase = useRef(0);
  useEffect(() => {
    const el = canvas.current;
    if (!el || !window.ResizeObserver) return;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let w = 0, h = 0, frame = 0, last = 0, visible = true;
    function paint() {
      if (!ctx || !w || !h) return;
      ctx.clearRect(0, 0, w, h);
      const t = phase.current;
      const ink = ctx.createLinearGradient(0, 0, w, 0);
      ink.addColorStop(0,"#3890ff");
      ink.addColorStop(.52,"#4564fa");
      ink.addColorStop(1,"#9064fe");
      ctx.strokeStyle = ctx.fillStyle = ink;
      ctx.lineWidth = .85;
      for (let row = 0; row < 42; row++) {
        const z = row / 41;
        ctx.beginPath();
        const y = (x: number) => {
          const edge = (2*x-1)**2;
          return h * (.73 - edge*.25 + (z-.5)*.38 +
            (.06 + edge*.13)*Math.sin(x*11 + t*.63 + z*3.9) +
            (.035 + edge*.1)*Math.cos(x*17 - t*.48 + z*2.6) + .075*Math.sin(x*8 + t*.4));
        };
        for (let x = 0; x <= w+6; x+=6) ctx.lineTo(x,y(x/w));
        ctx.globalAlpha = .13 + .27*(1-z);
        ctx.stroke();
        if (row%5 === 0) {
          ctx.globalAlpha = .8;
          for (let k=0;k<5;k++) {
            const x = (k*.2 + row*.057 + t*.019)%1;
            ctx.beginPath();ctx.arc(x*w, y(x), 1.8, 0, Math.PI*2);ctx.fill();
          }
        }
      }
    }
    function tick(now: number) {
      if (now - last >= 40) {
        phase.current += Math.min(now - last, 80)/1000;
        last = now;
        paint();
      }
      frame = requestAnimationFrame(tick);
    }
    function sync() {
      cancelAnimationFrame(frame);
      if (visible && !document.hidden && !paused && !reduce.matches) frame = requestAnimationFrame(tick);
    }
    const resize = new ResizeObserver(() => {
      const ratio = Math.min(window.devicePixelRatio, 2);
      w = el.clientWidth; h = el.clientHeight;
      el.width = w*ratio; el.height = h*ratio;
      ctx.setTransform(ratio,0,0,ratio,0,0);
      paint();
    });
    resize.observe(el);
    const observer = new IntersectionObserver(([entry]) => {visible = entry.isIntersecting; sync();});
    observer.observe(el);
    document.addEventListener("visibilitychange",sync);
    reduce.addEventListener("change",sync);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect(); resize.disconnect();
      document.removeEventListener("visibilitychange",sync);
      reduce.removeEventListener("change",sync);
    };
  }, [paused]);
  return <canvas aria-hidden="true" ref={canvas} className="signal-wave"/>;
}
