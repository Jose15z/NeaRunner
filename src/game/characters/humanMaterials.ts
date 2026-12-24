import * as THREE from 'three';
import { fabricSet, patternTexture, type FabricKind } from '../world/textures';
import type { CharacterLook } from '../data/characters';

const loader = new THREE.TextureLoader();
const textures = new Map<string, THREE.Texture>();

/** Texture of public/characters/tex, shared by every character that uses it. */
export function characterTexture(name: string, colour: boolean) {
  const key = `${name}|${colour}`;
  let t = textures.get(key);
  if (!t) {
    t = loader.load(`${import.meta.env.BASE_URL}characters/tex/${name}.webp`);
    t.flipY = false;
    t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    textures.set(key, t);
  }
  return t;
}

const cache = new Map<string, THREE.MeshPhysicalMaterial>();
function cachedMaterial(key: string, make: () => THREE.MeshPhysicalMaterial) {
  let m = cache.get(key);
  if (!m) cache.set(key, (m = make()));
  return m;
}

/** Fine tiling relief (pores, weave) taken from the procedural fabric sets. */
const microNormals = new Map<string, THREE.Texture | null>();
function microNormal(kind: FabricKind) {
  if (!microNormals.has(kind)) microNormals.set(kind, fabricSet(kind)?.normalMap ?? null);
  return microNormals.get(kind)!;
}

/**
 * Skin: light wraps a little past the terminator, red furthest, because it scatters under
 * the surface before coming out. That soft reddish edge is what separates skin from plastic.
 */
export function skinMaterial(tex: string, lips?: string, paint?: string) {
  return cachedMaterial(`skin|${tex}|${lips}|${paint}`, () => {
    const m = new THREE.MeshPhysicalMaterial({
      map: characterTexture(tex, true),
      roughness: 0.52,
      specularIntensity: 0.55,
      sheen: 0.18,
      sheenRoughness: 0.45,
      sheenColor: new THREE.Color('#ffc9b0'),
    });
    const pores = microNormal('skin');
    if (pores) {
      // pores and fine wrinkles as relief
      const bump = pores.clone();
      bump.repeat.set(38, 38);
      m.bumpMap = bump;
      m.bumpScale = 0.55;
    }
    const makeup = lips || paint;
    m.onBeforeCompile = (s) => {
      s.uniforms.uPores = { value: pores };
      if (makeup) {
        s.uniforms.uFace = { value: characterTexture('face-mask', false) };
        s.uniforms.uLips = { value: new THREE.Color(lips ?? '#000000') };
        s.uniforms.uPaint = { value: new THREE.Color(paint ?? '#000000') };
      }
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uPores;\nuniform sampler2D uFace;\nuniform vec3 uLips;\nuniform vec3 uPaint;')
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          ${makeup ? 'vec3 faceMask = texture2D( uFace, vMapUv ).rgb;' : ''}
          ${lips ? 'diffuseColor.rgb = mix( diffuseColor.rgb, uLips * ( 0.35 + 1.1 * diffuseColor.r ), faceMask.r * 0.8 );' : ''}
          ${paint ? 'diffuseColor.rgb = mix( diffuseColor.rgb, uPaint, faceMask.g * 0.88 );' : ''}`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `float roughnessFactor = roughness;
          #ifdef USE_MAP
            vec3 pore = texture2D( uPores, vMapUv * 42.0 ).xyz * 2.0 - 1.0;
            float sat = max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) ) - min( diffuseColor.r, min( diffuseColor.g, diffuseColor.b ) );
            roughnessFactor = clamp( roughness + ( pore.x + pore.y ) * 0.35 - sat * 0.12, 0.3, 0.9 );
          #endif`,
        )
        .replace(
          '#include <lights_physical_pars_fragment>',
          THREE.ShaderChunk.lights_physical_pars_fragment.replace(
            'vec3 irradiance = dotNL * directLight.color;',
            `vec3 wrap = vec3( 0.34, 0.13, 0.07 );
            vec3 irradiance = clamp( ( vec3( dot( geometryNormal, directLight.direction ) ) + wrap ) / ( 1.0 + wrap ), 0.0, 1.0 ) * directLight.color;`,
          ),
        );
    };
    m.customProgramCacheKey = () => `nea-skin-${!!lips}-${!!paint}`;
    return m;
  });
}

