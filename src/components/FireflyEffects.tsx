import {
  Canvas,
  Circle,
  PaintStyle,
  Picture,
  RadialGradient,
  type SkCanvas,
  type SkPaint,
  TileMode,
  Skia,
  vec,
} from '@shopify/react-native-skia';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import { type SharedValue, useDerivedValue } from 'react-native-reanimated';

import { type Crumb, crumbAlpha } from '../rules/fireflyReaction';
import {
  absorbFlight,
  BURST_RINGS,
  BURST_SPARKS,
  burstGlow,
  burstRing,
  burstSpark,
} from '../rules/lightDrop';
import { coreRgb, lightRgb, rgba } from '../theme';

// 반딧불이 둘레의 빛 효과 (D-041). 잠깐 나타났다 사라지고, 터치를 받지 않는다.
// 개수가 많은 알갱이는 하나하나 컴포넌트로 만들지 않고 프레임마다 그림(Picture) 한 장에 모아 그린다.

/** 빛 알갱이를 그리는 붓. soft는 가장자리로 갈수록 사라지는 번짐(반지름 1), core는 밝은 가운데 */
type Brush = { soft: SkPaint; core: SkPaint };

/** Picture를 그릴 때 쓰는 도구. 컴포넌트마다 한 번만 만든다 */
export function useBrush() {
  const [brush] = useState(() => {
    const soft = Skia.Paint();
    soft.setShader(
      Skia.Shader.MakeRadialGradient(
        vec(0, 0),
        1,
        [Skia.Color(rgba(lightRgb, 0.6)), Skia.Color(rgba(lightRgb, 0.2)), Skia.Color(rgba(lightRgb, 0))],
        [0, 0.5, 1],
        TileMode.Clamp,
      ),
    );
    const core = Skia.Paint();
    core.setAntiAlias(true);
    core.setColor(Skia.Color(rgba(coreRgb, 1)));
    return { recorder: Skia.PictureRecorder(), paint: { soft, core } };
  });
  return brush;
}

/** 빛 알갱이 하나: 부드러운 번짐과 밝은 가운데 */
export function drawGlowDot(
  canvas: SkCanvas,
  paint: Brush,
  x: number,
  y: number,
  r: number,
  alpha: number,
) {
  'worklet';
  if (alpha <= 0) return;
  const a = Math.min(1, alpha);
  canvas.save();
  canvas.translate(x, y);
  canvas.scale(r * 3.5, r * 3.5);
  paint.soft.setAlphaf(a);
  canvas.drawCircle(0, 0, 1, paint.soft);
  canvas.restore();
  paint.core.setAlphaf(a);
  canvas.drawCircle(x, y, r, paint.core);
}

/** 화면을 채우는 빛의 반지름 (dp) */
const BURST_RADIUS = 330;

/**
 * 반딧불이가 남기는 빛 발자국과, 빛 방울을 흡수하는 순간 퍼지는 빛.
 * 부모(반딧불이 칸) 가운데를 기준으로 화면 크기만큼 그린다.
 *
 * 그림판을 반응할 때 새로 만들면 뜨는 데 시간이 걸려 앞부분이 보이지 않는다.
 * 그래서 처음부터 빈 채로 깔아 두고, 반응할 때는 값(SharedValue)만 바꾼다. 값이 그대로면 다시 그리지 않는다.
 */
