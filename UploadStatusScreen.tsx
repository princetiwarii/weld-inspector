import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  SafeAreaView,
  Animated,
} from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as FileSystem from 'expo-file-system/legacy';
import { RootStackParamList, TileData } from './types';

type NavProp    = NativeStackNavigationProp<RootStackParamList, 'UploadStatus'>;
type RouteProp_ = RouteProp<RootStackParamList, 'UploadStatus'>;

// ─── Types ────────────────────────────────────────────────────────────────────
type UploadState = 'idle' | 'uploading' | 'success' | 'error';

type TileStatus = {
  tile: TileData;
  state: 'pending' | 'uploading' | 'done' | 'error';
  error?: string;
};

// ─── Config ───────────────────────────────────────────────────────────────────
const BACKEND_URL = 'https://your-api.example.com/api/v1/tiles'; // ← change this

export default function UploadStatusScreen() {
  const navigation            = useNavigation<NavProp>();
  const route                 = useRoute<RouteProp_>();
  const { tiles, inspectionId } = route.params;

  const [uploadState, setUploadState] = useState<UploadState>('idle');
  const [tileStatuses, setTileStatuses] = useState<TileStatus[]>(
    tiles.map(t => ({ tile: t, state: 'pending' }))
  );
  const [currentIndex, setCurrentIndex] = useState(0);
  const [errorMsg, setErrorMsg]         = useState('');
  const [uploadedAt, setUploadedAt]     = useState('');

  const progressAnim = useRef(new Animated.Value(0)).current;

  // Start upload automatically on mount
  useEffect(() => {
    startUpload();
  }, []);

  // Animate progress bar
  useEffect(() => {
    const done  = tileStatuses.filter(t => t.state === 'done').length;
    const pct   = tiles.length > 0 ? done / tiles.length : 0;
    Animated.timing(progressAnim, {
      toValue: pct,
      duration: 300,
      useNativeDriver: false,
    }).start();
  }, [tileStatuses]);

  // ── Upload logic ─────────────────────────────────────────────────────────
  const startUpload = async () => {
    setUploadState('uploading');

    for (let i = 0; i < tiles.length; i++) {
      setCurrentIndex(i);
      updateTileState(i, 'uploading');

      try {
        await uploadSingleTile(tiles[i], inspectionId);
        updateTileState(i, 'done');
      } catch (e: any) {
        updateTileState(i, 'error', e.message || 'Upload failed');
        setUploadState('error');
        setErrorMsg(`Failed on tile ${i + 1}: ${e.message || 'Network error'}`);
        return;
      }
    }

    setUploadState('success');
    setUploadedAt(new Date().toLocaleTimeString());
  };

  const uploadSingleTile = async (tile: TileData, inspId: string): Promise<void> => {
    let localUri = tile.uri;

    // If the image is a remote web URL (from simulated weld inspector runs),
    // download it locally so that the native React Native fetch agent can resolve it.
    if (tile.uri.startsWith('http://') || tile.uri.startsWith('https://')) {
      try {
        const fileExt = tile.uri.split('.').pop()?.split('?')[0] || 'jpg';
        const filename = `sim_tile_${tile.tileIndex}_${Date.now()}.${fileExt}`;
        const downloadResult = await FileSystem.downloadAsync(
          tile.uri,
          FileSystem.cacheDirectory + filename
        );
        localUri = downloadResult.uri;
      } catch (err) {
        console.error('Failed to download remote simulation thumbnail:', err);
        throw new Error('Failed to cache simulation image');
      }
    }

    // Normalize local file URIs for Android native compatibility
    let cleanUri = localUri;
    if (!cleanUri.startsWith('http://') && !cleanUri.startsWith('https://')) {
      if (cleanUri.startsWith('file:/') && !cleanUri.startsWith('file:///')) {
        cleanUri = cleanUri.replace('file:/', 'file:///');
      } else if (cleanUri.startsWith('/')) {
        cleanUri = `file://${cleanUri}`;
      }
    }

    // Use XMLHttpRequest directly instead of fetch to bypass:
    // 1. Expo's WinterCG fetch body parser ("Unsupported FormDataPart implementation")
    // 2. Expo's FileSystem scoped path sandbox restrictions on VideoThumbnails folder
    return new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', BACKEND_URL);

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve();
        } else {
          reject(new Error(`HTTP ${xhr.status}: ${xhr.responseText ? xhr.responseText.slice(0, 60) : ''}`));
        }
      };

      xhr.onerror = () => {
        reject(new Error('Network request failed'));
      };

      const formData = new FormData();
      formData.append('inspection_id', inspId);
      formData.append('tile_index',    tile.tileIndex.toString());
      formData.append('position_cm',   tile.positionCm.toString());
      formData.append('timestamp_ms',  tile.timestamp.toString());
      formData.append('image', {
        uri:  cleanUri,
        name: `tile_${tile.tileIndex}.jpg`,
        type: 'image/jpeg',
      } as any);

      xhr.send(formData);
    });
  };

  const updateTileState = (
    index: number,
    state: TileStatus['state'],
    error?: string,
  ) => {
    setTileStatuses(prev =>
      prev.map((ts, i) => (i === index ? { ...ts, state, error } : ts))
    );
  };

  // ── Progress values ───────────────────────────────────────────────────────
  const doneCount = tileStatuses.filter(t => t.state === 'done').length;
  const pct       = tiles.length > 0 ? Math.round((doneCount / tiles.length) * 100) : 0;

  // ── Icon helpers ──────────────────────────────────────────────────────────
  const stateIcon = (st: TileStatus['state']) => {
    if (st === 'done')     return { symbol: '✓', color: '#22C55E' };
    if (st === 'uploading') return { symbol: '⟳', color: ORANGE };
    if (st === 'error')    return { symbol: '✕', color: '#EF4444' };
    return { symbol: '○', color: '#444' };
  };

  // ─── Render: success ──────────────────────────────────────────────────────
  if (uploadState === 'success') {
    return (
      <SafeAreaView style={s.container}>
        <View style={s.successContainer}>
          {/* Big checkmark */}
          <View style={s.successRing}>
            <View style={s.successRingInner}>
              <Text style={s.successCheck}>✓</Text>
            </View>
          </View>

          <Text style={s.successTitle}>UPLOAD COMPLETE</Text>
          <Text style={s.successSub}>All tiles submitted for AI analysis</Text>

          {/* Summary card */}
          <View style={s.summaryCard}>
            <View style={s.summaryRow}>
              <Text style={s.summaryKey}>INSPECTION ID</Text>
              <Text style={s.summaryVal}>{inspectionId}</Text>
            </View>
            <View style={s.summaryDivider} />
            <View style={s.summaryRow}>
              <Text style={s.summaryKey}>TILES UPLOADED</Text>
              <Text style={s.summaryVal}>{tiles.length}</Text>
            </View>
            <View style={s.summaryDivider} />
            <View style={s.summaryRow}>
              <Text style={s.summaryKey}>COVERAGE</Text>
              <Text style={s.summaryVal}>
                {tiles.length > 0 ? `${tiles[tiles.length - 1].positionCm} cm` : '—'}
              </Text>
            </View>
            <View style={s.summaryDivider} />
            <View style={s.summaryRow}>
              <Text style={s.summaryKey}>SUBMITTED AT</Text>
              <Text style={s.summaryVal}>{uploadedAt}</Text>
            </View>
          </View>

          <Text style={s.successNote}>
            Results will be available in the inspection dashboard once the AI analysis is complete.
          </Text>

          <TouchableOpacity
            style={s.homeBtn}
            onPress={() => navigation.navigate('Scanner')}
            activeOpacity={0.85}
          >
            <Text style={s.homeBtnText}>START NEW INSPECTION</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // ─── Render: upload progress / error ──────────────────────────────────────
  return (
    <SafeAreaView style={s.container}>
      {/* Header */}
      <View style={s.header}>
        <View style={s.headerLeft}>
          <View style={s.logoMark} />
          <Text style={s.headerTitle}>UPLOADING</Text>
        </View>
        <Text style={s.headerSub}>{inspectionId}</Text>
      </View>

      {/* Progress section */}
      <View style={s.progressSection}>
        <View style={s.progressHeader}>
          <Text style={s.progressLabel}>
            {uploadState === 'error' ? 'UPLOAD FAILED' : `UPLOADING TILES`}
          </Text>
          <Text style={s.progressPct}>{pct}%</Text>
        </View>

        {/* Progress bar */}
        <View style={s.progressTrack}>
          <Animated.View
            style={[
              s.progressFill,
              uploadState === 'error' && s.progressFillError,
              {
                width: progressAnim.interpolate({
                  inputRange:  [0, 1],
                  outputRange: ['0%', '100%'],
                }),
              },
            ]}
          />
        </View>

        <Text style={s.progressCount}>
          {doneCount} / {tiles.length} tiles
          {uploadState === 'uploading' && currentIndex < tiles.length &&
            ` · Sending tile ${currentIndex + 1}…`}
        </Text>

        {errorMsg ? (
          <View style={s.errorBanner}>
            <Text style={s.errorBannerText}>{errorMsg}</Text>
            <TouchableOpacity onPress={startUpload} style={s.retryBtn}>
              <Text style={s.retryBtnText}>RETRY</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </View>

      {/* Per-tile log */}
      <ScrollView style={s.log} contentContainerStyle={s.logContent}>
        <Text style={s.logHeader}>TILE LOG</Text>
        {tileStatuses.map((ts, i) => {
          const icon = stateIcon(ts.state);
          return (
            <View key={ts.tile.id} style={s.logRow}>
              <Text style={[s.logIcon, { color: icon.color }]}>{icon.symbol}</Text>
              <View style={s.logInfo}>
                <Text style={s.logTile}>Tile {ts.tile.tileIndex + 1}</Text>
                <Text style={s.logMeta}>{ts.tile.positionCm}cm · t={( ts.tile.timestamp / 1000).toFixed(1)}s</Text>
              </View>
              <Text style={[s.logState, { color: icon.color }]}>
                {ts.state === 'pending'   ? 'PENDING'
                 : ts.state === 'uploading' ? 'SENDING'
                 : ts.state === 'done'      ? 'DONE'
                 : 'ERROR'}
              </Text>
            </View>
          );
        })}
      </ScrollView>

      {/* Footer */}
      {uploadState === 'uploading' && (
        <View style={s.footer}>
          <View style={s.footerDot} />
          <Text style={s.footerText}>Do not close the app during upload</Text>
        </View>
      )}
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const ORANGE  = '#F97316';
const DARK    = '#0A0A0A';
const SURFACE = '#161616';
const BORDER  = '#242424';

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: DARK },

  // Header
  header:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16, borderBottomWidth: 1, borderColor: BORDER },
  headerLeft:  { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logoMark:    { width: 10, height: 10, backgroundColor: ORANGE, transform: [{ rotate: '45deg' }] },
  headerTitle: { color: '#FFF', fontSize: 14, fontWeight: '800', letterSpacing: 3 },
  headerSub:   { color: '#555', fontSize: 11, letterSpacing: 0.5 },

  // Progress
  progressSection: { padding: 24, backgroundColor: SURFACE, borderBottomWidth: 1, borderColor: BORDER },
  progressHeader:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  progressLabel:   { color: '#AAA', fontSize: 11, fontWeight: '700', letterSpacing: 2 },
  progressPct:     { color: ORANGE, fontSize: 22, fontWeight: '800', letterSpacing: 1 },
  progressTrack:   { height: 4, backgroundColor: '#2A2A2A', borderRadius: 2, overflow: 'hidden', marginBottom: 10 },
  progressFill:    { height: '100%', backgroundColor: ORANGE, borderRadius: 2 },
  progressFillError: { backgroundColor: '#EF4444' },
  progressCount:   { color: '#666', fontSize: 12, letterSpacing: 0.3 },

  // Error banner
  errorBanner:     { marginTop: 16, backgroundColor: 'rgba(239,68,68,0.1)', borderWidth: 1, borderColor: 'rgba(239,68,68,0.3)', borderRadius: 4, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  errorBannerText: { flex: 1, color: '#FFA0A0', fontSize: 12, lineHeight: 18 },
  retryBtn:        { backgroundColor: '#EF4444', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 3 },
  retryBtnText:    { color: '#FFF', fontSize: 11, fontWeight: '800', letterSpacing: 1.5 },

  // Log
  log:        { flex: 1 },
  logContent: { padding: 20 },
  logHeader:  { color: '#444', fontSize: 10, fontWeight: '700', letterSpacing: 2.5, marginBottom: 12 },
  logRow:     { flexDirection: 'row', alignItems: 'center', paddingVertical: 11, borderBottomWidth: 1, borderColor: '#1A1A1A', gap: 12 },
  logIcon:    { fontSize: 16, width: 20, textAlign: 'center', fontWeight: '800' },
  logInfo:    { flex: 1 },
  logTile:    { color: '#CCC', fontSize: 13, fontWeight: '600' },
  logMeta:    { color: '#555', fontSize: 11, marginTop: 2, letterSpacing: 0.3 },
  logState:   { fontSize: 10, fontWeight: '700', letterSpacing: 1.5 },

  // Footer
  footer:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 16, borderTopWidth: 1, borderColor: BORDER },
  footerDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: ORANGE },
  footerText: { color: '#555', fontSize: 11, letterSpacing: 0.5 },

  // ── Success screen
  successContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  successRing:      { width: 100, height: 100, borderRadius: 50, borderWidth: 2, borderColor: '#22C55E', alignItems: 'center', justifyContent: 'center', marginBottom: 28 },
  successRingInner: { width: 78, height: 78, borderRadius: 39, backgroundColor: 'rgba(34,197,94,0.12)', alignItems: 'center', justifyContent: 'center' },
  successCheck:     { color: '#22C55E', fontSize: 36, fontWeight: '300' },
  successTitle:     { color: '#FFF', fontSize: 20, fontWeight: '800', letterSpacing: 3, marginBottom: 8 },
  successSub:       { color: '#666', fontSize: 13, letterSpacing: 0.5, marginBottom: 36, textAlign: 'center' },

  summaryCard:    { width: '100%', backgroundColor: SURFACE, borderRadius: 6, borderWidth: 1, borderColor: BORDER, marginBottom: 28 },
  summaryRow:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14 },
  summaryDivider: { height: 1, backgroundColor: BORDER },
  summaryKey:     { color: '#555', fontSize: 10, fontWeight: '700', letterSpacing: 1.5 },
  summaryVal:     { color: '#FFF', fontSize: 13, fontWeight: '700', letterSpacing: 0.5 },

  successNote: { color: '#555', fontSize: 12, textAlign: 'center', lineHeight: 20, marginBottom: 40, paddingHorizontal: 8 },

  homeBtn:     { backgroundColor: ORANGE, paddingHorizontal: 36, paddingVertical: 16, borderRadius: 4, width: '100%', alignItems: 'center' },
  homeBtnText: { color: '#FFF', fontSize: 13, fontWeight: '800', letterSpacing: 2.5 },
});