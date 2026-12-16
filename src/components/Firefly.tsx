import {
  Canvas,
  Circle,
  Group,
  Oval,
  Path,
  RadialGradient,
  Skia,
  TwoPointConicalGradient,
  useClock,
  vec,
} from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { type SharedValue, useDerivedValue, useReducedMotion } from 'react-native-reanimated';

import { type GrowthStage, stageScale } from '../rules/growth';

export type FireflyProps = {
  /** 성장 단계 1~4. growthStage(누적 빛)로 계산해서 넘긴다 */
  stage: GrowthStage;
  /** 밝기 0~1. glowLevel(누적 빛)로 계산해서 넘긴다. S4 빛 흡수 연출 때는 화면이 값을 바꿔 가며 넘긴다 */
  glow: number;
  /** 1단계일 때 몸 지름 (dp). 단계마다 14%씩 커진다 */
  baseSize?: number;
};

// 빛 색 #D8F26A와 빛 가운데의 밝은 색 (prototype.html COL, D-011)
const LIGHT_RGB = '216, 242, 106';
const CORE_RGB = '246, 255, 214';
const BODY = '#2B3258';
const ABDOMEN = '#3A4270';
const EYE = '#EEF1FA';
const ANTENNA = '#5C6594';
const WING_FILL = 'rgba(200, 214, 255, 0.14)';
const WING_LINE = 'rgba(200, 214, 255, 0.32)';

/** prototype.html의 그림 단위 1이 baseSize 48에서 약 1.9dp (홈 화면 크기)가 되게 */
const UNITS_PER_BASE = 25;
/** prototype은 빛 번짐을 화면 전체에 그린다. 여기서는 그림판(Canvas, 칸의 2배) 안에 들어오게 줄인다 */
const HALO_SCALE = 0.62;

function rgba(rgb: string, alpha: number): string {
  return `rgba(${rgb}, ${Math.min(1, Math.max(0, alpha))})`;
}

/**
 * 반딧불이. design/prototype.html의 drawFirefly를 Skia로 옮겼다.
 * - 단계: 1단계는 작은 날개, 2단계부터 큰 날개, 3단계는 뒷날개와 더듬이 끝 빛, 4단계는 둘레를 도는 빛 알갱이
 * - 밝기(glow): 꼬리 빛의 세기와 빛 번짐의 크기
 * - 늘 하는 움직임: 위아래로 떠 있기, 날갯짓, 빛 깜빡임. 휴대폰의 "애니메이션 줄이기"가 켜져 있으면 멈춘다
 *
 * 화면이 차지하는 칸은 임시 원 때와 같다 (몸 지름 × 3). 빛 번짐은 그 칸보다 넓게 그리고, 터치는 받지 않는다.
 * 나중에 더할 입력: 반응(큰 비행·제자리 반짝임), 1보다 밝은 반짝임, 터치(firefly_tap) (D-015, D-028)
 */
