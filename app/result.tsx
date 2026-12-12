import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import { PlaceholderScreen } from '../src/components/PlaceholderScreen';
import { colors } from '../src/theme';

// S4 결과
// 임시: S3에서 넘겨받은 걸은 분과 완료 여부만 보여 준다. S4를 만들 때 바꾼다.
export default function ResultScreen() {
  const { minutes, completed } = useLocalSearchParams<{ minutes?: string; completed?: string }>();

  return (
    <PlaceholderScreen
      title="S4 결과"
      links={[
        { label: '계속 → S5', href: '/done' },
        { label: '홈으로 → S1', href: '/' },
      ]}
    >
      <Text style={styles.info}>
        {minutes ?? '?'}분 걸음 · {completed === '1' ? '10분 완료' : '중도 종료'}
      </Text>
    </PlaceholderScreen>
  );
}

const styles = StyleSheet.create({
  info: {
    color: colors.text,
    fontSize: 16,
  },
});
