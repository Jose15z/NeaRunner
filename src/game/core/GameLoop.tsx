import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { engine, useGame, type Hud } from './GameState';
import { AudioManager } from '../audio/AudioManager';
import { TAUNTS } from '../enemies/ChaseManager';
import { POWERUPS } from '../data/powerups';
import { talk } from './talk';
import type { TimedPower } from '../powerups/PowerUpManager';
import { activeMissions, liveProgress } from '../systems/MissionSystem';
import { buzz } from '../../utils/haptics';

/**
 * Drives the simulation from the render loop (priority -1, before every visual), and
 * bridges engine events to audio and to the (throttled) React UI.
 */
export function GameLoop() {
  const hudTimer = useRef(0);
  const announced = useRef(new Set<string>());
  const recordAnnounced = useRef(false);

  useEffect(() => {
    return engine.bus.on((ev) => {
      const ui = useGame.getState();
      switch (ev.type) {
        case 'start':
          announced.current.clear();
          recordAnnounced.current = false;
          AudioManager.setZone('centro');
          AudioManager.rain(false);
          break;
        case 'coin':
          AudioManager.play('coin', { rate: 1 + Math.min(0.4, (engine.stats.coins % 20) * 0.02), minGap: 45 });
          break;
        case 'jump':
          AudioManager.play('jump');
          break;
        case 'land':
          AudioManager.play('land', { volume: ev.hard ? 1 : 0.5 });
          break;
        case 'slide':
          AudioManager.play('slide');
          break;
        case 'lane':
          AudioManager.play('lane', { volume: 0.6 });
          break;
        case 'hit':
          if (ev.absorbed) {
            AudioManager.play(engine.onMoto ? 'hit' : 'shield');
            ui.showToast(engine.onMoto ? '¡La DT aguantó el golpe!' : '¡Ñam! La empanada lo salvó');
          } else {
            AudioManager.play('hit');
            buzz(ev.kind === 'wall' || ev.kind === 'hole' ? [60, 40, 90] : 70);
            if (ev.kind === 'wall') ui.showToast('¡Se estrelló! Había que voltear');
            else if (ev.kind === 'hole') ui.showToast('¡Se fue al hueco!');
          }
          break;
        case 'powerup': {
          AudioManager.play('powerup');
          buzz(25);
          if (ev.power === 'metrocable') AudioManager.play('cable');
          if (ev.power === 'moto') AudioManager.motoEngine(true, engine.speed);
          const def = POWERUPS[ev.power];
          ui.showToast(`${def.icon} ${def.name}`);
          break;
        }
        case 'powerEnd':
          AudioManager.play('powerEnd', { volume: 0.6 });
          if (ev.power === 'moto') AudioManager.motoEngine(false);
          break;
        case 'decision':
          AudioManager.play('decision');
          ui.setDecision({ options: ev.options, choice: null });
          break;
        case 'turnChoice':
          AudioManager.play('click');
          if (ui.decision) ui.setDecision({ ...ui.decision, choice: ev.dir });
          break;
        case 'decisionEnd':
          ui.setDecision(null);
          break;
        case 'turn':
          if (ev.dir !== 'straight') AudioManager.play('turn');
          break;
        case 'taunt':
          talk[ev.who] = performance.now();
          ui.pushBubble(ev.who, ev.text);
          AudioManager.say(ev.who, ev.text);
          break;
        case 'zone':
          AudioManager.setZone(ev.zone);
          AudioManager.play('zone');
          ui.showZone(ev.zone);
          break;
        case 'near':
          if (Math.random() < 0.3) ui.showToast(`¡Uy! Casi con ${ev.what.toLowerCase()}`);
          break;
        case 'dodge':
          if (ev.isBus && Math.random() < 0.3) AudioManager.play('horn', { volume: 0.5, minGap: 2500 });
          break;
        case 'pitazo':
          AudioManager.play('pitazo');
          ui.showToast('¡PIIII! ¡Abran paso!');
          break;
        case 'rain':
          AudioManager.rain(ev.on);
          ui.showToast(ev.on ? '🌧️ ¡Se largó el aguacero! Piso liso: se desliza más' : '🌤️ Escampó');
          break;
        case 'streak':
          AudioManager.play('streak');
          ui.showToast(`¡Racha! Multiplicador +${ev.level}`);
          break;
        case 'caught':
          buzz([120, 60, 220]);
          AudioManager.motoEngine(false);
          AudioManager.play('caught');
          break;
        case 'gameover': {
          const quote = TAUNTS.caught[Math.floor(Math.random() * TAUNTS.caught.length)];
          ui.finishRun(quote);
          break;
        }
      }
    });
  }, []);

  useFrame((_, dt) => {
    engine.update(dt);
    const ui = useGame.getState();
    if (engine.status === 'running') AudioManager.setIntensity(1);
    else if (engine.status === 'menu') AudioManager.setIntensity(0.2);
    AudioManager.setDanger(engine.chase.danger);
    if (engine.onMoto) AudioManager.motoEngine(true, engine.speed);

    // throttled HUD updates (~12 Hz) so React never re-renders per frame
    hudTimer.current += dt;
    if (hudTimer.current > 0.08 && (engine.status === 'running' || engine.status === 'caught')) {
      hudTimer.current = 0;
      const s = engine.stats;
      const powers: Hud['powers'] = [];
      for (const p of engine.powers.active.values()) powers.push({ type: p.type as TimedPower, ratio: p.remaining / p.total });
      ui.setHud({
        score: s.score,
        distance: s.distance,
        coins: s.coins,
        multiplier: s.multiplier,
        danger: engine.chase.danger,
        powers,
        shield: engine.powers.shield,
        pitos: engine.powers.pitos,
        speed: engine.speed,
      });
      // passing the personal best mid-run deserves a shout
      const best = ui.save.bestScore;
      if (!recordAnnounced.current && best > 0 && s.score > best) {
        recordAnnounced.current = true;
        AudioManager.play('streak');
        ui.showToast('🏆 ¡Superó su récord! Siga, siga…');
      }
      // mission completion toast during the run
      for (const m of activeMissions(ui.save)) {
        if (m.done || announced.current.has(m.def.id)) continue;
        if (liveProgress(ui.save, m.def, s) >= m.def.target) {
          announced.current.add(m.def.id);
          AudioManager.play('mission');
          ui.showToast(`✅ Misión: ${m.def.text}`);
        }
      }
    }
  }, -1);

  return null;
}

