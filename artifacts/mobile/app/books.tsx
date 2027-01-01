/**
 * «كتبي»: the Grade 1 reading books, inside the app (`services/readingBooks.ts`).
 * An iframe on web, a WebView on Android.
 *
 * Back leaves a book for the library page first, then leaves this screen: the
 * books have no link of their own back to the library.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Platform, Pressable, StyleSheet, Text, TurboModuleRegistry, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { WebView as WebViewType } from 'react-native-webview';
import { BackButton } from '@/components/ui/BackButton';
import { useLanguage } from '@/context/LanguageContext';
import { useColors } from '@/hooks/useColors';
import { openExternal } from '@/services/externalLinks';
import { goBack } from '@/services/navigation';
import { isInsideBook, READING_BOOKS_PATH } from '@/services/readingBooks';
import { PROD_ORIGIN } from '@/services/siteOrigin';

// The env override is for trying a native build against a preview deploy.
const NATIVE_URL = (process.env.EXPO_PUBLIC_BOOKS_ORIGIN || PROD_ORIGIN) + READING_BOOKS_PATH;

// An over-the-air update can reach an app binary built before react-native-webview
// was added. Loading the package there throws, so ask for the native module first;
// those installs open the books in the in-app browser instead.
const NativeWebView: typeof WebViewType | null =
  Platform.OS !== 'web' && TurboModuleRegistry.get('RNCWebViewModule')
    ? (require('react-native-webview') as typeof import('react-native-webview')).WebView
    : null;

export default function BooksScreen() {
  const colors = useColors();
  const { t, isRTL } = useLanguage();
  const insets = useSafeAreaInsets();
  const frame = useRef<HTMLIFrameElement | null>(null);
  const webView = useRef<WebViewType | null>(null);
  const [nativeUrl, setNativeUrl] = useState(NATIVE_URL);
  const needsBrowser = Platform.OS !== 'web' && !NativeWebView;

  const back = useCallback(() => {
    if (Platform.OS === 'web') {
      const path = frame.current?.contentWindow?.location.pathname;
      // Opening a book added a history entry; stepping back removes it again.
      if (path && isInsideBook(path)) window.history.back();
      else goBack();
    } else if (webView.current && isInsideBook(nativeUrl)) {
      webView.current.goBack();
    } else {
      goBack();
    }
  }, [nativeUrl]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => sub.remove();
  }, [back]);

  useEffect(() => {
    if (needsBrowser) void openExternal(NATIVE_URL);
  }, [needsBrowser]);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <View style={[styles.header, { flexDirection: isRTL ? 'row-reverse' : 'row', borderColor: colors.border }]}>
        <BackButton color={colors.foreground} onPress={back} />
        <Text style={[styles.title, { color: colors.foreground, textAlign: isRTL ? 'right' : 'left' }]}>
          {t('booksTitle')}
        </Text>
      </View>
      {Platform.OS === 'web' ? (
        React.createElement('iframe', {
          ref: frame,
          src: READING_BOOKS_PATH,
          title: t('booksTitle'),
          style: { flex: 1, width: '100%', border: 'none' },
        })
      ) : NativeWebView ? (
        <NativeWebView
          ref={webView}
          source={{ uri: NATIVE_URL }}
          onNavigationStateChange={nav => setNativeUrl(nav.url)}
          // The stars and stickers live in localStorage.
          domStorageEnabled
          setSupportMultipleWindows={false}
          style={styles.fill}
        />
      ) : (
        <Pressable onPress={() => { void openExternal(NATIVE_URL); }} style={styles.open} accessibilityRole="button">
          <Text style={[styles.title, { color: colors.primary }]}>{t('booksOpen')}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  title: { fontFamily: 'ReadexPro_700Bold', fontSize: 18, flexShrink: 1 },
  fill: { flex: 1 },
  open: { padding: 24, alignItems: 'center' },
});
