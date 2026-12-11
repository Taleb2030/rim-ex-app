// عرض الصورة بملء الشاشة (تكبير بإصبعين على iPhone، والضغط في أي مكان يغلق)
import { Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/lib/theme';

export function ImageViewer({ src, onClose }: { src: string | null; onClose: () => void }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  return (
    <Modal visible={!!src} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={{ flex: 1, backgroundColor: theme.photoBackdrop }}>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ flexGrow: 1 }}
          maximumZoomScale={Platform.OS === 'ios' ? 4 : 1}
          minimumZoomScale={1}
          centerContent
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
        >
          <Pressable onPress={onClose} style={{ flex: 1 }}>
            {src && <Image source={{ uri: src }} style={{ flex: 1 }} contentFit="contain" />}
          </Pressable>
        </ScrollView>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          hitSlop={10}
          style={{ position: 'absolute', top: insets.top + 10, end: 16, width: 44, height: 44, borderRadius: 22, backgroundColor: theme.heroTile, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name="close" size={24} color={theme.white} />
        </Pressable>
      </View>
    </Modal>
  );
}
