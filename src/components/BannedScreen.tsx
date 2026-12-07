// شاشة الحظر (A13): لا شيء غير الرسالة وزر الخروج
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthProvider';
import { AppText, Button } from '@/components/ui';
import { useTheme } from '@/lib/theme';

export function BannedScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { signOut } = useAuth();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background, justifyContent: 'center', padding: 24 }}>
      <View style={{ alignItems: 'center', gap: 12 }}>
        <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: theme.dangerSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="ban" size={36} color={theme.danger} />
        </View>
        <AppText variant="title" style={{ textAlign: 'center' }}>{t('banned.title')}</AppText>
        <AppText color={theme.foreground2} style={{ textAlign: 'center' }}>{t('banned.text')}</AppText>
        <Button title={t('profile.signOut')} icon="log-out-outline" onPress={signOut} style={{ marginTop: 12, alignSelf: 'stretch' }} />
      </View>
    </SafeAreaView>
  );
}
