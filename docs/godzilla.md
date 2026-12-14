# Godzilla Easter egg

Open the site with `?godzilla` and choose the monster icon in the tool rail. Use `?godzilla&boom` to expose both simulations; starting either ends the other.

- **W / S** or **Up / Down:** walk forward / backward.
- **A / D** or **Left / Right:** turn.
- **Space:** smash the marked area ahead; hold to repeat after charging.
- **Escape** or **Restore city:** end the game, restore buildings and return to the saved view.
- The on-screen direction buttons support touch, pointer holds and keyboard activation.

The playground extends 1.75 km from the starting view in every direction. Walking crushes buildings underfoot; a smash reaches 100 metres around the marker. Damage remains for the current game, including when tiles reload. Nothing is written to baked tiles, live feeds or persistent storage.

## Rendering

`engine/destruction.ts` owns a bounded damage texture and the shared collapse function used by both building colour and shadow materials. `City.crush` finds intersecting loaded building boxes and stamps the whole footprint so a warehouse whose corners lie outside the smash radius still collapses. In Godzilla mode, streamed meshes receive a shared sample position for each contiguous baked material run; roofs and walls collapse together rather than stretching individual vertices at the damage boundary. Extra vertex memory is included in tile budgets and is allocated only when `?godzilla` is present.

This is stylized geometry collapse with pooled ballistic debris, not a rigid-body fracture solver. Ruins retain four percent of the original building height. Building picking uses the collapsed height, while terrain and bridges using the ground renderer remain unchanged. The model and debris pool are reused across games; damage textures are disposed on reset.

The monster and its controls load as a separate chunk. The implementation follows the existing Three.js effects in `live/blast.ts`, scene material conventions in `engine/buildings.ts`, and DOM helpers in `ui/dom.ts`. Reduced motion removes impact camera jolts; player movement and attacks remain available.

## Verification

`tests/destruction.test.ts` checks progressive collapse, large footprints, sampling positions, restored picking bounds, resets, invalid input, frame-rate-independent movement and arena limits. Browser checks should include a short Space tap, releasing movement while holding a modifier, touch release, entering from a ride, repeated games, switching simulations, and loading without the query flag.