export function FireflyEffects({
  crumbs,
  trailMs,
  burstMs,
  tail,
}: {
  crumbs: SharedValue<Crumb[]>;
  /** 발자국을 남기는 반응이 시작된 뒤 지난 시간 (ms) */
  trailMs: SharedValue<number>;
  /** 빛 방울이 닿은 뒤 지난 시간 (ms) */
  burstMs: SharedValue<number>;
  /** 부모 가운데에서 꽁무니까지 (dp) */
  tail: { x: number; y: number };
}) {
  const { width, height } = useWindowDimensions();
  const cx = width / 2;
  const cy = height / 2;
  const { recorder, paint } = useBrush();
  const [ringPaint] = useState(() => {
    const stroke = Skia.Paint();
    stroke.setAntiAlias(true);
    stroke.setStyle(PaintStyle.Stroke);
    stroke.setColor(Skia.Color(rgba(lightRgb, 1)));
    return stroke;
  });

  const glow = useDerivedValue(() => {
    const a = burstGlow(burstMs.get());
    return [rgba(lightRgb, a), rgba(lightRgb, a * 0.35), rgba(lightRgb, 0)];
  });
  const picture = useDerivedValue(() => {
    const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, width, height));
    const now = trailMs.get();
    for (const crumb of crumbs.get()) {
      const age = now - crumb.at;
      const y = cy + crumb.y + (Math.max(0, age) / 1000) * crumb.fall;
      drawGlowDot(canvas, paint, cx + crumb.x, y, crumb.r, crumbAlpha(age));
    }
    const ms = burstMs.get();
    for (const ring of BURST_RINGS) {
      const { radius, width: lineWidth, alpha } = burstRing(ms, ring);
      if (alpha <= 0) continue;
      ringPaint.setStrokeWidth(lineWidth);
      ringPaint.setAlphaf(alpha);
      canvas.drawCircle(cx + tail.x, cy + tail.y, radius, ringPaint);
    }
    for (let i = 0; i < BURST_SPARKS; i++) {
      const spark = burstSpark(ms, i);
      drawGlowDot(canvas, paint, cx + tail.x + spark.x, cy + tail.y + spark.y, spark.r, spark.alpha);
    }
    return recorder.finishRecordingAsPicture();
  });

  const c = vec(cx + tail.x, cy + tail.y);
  return (
    <Canvas pointerEvents="none" style={[styles.effect, centered(width, height)]}>
      <Circle c={c} r={BURST_RADIUS}>
        <RadialGradient c={c} r={BURST_RADIUS} colors={glow} positions={[0, 0.45, 1]} />
      </Circle>
      <Picture picture={picture} />
    </Canvas>
  );
}

const TAIL_W = 200;
const TAIL_H = 320;

/**
 * 반딧불이에게 날아가는 빛 방울 뒤에 남는 꼬리. 방울이 기다리던 자리의 가운데를 기준으로 그린다.
 * flight는 날아가기 진행 (0~1. 0과 1에서는 아무것도 없다), (dx, dy)는 도착할 꽁무니까지의 거리 (dp).
 * FireflyEffects처럼 방울이 기다릴 때부터 미리 깔아 둔다
 */
export function LightDropTail({ flight, dx, dy }: { flight: SharedValue<number>; dx: number; dy: number }) {
  const { recorder, paint } = useBrush();
  const picture = useDerivedValue(() => {
    const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, TAIL_W, TAIL_H));
    const p = flight.get();
    if (p > 0 && p < 1) {
      for (let i = 6; i > 0; i--) {
        const past = p - i * 0.04;
        if (past <= 0) continue;
        const { travel, sway, scale } = absorbFlight(past);
        const x = TAIL_W / 2 + travel * dx + sway;
        drawGlowDot(canvas, paint, x, TAIL_H / 2 + travel * dy, (6 - i * 0.7) * scale, 0.55 * (1 - i / 7));
      }
    }
    return recorder.finishRecordingAsPicture();
  });
  return (
    <Canvas pointerEvents="none" style={[styles.effect, centered(TAIL_W, TAIL_H)]}>
      <Picture picture={picture} />
    </Canvas>
  );
}

/** 부모 가운데에 놓기 */
const centered = (width: number, height: number) => ({
  width,
  height,
  marginLeft: -width / 2,
  marginTop: -height / 2,
});

const styles = StyleSheet.create({
  effect: {
    position: 'absolute',
    left: '50%',
    top: '50%',
  },
});