export function Firefly({ stage, glow, baseSize = 48 }: FireflyProps) {
  const size = baseSize * stageScale(stage);
  const box = size * 3;
  const canvasSize = box * 2;
  const g = Math.min(1, Math.max(0, glow));
  const s = (baseSize / UNITS_PER_BASE) * stageScale(stage);

  const reduceMotion = useReducedMotion();
  const clock = useClock();
  // 초 단위 시간. 애니메이션 줄이기면 0에 멈춘다
  const t = useDerivedValue(() => (reduceMotion ? 0 : clock.value / 1000));

  // 몸 가운데(가슴)가 그림 칸 가운데보다 조금 위에 오게 (머리·더듬이보다 꼬리가 길다)
  const x = canvasSize / 2;
  const y = canvasSize / 2 - 2 * s;
  const tailY = y + 8 * s;

  const bob = useDerivedValue(() => [{ translateY: Math.sin(t.value * 1.4) * 4 }]);
  const flick = useDerivedValue(() =>
    reduceMotion ? 1 : 1 + 0.05 * Math.sin(t.value * 2.3) + 0.03 * Math.sin(t.value * 5.1 + 1),
  );
  const haloR = useDerivedValue(() => s * (24 + 90 * g) * HALO_SCALE * flick.value);
  const flap = useDerivedValue(() => Math.sin(t.value * 10) * 0.22);

  const abdomenRx = (7 + stage * 0.6) * s;
  const abdomenRy = (10 + stage * 0.8) * s;
  const lamp = Math.min(1, 0.2 + 0.8 * g);

  const antennae = useMemo(
    () =>
      [-1, 1].map((d) => {
        return Skia.PathBuilder.Make()
          .moveTo(x + d * 2 * s, y - 17 * s)
          .quadTo(x + d * 3 * s, y - 24 * s, x + d * 8 * s, y - 26 * s)
          .detach();
      }),
    [x, y, s],
  );

  return (
    <View
      style={[styles.frame, { width: box, height: box }]}
      accessible
      accessibilityLabel={`반딧불이 ${stage}단계`}
    >
      <Canvas
        pointerEvents="none"
        style={{
          position: 'absolute',
          width: canvasSize,
          height: canvasSize,
          left: (box - canvasSize) / 2,
          top: (box - canvasSize) / 2,
        }}
      >
        <Group transform={bob}>
          {/* 빛 번짐 */}
          <Circle cx={x} cy={tailY} r={haloR}>
            <RadialGradient
              c={vec(x, tailY)}
              r={haloR}
              colors={[
                rgba(LIGHT_RGB, 0.22 + 0.5 * g),
                rgba(LIGHT_RGB, 0.06 + 0.2 * g),
                rgba(LIGHT_RGB, 0),
              ]}
              positions={[0, 0.35, 1]}
            />
          </Circle>

          {/* 날개: 가슴에서 뻗어 나와 배 쪽으로 기운다 */}
          {stage === 1 ? (
            [-1, 1].map((d) => (
              <Wing key={d} cx={x + d * 6.5 * s} cy={y - 2 * s} rx={3.5 * s} ry={2.4 * s} rotate={d * 0.6} />
            ))
          ) : (
            [-1, 1].map((d) => {
              const w = stage >= 3 ? 1.35 : 1;
              return (
                <Group key={d}>
                  <FlappingWing
                    cx={x + d * 10 * s * w}
                    cy={y - 1 * s}
                    rx={11 * s * w}
                    ry={5.5 * s * w}
                    side={d}
                    tilt={0.45}
                    flap={flap}
                  />
                  {stage >= 3 && (
                    <FlappingWing
                      cx={x + d * 8.5 * s}
                      cy={y + 5 * s}
                      rx={7 * s}
                      ry={3.5 * s}
                      side={d}
                      tilt={0.9}
                      flap={flap}
                    />
                  )}
                </Group>
              );
            })
          )}

          {/* 배 (빛나는 곳) */}
          <Oval
            x={x - abdomenRx}
            y={tailY - abdomenRy}
            width={abdomenRx * 2}
            height={abdomenRy * 2}
            color={ABDOMEN}
          />
          <Oval x={x - abdomenRx} y={tailY - abdomenRy} width={abdomenRx * 2} height={abdomenRy * 2}>
            {/* 가장 밝은 곳은 배 가운데보다 조금 아래 (prototype의 두 점 그라데이션) */}
            <TwoPointConicalGradient
              start={vec(x, tailY + 2 * s)}
              startR={0}
              end={vec(x, tailY)}
              endR={(10 + stage) * s}
              colors={[rgba(CORE_RGB, lamp), rgba(LIGHT_RGB, lamp * 0.95), rgba(LIGHT_RGB, lamp * 0.35)]}
              positions={[0, 0.55, 1]}
            />
          </Oval>

          {/* 가슴과 머리, 눈 */}
          <Oval x={x - 6.5 * s} y={y - 10 * s} width={13 * s} height={12 * s} color={BODY} />
          <Oval x={x - 5.5 * s} y={y - 18.2 * s} width={11 * s} height={10.4 * s} color={BODY} />
          {[-1, 1].map((d) => (
            <Oval
              key={d}
              x={x + d * 2.2 * s - 1.1 * s}
              y={y - 13.5 * s - 1.2 * s}
              width={2.2 * s}
              height={2.4 * s}
              color={EYE}
            />
          ))}

          {/* 더듬이. 3단계부터 끝이 빛난다 */}
          {antennae.map((path, i) => (
            <Path
              key={i}
              path={path}
              style="stroke"
              strokeWidth={1.2 * Math.min(s, 1.6)}
              color={ANTENNA}
            />
          ))}
          {stage >= 3 &&
            [-1, 1].map((d) => (
              <Circle
                key={d}
                cx={x + d * 8 * s}
                cy={y - 26 * s}
                r={1.5 * s}
                color={rgba(LIGHT_RGB, 0.5 + 0.5 * g)}
              />
            ))}

          {/* 4단계: 둘레를 도는 빛 알갱이 5개 */}
          {stage >= 4 &&
            [0, 1, 2, 3, 4].map((i) => (
              <Sparkle key={i} index={i} cx={x} cy={tailY - 6 * s} s={s} t={t} />
            ))}
        </Group>
      </Canvas>
    </View>
  );
}

type WingProps = { cx: number; cy: number; rx: number; ry: number; rotate: number };

/** 가만히 있는 날개 (1단계) */
function Wing({ cx, cy, rx, ry, rotate }: WingProps) {
  return (
    <Group origin={vec(cx, cy)} transform={[{ rotate }]}>
      <WingShape cx={cx} cy={cy} rx={rx} ry={ry} />
    </Group>
  );
}

type FlappingWingProps = Omit<WingProps, 'rotate'> & {
  /** 왼쪽 -1, 오른쪽 1 */
  side: number;
  /** 기본 기울기 (라디안) */
  tilt: number;
  flap: SharedValue<number>;
};

/** 날갯짓하는 날개 (2단계부터) */
function FlappingWing({ cx, cy, rx, ry, side, tilt, flap }: FlappingWingProps) {
  const transform = useDerivedValue(() => [{ rotate: side * (tilt + flap.value) }]);
  return (
    <Group origin={vec(cx, cy)} transform={transform}>
      <WingShape cx={cx} cy={cy} rx={rx} ry={ry} />
    </Group>
  );
}

function WingShape({ cx, cy, rx, ry }: Omit<WingProps, 'rotate'>) {
  return (
    <>
      <Oval x={cx - rx} y={cy - ry} width={rx * 2} height={ry * 2} color={WING_FILL} />
      <Oval
        x={cx - rx}
        y={cy - ry}
        width={rx * 2}
        height={ry * 2}
        style="stroke"
        strokeWidth={1}
        color={WING_LINE}
      />
    </>
  );
}

type SparkleProps = { index: number; cx: number; cy: number; s: number; t: SharedValue<number> };

/** 4단계 둘레를 납작한 원을 그리며 도는 빛 알갱이 */
function Sparkle({ index, cx, cy, s, t }: SparkleProps) {
  const angle = useDerivedValue(() => t.value * 0.6 + (index * Math.PI * 2) / 5);
  const r = 34 * s;
  const x = useDerivedValue(() => cx + Math.cos(angle.value) * r);
  const y = useDerivedValue(() => cy + Math.sin(angle.value) * r * 0.55);
  return <Circle cx={x} cy={y} r={1.6 * s} color={rgba(CORE_RGB, 0.85)} />;
}

const styles = StyleSheet.create({
  frame: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
