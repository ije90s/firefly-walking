import { PlaceholderScreen } from '../src/components/PlaceholderScreen';

// S1 홈. S2 산책 시작 안내는 별도 화면이 아니라 이 화면 위 시트다 (D-022).
export default function HomeScreen() {
  return <PlaceholderScreen title="S1 홈" links={[{ label: '지금 나가기 → S3', href: '/walk' }]} />;
}
