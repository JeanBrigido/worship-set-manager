# Celluloid renders

Blender sources for the rendered moments in the Celluloid design (design canvas page "5. Celluloid").

- `picks.py`: the 351-shape pick (same path as the UI's SVG pick), six celluloid materials, one per course level (tortoise, cherry, mint, pearloid, amber, onyx), a badge still of each and a level-up spin-in of each (`-- pick <kind>`).
- `common.py`: scene, camera, light and material helpers.
- `pack.py`: turns the rendered PNG frames into `public/celluloid/`: `pick-<kind>.webp` badges, `level-<kind>.webp` (the landed pick, shown for reduced motion and as the offline fallback) and `spin/level-<kind>.webp` (the spin-in, played once).

Badges and landed stills are precached. The spin-ins (about 0.6 to 0.9 MB each) are left out of the precache and cached on first use; the last lesson of a level fetches its spin-in ahead of time. Renders carry no level number: the app sets it as live text over the pick.

```bash
blender -b --factory-startup -P picks.py -- badges
for k in tortoise cherry mint pearloid amber onyx; do blender -b --factory-startup -P picks.py -- pick $k; done
python3 pack.py
```

Made with Blender 4.5 LTS, Cycles on CPU. `out/` is scratch space and is not committed.
