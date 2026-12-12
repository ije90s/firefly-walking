// [그만하기] 확인 대사 (화면 명세 S3). 3분 전·후 풀에서 무작위로 고르고, 직전 문구는 다시 고르지 않는다.
// 3분 뒤 문구에는 "빛을 모았다"는 표현을 쓰지 않는다 (빛은 응답 뒤 지급, D-012).

import { LIGHT_MIN_MINUTES, minutesToNextMark } from './walk';

export type StopLineId = 'B1' | 'B2' | 'B3' | 'B4' | 'B5' | 'A1' | 'A2' | 'A3' | 'A4' | 'A5';

type StopLineTemplate = { id: StopLineId; text: string };

const BEFORE: readonly StopLineTemplate[] = [
  { id: 'B1', text: '{N}분만 더 걸으면 빛 방울이 맺혀요.' },
  { id: 'B2', text: '빛 방울이 맺히기까지 {N}분 남았어요. 조금만 더 가볼까요?' },
  { id: 'B3', text: '저 아직 바깥 구경 중이에요. {N}분만 더요!' },
  { id: 'B4', text: '같이 걸으니까 좋아요. {N}분만 더 가요.' },
  { id: 'B5', text: '조금만 더 가면 빛 방울이 생겨요. 같이 가볼까요?' },
];

const AFTER: readonly StopLineTemplate[] = [
  { id: 'A1', text: '빛 방울은 벌써 맺혔어요. {N}분 더 걸으면 가득 차요.' },
  { id: 'A2', text: '여기까지도 충분히 잘했어요. {N}분만 더 가볼까요?' },
  { id: 'A3', text: '오늘도 나와줘서 고마워요. {N}분만 더 같이 걸어요.' },
  { id: 'A4', text: '제 빛이 점점 차오르고 있어요. {N}분만 더요!' },
  { id: 'A5', text: '그만해도 괜찮아요. 그래도 {N}분만 더 걸어볼래요?' },
];

export type StopLine = { id: StopLineId; text: string };

/**
 * 확인 대사를 고른다.
 * @param elapsedMinutes 걸은 분 (소수 포함)
 * @param lastId 직전에 보여 준 대사 ID. 같은 것은 고르지 않는다
 * @param random 0 이상 1 미만의 수. 테스트에서 값을 정해 넣는다
 */
export function pickStopLine(
  elapsedMinutes: number,
  lastId: StopLineId | null,
  random: number = Math.random(),
): StopLine {
  const pool = (elapsedMinutes < LIGHT_MIN_MINUTES ? BEFORE : AFTER).filter(
    (line) => line.id !== lastId,
  );
  const picked = pool[Math.min(pool.length - 1, Math.floor(random * pool.length))];
  return {
    id: picked.id,
    text: picked.text.replace('{N}', String(minutesToNextMark(elapsedMinutes))),
  };
}
