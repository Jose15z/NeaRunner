import { num } from '../../utils/format';
import { Suspense, lazy, useState } from 'react';
import { useGame } from '../core/GameState';
import { CHARACTERS, lookFor, type CharacterLook } from '../data/characters';
import { Button } from '../../components/Button';

// the 3D viewer pulls in Three.js; load it only when this screen opens
const CharacterPreview = lazy(() => import('./CharacterPreview').then((m) => ({ default: m.CharacterPreview })));

function Swatches({ look }: { look: CharacterLook }) {
  const cols = [
    look.skin,
    look.ruana ?? look.jacket ?? look.shirt,
    look.patternColor ?? look.skirt ?? look.pants,
    look.pants,
    look.shoes,
    look.cap ?? look.helmet ?? look.headband ?? look.hair,
  ];
  return (
    <div className="swatches">
      {cols.map((col, i) => (
        <span key={i} style={{ background: col }} />
      ))}
    </div>
  );
}

/**
 * Character list with a 3D preview on top: "Ver" shows any character or outfit (owned or
 * not) on the turntable, so players can try a look before paying for it.
 */
export function CharacterSelection() {
  const save = useGame((s) => s.save);
  const buy = useGame((s) => s.buyCharacter);
  const select = useGame((s) => s.selectCharacter);
  const buyOutfit = useGame((s) => s.buyOutfit);
  const selectOutfit = useGame((s) => s.selectOutfit);
  const [preview, setPreview] = useState<{ id: string; outfit: string }>(() => ({
    id: save.selectedCharacter,
    outfit: save.selectedOutfits[save.selectedCharacter] ?? 'base',
  }));
  const shown = CHARACTERS.find((c) => c.id === preview.id) ?? CHARACTERS[0];
  const shownOutfit = shown.outfits?.find((o) => o.id === preview.outfit);
  const shownOwned = save.unlockedCharacters.includes(shown.id) && (!shownOutfit || save.unlockedOutfits.includes(`${shown.id}:${shownOutfit.id}`));
  return (
    <div className="card-list">
      <Suspense fallback={<div className="preview3d preview3d-loading">Cargando visor…</div>}>
        <CharacterPreview
          id={shown.id}
          swagger={shown.swagger}
          look={lookFor(shown, preview.outfit)}
          title={shown.name}
          subtitle={`${shownOutfit?.name ?? 'Pinta original'}${shownOwned ? '' : ' · vista previa'}`}
          perk={shown.perk}
          locked={!shownOwned}
        />
      </Suspense>
      {CHARACTERS.map((c) => {
        const owned = save.unlockedCharacters.includes(c.id);
        const selected = save.selectedCharacter === c.id;
        const worn = save.selectedOutfits[c.id] ?? 'base';
        return (
          <div key={c.id} className={`card card-wrap ${selected ? 'card-selected' : ''} ${preview.id === c.id ? 'card-previewed' : ''}`}>
            <div className="card-row">
              <Swatches look={lookFor(c, worn)} />
              <div className="card-main">
                <strong>{c.name}</strong>
                <em>{c.tagline}</em>
                {c.perk && <small>⭐ {c.perk}</small>}
              </div>
              <div className="card-act">
                <button
                  type="button"
                  className="peek"
                  onClick={() => setPreview({ id: c.id, outfit: worn })}
                  aria-label={`Ver a ${c.name}`}
                  disabled={preview.id === c.id && preview.outfit === worn}
                >
                  👁<span className="peek-text"> Ver</span>
                </button>
                {owned ? (
                  <Button
                    variant={selected ? 'primary' : 'secondary'}
                    onClick={() => {
                      select(c.id);
                      setPreview({ id: c.id, outfit: worn });
                    }}
                    disabled={selected}
                  >
                    {selected ? 'Elegido' : 'Elegir'}
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    onClick={() => {
                      buy(c.id);
                      setPreview({ id: c.id, outfit: 'base' });
                    }}
                    disabled={save.coins < c.price}
                    title={save.coins < c.price ? `Le faltan ${num(c.price - save.coins)} monedas` : undefined}
                  >
                    🪙 {num(c.price)}
                  </Button>
                )}
              </div>
            </div>
            {c.outfits && c.outfits.length > 0 && (
              <div className="outfits">
                {[{ id: 'base', name: 'Original', price: 0 }, ...c.outfits].map((o) => {
                  const have = o.id === 'base' || save.unlockedOutfits.includes(`${c.id}:${o.id}`);
                  const on = worn === o.id;
                  const look = lookFor(c, o.id);
                  const peeking = preview.id === c.id && preview.outfit === o.id;
                  return (
                    <div key={o.id} className={`outfit-wrap ${peeking ? 'outfit-peek' : ''}`}>
                      <button
                        type="button"
                        className={`outfit ${on && owned ? 'outfit-on' : ''}`}
                        disabled={!owned || on || (!have && save.coins < o.price)}
                        onClick={() => {
                          if (have) selectOutfit(c.id, o.id);
                          else buyOutfit(c.id, o.id);
                          setPreview({ id: c.id, outfit: o.id });
                        }}
                        title={
                          !owned
                            ? `Desbloquee a ${c.name} para usar esta pinta`
                            : !have && save.coins < o.price
                              ? `Le faltan ${num(o.price - save.coins)} monedas`
                              : o.name
                        }
                      >
                        <span
                          className="outfit-dot"
                          style={{
                            background: `linear-gradient(135deg, ${look.ruana ?? look.jacket ?? look.shirt} 55%, ${look.patternColor ?? look.pants} 55%)`,
                          }}
                        />
                        <span className="outfit-name">{o.name}</span>
                        <span className="outfit-price">
                          {!owned ? (o.price ? `🪙 ${num(o.price)}` : '—') : on ? 'Puesta' : have ? 'Poner' : `🪙 ${num(o.price)}`}
                        </span>
                      </button>
                      <button
                        type="button"
                        className="peek peek-mini"
                        onClick={() => setPreview({ id: c.id, outfit: o.id })}
                        aria-label={`Ver ${o.name} de ${c.name}`}
                        disabled={peeking}
                      >
                        👁
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
