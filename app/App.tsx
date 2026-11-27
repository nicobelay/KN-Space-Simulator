// KN Space Simulator — contenedor nativo (Expo). La app completa vive en src/simulatorHtml.ts
// y funciona sin conexión dentro de un WebView.
import { useEffect, useRef } from 'react';
import { BackHandler, Share, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Clipboard from 'expo-clipboard';
import { SafeAreaProvider, initialWindowMetrics, useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import simulatorHtml from './src/simulatorHtml';

const BG = '#040C1C';

function Simulator() {
  const ref = useRef<WebView>(null);
  const insets = useSafeAreaInsets();

  // márgenes de la barra de estado y de navegación de Android/iOS
  useEffect(() => {
    ref.current?.injectJavaScript(`window.__knSetInsets && window.__knSetInsets(${insets.top}, ${insets.bottom}); true;`);
  }, [insets.top, insets.bottom]);

  // botón «atrás» de Android: cierra hojas/pestañas antes de salir
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      ref.current?.injectJavaScript('window.__knBackFromNative && window.__knBackFromNative(); true;');
      return true;
    });
    return () => sub.remove();
  }, []);

  const onMessage = async (e: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(e.nativeEvent.data);
      if (msg.type === 'share') await Share.share({ message: msg.text });
      else if (msg.type === 'copy') await Clipboard.setStringAsync(msg.text);
      else if (msg.type === 'exit') BackHandler.exitApp();
    } catch {
      // mensaje no válido: se ignora
    }
  };

  const before = `window.__knInsets = { top: ${insets.top}, bottom: ${insets.bottom} }; true;`;

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <WebView
        ref={ref}
        source={{ html: simulatorHtml, baseUrl: 'https://kn-space-simulator.local/' }}
        originWhitelist={['*']}
        injectedJavaScriptBeforeContentLoaded={before}
        onMessage={onMessage}
        javaScriptEnabled
        domStorageEnabled
        setSupportMultipleWindows={false}
        overScrollMode="never"
        bounces={false}
        textZoom={100}
        allowsBackForwardNavigationGestures={false}
        style={styles.web}
      />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <Simulator />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BG },
  web: { flex: 1, backgroundColor: BG },
});
