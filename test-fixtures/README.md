# Test fixtures

| File | Purpose |
|------|---------|
| `vd-sample-goal-bar.zip` | StreamElements-style custom goal widget zip accepted by Tools → Custom Goal Widget → Import .zip |
| `christmas-neon.json` | Installable Christmas (Neon) skin for Tools → Themes → Import Theme (also bundled & synced on upgrade) |

Rebuild the sample zip with:

```bash
node scripts/build-sample-se-widget-zip.js
cp examples/se-widgets/vd-sample-goal-bar.zip test-fixtures/
```
