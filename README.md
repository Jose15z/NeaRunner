# NEA RUNNER — La cuota pendiente

> "Corra, nea, que llegó la cuota"

Endless runner 3D para web. El Nea corre por Medellín mientras La Cobradora lo persigue por la cuota alimentaria. Es una parodia humorística sin glorificar la cultura narco.

## Ejecutar

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # Vitest (generador, equidad, determinismo, autopiloto)
npm run build    # tsc + vite build
```

## Controles

| Acción | Teclado | Móvil | Control (Xbox/PS) |
|---|---|---|---|
| Carril / ruta | A ← · D → | deslizar izq/der | cruceta o palanca ← → |
| Saltar | W ↑ Espacio | deslizar arriba | Ⓐ / ✕ |
| Deslizarse | S ↓ | deslizar abajo | Ⓑ / ◯ |
| Pitazo (habilidad) | E | doble toque | Ⓧ / ▢ |
| Pausa | ESC · P | tocar con dos dedos | Start |
| Reanudar | Enter · ESC | Continuar | Start |
| Silenciar | M | Pausa → 🔇 | — |

Los gestos se pueden encadenar sin levantar el dedo (izquierda y luego arriba). Al quitar la pausa hay una cuenta 3‑2‑1.

## Arquitectura

- `src/game/core`: `GameEngine` es TypeScript puro y determinista, con subpasos de 1/120 s y un EventBus. `GameState` usa Zustand para la UI y el guardado. `GameLoop` conecta el motor con R3F, el audio y el HUD.
- `src/game/world`: segmentos de pista como arcos de curvatura constante con marco estable (tangente, lateral y arriba). El generador procedural usa semillas y crea curvas, bifurcaciones y cruces en T con decisión real. La decoración por zona se fusiona en mallas con vertex colors.
- `src/game/obstacles`: biblioteca de obstáculos y patrones con "carril seguro" garantizado. Los vehículos en movimiento se pre-desplazan y los buses tienen rampa y techo caminable.
- `src/game/player` y `src/game/enemies`: movimiento, colisiones, máquina de animación y persecución.
- `src/game/powerups`: Metrocable, Moto DT, La Tarjetica (imán), Empanada (escudo), Tintico (x2), Tenis voladores (salto alto), Abono a la cuota (La Cobradora se queda atrás) y Pitazo.
- `src/game/audio`: SFX sintetizados (WAV en memoria vía Howler) y música dembow generada en vivo con WebAudio. No usa audio con copyright.
- `src/game/ui`: menú, HUD, pausa, game over, ajustes, personajes, tienda y misiones.

Zonas: El Centro, Metro, Laureles/El Estadio, Metrocable, Comuna 13, Santa Elena, Tranvía de Ayacucho y El Poblado. De vez en cuando cae un aguacero: el piso queda liso y los deslizamientos duran más.

En **Personajes** hay un visor 3D: el botón 👁 muestra cualquier personaje o pinta antes de comprarla. **Ajustes** incluye silencio, vibración del celular, contador de FPS y borrar progreso. **Misiones** muestra estadísticas de toda la vida (distancia total, tiempo corriendo).

El progreso se guarda en `localStorage` (`nea-runner-save-v1`). La calidad (baja, media o alta) ajusta el DPR y las sombras. El juego se pausa al ocultar la pestaña.

## Modelos y animaciones

Los personajes se generan con los scripts de `tools/characters` y quedan listos en `public/characters`:

- Cuerpos, ropa y texturas: [MakeHuman](http://www.makehumancommunity.org/) y sus paquetes de recursos, licencia CC0.
- Movimientos: [CMU Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu/), de uso libre. "The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217."

Los vehículos, la calle, los edificios y los objetos se construyen por código. Las marcas y los letreros son inventados.
