import { LightDrop } from '../src/components/LightDrop';
import { PlaceholderScreen } from '../src/components/PlaceholderScreen';

// S3 산책 중
// 임시: 빛 방울을 3분(30%) 상태로 보여 준다. S3를 만들 때 걸은 시간으로 바꾼다.
export default function WalkScreen() {
  return (
    <PlaceholderScreen title="S3 산책 중" links={[{ label: '그만하기 → S4', href: '/result' }]}>
      <LightDrop progress={0.3} />
    </PlaceholderScreen>
  );
}
