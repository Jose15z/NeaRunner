import * as THREE from 'three';
import type { CharacterLook } from '../data/characters';
import { clothMaterial, eyeMaterial, garmentArt, hairMaterial, metalMaterial, glassMaterial, skinMaterial } from './humanMaterials';
import type { FabricKind } from '../world/textures';

interface Garment {
  tex?: string;
  normal?: string;
  kind: FabricKind;
  color?: (l: CharacterLook) => string;
  doubleSided?: boolean;
}

interface Wardrobe {
  hair?: string;
  brows: number;
  lashes?: 1 | 2;
  eyes?: 'brown' | 'hazel' | 'green';
  parts: Record<string, Garment>;
}

const TEE: Garment = { tex: 'suit06', normal: 'suit06-n', kind: 'cotton' };
const TEE_F: Garment = { tex: 'fsuit01', normal: 'fsuit01-n', kind: 'cotton' };
const JACKET: Garment = { tex: 'suit05', normal: 'suit05-n', kind: 'synthetic', doubleSided: true };
const JEANS: Garment = { tex: 'denim', normal: 'suit06-n', kind: 'denim' };
const CARGO: Garment = { tex: 'cargo', normal: 'cargo-n', kind: 'cotton' };
const SNEAKERS: Garment = { tex: 'shoes05', kind: 'leather' };
const SKIRT: Garment = { kind: 'cotton', doubleSided: true };
const BOOTS: Garment = { tex: 'boots', kind: 'leather' };

/** Which textures each character's meshes use (the meshes come from tools/characters). */
export const WARDROBES: Record<string, Wardrobe> = {
  nea: { hair: 'male02', brows: 2, parts: { shirt: TEE, jacket: JACKET, pants: CARGO, shoes: SNEAKERS } },
  cobradora: { hair: 'long01', brows: 3, lashes: 2, eyes: 'hazel', parts: { shirt: TEE_F, pants: { tex: 'fsport', kind: 'synthetic' }, shoes: BOOTS } },
  mototaxista: { hair: 'short01', brows: 9, parts: { shirt: TEE, jacket: JACKET, vest: JACKET, pants: JEANS, shoes: BOOTS } },
  empanadera: { hair: 'bun', brows: 1, parts: { shirt: TEE_F, skirt: SKIRT, shoes: { kind: 'leather' } } },
  reguetonero: { hair: 'short02', brows: 9, parts: { shirt: TEE, jacket: JACKET, pants: CARGO, shoes: SNEAKERS } },
  parcero: { hair: 'afro', brows: 8, parts: { shirt: TEE, pants: JEANS, shorts: { ...JEANS, color: (l) => l.pants }, shoes: SNEAKERS } },
  busetero: { brows: 12, eyes: 'hazel', parts: { shirt: { kind: 'cotton' }, pants: JEANS, shoes: { tex: 'shoes01', kind: 'leather' } } },
  senora: { hair: 'bun', brows: 6, eyes: 'hazel', parts: { shirt: { tex: 'elegant', normal: 'elegant-n', kind: 'cotton' }, skirt: SKIRT, shoes: { kind: 'leather' } } },
  arriero: { hair: 'short01', brows: 10, eyes: 'green', parts: { shirt: { tex: 'suit03', normal: 'suit03-n', kind: 'cotton' }, pants: { kind: 'cotton' }, shoes: { kind: 'cotton' } } },
  silletera: { hair: 'braid', brows: 4, lashes: 2, parts: { shirt: TEE_F, skirt: SKIRT, shoes: { kind: 'cotton' } } },
  hincha: { hair: 'short01', brows: 9, parts: { shirt: TEE, pants: { ...JEANS, tex: 'suit06', kind: 'synthetic' }, shoes: SNEAKERS } },
  runner: { hair: 'ponytail', brows: 5, lashes: 2, eyes: 'green', parts: { shirt: TEE_F, pants: { tex: 'fsport', kind: 'synthetic' }, shoes: SNEAKERS } },
};

/** Accessories exist in the model for every outfit; the look decides which ones are worn. */
export function visible(slot: string, l: CharacterLook): boolean {
  const [tag, sub, ...more] = slot.split('~');
  // skin that some optional garment covers: shown when none of them is worn
  if (tag === 'under') return ![sub, ...more].some((s) => visible(s, l));
  switch (tag) {
    case 'jacket':
      return !!l.jacket;
    case 'cap':
      return !!l.cap && !l.capBackwards;
    case 'capBack':
      return !!l.cap && !!l.capBackwards;
    case 'lens':
      return !!l.glasses;
    case 'hat':
    case 'glasses':
    case 'vest':
    case 'fannyPack':
    case 'chain':
    case 'scarf':
    case 'headphones':
    case 'headband':
    case 'watch':
    case 'backpack':
    case 'apron':
    case 'towel':
    case 'ruana':
    case 'umbrella':
    case 'earrings':
    case 'bag':
    case 'carriel':
    case 'silleta':
    case 'tray':
      return !!l[tag];
    case 'helmet':
    case 'visor':
      return !!l.helmet;
    case 'mustache':
      return !!l.mustache;
    case 'shorts':
      return !!l.shorts;
    case 'pants':
      return !l.shorts || !!l.facePaint;
    case 'hair':
      return !l.helmet;
    case 'hairTop':
      return !l.helmet && !l.cap && !l.hat;
    default:
      return true;
  }
}

