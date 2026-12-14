# Celluloid renders

Blender sources for the rendered moments in the Celluloid design (design canvas page "5. Celluloid").

- `picks.py`: the 351-shape pick (same path as the UI's SVG pick), four celluloid materials (tortoise, pearloid, cherry, mint), the four badge stills and the level-up spin-in.
- `common.py`: scene, camera, light and material helpers.
- `pack.py`: turns the rendered PNG frames into `public/celluloid/*.webp`, plus a `-still` poster that reduced motion shows instead of the animation.

Renders carry no level number: the app sets the number as live text over the pick, so one file serves every level and can be cached offline.

```bash
blender -b --factory-startup -P picks.py -- badges
blender -b --factory-startup -P picks.py -- pick
python3 pack.py
```

Made with Blender 4.5 LTS, Cycles on CPU. `out/` is scratch space and is not committed.
