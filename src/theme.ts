// 화면 명세 "공통 규칙"의 색 (D-011). 이름이 없는 색은 design/prototype.html의 CSS 변수를 따른다.
export const colors = {
  background: '#101830',
  /** 물가 배경의 땅 (홈·결과 화면의 대사와 버튼 뒤, D-042)과 그 투명한 색 */
  ground: 'rgb(12, 19, 40)',
  groundClear: 'rgba(12, 19, 40, 0)',
  light: '#D8F26A',
  /** 빛 색 버튼 위 글자 (prototype --glow-ink) */
  lightInk: '#1A2204',
  text: '#F2F2F2',
  /** 보조 글자 (prototype --muted) */
  muted: '#9CA5C1',
  /** 시트 배경 (prototype --sheet) */
  sheet: '#18203C',
  /** 옅은 버튼 배경 ([홈으로], 선택지) */
  quiet: 'rgba(255, 255, 255, 0.07)',
  /** 진행 막대 바탕 (prototype .bar) */
  track: 'rgba(255, 255, 255, 0.09)',
  /** 테두리 (prototype --line). 알림 시간 안내 말풍선 */
  line: '#27314F',
  /** 시트 뒤 화면을 어둡게 */
  scrim: 'rgba(0, 0, 0, 0.45)',
} as const;

/** 빛 색과 빛 가운데의 밝은 색을 "r, g, b"로 (prototype.html COL). 진하기를 바꿔 가며 그리는 반딧불이·빛 방울에 쓴다 */
export const lightRgb = '216, 242, 106';
export const coreRgb = '246, 255, 214';

/** "r, g, b"와 진하기(0~1로 자름)로 rgba 색 문자열. 애니메이션 쪽(UI 스레드)에서도 부른다 */
export function rgba(rgb: string, alpha: number): string {
  'worklet';
  return `rgba(${rgb}, ${Math.min(1, Math.max(0, alpha))})`;
}
