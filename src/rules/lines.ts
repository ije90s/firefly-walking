// 반딧불이 대사 풀 (화면 명세 "대사 풀", D-040). 무작위로 고르고 직전 대사는 피한다.
// 문구는 기획 내용이다. 바꾸려면 화면 명세와 함께 고친다.
// [그만하기] 확인 대사는 분석 이벤트에 ID를 남기므로 stopLine.ts에 따로 있다.

import type { FeedbackAnswer } from './light';

export type Line<Id extends string = string> = { id: Id; text: string };

/** 홈: 오늘 빛을 모으기 전. 첫 대사(H1)는 첫 실행과 읽기 실패 때도 쓴다 */
export const HOME_LINES: readonly Line[] = [
  { id: 'H1', text: '10분만 같이 걸을래요?' },
  { id: 'H2', text: '바깥 공기가 궁금해요. 같이 가볼래요?' },
  { id: 'H3', text: '멀리 안 가도 괜찮아요. 10분만요.' },
  { id: 'H4', text: '집 앞 한 바퀴만 돌아볼까요?' },
  { id: 'H5', text: '천천히 걸어도 좋아요. 제가 같이 있을게요.' },
  { id: 'H6', text: '신발만 신으면 반은 온 거예요.' },
  { id: 'H7', text: '와줘서 반가워요. 잠깐 나가볼까요?' },
  { id: 'H8', text: '오늘은 어느 길로 가볼까요?' },
];

/** 홈: 오늘 빛을 모은 뒤 */
export const HOME_LIT_LINES: readonly Line[] = [
  { id: 'L1', text: '오늘 충분히 빛났어요.' },
  { id: 'L2', text: '오늘 같이 걸어서 좋았어요.' },
  { id: 'L3', text: '덕분에 오늘 반짝반짝해요.' },
  { id: 'L4', text: '오늘 모은 빛, 참 따뜻해요.' },
];

/**
 * 매일 리마인드. 무작위가 아니라 요일마다 하나씩, 일요일부터 토요일 순서.
 * 알림 문구는 예약할 때 정해지므로 요일별로 예약해야 앱을 열지 않아도 매일 달라진다.
 * 시간을 바꿀 수 있고(D-020) 이미 걸은 날에도 오므로(D-017) "점심", "아직"은 쓰지 않는다.
 */
export const REMINDER_LINES: readonly Line[] = [
  { id: 'R1', text: '반딧불이가 바깥 공기가 궁금하대요' },
  { id: 'R2', text: '잠깐 바람 쐬러 갈래요?' },
  { id: 'R3', text: '10분만 같이 걸을 사람을 찾고 있어요' },
  { id: 'R4', text: '저 나갈 준비 됐어요. 같이 갈래요?' },
  { id: 'R5', text: '앉아 있느라 고생했어요. 잠깐 걸을까요?' },
  { id: 'R6', text: '집 앞까지만 나가봐도 좋아요' },
  { id: 'R7', text: '같이 걷고 싶어서 불러봤어요' },
];

/** [나중에] 30분 뒤 다시 알림 */
export const LATER_LINES: readonly Line[] = [
  { id: 'T1', text: '지금은 어때요? 10분만!' },
  { id: 'T2', text: '다시 왔어요. 이제 같이 나가볼까요?' },
];

/**
 * "밖 공기 어땠어요?"에 답한 뒤. "사실 못 나갔어"는 하나로 고정한다.
 * 다음 날 답할 수도 있으므로(D-030) "오늘"은 쓰지 않는다.
 */
export const ANSWER_LINES: Record<FeedbackAnswer, readonly Line[]> = {
  fresh: [
    { id: 'F1', text: '상쾌했다니 다행이에요!' },
    { id: 'F2', text: '저도 기분이 좋아졌어요!' },
    { id: 'F3', text: '같이 걷길 잘했어요!' },
  ],
  meh: [
    { id: 'M1', text: '나와준 것만으로도 좋아요.' },
    { id: 'M2', text: '그런 날도 있죠. 같이 걸어서 좋았어요.' },
    { id: 'M3', text: '솔직하게 말해줘서 고마워요.' },
  ],
  notOut: [{ id: 'N1', text: '알려줘서 고마워요.' }],
};

/**
 * 풀에서 하나를 고른다.
 * @param lastId 직전에 보여 준 대사 ID. 같은 것은 고르지 않는다 (풀에 하나뿐이면 그것)
 * @param random 0 이상 1 미만의 수. 테스트에서 값을 정해 넣는다
 */
export function pickLine<Id extends string>(
  pool: readonly Line<Id>[],
  lastId: string | null,
  random: number = Math.random(),
): Line<Id> {
  const others = pool.filter((line) => line.id !== lastId);
  const candidates = others.length > 0 ? others : pool;
  return candidates[Math.min(candidates.length - 1, Math.floor(random * candidates.length))];
}

/** 홈 대사를 고른다. 첫 실행은 자기소개와 이어지도록 항상 H1 */
export function pickHomeLine(
  litToday: boolean,
  firstRun: boolean,
  lastId: string | null,
  random?: number,
): Line {
  if (firstRun && !litToday) return HOME_LINES[0];
  return pickLine(litToday ? HOME_LIT_LINES : HOME_LINES, lastId, random);
}
