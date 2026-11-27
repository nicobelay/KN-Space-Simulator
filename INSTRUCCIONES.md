# KN Space Simulator — cómo instalarlo en tu móvil

El proyecto tiene dos carpetas:

```
kn-space-simulator/
├── app/   → la app móvil (Expo). Es lo que instalas en el teléfono.
└── web/   → el código del simulador (motor de cálculo, visor 3D e interfaz).
             Al compilarlo se genera app/src/simulatorHtml.ts
```

La app funciona **sin conexión**: todo el simulador va dentro del APK.

---

## 1. Requisitos (una sola vez)

- **Node.js LTS** instalado en el PC (https://nodejs.org).
- Una **cuenta gratuita de Expo** (https://expo.dev/signup).

## 2. Crear el proyecto Expo

En una terminal (PowerShell), en la carpeta donde quieras el proyecto:

```powershell
npx create-expo-app@latest kn-space-simulator --template blank-typescript
cd kn-space-simulator
npx expo install react-native-webview react-native-safe-area-context expo-clipboard expo-splash-screen expo-status-bar
```

## 3. Copiar los archivos del zip

Copia el contenido de la carpeta `app/` del zip **dentro** de `kn-space-simulator/` y reemplaza lo que ya exista:

| Archivo del zip            | Destino en tu proyecto           |
|----------------------------|----------------------------------|
| `app/App.tsx`              | `App.tsx` (reemplazar)           |
| `app/app.json`             | `app.json` (reemplazar)          |
| `app/eas.json`             | `eas.json` (nuevo)               |
| `app/src/simulatorHtml.ts` | `src/simulatorHtml.ts` (nuevo)   |
| `app/assets/*.png`         | `assets/` (reemplazar)           |

No toques `index.ts` ni `package.json` del proyecto que creó Expo.

## 4. Probarla en el móvil al momento (Expo Go)

1. Instala **Expo Go** desde Google Play.
2. En el PC: `npx expo start`
3. Escanea el QR con Expo Go (PC y móvil en la misma wifi; si no conecta, usa `npx expo start --tunnel`).

## 5. Generar el APK instalable

```powershell
npm install -g eas-cli
eas login
eas build:configure          # responde "Android" y acepta crear el proyecto en Expo
eas build -p android --profile preview
```

La compilación se hace en la nube de Expo (unos 10-15 minutos). Al acabar te da **un enlace y un QR**:
ábrelo en el móvil, descarga el `.apk` e instálalo (Android pedirá permitir «instalar apps de origen desconocido» para el navegador).
No hace falta cable.

Para actualizar la app: repite `eas build -p android --profile preview` e instala el nuevo APK encima.

> iPhone: requiere cuenta de Apple Developer (99 $/año). Con ella: `eas build -p ios --profile preview`.

---

## 6. Modificar el simulador (carpeta `web/`)

```powershell
cd web
npm install
npm test          # pruebas del motor de cálculo
npm run build     # genera dist/kn-space-simulator.html y app/src/simulatorHtml.ts
```

- `dist/kn-space-simulator.html` se abre en cualquier navegador (también en el móvil) para probar sin compilar la app.
- Después de `npm run build`, copia otra vez `app/src/simulatorHtml.ts` a tu proyecto Expo.

Estructura del código:

| Archivo                       | Qué hace |
|-------------------------------|----------|
| `src/data/vehicles.ts`        | Catálogo de vehículos: medidas, taras, ejes, MMA nacional/internacional, puertas |
| `src/data/units.ts`           | Tipos de unidad: palés EUR, universal, ½, ¼, americano, CP3, cajas, IBC, bidón, big bag, bobina, jaula |
| `src/engine/pack.ts`          | Apilado y colocación (paradas de descarga, giros, puertas, holgura) |
| `src/engine/axles.ts`         | Reparto de peso por ejes y desplazamiento automático para equilibrarlos |
| `src/engine/analysis.ts`      | Pesos, LDM, volumen, centro de gravedad, sujeción, ADR, frío, avisos y recomendación de vehículo |
| `src/render/viewer3d.ts`      | Visor 3D táctil propio (sin librerías) |
| `src/ui/app.ts` / `styles.css`| Interfaz |

Los valores de taras, ejes y sujeción son **orientativos** para planificar; el vehículo real manda según su ficha técnica.
