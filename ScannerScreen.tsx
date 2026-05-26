import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Dimensions,
} from 'react-native';
import { CameraView, useCameraPermissions, useMicrophonePermissions } from 'expo-camera';
import * as VideoThumbnails from 'expo-video-thumbnails';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList, TileData } from './types';

const { width, height } = Dimensions.get('window');

// ─── Config ──────────────────────────────────────────────────────────────────
const FRAME_INTERVAL_SEC = 1.5;   // extract a frame every 1.5 seconds
const CM_PER_SECOND      = 37.5;  // assumes ~37.5 cm/sec phone movement (5 m in ~13 s)

type NavProp = NativeStackNavigationProp<RootStackParamList, 'Scanner'>;

export default function ScannerScreen() {
  const navigation              = useNavigation<NavProp>();
  const [permission, request]   = useCameraPermissions();
  const [micPermission, requestMic] = useMicrophonePermissions();
  const [isRecording, setIsRec] = useState(false);
  const [elapsed, setElapsed]   = useState(0);
  const [isProcessing, setProc] = useState(false);
  const [processingStep, setPS] = useState('');

  const cameraRef   = useRef<CameraView>(null);
  const timerRef    = useRef<ReturnType<typeof setInterval> | null>(null);
  const startRef    = useRef(0);
  const elapsedRef  = useRef(0); // shadow ref so processVideo can read it

  useEffect(() => {
    elapsedRef.current = elapsed;
  }, [elapsed]);

  useEffect(() => () => { timerRef.current && clearInterval(timerRef.current); }, []);

  // ── Recording ──────────────────────────────────────────────────────────────
  const startRecording = async () => {
    if (!cameraRef.current) return;
    setElapsed(0);
    setIsRec(true);
    startRef.current = Date.now();

    timerRef.current = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startRef.current) / 1000));
    }, 500);

    try {
      const video = await cameraRef.current.recordAsync({ maxDuration: 90 });
      if (video?.uri) await processVideo(video.uri);
    } catch (e) {
      console.error('Recording failed:', e);
      cleanupAfterStop();
    }
  };

  const stopRecording = () => {
    cameraRef.current?.stopRecording();
    cleanupAfterStop();
    setProc(true);
    setPS('Reading video…');
  };

  const cleanupAfterStop = () => {
    timerRef.current && clearInterval(timerRef.current);
    timerRef.current = null;
    setIsRec(false);
  };

  // ── Frame extraction ───────────────────────────────────────────────────────
  const processVideo = async (uri: string) => {
    try {
      const durationMs  = Math.max(elapsedRef.current * 1000, 2000);
      const frameCount  = 6; // Extract exactly 6 frames evenly representing the weld seam
      const intervalMs  = durationMs / (frameCount - 1 || 1);
      const tiles: TileData[] = [];

      for (let i = 0; i < frameCount; i++) {
        setPS(`Extracting tile ${i + 1} of ${frameCount}…`);
        // Calculate timestamp for this frame, ensuring it stays slightly before the end of the video
        const timeMs = Math.min(Math.floor(i * intervalMs), durationMs - 100);

        const { uri: thumbUri } = await VideoThumbnails.getThumbnailAsync(uri, {
          time:    timeMs,
          quality: 0.85,
        });

        // Proportional coverage calculation
        const coverageCm = (durationMs / 1000) * CM_PER_SECOND;
        const positionCm = Math.round((i / (frameCount - 1 || 1)) * coverageCm);

        tiles.push({
          id:         `tile_${i}_${Date.now()}`,
          uri:        thumbUri,
          tileIndex:  i,
          positionCm,
          timestamp:  timeMs,
        });
      }

      setProc(false);
      navigation.navigate('TilePreview', {
        tiles,
        inspectionId: `INS-${Date.now()}`,
        videoDuration: elapsedRef.current,
      });
    } catch (e) {
      console.error('Frame extraction failed:', e);
      setProc(false);
      Alert.alert('Processing Error', 'Could not extract frames from the video. Please try again.');
    }
  };

  // ── Helpers ────────────────────────────────────────────────────────────────
  const fmt = (s: number) =>
    `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;

  // ── Render: no permission ──────────────────────────────────────────────────
  if (!permission || !micPermission) return <View style={s.bg} />;

  const handleGrant = async () => {
    const camRes = await request();
    if (camRes.granted) {
      await requestMic();
    }
  };

  if (!permission.granted || !micPermission.granted) {
    return (
      <View style={s.center}>
        <Text style={s.permIcon}>📷</Text>
        <Text style={s.permTitle}>Permissions Required</Text>
        <Text style={s.permSub}>
          WeldScan needs camera and microphone access to record and inspect the weld seam.
        </Text>
        <TouchableOpacity style={s.grantBtn} onPress={handleGrant}>
          <Text style={s.grantBtnText}>GRANT ACCESS</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // ── Render: processing ─────────────────────────────────────────────────────
  if (isProcessing) {
    return (
      <View style={s.center}>
        <View style={s.procRing}>
          <ActivityIndicator size="large" color="#F97316" />
        </View>
        <Text style={s.procTitle}>PROCESSING VIDEO</Text>
        <Text style={s.procStep}>{processingStep}</Text>
        <View style={s.procBar}>
          <View style={s.procBarInner} />
        </View>
      </View>
    );
  }

  // ── Render: camera ─────────────────────────────────────────────────────────
  return (
    <View style={s.container}>
      <CameraView
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        facing="back"
        mode="video"
        mute={true}
      />

      {/* Overlay gradient top */}
      <View style={s.topOverlay} />

      {/* Header */}
      <View style={s.header}>
        <View style={s.headerLeft}>
          <View style={s.logoMark} />
          <Text style={s.headerTitle}>WELDSCAN</Text>
        </View>
        {isRecording && (
          <View style={s.recBadge}>
            <View style={s.recDot} />
            <Text style={s.recTime}>{fmt(elapsed)}</Text>
          </View>
        )}
      </View>

      {/* Crosshair guide */}
      <View style={s.guideContainer} pointerEvents="none">
        <View style={s.guideLineH} />
        <View style={s.guideCornerTL} />
        <View style={s.guideCornerTR} />
        <View style={s.guideCornerBL} />
        <View style={s.guideCornerBR} />
        <Text style={s.guideLabel}>ALIGN WELD SEAM WITH LINE</Text>
      </View>

      {/* Bottom overlay + controls */}
      <View style={s.bottomOverlay} />
      <View style={s.controls}>
        <Text style={s.hint}>
          {isRecording
            ? '▸ Move slowly along the full length of the weld'
            : 'Position camera along weld seam, then record'}
        </Text>

        <View style={s.btnRow}>
          {!isRecording ? (
            <TouchableOpacity style={s.recordBtn} onPress={startRecording} activeOpacity={0.8}>
              <View style={s.recordBtnInner} />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={s.stopBtn} onPress={stopRecording} activeOpacity={0.8}>
              <View style={s.stopBtnInner} />
            </TouchableOpacity>
          )}
        </View>

        <Text style={s.subHint}>
          {isRecording ? `${elapsed}s recorded` : 'Tap to start'}
        </Text>
      </View>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const ORANGE  = '#F97316';
const DARK    = '#0A0A0A';
const SURFACE = '#141414';

const s = StyleSheet.create({
  bg:        { flex: 1, backgroundColor: DARK },
  container: { flex: 1, backgroundColor: '#000' },
  center:    { flex: 1, backgroundColor: DARK, alignItems: 'center', justifyContent: 'center', padding: 32 },

  // Permission
  permIcon:     { fontSize: 48, marginBottom: 16 },
  permTitle:    { color: '#FFF', fontSize: 22, fontWeight: '700', letterSpacing: 1, marginBottom: 12 },
  permSub:      { color: '#888', fontSize: 14, textAlign: 'center', lineHeight: 22, marginBottom: 32 },
  grantBtn:     { backgroundColor: ORANGE, paddingHorizontal: 40, paddingVertical: 14, borderRadius: 4 },
  grantBtnText: { color: '#FFF', fontSize: 13, fontWeight: '800', letterSpacing: 2 },

  // Processing
  procRing:      { width: 80, height: 80, borderRadius: 40, borderWidth: 1, borderColor: '#333', alignItems: 'center', justifyContent: 'center', marginBottom: 28 },
  procTitle:     { color: '#FFF', fontSize: 16, fontWeight: '700', letterSpacing: 3, marginBottom: 10 },
  procStep:      { color: ORANGE, fontSize: 13, letterSpacing: 1, marginBottom: 32 },
  procBar:       { width: 200, height: 2, backgroundColor: '#222', borderRadius: 1 },
  procBarInner:  { width: '60%', height: 2, backgroundColor: ORANGE, borderRadius: 1 },

  // Overlays
  topOverlay:    { position: 'absolute', top: 0, left: 0, right: 0, height: 140, backgroundColor: 'rgba(0,0,0,0.55)' },
  bottomOverlay: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 200, backgroundColor: 'rgba(0,0,0,0.65)' },

  // Header
  header:      { paddingTop: 54, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerLeft:  { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logoMark:    { width: 10, height: 10, backgroundColor: ORANGE, transform: [{ rotate: '45deg' }] },
  headerTitle: { color: '#FFF', fontSize: 15, fontWeight: '800', letterSpacing: 4 },
  recBadge:    { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: 'rgba(239,68,68,0.2)', borderWidth: 1, borderColor: '#EF4444', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 3 },
  recDot:      { width: 8, height: 8, borderRadius: 4, backgroundColor: '#EF4444' },
  recTime:     { color: '#FFF', fontSize: 14, fontWeight: '700', letterSpacing: 2, fontVariant: ['tabular-nums'] },

  // Guide
  guideContainer: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  guideLineH:     { width: width * 0.75, height: 1.5, backgroundColor: 'rgba(249,115,22,0.7)' },
  guideLabel:     { position: 'absolute', top: '60%', color: 'rgba(249,115,22,0.8)', fontSize: 10, fontWeight: '700', letterSpacing: 2 },
  guideCornerTL:  { position: 'absolute', top: '30%', left: '12%', width: 20, height: 20, borderTopWidth: 2, borderLeftWidth: 2, borderColor: 'rgba(249,115,22,0.5)' },
  guideCornerTR:  { position: 'absolute', top: '30%', right: '12%', width: 20, height: 20, borderTopWidth: 2, borderRightWidth: 2, borderColor: 'rgba(249,115,22,0.5)' },
  guideCornerBL:  { position: 'absolute', bottom: '30%', left: '12%', width: 20, height: 20, borderBottomWidth: 2, borderLeftWidth: 2, borderColor: 'rgba(249,115,22,0.5)' },
  guideCornerBR:  { position: 'absolute', bottom: '30%', right: '12%', width: 20, height: 20, borderBottomWidth: 2, borderRightWidth: 2, borderColor: 'rgba(249,115,22,0.5)' },

  // Controls
  controls: { position: 'absolute', bottom: 0, left: 0, right: 0, alignItems: 'center', paddingBottom: 48, paddingHorizontal: 24 },
  hint:     { color: 'rgba(255,255,255,0.7)', fontSize: 13, textAlign: 'center', marginBottom: 28, letterSpacing: 0.3, lineHeight: 20 },
  subHint:  { color: 'rgba(255,255,255,0.4)', fontSize: 11, marginTop: 16, letterSpacing: 1 },
  btnRow:   { alignItems: 'center' },

  // Record button
  recordBtn:      { width: 76, height: 76, borderRadius: 38, borderWidth: 3, borderColor: '#FFF', alignItems: 'center', justifyContent: 'center' },
  recordBtnInner: { width: 58, height: 58, borderRadius: 29, backgroundColor: '#EF4444' },

  // Stop button
  stopBtn:      { width: 76, height: 76, borderRadius: 38, borderWidth: 3, borderColor: ORANGE, alignItems: 'center', justifyContent: 'center' },
  stopBtnInner: { width: 28, height: 28, borderRadius: 3, backgroundColor: ORANGE },
});