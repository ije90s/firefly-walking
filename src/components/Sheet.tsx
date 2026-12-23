import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '../theme';
import { Button } from './Button';

export type SheetProps = {
  visible: boolean;
  /** 반딧불이 대사 */
  line: string;
  /** 대사 아래 작은 글. 없으면 보여 주지 않는다 */
  sub?: string;
  /** 주요 버튼 */
  primary: { label: string; onPress: () => void };
  /** 보조 버튼. 없으면 버튼 하나 */
  secondary?: { label: string; onPress: () => void };
  /**
   * 뒤로 가기나 바깥을 눌렀을 때. 없으면 둘 다 무시하고, 버튼을 눌러야만 닫힌다
   * ([그만하기] 확인, D-029)
   */
  onDismiss?: () => void;
  /** 시트가 화면에 다 올라왔을 때. "한 번만 보여 주기"를 실제로 보인 뒤 저장할 때 쓴다 */
  onShow?: () => void;
};

/**
 * 아래에서 올라오는 반딧불이 시트 (D-022).
 * [그만하기] 확인, S2 산책 시작 안내, [나중에]와 알림 시간의 권한 안내가 같은 모양을 쓴다.
 */
export function Sheet({ visible, line, sub, primary, secondary, onDismiss, onShow }: SheetProps) {
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      // 시스템 바 아래까지 덮는다. 아래 시스템 버튼 영역만큼은 안쪽 여백으로 비워 둔다
      statusBarTranslucent
      navigationBarTranslucent
      // Android 뒤로 가기. onDismiss가 없으면 아무것도 하지 않는다
      onRequestClose={() => onDismiss?.()}
      onShow={onShow}
    >
      <View style={styles.root}>
        {onDismiss ? (
          <Pressable
            style={styles.backdrop}
            onPress={onDismiss}
            accessibilityLabel="닫기"
            accessibilityRole="button"
          />
        ) : (
          <View style={styles.backdrop} />
        )}
        <View style={[styles.sheet, { paddingBottom: 24 + insets.bottom }]}>
          <Text style={styles.speaker}>반딧불이</Text>
          <Text style={styles.line}>{line}</Text>
          {/* 빈 글자('')를 && 로 쓰면 Text 밖에 글자가 놓여 앱이 멈춘다 */}
          {sub ? <Text style={styles.sub}>{sub}</Text> : null}
          <View style={styles.actions}>
            <Button label={primary.label} onPress={primary.onPress} />
            {secondary && (
              <Button label={secondary.label} variant="ghost" onPress={secondary.onPress} />
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.scrim,
  },
  sheet: {
    backgroundColor: colors.sheet,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 24,
    paddingHorizontal: 24,
  },
  speaker: {
    color: colors.muted,
    fontSize: 12,
    letterSpacing: 0.7,
    marginBottom: 4,
  },
  line: {
    color: colors.text,
    fontSize: 18,
    lineHeight: 28,
  },
  sub: {
    color: colors.muted,
    fontSize: 14,
    marginTop: 6,
  },
  actions: {
    gap: 8,
    marginTop: 20,
  },
});
