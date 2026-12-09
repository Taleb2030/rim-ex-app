// مكوّنات المحادثة (02 §6.2): الفقاعة، مشغّل الصوت، شريط الكتابة.
// لا يوجد خيار حذف أو تعديل إطلاقاً.
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  ActivityIndicator, Animated, PanResponder, Pressable, StyleSheet, Text, TextInput, View, type GestureResponderEvent,
} from 'react-native';
import { isRTL } from '@/i18n';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import {
  RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder,
} from 'expo-audio';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Num, useErrorText } from '@/components/ui';
import { FadeIn } from '@/components/FadeIn';
import { AppError } from '@/lib/api';
import { useLoop, useReducedMotion } from '@/lib/motion';
import { fmtClock, fmtTime } from '@/lib/format';
import { textDir } from '@/lib/textDir';
import { useTheme } from '@/lib/theme';
import type { Message } from '@/lib/types';
import { MAX_IMAGE_BYTES, MAX_VOICE_BYTES, MAX_VOICE_SECONDS, compressImage, fileSize, openSettings, pickImages, type LocalFile } from '@/services/media';

export type LocalState = { status: 'sending' | 'failed'; file?: LocalFile; uploaded?: boolean };
export type ChatMessage = Message & { local?: LocalState };

/** اتجاه نص بعينه، وإلا اتجاه الواجهة */
function dirOf(text: string | null | undefined): 'rtl' | 'ltr' {
  return textDir(text ?? '') ?? (isRTL() ? 'rtl' : 'ltr');
}
/** في React Native تنقلب left/right مع RTL، فنحسب المحاذاة الصحيحة لبداية النص */
function alignFor(dir: 'rtl' | 'ltr') {
  return (dir === 'rtl') === isRTL() ? 'left' : 'right';
}
/**
 * حقل الكتابة (TextInput) لا يقلب left/right مع اتجاه الواجهة: هي جهات فعلية على الشاشة.
 * فالعربية تبدأ من اليمين والإنجليزية من اليسار مهما كانت لغة الواجهة.
 */
function inputAlign(dir: 'rtl' | 'ltr') {
  return dir === 'rtl' ? 'right' : 'left';
}

/** الوقت الحالي وزمن التسجيل (دوال خارج المكوّن، تُستدعى من معالجات الأحداث فقط) */
const now = () => Date.now();
const secondsSince = (start: number) => (now() - start) / 1000;
/** رسالة وصلت/أُرسلت للتو؟ (تظهر بحركة، والقديمة تظهر مباشرة عند التمرير) */
const isFresh = (m: ChatMessage) => !!m.local || now() - new Date(m.created_at).getTime() < 4000;

/** ألوان فقاعتي (زمردية بنص أبيض) وفقاعة الطرف الآخر */
const MINE = { fg: '#ffffff', meta: '#d6f4e3', quoteBg: 'rgba(255,255,255,0.16)', quoteName: '#ffe07a', quoteText: 'rgba(255,255,255,0.92)' };

export function preview(m: Pick<Message, 'type' | 'body'>, t: (k: string) => string): string {
  if (m.type === 'image') return `📷 ${t('chat.image')}`;
  if (m.type === 'voice') return `🎤 ${t('chat.voice')}`;
  return (m.body ?? '').slice(0, 100);
}

// ───────────── مشغّل الرسالة الصوتية ─────────────

let playbackModeSet = false;
async function playbackMode() {
  if (playbackModeSet) return;
  playbackModeSet = true;
  // يعمل حتى لو كان الهاتف على الصامت، وعبر السماعة الخارجية
  await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }).catch(() => undefined);
}