export function eyeMaterial(tex: string) {
  return cachedMaterial(`eye|${tex}`, () => new THREE.MeshPhysicalMaterial({ map: characterTexture(tex, true), roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.2 }));
}

/** Hair cards: strands cut out by alpha, dyed with the character's colour, lit along the strand. */
export function hairMaterial(tex: string, color: string, thin = false) {
  return cachedMaterial(`hair|${tex}|${color}|${thin}`, () => {
    const c = new THREE.Color(color);
    const m = new THREE.MeshPhysicalMaterial({
      map: characterTexture(tex, true),
      color: c.clone().multiplyScalar(1.6),
      side: THREE.DoubleSide,
      alphaTest: thin ? 0.12 : 0.42,
      transparent: thin,
      depthWrite: !thin,
      roughness: 0.48,
      specularIntensity: 0.6,
      sheen: thin ? 0 : 0.35,
      sheenRoughness: 0.35,
      sheenColor: c.clone().lerp(new THREE.Color('#ffffff'), 0.25),
    });
    m.alphaToCoverage = !thin;
    return m;
  });
}

export function metalMaterial(color: string, roughness: number, metalness: number) {
  return cachedMaterial(`metal|${color}|${roughness}|${metalness}`, () => new THREE.MeshPhysicalMaterial({ color, roughness, metalness, clearcoat: metalness ? 0 : 1, clearcoatRoughness: 0.08, envMapIntensity: 1.3 }));
}

/** Tinted plastic lenses and visors. */
export function glassMaterial(color: string) {
  return cachedMaterial(`glass|${color}`, () => new THREE.MeshPhysicalMaterial({ color, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.6, transparent: true, opacity: 0.86, side: THREE.DoubleSide }));
}

export interface ClothSpec {
  /** neutral light/shadow map of the garment */
  tex?: string;
  normal?: string;
  kind: FabricKind;
  color: string;
  /** the texture already has its real colour */
  coloured?: boolean;
  /** pattern, trim and prints painted around the body (see garmentArt) */
  art?: THREE.Texture | null;
  artKey?: string;
  doubleSided?: boolean;
}

