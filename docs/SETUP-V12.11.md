# V12.11 — Tyre Setup Alpha | 03/12/2026

Base: V12.10.1 Qualifying Rules Alpha. Production stays V12.7.

## Changes
- Four independent cold tyre pressure settings (FL, FR, RL, RR), 19–26 psi in 0.1 psi steps. The legacy collective setting sets all four; its displayed value is their rounded mean. Existing saved collective pressure migrates to all four, without clearing other setup settings.
- Front/rear camber: -3.5 to -1.0°, -2.5 to -0.5° (0.1° steps). Front toe-out 0–0.20°, rear toe-in 0–0.30° (0.01° steps). Defaults: 22 psi, -2.5/-1.5°, 0.05/0.15°.
- Bounded simcade calibration: per-wheel wear and temperature targets, load-weighted axle grip, separate straight braking factors, toe-dependent yaw response and speed-cap factor. Pressure and geometry calibration cached on setup change. Neutral factors exactly 1, neutral temperature offsets 0. Old non-default pressure behaviour is intentionally recalibrated.
- Engineering monitor includes a collapsible eight-control tyre section, persisted through existing localStorage setup. F10 reports cold pressure separately from damage pressure multipliers, calibration and measured factors.
- Q1/Q2/Q3 and invalid-lap rules retained from V12.10.1. No changes to tracks, rendering assets or qualification controller.
- Network version 12.11; do not mix clients/server with 12.10 or 12.7. Server remains a local-physics relay; setup legality is not enforced by this build.

## Limitations
This is a relative single-track model, not measured tyre data or a contact-patch solver. Geometry settings do not rotate the rendered wheels, tyre pressure is not thermodynamically simulated, and there is no new physical suspension solver. Effects are bounded and need real driving/balance tests. Garage indicators are estimates, not telemetry. Per-circuit presets and the qualifying garage interval interface are not part of this build. No change to resolution or model assets.

## Validation
- `npm test`: 32 JS scripts passed including actual qualifying controller with mocks and new tyre setup checks (972 combinations, neutral factors, asymmetric loading, legacy persistence, UI contracts).
- `node --check src/game.js`: passed.
- `python tests/online-server.py`: passed with real local WebSocket clients, isolated rooms, invite and start/finish flow.
- `npm run build`: blocked by Vite not installed in this environment. No browser gameplay, FPS or Docker deployment validation.

## Suggested commits (review actual diff before committing)
- feat(setup): add independent cold tyre pressures and legacy migration
- feat(physics): integrate bounded camber and toe tuning with axle grip and tyre loads
- feat(garage): expose tyre geometry controls and extend F10 diagnostics
- test(setup): cover neutral calibration, asymmetric loading and saved setups
- chore(release): bump online compatibility and document V12.11 alpha