export function VoicePlayer({ src, duration, mine }: { src?: string; duration: number | null; mine: boolean }) {
  const theme = useTheme();
  const player = useAudioPlayer(src ? { uri: src } : null, { updateInterval: 200 });
  const status = useAudioPlayerStatus(player);
  const [width, setWidth] = useState(1);
  const total = status.duration > 0 ? status.duration : duration || 1;
  const progress = Math.min(1, status.currentTime / total);

  useEffect(() => {
    if (status.didJustFinish) player.seekTo(0).catch(() => undefined);
  }, [status.didJustFinish, player]);

  const toggle = async () => {
    if (!src) return;
    if (status.playing) return player.pause();
    await playbackMode();
    player.play();
  };

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, width: 220, direction: 'ltr' }}>
      <Pressable
        onPress={toggle}
        disabled={!src}
        accessibilityRole="button"
        style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: mine ? '#ffffff' : theme.primary, opacity: src ? 1 : 0.4 }}
      >
        <Ionicons name={status.playing ? 'pause' : 'play'} size={18} color={mine ? '#087a55' : '#fff'} style={status.playing ? undefined : { marginLeft: 2 }} />
      </Pressable>
      <View style={{ flex: 1, gap: 4 }}>
        <Pressable
          onLayout={(e) => setWidth(e.nativeEvent.layout.width || 1)}
          onPress={(e) => { if (status.duration) player.seekTo((e.nativeEvent.locationX / width) * status.duration).catch(() => undefined); }}
          hitSlop={10}
          style={{ height: 5, borderRadius: 3, backgroundColor: mine ? 'rgba(255,255,255,0.3)' : theme.dark ? 'rgba(255,255,255,0.18)' : 'rgba(15,36,33,0.15)' }}
        >
          <View style={{ height: 5, borderRadius: 3, width: `${progress * 100}%`, backgroundColor: mine ? '#ffe07a' : theme.primary }} />
        </Pressable>
        <Num style={{ color: mine ? MINE.meta : theme.chatMeta, fontSize: 11 }}>{fmtClock(status.playing || status.currentTime ? status.currentTime : duration ?? 0)}</Num>
      </View>
    </View>
  );
}

// ───────────── الفقاعة ─────────────

type BubbleProps = {
  m: ChatMessage;
  mine: boolean;
  mediaUrl?: string;
  replied?: ChatMessage;
  repliedName?: string;
  onReply: (m: ChatMessage) => void;
  onJump: (id: string) => void;
  onRetry: (m: ChatMessage) => void;
  onImage: (url: string) => void;
  /** أول رسالة في مجموعة متتالية من نفس الشخص (تأخذ الزاوية المدببة) */
  first?: boolean;
  highlight?: boolean;
};