/** characters whose glasses have tinted lenses (the look's colour) in a dark frame */
const LENSES = new Set(['nea', 'reguetonero']);

const NEUTRAL: Record<string, { kind: FabricKind; color: string }> = {
  wood: { kind: 'leather', color: '#8a5a32' },
  wicker: { kind: 'denim', color: '#c89a5b' },
  empanadas: { kind: 'cotton', color: '#d9922e' },
  pads: { kind: 'leather', color: '#1c1c1f' },
  flowersB: { kind: 'cotton', color: '#fff7ed' },
  flowersC: { kind: 'cotton', color: '#f59e0b' },
  leaves: { kind: 'cotton', color: '#2f6b32' },
  hearts: { kind: 'cotton', color: '#7a4a12' },
};

export function dress(id: string, slot: string, look: CharacterLook): THREE.Material {
  const w = WARDROBES[id] ?? WARDROBES.nea;
  if (slot === 'face') return skinMaterial(`skin-${id}`, look.lips, look.facePaint);
  if (slot === 'body' || slot.startsWith('under')) return skinMaterial(`skin-${id}`);
  if (slot === 'eyes') return eyeMaterial(`eyes-${w.eyes ?? 'brown'}`);
  if (slot === 'teeth') return eyeMaterial('teeth');
  if (slot === 'lashes') return hairMaterial(`lashes-${w.lashes ?? 1}`, '#0c0806', true);
  if (slot === 'brows') return hairMaterial(`brows-${w.brows}`, look.hair, true);
  if (slot === 'hair' || slot === 'hairTop') return hairMaterial(`hair-${w.hair}`, look.hair);
  if (slot === 'mustache') return hairMaterial('mustache', look.hair);
  if (slot === 'helmet') return metalMaterial(look.helmet!, 0.32, 0);
  if (slot === 'visor') return glassMaterial('#0b0d12');
  if (slot === 'lens') return glassMaterial(look.glasses!);
  if (slot === 'glasses') return metalMaterial(LENSES.has(id) ? '#15161a' : look.glasses!, 0.3, 0);
  if (slot === 'hat') return clothMaterial({ tex: 'fedora', normal: 'fedora-n', kind: 'cotton', color: '#e8dcbc' });
  if (slot === 'cap' || slot === 'capBack') return clothMaterial({ kind: 'cotton', color: look.cap!, doubleSided: true });

  const [tag, sub] = slot.split('~');
  if (sub === 'gold') return metalMaterial('#d9a531', 0.24, 1);
  if (sub === 'metal') return metalMaterial('#c9ccd1', 0.3, 1);
  if (sub === 'flowersA') return clothMaterial({ kind: 'cotton', color: look.patternColor ?? '#e11d48' });
  if (sub && NEUTRAL[sub]) return clothMaterial(NEUTRAL[sub]);
  if (sub) {
    const value = (look as unknown as Record<string, unknown>)[tag];
    const color = typeof value === 'string' ? value : tag === 'carriel' ? '#6b3f1d' : '#1f2937';
    const kind: FabricKind = tag === 'bag' || tag === 'carriel' ? 'leather' : tag === 'fannyPack' || tag === 'backpack' || tag === 'headphones' || tag === 'watch' ? 'synthetic' : 'cotton';
    const art = tag === 'ruana' ? garmentArt(look, 'ruana') : null;
    return clothMaterial({ kind, color, art: art?.tex, artKey: art?.key });
  }

  const g = w.parts[slot] ?? { kind: 'cotton' as const };
  // the older ladies' cardigan is the blouse mesh dyed with the jacket colour
  const color = g.color?.(look) ?? (look as unknown as Record<string, string | undefined>)[slot] ?? '#888888';
  const art = slot === 'shirt' || (slot === 'jacket' && look.jacket) ? garmentArt(look, slot) : null;
  return clothMaterial({ tex: g.tex, normal: g.normal, kind: g.kind, color, art: art?.tex, artKey: art?.key, doubleSided: g.doubleSided });
}
