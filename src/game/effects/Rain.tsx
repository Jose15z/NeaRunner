import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { engine } from '../core/GameState';
import { setWetness } from '../world/materials';

const BOX = new THREE.Vector3(26, 15, 30);

/** Falling streaks in a box that travels with the camera; every drop wraps around inside it. */
export function Rain({ drops }: { drops: number }) {
  const { camera } = useThree();
  const mesh = useRef<THREE.Mesh>(null!);
  const wet = useRef(0);
  const [geo, mat] = useMemo(() => {
    const seed = new Float32Array(drops * 12);
    const corner = new Float32Array(drops * 8);
    const idx: number[] = [];
    for (let i = 0; i < drops; i++) {
      const s = [Math.random(), Math.random(), Math.random()];
      for (let k = 0; k < 4; k++) {
        seed.set(s, i * 12 + k * 3);
        corner.set([k % 2 ? 1 : -1, k < 2 ? 0 : 1], i * 8 + k * 2);
      }
      const b = i * 4;
      idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(seed, 3));
    g.setAttribute('corner', new THREE.BufferAttribute(corner, 2));
    g.setIndex(idx);
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { eye: { value: new THREE.Vector3() }, box: { value: BOX }, time: { value: 0 }, amount: { value: 0 }, wind: { value: new THREE.Vector2(1.6, 0.8) }, tint: { value: new THREE.Color('#c9d6e2') } },
      vertexShader: `attribute vec2 corner; uniform vec3 eye, box; uniform vec2 wind; uniform float time, amount; varying float a;
        void main(){
          float speed = 17.0 + position.x * 5.0;
          vec3 fall = normalize(vec3(wind.x, -speed, wind.y));
          vec3 p = position * box + fall * speed * time;
          p = mod(p - eye, box) - box * 0.5 + eye;
          p -= fall * corner.y * (0.45 + position.z * 0.35);
          vec3 side = normalize(cross(fall, p - cameraPosition));
          float d = distance(p, cameraPosition);
          p += side * corner.x * (0.0035 + d * 0.0006);
          // fewer drops while the shower builds up or fades away
          a = step(position.y, amount) * smoothstep(0.8, 3.0, d) * (1.0 - smoothstep(9.0, 15.0, d)) * (1.0 - corner.y * 0.9);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: 'uniform vec3 tint; varying float a; void main(){ if (a < 0.01) discard; gl_FragColor = vec4(tint, a * 0.42); }',
    });
    return [g, m];
  }, [drops]);

  useFrame((_, dt) => {
    const target = engine.raining ? 1 : 0;
    wet.current += (target - wet.current) * (1 - Math.exp(-dt * (target ? 0.9 : 0.35)));
    if (engine.status === 'menu') wet.current = 0;
    setWetness(wet.current);
    const inTunnel = engine.seg.kind === 'tunnel';
    const u = mat.uniforms;
    u.amount.value += ((inTunnel ? 0 : target) - u.amount.value) * (1 - Math.exp(-dt * 2.5));
    mesh.current.visible = u.amount.value > 0.02;
    u.time.value = (u.time.value + dt) % 600;
    u.eye.value.copy(camera.position);
  });

  return <mesh ref={mesh} geometry={geo} material={mat} frustumCulled={false} renderOrder={6} />;
}