export function MessageBubble({ m, mine, first = true, mediaUrl, replied, repliedName, onReply, onJump, onRetry, onImage, highlight }: BubbleProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const canReply = !m.local;
  const [dx] = useState(() => new Animated.Value(0));
  const reply = useRef({ m, onReply, canReply });
  useEffect(() => { reply.current = { m, onReply, canReply }; });

  // سحب الفقاعة نحو الأمام (يمين في الإنجليزية، يسار في العربية) ← "رد"
  // المعالجات تقرأ reply.current أثناء السحب فقط، لا أثناء الرسم
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() => {
    const sign = isRTL() ? -1 : 1;
    let fired = false;
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => reply.current.canReply && Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5 && g.dx * sign > 0,
      onPanResponderGrant: () => { fired = false; },
      onPanResponderMove: (_, g) => {
        const forward = Math.max(0, Math.min(g.dx * sign, 80));
        dx.setValue(forward * sign);
        if (forward > 55 && !fired) {
          fired = true;
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
        }
      },
      onPanResponderRelease: () => {
        if (fired) reply.current.onReply(reply.current.m);
        Animated.spring(dx, { toValue: 0, useNativeDriver: true, bounciness: 6 }).start();
      },
      onPanResponderTerminate: () => Animated.spring(dx, { toValue: 0, useNativeDriver: true }).start(),
    });
  });

  // دخول الرسالة الجديدة: تكبر قليلاً من جهة صاحبها وتظهر
  const [appear] = useState(() => new Animated.Value(isFresh(m) ? 0 : 1));
  useEffect(() => {
    Animated.spring(appear, { toValue: 1, friction: 7, tension: 120, useNativeDriver: true }).start();
  }, [appear]);
  const enter = {
    opacity: appear.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 1] }),
    transform: [
      { translateY: appear.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) },
      { scale: appear.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) },
    ],
  };
  const fg = mine ? MINE.fg : theme.foreground;
  const meta = mine ? MINE.meta : theme.chatMeta;

  const bodyDir = dirOf(m.body);
  const cornerStyle = first ? (mine ? { borderTopEndRadius: 6 } : { borderTopStartRadius: 6 }) : null;

  return (
    <Animated.View style={[{ alignItems: mine ? 'flex-end' : 'flex-start', borderRadius: 12, backgroundColor: highlight ? theme.primary + '26' : 'transparent' }, enter]}>
      <Animated.View {...pan.panHandlers} style={{ maxWidth: '82%', transform: [{ translateX: dx }] }}>
        <Pressable
          onLongPress={canReply ? () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined); onReply(m); } : undefined}
          delayLongPress={400}
          style={[
            styles.bubble,
            { backgroundColor: mine ? theme.chatMine : theme.chatTheirs },
            cornerStyle,
            m.local?.status === 'failed' && { borderWidth: 1, borderColor: theme.danger },
          ]}
        >
          {replied && (
            <Pressable onPress={() => onJump(replied.id)} style={[styles.quote, { borderStartColor: mine ? MINE.quoteName : theme.primary, backgroundColor: mine ? MINE.quoteBg : theme.dark ? 'rgba(255,255,255,0.07)' : 'rgba(15,36,33,0.06)' }]}>
              <Text style={{ color: mine ? MINE.quoteName : theme.link, fontWeight: '700', fontSize: 12 }}>{repliedName}</Text>
              <Text numberOfLines={1} style={{ color: mine ? MINE.quoteText : theme.foreground2, fontSize: 12, writingDirection: dirOf(replied.body), textAlign: alignFor(dirOf(replied.body)) }}>{preview(replied, t)}</Text>
            </Pressable>
          )}

          {m.type === 'text' && (
            <Text selectable style={{ color: fg, fontSize: 15.5, lineHeight: 22, writingDirection: bodyDir, textAlign: alignFor(bodyDir) }}>{m.body}</Text>
          )}

          {m.type === 'image' && (
            mediaUrl ? (
              <Pressable onPress={() => onImage(mediaUrl)} style={{ marginHorizontal: -6, marginTop: -2, borderRadius: 14, overflow: 'hidden' }} accessibilityRole="imagebutton" accessibilityLabel={t('chat.image')}>
                <Image source={{ uri: mediaUrl }} style={{ width: 240, height: 260 }} contentFit="cover" transition={150} cachePolicy="memory-disk" />
              </Pressable>
            ) : (
              <View style={{ width: 200, height: 160, borderRadius: 12, backgroundColor: theme.surface2, alignItems: 'center', justifyContent: 'center' }}>
                <ActivityIndicator color={theme.muted} />
              </View>
            )
          )}

          {m.type === 'voice' && <VoicePlayer src={mediaUrl} duration={m.duration_sec} mine={mine} />}

          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4, marginTop: 2 }}>
            {/* "02:30 م": باتجاه الواجهة حتى تقع "م/ص" في مكانها الصحيح بالعربية */}
            <Text style={{ color: meta, fontSize: 11, writingDirection: isRTL() ? 'rtl' : 'ltr' }}>{fmtTime(m.created_at, i18n.language)}</Text>
            {mine && (
              m.local?.status === 'sending' ? <Ionicons name="time-outline" size={13} color={meta} accessibilityLabel={t('chat.sending')} />
                : m.local?.status === 'failed' ? <Ionicons name="alert-circle" size={14} color="#ffd1d1" />
                : m.read_at ? <Ionicons name="checkmark-done" size={15} color="#ffe07a" accessibilityLabel="✓✓" />
                : <Ionicons name="checkmark" size={15} color={meta} accessibilityLabel="✓" />
            )}
          </View>
          {m.local?.status === 'failed' && (
            <Pressable onPress={() => onRetry(m)} style={{ marginTop: 4, borderRadius: 8, backgroundColor: theme.dangerSoft, paddingVertical: 5, alignItems: 'center' }}>
              <Text style={{ color: theme.danger, fontSize: 12, fontWeight: '700' }}>{t('chat.failed')} · {t('chat.retry')}</Text>
            </Pressable>
          )}
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

// ───────────── شريط الكتابة ─────────────

