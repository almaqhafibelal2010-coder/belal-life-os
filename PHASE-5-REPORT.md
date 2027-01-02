# Project Infinity — Phase 5: Future Lab

## Delivered

A dedicated Future Lab workspace is integrated into the existing application and reachable from the desktop navigation and the mobile "Mehr" area.

### Four deterministic scenario models

1. **Learning scenario** — planned weekly study hours multiplied by a user-defined implementation rate over a selected horizon.
2. **Time budget** — user-defined weekly available hours allocated to learning, training and other activities; detects over-allocation.
3. **Savings scenario** — start balance plus monthly saving amount over the selected horizon. It deliberately excludes interest, investment returns, fees and inflation.
4. **Training volume** — sessions per week multiplied by sets per session, with an optional compounded weekly percentage change. This is a volume arithmetic model, not a health or muscle-growth prediction.

### Scenario controls and storage

- Horizons: 4, 12, 26 or 52 weeks.
- Numeric controls recalculate the result live without rerendering the input form.
- Save named scenario snapshots, compare the last three side by side, and delete individual saved scenarios.
- Up to 12 snapshots are stored under `data.settings.futureLabScenarios` in the existing local Life OS store. Existing data keys and records remain unchanged.
- The model reads dated Life OS records to provide context baselines for learning, finance and training. It does not write back to those records.

### Transparency and limitations

- Every output is labelled as a scenario, not a prediction.
- Assumptions are displayed beside the result.
- Different scenario models or different horizons are not presented as directly equivalent.
- No AI service, network API, financial return assumption, grade forecast or medical claim is used.
- All calculations are deterministic and local-first.

## Files added

- `src/data/future-lab.js` — scenario calculations and baselines.
- `src/ui/future-lab.js` — Future Lab interface and charts.
- `assets/css/future-lab.css` — responsive visual system.

The application bootstrap, navigation, service worker cache, README and smoke tests were updated.

## Validation

- `npm run check` passes, including deterministic tests for all four models, localized finance categories, overbooked time budgets, missing data, output rendering and input immutability.
- Node syntax checks pass for all JavaScript modules and the legacy script.
- Full browser interaction testing was attempted but blocked by the execution environment's browser/network policy. Therefore no claim is made that the UI has been verified on the user's Samsung device.
