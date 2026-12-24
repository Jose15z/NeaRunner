import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { engine, useGame } from '../core/GameState';
import { makeFrame } from '../world/TrackSegment';

const behind = makeFrame();
const ahead = makeFrame();
const desiredPos = new THREE.Vector3();
const desiredLook = new THREE.Vector3();

/**
 * Third-person follow camera. Position and look-at are sampled ALONG the route (behind and
 * ahead of the player), so the camera naturally rotates through curves and 90° turns and
 * anticipates them. Everything is critically damped; shake is small and optional.
 */
export function FollowCamera() {
  const { camera } = useThree();
  const look = useRef(new THREE.Vector3());
  const init = useRef(false);
  const orbit = useRef(0);
  const shakeOn = useGame((s) => s.save.settings.shake);

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 1 / 20);
    const e = engine;
    const p = e.viewPlayer;
    const cam = camera as THREE.PerspectiveCamera;
    let fov = 64;
    let posRate = 7;
    let lookRate = 9;

    if (e.status === 'menu') {
      // slow orbit in front of El Nea, La Cobradora behind him
      orbit.current += dt * 0.15;
      e.seg.sample(e.s, behind);
      const a = Math.sin(orbit.current) * 0.5;
      const fx = behind.fx * Math.cos(a) - behind.rx * Math.sin(a);
      const fz = behind.fz * Math.cos(a) - behind.rz * Math.sin(a);
      desiredPos.set(p.x + fx * 5.2 + behind.rx * 1.6, p.y + 1.9, p.z + fz * 5.2 + behind.rz * 1.6);
      desiredLook.set(p.x - behind.fx * 1.5 + behind.rx * 0.9, p.y + 1.25, p.z - behind.fz * 1.5 + behind.rz * 0.9);
      posRate = 3;
      lookRate = 3;
      fov = 50;
    } else if (e.status === 'caught' || e.status === 'over') {
      // swing to the side to frame the capture
      e.seg.sample(e.s, behind);
      desiredPos.set(p.x + behind.rx * 4.2 + behind.fx * 3.5, p.y + 2.2, p.z + behind.rz * 4.2 + behind.fz * 3.5);
      desiredLook.set(p.x - behind.fx * 0.6, p.y + 1.1, p.z - behind.fz * 0.6);
      posRate = 2.5;
      lookRate = 4;
      fov = 52;
    } else {
      const flying = e.powers.cableBlend;
      const back = 7.0 + flying * 3 + (e.onMoto ? 0.8 : 0);
      e.track.sampleAlong(e.seg, e.s, -back, behind);
      e.track.sampleAlong(e.seg, e.s, 10 + e.speed * 0.15, ahead);
      const lateral = e.move.x * 0.7;
      // while hanging from the cable the camera rides just below the gondola, looking ahead over the city
      const jumpFollow = Math.max(0, e.move.y) * (0.55 + flying * 0.45);
      desiredPos.set(
        behind.x + behind.rx * lateral,
        Math.max(behind.y, p.y - e.move.y) + 3.3 + jumpFollow - flying * 0.9,
        behind.z + behind.rz * lateral,
      );
      desiredLook.set(ahead.x + ahead.rx * e.move.x * 0.5, ahead.y + 0.9 + jumpFollow * (0.8 + flying * 0.2) - flying * 1.5, ahead.z + ahead.rz * e.move.x * 0.5);
      fov = 62 + Math.max(0, e.speed - 14) * 0.45 + flying * 8 + (e.onMoto ? 3 : 0);
    }

    // first frame, or the player is suddenly somewhere else (a new run): cut instead of flying across the city
    if (!init.current || camera.position.distanceToSquared(desiredPos) > 40 * 40) {
      init.current = true;
      camera.position.copy(desiredPos);
      look.current.copy(desiredLook);
    }
    const kp = 1 - Math.exp(-posRate * dt);
    const kl = 1 - Math.exp(-lookRate * dt);
    camera.position.lerp(desiredPos, kp);
    look.current.lerp(desiredLook, kl);

    if (shakeOn && e.hitShake > 0) {
      const s = e.hitShake * 0.35;
      camera.position.x += (Math.random() - 0.5) * s;
      camera.position.y += (Math.random() - 0.5) * s;
    }
    camera.lookAt(look.current);
    cam.fov += (fov - cam.fov) * Math.min(1, dt * 3);
    cam.updateProjectionMatrix();
  });
  return null;
}
