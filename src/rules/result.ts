// S4 결과 화면의 대사 (화면 명세 S4, prototype.html enterS4·onAnswer와 같음).

import { justReachedMaxStage, lightsToNextStage } from './growth';
import type { FeedbackAnswer, ResultKind } from './light';
import { WALK_GOAL_MINUTES } from './walk';

export type ResultText = { line: string; sub: string };

/**
 * 산책한 날이 오늘이 아니면 (어제 산책에 오늘 답함) "오늘" 대신 "그날"이라고 말한다.
 * 빛은 산책한 날로 세고 홈은 오늘의 빛만 보므로, "오늘의 빛"이라고 하면 어긋난다 (D-024, D-030).
 */
function dayWord(isToday: boolean): string {
  return isToday ? '오늘' : '그날';
}

/**
 * 결과 화면에 들어왔을 때 (답하기 전)
 * @param isToday 산책을 시작한 날이 오늘인지
 */
export function resultText(
  kind: ResultKind,
  minutes: number,
  completed: boolean,
  isToday: boolean,
): ResultText {
  if (kind === 'short') {
    return {
      line: '잠깐 바람 쐰 것도 좋았어요.',
      sub: '빛 방울은 3분부터 맺혀요. 다음엔 조금만 더 걸어봐요.',
    };
  }
  if (kind === 'againToday') {
    return isToday
      ? { line: '오늘 또 나왔네요!', sub: '오늘의 빛은 이미 모았어요.' }
      : { line: '그날 또 나왔었네요!', sub: '그날의 빛은 이미 모았어요.' };
  }
  return completed
    ? { line: `${WALK_GOAL_MINUTES}분 다 걸었어요!`, sub: '빛 방울이 가득 찼어요.' }
    : { line: `${minutes}분 걸었어요!`, sub: '빛 방울이 맺혔어요.' };
}

/**
 * "밖 공기 어땠어요?"에 답한 뒤. 실패 표현은 쓰지 않는다 (D-002)
 * @param isToday 산책을 시작한 날이 오늘인지
 */
export function answerText(
  answer: FeedbackAnswer,
  lightGranted: boolean,
  isToday: boolean,
): ResultText {
  if (answer === 'notOut') {
    return {
      line: '알려줘서 고마워요.',
      sub: '빛 방울은 밖에 나간 날 맺혀요. 다음엔 같이 나가봐요.',
    };
  }
  return {
    line: answer === 'fresh' ? '상쾌했다니 다행이에요!' : '나와준 것만으로도 좋아요.',
    sub: lightGranted
      ? `${dayWord(isToday)}의 빛을 모았어요. 반딧불이가 조금 더 밝아졌어요.`
      : '반딧불이가 신났어요.',
  };
}

/** 질문 선택지. 항상 이 3개, 이 순서 (D-013) */
export const FEEDBACK_OPTIONS: readonly { answer: FeedbackAnswer; label: string }[] = [
  { answer: 'fresh', label: '상쾌했어' },
  { answer: 'meh', label: '그냥 그랬어' },
  { answer: 'notOut', label: '사실 못 나갔어' },
];

/**
 * S5 진행 막대 아래 글 (D-028).
 * 4단계 전에는 "다음 모습까지 빛 N개", 빛 30개에 처음 닿은 날만 "가장 밝은 모습이 되었어요", 그 뒤로는 없음 ("").
 */
export function doneNextStageText(lights: number): string {
  const left = lightsToNextStage(lights);
  if (left !== null) return `다음 모습까지 빛 ${left}개`;
  return justReachedMaxStage(lights) ? '가장 밝은 모습이 되었어요' : '';
}
