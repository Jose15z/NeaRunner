import { useGame } from '../core/GameState';
import { CHARACTERS, lookFor, type CharacterLook } from '../data/characters';
import { Button } from '../../components/Button';

function Swatches({ look }: { look: CharacterLook }) {
  const cols = [look.skin, look.ruana ?? look.jacket ?? look.shirt, look.patternColor ?? look.skirt ?? look.pants, look.pants, look.shoes, look.cap ?? look.helmet ?? look.headband ?? look.hair];
  return (
    <div className="swatches">
      {cols.map((col, i) => (
        <span key={i} style={{ background: col }} />
      ))}
    </div>
  );
}

/** The selected character is shown live in the 3D menu scene behind this panel. */
export function CharacterSelection() {
  const save = useGame((s) => s.save);
  const buy = useGame((s) => s.buyCharacter);
  const select = useGame((s) => s.selectCharacter);
  const buyOutfit = useGame((s) => s.buyOutfit);
  const selectOutfit = useGame((s) => s.selectOutfit);
  return (
    <div className="card-list">
      {CHARACTERS.map((c) => {
        const owned = save.unlockedCharacters.includes(c.id);
        const selected = save.selectedCharacter === c.id;
        const worn = save.selectedOutfits[c.id] ?? 'base';
        return (
          <div key={c.id} className={`card card-wrap ${selected ? 'card-selected' : ''}`}>
            <div className="card-row">
              <Swatches look={lookFor(c, worn)} />
              <div className="card-main">
                <strong>{c.name}</strong>
                <em>{c.tagline}</em>
                {c.perk && <small>⭐ {c.perk}</small>}
              </div>
              <div className="card-act">
                {owned ? (
                  <Button variant={selected ? 'primary' : 'secondary'} onClick={() => select(c.id)} disabled={selected}>
                    {selected ? 'Elegido' : 'Elegir'}
                  </Button>
                ) : (
                  <Button variant="primary" onClick={() => buy(c.id)} disabled={save.coins < c.price}>
                    🪙 {c.price.toLocaleString('es-CO')}
                  </Button>
                )}
              </div>
            </div>
            {owned && c.outfits && c.outfits.length > 0 && (
              <div className="outfits">
                {[{ id: 'base', name: 'Original', price: 0 }, ...c.outfits].map((o) => {
                  const have = o.id === 'base' || save.unlockedOutfits.includes(`${c.id}:${o.id}`);
                  const on = worn === o.id;
                  const look = lookFor(c, o.id);
                  return (
                    <button
                      key={o.id}
                      className={`outfit ${on ? 'outfit-on' : ''}`}
                      disabled={on || (!have && save.coins < o.price)}
                      onClick={() => (have ? selectOutfit(c.id, o.id) : buyOutfit(c.id, o.id))}
                      title={o.name}
                    >
                      <span className="outfit-dot" style={{ background: `linear-gradient(135deg, ${look.ruana ?? look.jacket ?? look.shirt} 55%, ${look.patternColor ?? look.pants} 55%)` }} />
                      <span className="outfit-name">{o.name}</span>
                      <span className="outfit-price">{on ? 'Puesta' : have ? 'Poner' : `🪙 ${o.price.toLocaleString('es-CO')}`}</span>
                    </button>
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