/** يظهر بقفزة ودوران خفيف عند تركيبه (تبادل زر الإرسال والميكروفون) */
function PopIn({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduced) { v.setValue(1); return; }
    Animated.spring(v, { toValue: 1, friction: 5, tension: 170, useNativeDriver: true }).start();
  }, [v, reduced]);
  return (
    <Animated.View
      style={{
        opacity: v.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }),
        transform: [
          { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) },
          { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['-35deg', '0deg'] }) },
        ],
      }}
    >
      {children}
    </Animated.View>
  );
}

/** نقطة التسجيل الحمراء تنبض */
function RecDot() {
  const v = useLoop(550);
  return (
    <Animated.View
      style={{
        width: 10, height: 10, borderRadius: 5, backgroundColor: '#dc2626',
        opacity: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.35] }),
        transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.8] }) }],
      }}
    />
  );
}

type ComposerProps = {
  replyTo: ChatMessage | null;
  replyName: string;
  onCancelReply: () => void;
  onSendText: (text: string) => void;
  onSendImage: (file: LocalFile) => void;
  onSendVoice: (file: LocalFile, durationSec: number) => void;
  onTyping: () => void;
  bottomInset: number;
};

// AAC في ملف m4a: يعمل على iPhone و Android والمتصفحات، ومقبول في التخزين (audio/mp4)
const VOICE_PRESET = { ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, bitRate: 48000 };

