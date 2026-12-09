// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

// docs/rn-basics.md 코드 검토 점검 목록 중 기계로 잡을 수 있는 것
const webOnly = '웹 전용 코드입니다. React Native에는 없어서 앱이 멈춥니다 (점검 목록 1).';

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'android/*', 'ios/*'],
  },
  {
    rules: {
      // 1. window, document, localStorage 금지
      'no-restricted-globals': [
        'error',
        { name: 'window', message: webOnly },
        { name: 'document', message: webOnly },
        { name: 'localStorage', message: webOnly },
        { name: 'sessionStorage', message: webOnly },
      ],
      'no-restricted-syntax': [
        'error',
        // 1. <div>, <span> 같은 소문자 HTML 태그 금지
        {
          selector: 'JSXOpeningElement > JSXIdentifier[name=/^[a-z]/]',
          message: `${webOnly} View, Text 같은 React Native 컴포넌트를 쓰세요.`,
        },
      ],
      // 11. react-native의 SafeAreaView는 iOS 전용
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'react-native',
              importNames: ['SafeAreaView'],
              message: 'react-native-safe-area-context의 SafeAreaView를 쓰세요 (점검 목록 11).',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['**/*.test.ts', '**/*.test.tsx'],
    languageOptions: { globals: { jest: 'readonly', describe: 'readonly', it: 'readonly', expect: 'readonly', beforeEach: 'readonly', afterEach: 'readonly' } },
  },
]);
