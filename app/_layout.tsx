import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { initAnalytics } from '../src/analytics/analytics';
import { trackAppOpens } from '../src/analytics/appOpen';
import { setupNotifications } from '../src/notifications/notifications';
import { colors } from '../src/theme';

// 앱이 켜질 때 한 번: 앱을 보고 있을 때 온 알림 처리 방법과 Android 알림 채널
setupNotifications();
// 앱이 켜질 때 한 번: 배포용 빌드만 Firebase 수집을 켬
initAnalytics();

// 앱 전체 화면 이동 틀. 화면마다 위쪽 제목 줄(header)은 쓰지 않는다.
export default function RootLayout() {
  // 앱을 켜고 앞으로 돌아올 때마다 app_open (D-025, D-033)
  useEffect(() => trackAppOpens(), []);

  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      />
    </>
  );
}
