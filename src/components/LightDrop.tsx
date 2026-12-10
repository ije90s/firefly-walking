import { StyleSheet, View } from 'react-native';

import { colors } from '../theme';

export type LightDropProps = {
  /** 차오른 정도 0~1. 걸은 시간 / 10분. 3분(0.3)에 방울이 맺힌다 (D-014) */
  progress: number;
  /** 지름 (dp) */
  size?: number;
};

/**
 * 빛 방울. S3 산책 중에 화면 가운데 크게, S4에서 반딧불이 아래에 작게 쓴다.
 * 지금은 아래부터 차오르는 임시 원이다. 2주 차에 반딧불이와 함께 그림을 다듬는다.
 * 그때 할 것: 3분(0.3) 전에는 회색 점선, 뒤에는 빛 색 실선 (prototype.html drawDrop),
 * S3의 1분마다 반짝임과 3분 빛 고리를 위한 입력 추가.
 */
export function LightDrop({ progress, size = 160 }: LightDropProps) {
  const level = Math.min(1, Math.max(0, progress));

  return (
    <View
      style={[styles.outline, { width: size, height: size }]}
      accessible
      accessibilityLabel={`빛 방울 ${Math.round(level * 100)}%`}
    >
      <View style={[styles.fill, { height: `${level * 100}%` }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  outline: {
    borderRadius: 9999,
    borderWidth: 3,
    borderColor: colors.light,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  fill: {
    width: '100%',
    backgroundColor: colors.light,
    opacity: 0.85,
  },
});
