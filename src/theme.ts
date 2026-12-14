// 화면 명세 "공통 규칙"의 색 (D-011). 이름이 없는 색은 design/prototype.html의 CSS 변수를 따른다.
export const colors = {
  background: '#101830',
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
