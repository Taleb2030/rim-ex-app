// إطار صفحة عادي: عنوان + محتوى قابل للتمرير، داخل الحواف الآمنة
import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui';
import { useTheme } from '@/lib/theme';

export function Screen({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  const theme = useTheme();
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 }}>
        <AppText variant="title">{title}</AppText>
        {right}
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, gap: 16 }}>{children}</ScrollView>
    </SafeAreaView>
  );
}

export function ComingSoon() {
  const theme = useTheme();
  return <AppText color={theme.muted} style={{ textAlign: 'center', marginTop: 40 }}>…</AppText>;
}
