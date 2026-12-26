// S1 홈에 보여 줄 글. 화면 명세 S1, prototype.html render()와 같다.

import { lightsToNextStage } from './growth';

export type HomeMessage = {
  /** 첫 실행 때만 대사 위에 붙는 한 줄 자기소개. 없으면 null */
  intro: string | null;
  /** 반딧불이 대사 */
  line: string;
  /** 대사 아래 작은 글. 없으면 null */
  sub: string | null;
};

/**
 * 홈에 보여 줄 글.
 * - 오늘 이미 빛을 모았으면 "그래도 또 나가볼까요?"를 붙인다 (산책 버튼은 그대로 둔다)
 * - 첫 실행이면 자기소개를 함께 보여 준다
 * @param line lines.ts의 pickHomeLine으로 고른 대사 (D-040)
 */
export function homeMessage(litToday: boolean, firstRun: boolean, line: string): HomeMessage {
  return {
    intro: firstRun ? '안녕하세요, 저는 밖에 나가야 빛이 나는 반딧불이예요.' : null,
    line,
    sub: litToday ? '그래도 또 나가볼까요?' : null,
  };
}

/** 홈 위쪽 성장 표시. 4단계(빛 30 이상)면 "가장 밝은 모습이에요" (D-028) */
export function homeNextStageText(lights: number): string {
  const left = lightsToNextStage(lights);
  return left === null ? '가장 밝은 모습이에요' : `다음 모습까지 빛 ${left}`;
}
