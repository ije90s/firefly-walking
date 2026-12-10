import { PlaceholderScreen } from '../src/components/PlaceholderScreen';

// S4 결과
export default function ResultScreen() {
  return (
    <PlaceholderScreen
      title="S4 결과"
      links={[
        { label: '계속 → S5', href: '/done' },
        { label: '홈으로 → S1', href: '/' },
      ]}
    />
  );
}