export function Composer({ replyTo, replyName, onCancelReply, onSendText, onSendImage, onSendVoice, onTyping, bottomInset }: ComposerProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const errorText = useErrorText();
  const recorder = useAudioRecorder(VOICE_PRESET);
  const [text, setText] = useState('');
  const [attachOpen, setAttachOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [cancelZone, setCancelZone] = useState(false);
  const [notice, setNotice] = useState<{ text: string; settings?: boolean } | null>(null);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const startX = useRef(0);
  const pressed = useRef(false);
  const active = useRef(false); // التسجيل يعمل فعلاً
  const startedAt = useRef(0);
  const cancelRef = useRef(false);
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => {
    clearInterval(timer.current);
    clearTimeout(noticeTimer.current);
    if (active.current) recorder.stop().catch(() => undefined);
  }, [recorder]);
  useEffect(() => { if (replyTo) input.current?.focus(); }, [replyTo]);

  // زر الميكروفون يكبر بنابض أثناء التسجيل بدل القفز المفاجئ
  const reduced = useReducedMotion();
  const [grow] = useState(() => new Animated.Value(1));
  useEffect(() => {
    const to = recording ? 1.25 : 1;
    if (reduced) { grow.setValue(to); return; }
    Animated.spring(grow, { toValue: to, friction: 5, tension: 140, useNativeDriver: true }).start();
  }, [recording, grow, reduced]);

  const flash = (msg: string, settings = false) => {
    setNotice({ text: msg, settings });
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), settings ? 7000 : 4000);
  };
  const flashError = (e: unknown) => {
    const code = e instanceof AppError ? e.code : 'UNKNOWN';
    flash(errorText(e instanceof AppError ? e : 'UNKNOWN'), code === 'CAMERA_DENIED' || code === 'MIC_DENIED');
  };

  const sendText = () => {
    const v = text.trim();
    if (!v) return;
    onSendText(v);
    setText('');
  };

  const pick = async (source: 'camera' | 'gallery') => {
    setAttachOpen(false);
    try {
      const [asset] = await pickImages(source);
      if (!asset) return;
      const img = await compressImage(asset);
      if (img.size > MAX_IMAGE_BYTES) return flash(errorText('IMAGE_TOO_LARGE'));
      onSendImage(img);
    } catch (e) {
      flashError(e);
    }
  };

  const stopRecording = async (send: boolean) => {
    clearInterval(timer.current);
    setRecording(false);
    setCancelZone(false);
    if (!active.current) return;
    active.current = false;
    const seconds = secondsSince(startedAt.current);
    try {
      await recorder.stop();
    } catch {
      /* لا شيء */
    }
    setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
    const uri = recorder.uri;
    if (!send || !uri) return;
    const size = fileSize(uri);
    if (size > MAX_VOICE_BYTES) return flash(errorText('VOICE_TOO_LARGE'));
    onSendVoice({ uri, type: 'audio/mp4', ext: 'm4a', size }, Math.min(MAX_VOICE_SECONDS, Math.max(1, Math.round(seconds))));
  };

  // اضغط مطوّلاً للتسجيل، اترك للإرسال، واسحب نحو البداية للإلغاء. الحد الأقصى دقيقتان.
  const micDown = async (e: GestureResponderEvent) => {
    startX.current = e.nativeEvent.pageX;
    pressed.current = true;
    cancelRef.current = false;
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) throw new AppError('MIC_DENIED');
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
    } catch (err) {
      pressed.current = false;
      return flashError(err instanceof AppError ? err : new AppError('MIC_UNAVAILABLE'));
    }
    // ضغطة سريعة (تُرك الزر قبل بدء التسجيل): لا نسجّل، ونذكّر بالضغط المطوّل
    if (!pressed.current) {
      setAudioModeAsync({ allowsRecording: false }).catch(() => undefined);
      return flash(t('chat.holdToRecord'));
    }
    recorder.record();
    active.current = true;
    startedAt.current = now();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
    setRecording(true);
    setElapsed(0);
    timer.current = setInterval(() => {
      const s = secondsSince(startedAt.current);
      setElapsed(s);
      if (s >= MAX_VOICE_SECONDS) stopRecording(true);
    }, 200);
  };
  const micMove = (e: GestureResponderEvent) => {
    if (!active.current) return;
    const delta = e.nativeEvent.pageX - startX.current;
    const towardStart = isRTL() ? delta : -delta;
    cancelRef.current = towardStart > 80;
    setCancelZone(cancelRef.current);
  };
  const micUp = () => {
    pressed.current = false;
    if (!active.current) return;
    // ضغطة أقل من نصف ثانية: نلغي
    stopRecording(!cancelRef.current && secondsSince(startedAt.current) >= 0.5);
  };

  const textDirection = dirOf(text);
  const hasText = !!text.trim();

  return (
    <View style={{ backgroundColor: theme.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border, paddingHorizontal: 10, paddingTop: 8, paddingBottom: Math.max(bottomInset, 10) }}>
      {notice && (
        <FadeIn key={notice.text} distance={8} style={{ marginBottom: 8, borderRadius: 16, backgroundColor: theme.dangerSoft, paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={{ flex: 1, color: theme.danger, fontSize: 14, writingDirection: isRTL() ? 'rtl' : 'ltr' }}>{notice.text}</Text>
          {notice.settings && (
            <Pressable onPress={openSettings} hitSlop={8}><Text style={{ color: theme.danger, fontWeight: '700' }}>{t('common.openSettings')}</Text></Pressable>
          )}
        </FadeIn>
      )}
      {replyTo && (
        <FadeIn key={replyTo.id} distance={10} style={[styles.replyBar, { backgroundColor: theme.surface, borderStartColor: theme.primary, borderColor: theme.border }]}>
          <Ionicons name="arrow-undo" size={16} color={theme.link} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: theme.link, fontWeight: '700', fontSize: 12, writingDirection: isRTL() ? 'rtl' : 'ltr' }}>{t('chat.replyTo', { name: replyName })}</Text>
            <Text numberOfLines={1} style={{ color: theme.foreground2, fontSize: 12, writingDirection: dirOf(replyTo.body), textAlign: alignFor(dirOf(replyTo.body)) }}>{preview(replyTo, t)}</Text>
          </View>
          <Pressable onPress={onCancelReply} hitSlop={8} accessibilityLabel={t('common.close')} style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.surface2 }}>
            <Ionicons name="close" size={16} color={theme.muted} />
          </Pressable>
        </FadeIn>
      )}
      {attachOpen && !recording && (
        <FadeIn distance={10} style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
          {(['gallery', 'camera'] as const).map((s) => (
            <Pressable key={s} onPress={() => pick(s)} style={({ pressed: p }) => [styles.attachBtn, { backgroundColor: theme.surface, borderColor: theme.border, transform: [{ scale: p ? 0.98 : 1 }] }]}>
              <Ionicons name={s === 'gallery' ? 'images-outline' : 'camera-outline'} size={20} color={theme.link} />
              <Text style={{ color: theme.foreground, fontWeight: '700' }}>{t(`chat.${s}`)}</Text>
            </Pressable>
          ))}
        </FadeIn>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
        {recording ? (
          <View style={[styles.field, { backgroundColor: cancelZone ? theme.dangerSoft : theme.surface, borderColor: cancelZone ? theme.danger : theme.border, alignItems: 'center', paddingHorizontal: 16, gap: 12 }]}>
            <RecDot />
            <Num style={{ color: cancelZone ? theme.danger : theme.foreground2, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{fmtClock(elapsed)}</Num>
            <Text style={{ flex: 1, textAlign: 'center', color: cancelZone ? theme.danger : theme.muted, fontSize: 12 }}>
              {cancelZone ? t('chat.releaseToCancel') : `${isRTL() ? '→' : '←'} ${t('chat.slideToCancel')}`}
            </Text>
          </View>
        ) : (
          <View style={[styles.field, { backgroundColor: theme.surface2, borderColor: theme.border }]}>
            <Pressable
              onPress={() => setAttachOpen((v) => !v)}
              accessibilityLabel={t('chat.gallery')}
              accessibilityState={{ expanded: attachOpen }}
              style={[styles.iconBtn, attachOpen && { backgroundColor: theme.primarySoft }]}
            >
              <Ionicons name="attach" size={24} color={attachOpen ? theme.link : theme.muted} style={{ transform: [{ rotate: '45deg' }] }} />
            </Pressable>
            <TextInput
              ref={input}
              value={text}
              onChangeText={(v) => { setText(v); onTyping(); }}
              placeholder={t('chat.placeholder')}
              placeholderTextColor={theme.muted}
              multiline
              style={{ flex: 1, maxHeight: 128, minHeight: 48, paddingVertical: 13, paddingHorizontal: 4, fontSize: 16, color: theme.foreground, writingDirection: textDirection, textAlign: inputAlign(textDirection) }}
            />
            {!hasText && (
              <Pressable onPress={() => pick('camera')} accessibilityLabel={t('chat.camera')} style={styles.iconBtn}>
                <Ionicons name="camera-outline" size={23} color={theme.muted} />
              </Pressable>
            )}
          </View>
        )}
        {hasText && !recording ? (
          <PopIn key="send">
            <Pressable onPress={sendText} accessibilityRole="button" accessibilityLabel={t('common.send')} style={({ pressed: p }) => [styles.round, { backgroundColor: theme.primary, transform: [{ scale: p ? 0.94 : 1 }] }]}>
              <Ionicons name="send" size={20} color="#fff" style={isRTL() ? { transform: [{ scaleX: -1 }] } : undefined} />
            </Pressable>
          </PopIn>
        ) : (
          <PopIn key="mic">
          <Animated.View
            onStartShouldSetResponder={() => true}
            onResponderTerminationRequest={() => false}
            onResponderGrant={(e) => { void micDown(e); }}
            onResponderMove={micMove}
            onResponderRelease={micUp}
            onResponderTerminate={() => { pressed.current = false; stopRecording(false); }}
            accessible
            accessibilityRole="button"
            accessibilityLabel={t('chat.holdToRecord')}
            style={[styles.round, { backgroundColor: recording ? '#dc2626' : theme.primary, transform: [{ scale: grow }] }]}
          >
            <Ionicons name="mic" size={22} color="#fff" />
          </Animated.View>
          </PopIn>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: {
    borderRadius: 20, paddingHorizontal: 13, paddingTop: 8, paddingBottom: 6,
    shadowColor: '#0e231b', shadowOpacity: 0.06, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 1,
  },
  quote: { borderStartWidth: 3, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6, marginBottom: 6 },
  replyBar: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, borderStartWidth: 3, paddingHorizontal: 12, paddingVertical: 8 },
  attachBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, paddingVertical: 12 },
  field: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'flex-end', borderRadius: 26, borderWidth: 1 },
  iconBtn: { width: 40, height: 40, margin: 4, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  round: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', shadowColor: '#087a55', shadowOpacity: 0.3, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
});
