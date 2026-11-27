# KN Space Simulator

Simulador de carga por carretera (vista 3D, LDM, pesos por eje, pegar desde email, 5 idiomas, normativa por país).

- `web/` — código del simulador. `npm install && npm run build` genera `web/dist/kn-space-simulator.html`.
- `android/` — app Android nativa (WebView, sin conexión). GitHub Actions la compila en cada push a `main`
  y publica `KN-Space-Simulator.apk` en **Releases**.
- `app/` — versión Expo (alternativa).
