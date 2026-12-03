"use client";

import { useEffect, useRef } from "react";

// The backdrop of the landing page's first box: a slow current in the page's own accent, with a little grain.
// It runs along the bottom of the box and thins to nothing above it, so the words on top always read.
// Both colours come from the stylesheet (--color-volt on --color-pitch), the same tokens the app uses, so the
// backdrop and the app cannot drift apart.
// The ticker's pause button holds the current too. One still frame under reduced motion; without WebGL the box
// keeps its plain surface.
const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float; // the hash below falls apart at mediump, which is what phones give by default
#else
precision mediump float;
#endif
uniform vec2 uRes;   // box size in CSS pixels
uniform float uDpr, uTime;
uniform float uRise; // how far up from the bottom edge the current reaches
uniform vec3 uInk, uGround;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int k = 0; k < 4; k++) { v += a * noise(p); p = p * 2.02 + vec2(1.7, 9.2); a *= 0.5; }
  return v / 0.9375;
}
void main() {
  vec2 c = gl_FragCoord.xy / uDpr;
  vec2 p = vec2(c.x, uRes.y - c.y); // y runs down, like the page
  float depth = smoothstep(uRes.y - uRise, uRes.y - 24.0, p.y); // nothing above the rise, full strength at the foot
  vec2 uv = p / 540.0;
  float t = uTime * 0.045;
  // The field is bent by two slower copies of itself, which is what makes it move like a liquid.
  vec2 bend = vec2(fbm(uv * 1.2 + vec2(t, 0.0)), fbm(uv * 1.2 + vec2(3.7, -t)));
  float n = fbm(uv * 0.9 + bend * 1.9 + vec2(0.0, t * 0.6));
  float v = pow(smoothstep(0.3, 0.7, n), 1.2) * mix(0.04, 0.95, depth);
  v += (hash(gl_FragCoord.xy) - 0.5) * 0.04; // grain, so the gradient does not band
  gl_FragColor = vec4(mix(uGround, uInk, clamp(v, 0.0, 1.0)), 1.0);
}`;
const VERT = "attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }";

/** A colour token from the stylesheet as the three numbers a shader wants. */
function token(name: string, fallback: [number, number, number]): [number, number, number] {
  const hex = getComputedStyle(document.documentElement).getPropertyValue(name).trim().match(/^#([0-9a-f]{6})$/i)?.[1];
  return hex ? ([0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]) : fallback;
}

/** Fills its parent, which must be positioned and clip its corners. `rise` is the current's height in pixels. */
export function Flow({ rise = 260 }: { rise?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const box = canvas.parentElement!;
    const gl = canvas.getContext("webgl", { antialias: false });
    if (!gl) return;
    const shader = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = (n: string) => gl.getUniformLocation(prog, n);
    gl.uniform3fv(u("uInk"), token("--color-volt", [0.663, 0.482, 1]));
    gl.uniform3fv(u("uGround"), token("--color-pitch", [0.059, 0.059, 0.059]));

    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    // ponytail: the pause control is the ticker's. With no ticker (a week with no lists yet) there is none; give the current its own button if that ever lasts.
    const tape = document.querySelector(".ticker");
    let frame = 0;
    let seen = true; // on screen
    let time = 40; // seconds of movement so far
    let last = 0;
    const paint = () => {
      gl.uniform1f(u("uTime"), time);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      canvas.style.opacity = "1";
    };
    const tick = (ms: number) => {
      frame = requestAnimationFrame(tick);
      const gone = ms - last;
      if (gone < 30) return; // thirty frames a second is plenty for a current this slow
      last = ms;
      if (!seen || tape?.hasAttribute("data-paused")) return;
      time += Math.min(gone, 100) / 1000;
      paint();
    };
    const resize = () => {
      const r = box.getBoundingClientRect();
      // A soft field needs no more than this; sharper costs a phone four times the work for nothing you can see.
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(r.width * dpr);
      canvas.height = Math.round(r.height * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(u("uRes"), r.width, r.height);
      gl.uniform1f(u("uDpr"), dpr);
      // Never more than the lower half, so on a short box the current still stops below the words and the link.
      gl.uniform1f(u("uRise"), Math.min(rise, r.height * 0.48));
      paint();
    };
    const sized = new ResizeObserver(resize);
    sized.observe(box);
    const shown = new IntersectionObserver(([e]) => (seen = e.isIntersecting));
    shown.observe(box);
    if (!still) frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      sized.disconnect();
      shown.disconnect();
    };
  }, [rise]);
  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 size-full opacity-0 transition-opacity duration-700" />;
}
