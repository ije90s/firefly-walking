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
} as const;