/** Woven/knitted garment: baked folds + dye + optional printed pattern + the weave up close. */
export function clothMaterial(o: ClothSpec) {
  return cachedMaterial(`cloth|${o.tex}|${o.normal}|${o.kind}|${o.color}|${o.artKey ?? ''}|${o.doubleSided}`, () => {
    const c = new THREE.Color(o.color);
    const leather = o.kind === 'leather';
    const m = new THREE.MeshPhysicalMaterial({
      map: o.tex ? characterTexture(o.tex, true) : null,
      normalMap: o.normal ? characterTexture(o.normal, false) : null,
      color: o.art ? '#ffffff' : c,
      roughness: leather ? 0.45 : o.kind === 'synthetic' ? 0.6 : 0.88,
      sheen: leather ? 0 : 0.55,
      sheenRoughness: 0.6,
      sheenColor: c.clone().lerp(new THREE.Color('#ffffff'), 0.4).multiplyScalar(0.5),
      clearcoat: leather ? 0.25 : 0,
      clearcoatRoughness: 0.4,
      side: o.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    });
    const weave = microNormal(o.kind);
    const gain = o.tex && !o.coloured ? 1.45 : 1;
    m.onBeforeCompile = (s) => {
      s.uniforms.uWeave = { value: weave };
      s.uniforms.uArt = { value: o.art ?? null };
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 uv1;\nvarying vec2 vWrap;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvWrap = uv1;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uWeave;\nuniform sampler2D uArt;\nvarying vec2 vWrap;')
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          diffuseColor.rgb *= ${gain.toFixed(2)};
          ${o.art ? 'diffuseColor.rgb *= texture2D( uArt, vec2( vWrap.x, vWrap.y * 0.5 ) ).rgb;' : ''}
          vec3 weave = texture2D( uWeave, vWrap * vec2( 16.0, 16.0 ) ).xyz * 2.0 - 1.0;
          diffuseColor.rgb *= 1.0 + ( weave.x + weave.y ) * 0.16;`,
        );
    };
    m.customProgramCacheKey = () => `nea-cloth-${gain}-${!!o.art}`;
    return m;
  });
}

const artCache = new Map<string, THREE.Texture>();
/**
 * Everything printed on a top, painted once on a canvas that wraps the whole garment
 * (left to right: once around the body, front centre at 1/4; upper half: sleeves,
 * lower half: torso). Returns null when the garment is plain.
 */
export function garmentArt(look: CharacterLook, which: 'shirt' | 'jacket' | 'ruana'): { tex: THREE.Texture; key: string } | null {
  const base = which === 'shirt' ? look.shirt : look[which]!;
  const pattern = which === 'shirt' ? look.shirtPattern : undefined;
  const print = which === 'shirt' ? look.print : undefined;
  const stripe = which === 'jacket' ? look.jacketStripe : undefined;
  if (which !== 'ruana' && !pattern && !print && !stripe) return null;
  const key = JSON.stringify([which, base, pattern, look.patternColor, print, stripe]);
  let t = artCache.get(key);
  if (!t) {
    const S = 1024;
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const g = cv.getContext('2d')!;
    g.fillStyle = base;
    g.fillRect(0, 0, S, S);
    if (pattern) {
      const p = patternTexture(pattern, base, look.patternColor ?? '#ffffff')?.image as HTMLCanvasElement | undefined;
      // one tile every quarter turn, same scale vertically (the canvas is 1 x 2 metres)
      const w = S / (pattern === 'jersey' || pattern === 'stripes' ? 2 : 4);
      if (p) for (let x = 0; x < S; x += w) for (let y = 0; y < S; y += w / 2) g.drawImage(p, x, y, w, w / 2);
    }
    if (which === 'ruana') {
      // woven bands near both hems (u runs from the front hem over the shoulders to the back)
      const c = new THREE.Color(base);
      for (const [u, w, k] of [[0.05, 0.03, 1.9], [0.095, 0.012, 0.5], [0.12, 0.045, 1.5], [0.18, 0.012, 0.5], [0.3, 0.01, 1.6]]) {
        g.fillStyle = `#${c.clone().multiplyScalar(k).getHexString()}`;
        g.fillRect(u * S, 0, w * S, S);
        g.fillRect((1 - u - w) * S, 0, w * S, S);
      }
    }
    if (stripe) {
      // track-top piping down the outside of the sleeves and across the chest
      g.fillStyle = stripe;
      for (const dx of [-26, 14]) g.fillRect(S * 0.5 + dx, 0, 12, S / 2);
      g.fillRect(0, S * 0.735, S, 9);
      g.fillRect(0, S * 0.751, S, 4);
    }
    const text = (s: string, u: number, y: number, width: number, height: number) => {
      g.save();
      // the canvas is seen from outside: x grows towards the wearer's left on the chest
      g.translate(u * S, y);
      g.scale(1, 0.5);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      let px = height;
      g.font = `900 ${px}px "Arial Black", Impact, sans-serif`;
      while (g.measureText(s).width > width && px > 10) g.font = `900 ${(px -= 4)}px "Arial Black", Impact, sans-serif`;
      g.lineJoin = 'round';
      if (print!.ink !== base) {
        g.lineWidth = 10;
        g.strokeStyle = pattern ? '#ffffff' : base;
        g.strokeText(s, 0, 0);
      }
      g.fillStyle = print!.ink;
      g.fillText(s, 0, 0);
      g.restore();
    };
    if (print?.front) text(print.front, 0.25, S * 0.73, 200, 90);
    if (print?.back) text(print.back, 0.75, S * 0.73, 220, 230);
    t = new THREE.CanvasTexture(cv);
    t.flipY = true;
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.anisotropy = 8;
    artCache.set(key, t);
  }
  return { tex: t, key };
}
