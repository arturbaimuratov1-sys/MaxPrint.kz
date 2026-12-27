import { Canvas, useLoader, useThree, useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { TessellateModifier } from "three/examples/jsm/modifiers/TessellateModifier.js";
import { gsap } from "gsap";
import type { Motion } from "./stage";
const names = ["orbit", "bolt", "tiger", "smile", "brand"];
// x, y, width, angle in degrees, tilt
const layouts = [
  [
    [-165, 144, 245, 9, -0.32],
    [209, 119, 128, 2, 0.28],
    [-18, 6, 389, -10, 0.12],
    [169, -57, 184, -17, -0.32],
    [-55, -159, 346, 10, -0.23],
  ],
  [
    [142, 143, 241, -22, 0.22],
    [-201, -79, 122, 29, 0.25],
    [-150, 103, 197, 13, -0.15],
    [0, 28, 304, 9, 0.2],
    [79, -119, 336, -14, 0.15],
  ],
  [
    [-45, 5, 447, -4, 0.15],
    [125, 161, 98, -22, -0.36],
    [176, -72, 233, -15, -0.23],
    [-165, 127, 152, 26, 0.16],
    [-75, -158, 308, 11, 0.3],
  ],
];
const vs = `
 varying vec2 vUv;varying vec3 vN;varying float face;uniform float curl;
 void main(){
 vec3 p=position;
 vUv=uv;face=normal.z;
 // Bend around a diagonal axis, including the cut edge and backing.
 vec2 d=normalize(vec2(.84,-.54));float t=dot(p.xy,d);
 float a=.5*t+max(t-.24,0.)*curl;
 float r=.5+curl, base=.12;
 float u=min(t,.24);
 vec2 bend=vec2(sin(.5*u)*2.,(1.-cos(.5*u))*2.);
 if(t>.24)bend+=vec2(sin(a)-sin(base),cos(base)-cos(a))/r;
 p.xy+=d*(bend.x-t-p.z*sin(a)); p.z=p.z*cos(a)+bend.y;
 vec3 n=vec3(-sin(a)*d,cos(a));
 vN=normalMatrix*(abs(face)>.5?n*face:normal);
 gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`;
const fs = `uniform sampler2D ink;varying vec2 vUv;varying vec3 vN;varying float face;
 void main(){
 vec3 n=normalize(vN);
 vec3 base=face>.8?texture2D(ink,vUv).rgb:vec3(.87);
 float light=.78+.27*dot(n,normalize(vec3(-.45,.4,1.)));
 float x=n.x-.35*n.y;
 float streak=1.-smoothstep(.0,.12,abs(x+.28));
 float edge=1.-smoothstep(.0,.028,abs(x+.12));
 vec3 result=base*light+vec3(.24*streak*streak+.075*edge+.07*pow(abs(n.x),3.));
 gl_FragColor=vec4(result,1.);
 #include <colorspace_fragment>
 }`;
type Props = { motion: Motion; show: (v: boolean) => void };
function Pack({ motion: m, show }: Props) {
  const { scene } = useLoader(GLTFLoader, "/pack.glb");
  const maps = useLoader(
    T.TextureLoader,
    names.flatMap((n) => ["/" + n + ".webp", "/" + n + "-shade.webp"]),
  );
  const { invalidate, size, camera, gl } = useThree();
  const pieces = useMemo(
    () =>
      names.map((name, i) => {
        const mesh = scene.getObjectByName(name) as T.Mesh;
        const raw = mesh.geometry
          .clone()
          .rotateX(Math.PI / 2)
          .center();
        const geo = new TessellateModifier(0.055, 12).modify(raw);
        raw.dispose();
        geo.computeBoundingBox();
        const h = geo.boundingBox!.getSize(new T.Vector3()).y;
        const pos = geo.attributes.position,
          uv = [];
        for (let j = 0; j < pos.count; ++j)
          uv.push(pos.getX(j) + 0.5, pos.getY(j) / h + 0.5);
        geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
        const ink = maps[2 * i];
        ink.colorSpace = T.SRGBColorSpace;
        ink.anisotropy = 4;
        return {
          geo,
          h,
          uniforms: { ink: { value: ink }, curl: { value: 0 } },
        };
      }),
    [maps, scene],
  );
  const groups = useRef<T.Group[]>([]);
  const curr = useMemo(() => layouts[0].map((a) => a.slice()), []);
  useEffect(() => {
    camera.zoom = size.width / 640;
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, size, invalidate]);
  useEffect(() => {
    let visible = true,
      variant = -1;
    const draw = () => {
      if (variant !== m.variant) {
        variant = m.variant;
        curr.forEach((row, i) => {
          const next = layouts[variant][i],
            from = row.slice();
          gsap.to(rowHolder[i], {
            progress: 1,
            duration: m.reduced || first ? 0 : 0.58,
            ease: "power3.inOut",
            overwrite: true,
            onUpdate: () => {
              const t = rowHolder[i].progress;
              next.forEach((v, k) => (row[k] = from[k] * (1 - t) + v * t));
              if (visible) invalidate();
            },
            startAt: { progress: 0 },
          });
        });
        first = false;
      }
      if (visible) invalidate();
    };
    let first = true;
    const rowHolder = curr.map(() => ({ progress: 0 }));
    const obs = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) invalidate();
    });
    obs.observe(gl.domElement);
    m.redraw = draw;
    draw();
    const lost = () => show(false);
    gl.domElement.addEventListener("webglcontextlost", lost);
    return () => {
      obs.disconnect();
      m.redraw = () => {};
      rowHolder.forEach((r) => gsap.killTweensOf(r));
      gl.domElement.removeEventListener("webglcontextlost", lost);
      pieces.forEach((p) => p.geo.dispose());
      maps.forEach((t) => t.dispose());
    };
  }, [curr, gl, invalidate, m, pieces, show, maps]);
  useFrame(() => {
    const s = m.scroll;
    groups.current.forEach((g, i) => {
      const [x, y, w, a, tilt] = curr[i];
      const z = i * 215;
      g.position.set(
        x * (1 + s * 0.24) + m.x * (i - 2) * 14,
        y * (1 + s * 0.33) - m.y * (i - 2) * 16,
        z,
      );
      g.rotation.set(
        tilt + m.y * 0.45 + s * 0.38,
        tilt * 0.52 + m.x * 0.6 + s * (i % 2 ? -0.6 : 0.6),
        (a * Math.PI) / 180 + s * (i - 2) * 0.23,
        "ZXY",
      );
      g.scale.setScalar(w);
      pieces[i].uniforms.curl.value = (i === 2 ? 4.7 : 2.5) + s * 4 + m.x * 2;
    });
    show(true);
  });
  return (
    <>
      {pieces.map(({ geo, h, uniforms }, i) => (
        <group
          key={i}
          ref={(g) => {
            if (g) groups.current[i] = g;
          }}
        >
          <mesh position={[0.015, -0.068, -0.09]} renderOrder={i * 2}>
            <planeGeometry args={[1.36, h + 0.36]} />
            <meshBasicMaterial
              alphaMap={maps[2 * i + 1]}
              color="#201c26"
              transparent
              opacity={0.28}
              depthWrite={false}
            />
          </mesh>
          <mesh geometry={geo} renderOrder={i * 2 + 1}>
            <shaderMaterial
              vertexShader={vs}
              fragmentShader={fs}
              uniforms={uniforms}
              transparent
            />
          </mesh>
        </group>
      ))}
    </>
  );
}
export default function Artwork(props: Props) {
  return (
    <Canvas
      orthographic
      camera={{ position: [0, 0, 1800], near: 1, far: 3000 }}
      dpr={[1, 1.8]}
      frameloop="demand"
      gl={{
        alpha: true,
        antialias: true,
        toneMapping: T.NoToneMapping,
        preserveDrawingBuffer: false,
      }}
    >
      <Suspense fallback={null}>
        <Pack {...props} />
      </Suspense>
    </Canvas>
  );
}
