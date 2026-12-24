import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { engine } from '../core/GameState';
import { ZONES, type ZoneDef } from '../data/levels';
import { Random } from '../core/Random';

/**
 * Image-based lighting: a tiny stand-in of the zone (sky gradient, sun, hills, a ring of
 * buildings, the street) is rendered into a prefiltered cube map once per zone and set as
 * `scene.environment`. Metal, chrome, car paint, glass and even rough cloth then pick up
 * believable reflections and soft sky light instead of the flat look of lights alone.
 */
function buildEnvScene(z: ZoneDef) {
  const s = new THREE.Scene();
  const top = new THREE.Color(z.sky[0]);
  const horizon = new THREE.Color(z.sky[1]);
  const night = !!z.night;

  // The sun (or moon) is a soft glow in the sky, not a tiny blinding disk: the prefilter samples
  // the map sparsely and a disk leaves hard arcs on skin and cloth. The sharp highlight of the
  // sun already comes from the directional light.
  const a = z.sunAngle;
  const sunDir = new THREE.Vector3(Math.cos(a) * 30, Math.sin(a) * 45 + 10, 20).normalize();
  const sunColor = new THREE.Color(z.sun).multiplyScalar(night ? 0.5 : 2.2 * z.sunIntensity);
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(50, 48, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { top: { value: top }, horizon: { value: horizon }, ground: { value: new THREE.Color(z.mountain).multiplyScalar(0.35) }, sunDir: { value: sunDir }, sunColor: { value: sunColor } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 ground; uniform vec3 sunDir; uniform vec3 sunColor; varying vec3 vDir;
        void main(){ float h = vDir.y; vec3 c = h > 0.0 ? mix(horizon, top, pow(h, 0.5)) : mix(horizon * 0.8, ground, smoothstep(0.0, 0.25, -h));
          float d = max(dot(normalize(vDir), sunDir), 0.0);
          c += sunColor * (pow(d, 24.0) + 0.25 * pow(d, 5.0));
          gl_FragColor = vec4(c, 1.0); }`,
    }),
  );
  s.add(sky);

  // street-level surroundings: asphalt below, building blocks with lit windows at night
  const asphalt = new THREE.Mesh(new THREE.CircleGeometry(48, 32), new THREE.MeshBasicMaterial({ color: night ? '#0b0c10' : '#3a3b3e' }));
  asphalt.rotation.x = -Math.PI / 2;
  asphalt.position.y = -2;
  s.add(asphalt);
  const rng = new Random(77);
  const wallDay = ['#c98b62', '#e9dcc6', '#b55d3c', '#f1c27d', '#9aa3ad', '#d97a7a'];
  for (let i = 0; i < 26; i++) {
    const ang = (i / 26) * Math.PI * 2 + rng.range(-0.05, 0.05);
    const h = rng.range(6, 18);
    const col = new THREE.Color(rng.pick(wallDay));
    if (night) col.multiplyScalar(0.08).add(new THREE.Color(rng.chance(0.5) ? '#ffcf7a' : '#7ab8ff').multiplyScalar(0.12));
    const b = new THREE.Mesh(new THREE.BoxGeometry(rng.range(6, 10), h, 4), new THREE.MeshBasicMaterial({ color: col }));
    b.position.set(Math.cos(ang) * 22, -2 + h / 2, Math.sin(ang) * 22);
    b.lookAt(0, b.position.y, 0);
    s.add(b);
  }
  return s;
}

export function EnvironmentReflections({ intensity = 0.85 }: { intensity?: number }) {
  const { gl, scene } = useThree();
  const zone = useRef<string | null>(null);
  const current = useRef<THREE.WebGLRenderTarget | null>(null);
  const pmrem = useRef<THREE.PMREMGenerator | null>(null);

  useEffect(() => {
    pmrem.current = new THREE.PMREMGenerator(gl);
    return () => {
      scene.environment = null;
      current.current?.dispose();
      current.current = null;
      pmrem.current?.dispose();
      pmrem.current = null;
      zone.current = null;
    };
  }, [gl, scene]);

  useFrame(() => {
    if (!pmrem.current || zone.current === engine.zone) return;
    zone.current = engine.zone;
    const envScene = buildEnvScene(ZONES[engine.zone]);
    const rt = pmrem.current.fromScene(envScene, 0.035);
    envScene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
    });
    current.current?.dispose();
    current.current = rt;
    scene.environment = rt.texture;
    scene.environmentIntensity = intensity;
  });

  return null;
}
