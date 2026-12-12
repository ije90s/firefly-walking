import { Pressable, StyleSheet, Text } from 'react-native';

import { colors } from '../theme';

export type ButtonProps = {
  label: string;
  onPress: () => void;
  /**
   * primary: 주요 버튼 (빛 색, [지금 나가기])
   * ghost: 보조 버튼 (배경 없음, [나중에])
   * quiet: 옅은 배경 ([홈으로])
   */
  variant?: 'primary' | 'ghost' | 'quiet';
};

// 화면 아래 큰 버튼. prototype.html의 .btn과 같은 모양이다.
export function Button({ label, onPress, variant = 'primary' }: ButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.base, styles[variant], pressed && styles.pressed]}
    >
      <Text style={[styles.label, labelStyles[variant]]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: 16,
    paddingVertical: 15,
    paddingHorizontal: 18,
    alignItems: 'center',
  },
  primary: {
    backgroundColor: colors.light,
  },
  ghost: {
    backgroundColor: 'transparent',
  },
  quiet: {
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
  },
  pressed: {
    opacity: 0.7,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
  },
});

const labelStyles = StyleSheet.create({
  primary: { color: colors.lightInk },
  ghost: { color: colors.muted, fontWeight: '500' },
  quiet: { color: colors.text },
});
