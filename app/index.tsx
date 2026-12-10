import { StyleSheet, View } from 'react-native';

import { Firefly } from '../src/components/Firefly';
import { PlaceholderScreen } from '../src/components/PlaceholderScreen';
import { glowLevel, growthStage } from '../src/rules/growth';

// 임시: 반딧불이 임시 원을 빛 0·3·10·30개로 나란히 보여 준다. S1을 만들 때 지운다.
const PREVIEW_LIGHTS = [0, 3, 10, 30];

// S1 홈. S2 산책 시작 안내는 별도 화면이 아니라 이 화면 위 시트다 (D-022).
export default function HomeScreen() {
  return (
    <PlaceholderScreen title="S1 홈" links={[{ label: '지금 나가기 → S3', href: '/walk' }]}>
      <View style={styles.preview}>
        {PREVIEW_LIGHTS.map((lights) => (
          <Firefly key={lights} stage={growthStage(lights)} glow={glowLevel(lights)} baseSize={20} />
        ))}
      </View>
    </PlaceholderScreen>
  );
}

const styles = StyleSheet.create({
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
