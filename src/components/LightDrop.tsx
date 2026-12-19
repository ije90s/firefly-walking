import {
  Canvas,
  Circle,
  DashPathEffect,
  Group,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Skia,
  vec,
} from '@shopify/react-native-skia';
import { useEffect, useMemo } from 'react';
import { View } from 'react-native';
import {
  Easing,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { type DropPulse, isDropFormed, PULSE_MS, pulseLook } from '../rules/lightDrop';
import { coreRgb, lightRgb, rgba } from '../theme';

export type LightDropProps = {
  /** 차오른 정도 0~1. 걸은 시간 / 10분. 3분(0.3)에 방울이 맺힌다 (D-014) */
  progress: number;
  /** 방울 높이 (dp). 너비는 높이의 72% */
  size?: number;
  /** S3에서 걸은 분이 늘 때 보여 줄 반짝임. id가 바뀔 때마다 한 번 (규칙은 src/rules/lightDrop.ts) */
  pulse?: { kind: DropPulse; id: number } | null;
};

/** 맺히기 전 테두리 색 (prototype의 옅은 회색) */
const UNFORMED_LINE = 'rgba(200, 208, 230, 0.7)';
/** prototype은 빛 번짐과 빛 고리를 화면 전체에 그린다. 여기서는 그림판 안에 들어오게 줄인다 */
const GLOW_SCALE = 0.55;
/** 그림판 반지름 (방울 높이 배수). 가장 큰 번짐(3분 반짝임)과 고리가 들어가는 크기 */
const CANVAS_RADIUS = 1.8;
/** prototype의 방울 높이. 이보다 크면 테두리도 같은 비율로 두껍게 (야외에서 보이게) */
const PROTOTYPE_DROP_H = 96;

/**
 * 빛 방울. S3 산책 중에 화면 가운데 크게, S4에서 반딧불이 아래에 작게 쓴다.
 * design/prototype.html의 drawDrop, drawRing을 Skia로 옮겼다.
 * - 3분(0.3) 전에는 회색 점선 테두리, 맺힌 뒤에는 빛 색 실선. 아래부터 빛이 차오른다
 * - 반짝임(pulse): 빛 번짐이 잠깐 커지고 빛 고리가 퍼진다. "애니메이션 줄이기"가 켜져 있으면 보이지 않는다
 *
 * 화면이 차지하는 칸은 방울 크기(높이 × 0.72, 높이)다. 빛 번짐과 고리는 칸보다 넓게 그린다.
 */
export function LightDrop({ progress, size = 160, pulse }: LightDropProps) {
  const h = size;
  const w = h * 0.72;
  const fill = Math.min(1, Math.max(0, progress));
  const formed = isDropFormed(fill);

  // 그림판 안 좌표. 방울은 그림판 가운데
  const radius = h * CANVAS_RADIUS;
  const cx = radius;
  const top = radius - h / 2;
  const glowY = top + h * 0.65;

  const path = useMemo(() => dropPath(cx, top, h), [cx, top, h]);

  // 반짝임. 진행은 0~1, 0과 1에서는 아무것도 없다
  const reduceMotion = useReducedMotion();
  const pulseP = useSharedValue(0);
  const pulseKind = useSharedValue<DropPulse>('small');
  const pulseId = pulse?.id;
  const kind = pulse?.kind;
  useEffect(() => {
    if (!kind || reduceMotion) return;
    pulseKind.set(kind);
    pulseP.set(0);
    pulseP.set(withTiming(1, { duration: PULSE_MS[kind], easing: Easing.linear }));
    // id가 바뀔 때만 다시 보여 준다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pulseId]);

  const look = useDerivedValue(() => pulseLook(pulseP.get(), pulseKind.get()));
  const glowR = useDerivedValue(
    () => h * (formed ? 2.2 : 1.4) * (1 + 0.25 * look.value.glow) * GLOW_SCALE,
  );
  const glowColors = useDerivedValue(() => [
    rgba(lightRgb, (formed ? 0.3 + 0.35 * fill : 0.12 + 0.3 * fill) + 0.35 * look.value.glow),
    rgba(lightRgb, 0),
  ]);
  const ringR = useDerivedValue(() => look.value.ringRadius * (h / 50) * GLOW_SCALE);
  const ringColor = useDerivedValue(() => rgba(coreRgb, look.value.ringAlpha));
  const ringWidth = kind === 'big' ? 3 : 2;

  const lineScale = Math.max(1, h / PROTOTYPE_DROP_H);
  const fillTop = top + h * (1 - fill);

  return (
    <View
      style={{ width: w, height: h }}
      accessible
      accessibilityLabel={`빛 방울 ${Math.round(fill * 100)}%`}
    >
      <Canvas
        pointerEvents="none"
        style={{
          position: 'absolute',
          width: radius * 2,
          height: radius * 2,
          left: w / 2 - radius,
          top: h / 2 - radius,
        }}
      >
        {/* 빛 번짐 */}
        <Circle cx={cx} cy={glowY} r={glowR}>
          <RadialGradient c={vec(cx, glowY)} r={glowR} colors={glowColors} />
        </Circle>

        {/* 방울 안: 옅은 바탕과 아래부터 차오르는 빛 */}
        <Path path={path} color="rgba(255, 255, 255, 0.04)" />
        {fill > 0 && (
          <Group clip={path}>
            <Rect x={cx - h} y={fillTop} width={h * 2} height={h * fill}>
              <LinearGradient
                start={vec(0, fillTop)}
                end={vec(0, top + h)}
                colors={[rgba(coreRgb, 0.95), rgba(lightRgb, 0.9)]}
              />
            </Rect>
          </Group>
        )}

        {/* 테두리. 맺히기 전에는 회색 점선 */}
        <Path
          path={path}
          style="stroke"
          strokeWidth={(formed ? 2 : 1.5) * lineScale}
          color={formed ? rgba(lightRgb, 0.95) : UNFORMED_LINE}
        >
          {!formed && <DashPathEffect intervals={[3 * lineScale, 3 * lineScale]} />}
        </Path>

        {/* 빛 고리 */}
        <Circle
          cx={cx}
          cy={glowY}
          r={ringR}
          style="stroke"
          strokeWidth={ringWidth * lineScale}
          color={ringColor}
        />
      </Canvas>
    </View>
  );
}

/** 물방울 모양 (prototype의 dropPath). 위가 뾰족하고 아래가 둥글다 */
function dropPath(cx: number, top: number, h: number) {
  const w = h * 0.72;
  return Skia.PathBuilder.Make()
    .moveTo(cx, top)
    .cubicTo(cx + w * 0.15, top + h * 0.25, cx + w * 0.55, top + h * 0.5, cx + w * 0.5, top + h * 0.7)
    .cubicTo(cx + w * 0.45, top + h * 0.92, cx + w * 0.2, top + h, cx, top + h)
    .cubicTo(cx - w * 0.2, top + h, cx - w * 0.45, top + h * 0.92, cx - w * 0.5, top + h * 0.7)
    .cubicTo(cx - w * 0.55, top + h * 0.5, cx - w * 0.15, top + h * 0.25, cx, top)
    .close()
    .detach();
}
