import { StyleSheet, View } from 'react-native';

import { type GrowthStage, stageScale } from '../rules/growth';
import { colors } from '../theme';

export type FireflyProps = {
  /** 성장 단계 1~4. growthStage(누적 빛)로 계산해서 넘긴다 */
  stage: GrowthStage;
  /** 밝기 0~1. glowLevel(누적 빛)로 계산해서 넘긴다. S4 빛 흡수 연출 때는 화면이 값을 바꿔 가며 넘긴다 */
  glow: number;
  /** 1단계일 때 몸 지름 (dp). 단계마다 14%씩 커진다 */
  baseSize?: number;
};

/**
 * 반딧불이. 지금은 임시 원이다. 2주 차에 Skia로 진짜 그림을 그릴 때 이 파일 안을 바꾼다.
 * 화면은 stage와 glow를 그대로 넘기면 되고, 아래 입력은 그때 더한다.
 * - 반응: 화면이 시키는 큰 비행·제자리 반짝임 (같은 날 또 산책, "사실 못 나갔어", D-015, D-028)
 * - 반짝임 세기: 빛 흡수·반응 때 잠깐 1보다 밝게 (glow는 0~1이라 따로 받는다)
 * - 터치: onPress(firefly_tap 이벤트), 흡수 연출 중 터치 막기, 큰 비행 범위
 */
export function Firefly({ stage, glow, baseSize = 48 }: FireflyProps) {
  const size = baseSize * stageScale(stage);
  const level = Math.min(1, Math.max(0, glow));
  // 빛 번짐: 밝을수록 크고 진하다
  const haloSize = size * (1.6 + 1.4 * level);

  return (
    <View
      style={[styles.frame, { width: size * 3, height: size * 3 }]}
      accessible
      accessibilityLabel={`반딧불이 ${stage}단계`}
    >
      <View
        style={[
          styles.circle,
          { width: haloSize, height: haloSize, opacity: 0.08 + 0.32 * level },
        ]}
      />
      <View style={[styles.circle, { width: size, height: size, opacity: 0.35 + 0.65 * level }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  circle: {
    position: 'absolute',
    borderRadius: 9999,
    backgroundColor: colors.light,
  },
});
