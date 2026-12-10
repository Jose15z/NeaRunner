import { useGame } from '../core/GameState';
import { CHARACTERS } from '../data/characters';
import { Button } from '../../components/Button';

/** The selected character is shown live in the 3D menu scene behind this panel. */
export function CharacterSelection() {
  const save = useGame((s) => s.save);
  const buy = useGame((s) => s.buyCharacter);
  const select = useGame((s) => s.selectCharacter);
  return (
    <div className="card-list">
      {CHARACTERS.map((c) => {
        const owned = save.unlockedCharacters.includes(c.id);
        const selected = save.selectedCharacter === c.id;
        return (
          <div key={c.id} className={`card ${selected ? 'card-selected' : ''}`}>
            <div className="swatches">
              {[c.look.skin, c.look.jacket ?? c.look.shirt, c.look.pants, c.look.shoes, c.look.cap ?? c.look.helmet ?? c.look.hair].map((col, i) => (
                <span key={i} style={{ background: col }} />
              ))}
            </div>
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
        );
      })}
    </div>
  );
}
