import type { Href } from 'expo-router';
import type { ReactNode } from 'react';
import { Link } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors } from '../theme';

type Props = {
  title: string;
  links: { label: string; href: Href }[];
  children?: ReactNode;
};

// 화면을 만들기 전 임시 화면. 화면 이동이 되는지만 확인한다.
// 산책 흐름은 이전 화면을 남기지 않으므로 링크는 replace로 이동한다.
export function PlaceholderScreen({ title, links, children }: Props) {
  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>{title}</Text>
      {children}
      <View style={styles.links}>
        {links.map((link) => (
          <Link key={link.label} href={link.href} replace style={styles.link}>
            {link.label}
          </Link>
        ))}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 24,
  },
  title: {
    color: colors.text,
    fontSize: 24,
  },
  links: {
    gap: 16,
  },
  link: {
    color: colors.light,
    fontSize: 18,
    padding: 8,
  },
});
