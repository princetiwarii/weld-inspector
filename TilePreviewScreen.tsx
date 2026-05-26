import React, { useState } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  Dimensions,
  Modal,
  Alert,
  SafeAreaView,
} from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList, TileData } from './types';

const { width } = Dimensions.get('window');
const TILE_GAP   = 10;
const NUM_COLS   = 3;
const TILE_SIZE  = (width - 24 * 2 - TILE_GAP * (NUM_COLS - 1)) / NUM_COLS;

type NavProp   = NativeStackNavigationProp<RootStackParamList, 'TilePreview'>;
type RouteProp_ = RouteProp<RootStackParamList, 'TilePreview'>;

export default function TilePreviewScreen() {
  const navigation             = useNavigation<NavProp>();
  const route                  = useRoute<RouteProp_>();
  const { tiles: init, inspectionId, videoDuration } = route.params;

  const [tiles, setTiles]         = useState<TileData[]>(init);
  const [preview, setPreview]     = useState<TileData | null>(null);
  const [deleteMode, setDeleteMode] = useState(false);

  // ── Delete tile ──────────────────────────────────────────────────────────
  const deleteTile = (tile: TileData) => {
    setTiles(t => t.filter(x => x.id !== tile.id));
  };

  // ── Submit ───────────────────────────────────────────────────────────────
  const handleSubmit = () => {
    if (tiles.length === 0) {
      Alert.alert('No Tiles', 'You have removed all tiles. Please re-record the seam.');
      return;
    }
    navigation.navigate('UploadStatus', { tiles, inspectionId });
  };

  // ── Render tile card ─────────────────────────────────────────────────────
  const renderTile = ({ item, index }: { item: TileData; index: number }) => (
    <View style={s.tileWrapper}>
      <TouchableOpacity
        style={s.tile}
        activeOpacity={0.8}
        onPress={() => deleteMode ? deleteTile(item) : setPreview(item)}
        onLongPress={() => { setDeleteMode(true); deleteTile(item); }}
      >
        <Image source={{ uri: item.uri }} style={s.tileImg} resizeMode="cover" />

        {/* Position badge */}
        <View style={s.tileBadge}>
          <Text style={s.tileBadgeText}>{item.positionCm}cm</Text>
        </View>

        {/* Index label */}
        <View style={s.tileIndex}>
          <Text style={s.tileIndexText}>{item.tileIndex + 1}</Text>
        </View>

        {/* Delete overlay */}
        {deleteMode && (
          <View style={s.deleteOverlay}>
            <Text style={s.deleteIcon}>✕</Text>
          </View>
        )}
      </TouchableOpacity>
    </View>
  );

  return (
    <SafeAreaView style={s.container}>
      {/* ── Header ── */}
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()}>
          <Text style={s.backText}>‹ BACK</Text>
        </TouchableOpacity>
        <View style={s.headerCenter}>
          <Text style={s.headerTitle}>TILE PREVIEW</Text>
          <Text style={s.headerSub}>{inspectionId}</Text>
        </View>
        <TouchableOpacity
          style={[s.modeBtn, deleteMode && s.modeBtnActive]}
          onPress={() => setDeleteMode(v => !v)}
        >
          <Text style={[s.modeBtnText, deleteMode && s.modeBtnTextActive]}>
            {deleteMode ? 'DONE' : 'EDIT'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* ── Stats bar ── */}
      <View style={s.statsBar}>
        <View style={s.stat}>
          <Text style={s.statValue}>{tiles.length}</Text>
          <Text style={s.statLabel}>TILES</Text>
        </View>
        <View style={s.statDivider} />
        <View style={s.stat}>
          <Text style={s.statValue}>{videoDuration}s</Text>
          <Text style={s.statLabel}>DURATION</Text>
        </View>
        <View style={s.statDivider} />
        <View style={s.stat}>
          <Text style={s.statValue}>
            {tiles.length > 0 ? `${tiles[tiles.length - 1].positionCm}cm` : '0cm'}
          </Text>
          <Text style={s.statLabel}>COVERAGE</Text>
        </View>
        <View style={s.statDivider} />
        <View style={s.stat}>
          <Text style={s.statValue}>{init.length - tiles.length}</Text>
          <Text style={s.statLabel}>REMOVED</Text>
        </View>
      </View>

      {deleteMode && (
        <View style={s.deleteBanner}>
          <Text style={s.deleteBannerText}>
            ✕  TAP A TILE TO REMOVE IT
          </Text>
        </View>
      )}

      {/* ── Tile grid ── */}
      {tiles.length === 0 ? (
        <View style={s.empty}>
          <Text style={s.emptyIcon}>⬜</Text>
          <Text style={s.emptyText}>All tiles removed</Text>
          <TouchableOpacity style={s.retakeBtn} onPress={() => navigation.goBack()}>
            <Text style={s.retakeBtnText}>RE-RECORD SEAM</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={tiles}
          keyExtractor={t => t.id}
          renderItem={renderTile}
          numColumns={NUM_COLS}
          contentContainerStyle={s.grid}
          columnWrapperStyle={s.gridRow}
          showsVerticalScrollIndicator={false}
        />
      )}

      {/* ── Submit footer ── */}
      <View style={s.footer}>
        <View style={s.footerInfo}>
          <Text style={s.footerInfoText}>{tiles.length} tiles ready to upload</Text>
        </View>
        <TouchableOpacity
          style={[s.submitBtn, tiles.length === 0 && s.submitBtnDisabled]}
          onPress={handleSubmit}
          activeOpacity={0.85}
          disabled={tiles.length === 0}
        >
          <Text style={s.submitBtnText}>SUBMIT TO BACKEND</Text>
          <Text style={s.submitArrow}>→</Text>
        </TouchableOpacity>
      </View>

      {/* ── Full-screen tile preview modal ── */}
      <Modal
        visible={!!preview}
        transparent
        animationType="fade"
        onRequestClose={() => setPreview(null)}
      >
        <View style={s.modalBg}>
          <TouchableOpacity style={StyleSheet.absoluteFill} onPress={() => setPreview(null)} />
          {preview && (
            <View style={s.modalCard}>
              <Image source={{ uri: preview.uri }} style={s.modalImg} resizeMode="contain" />
              <View style={s.modalInfo}>
                <Text style={s.modalTitle}>TILE {preview.tileIndex + 1}</Text>
                <Text style={s.modalMeta}>Position: {preview.positionCm} cm  ·  t = {(preview.timestamp / 1000).toFixed(1)}s</Text>
              </View>
              <View style={s.modalActions}>
                <TouchableOpacity
                  style={s.modalDeleteBtn}
                  onPress={() => { if (preview) { setPreview(null); deleteTile(preview); } }}
                >
                  <Text style={s.modalDeleteText}>REMOVE TILE</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.modalCloseBtn} onPress={() => setPreview(null)}>
                  <Text style={s.modalCloseText}>CLOSE</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
      </Modal>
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
  header:       { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 14, borderBottomWidth: 1, borderColor: BORDER },
  backBtn:      { paddingVertical: 6, paddingRight: 12, minWidth: 60 },
  backText:     { color: ORANGE, fontSize: 13, fontWeight: '700', letterSpacing: 1 },
  headerCenter: { flex: 1, alignItems: 'center' },
  headerTitle:  { color: '#FFF', fontSize: 14, fontWeight: '800', letterSpacing: 3 },
  headerSub:    { color: '#555', fontSize: 10, letterSpacing: 1, marginTop: 2 },
  modeBtn:      { borderWidth: 1, borderColor: '#444', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 3, minWidth: 60, alignItems: 'center' },
  modeBtnActive:      { borderColor: '#EF4444', backgroundColor: 'rgba(239,68,68,0.1)' },
  modeBtnText:        { color: '#888', fontSize: 11, fontWeight: '700', letterSpacing: 1.5 },
  modeBtnTextActive:  { color: '#EF4444' },

  // Stats
  statsBar:    { flexDirection: 'row', paddingVertical: 14, paddingHorizontal: 20, backgroundColor: SURFACE, borderBottomWidth: 1, borderColor: BORDER },
  stat:        { flex: 1, alignItems: 'center' },
  statValue:   { color: ORANGE, fontSize: 17, fontWeight: '800', letterSpacing: 0.5 },
  statLabel:   { color: '#555', fontSize: 9, fontWeight: '600', letterSpacing: 1.5, marginTop: 2 },
  statDivider: { width: 1, backgroundColor: BORDER, marginVertical: 2 },

  // Delete banner
  deleteBanner:     { backgroundColor: 'rgba(239,68,68,0.1)', borderBottomWidth: 1, borderColor: 'rgba(239,68,68,0.3)', paddingVertical: 9 },
  deleteBannerText: { color: '#EF4444', fontSize: 11, fontWeight: '700', letterSpacing: 2, textAlign: 'center' },

  // Grid
  grid:    { padding: 24, paddingBottom: 40 },
  gridRow: { gap: TILE_GAP, marginBottom: TILE_GAP },

  // Tile
  tileWrapper: {},
  tile:        { width: TILE_SIZE, height: TILE_SIZE * 1.2, borderRadius: 4, overflow: 'hidden', backgroundColor: '#1A1A1A', borderWidth: 1, borderColor: BORDER },
  tileImg:     { width: '100%', height: '100%' },
  tileBadge:   { position: 'absolute', bottom: 4, left: 4, backgroundColor: 'rgba(0,0,0,0.75)', paddingHorizontal: 5, paddingVertical: 2, borderRadius: 2 },
  tileBadgeText: { color: ORANGE, fontSize: 9, fontWeight: '700', letterSpacing: 0.5 },
  tileIndex:   { position: 'absolute', top: 4, right: 4, backgroundColor: 'rgba(0,0,0,0.6)', width: 18, height: 18, borderRadius: 2, alignItems: 'center', justifyContent: 'center' },
  tileIndexText: { color: '#FFF', fontSize: 9, fontWeight: '800' },
  deleteOverlay: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(239,68,68,0.4)', alignItems: 'center', justifyContent: 'center' },
  deleteIcon:    { color: '#FFF', fontSize: 28, fontWeight: '900' },

  // Empty
  empty:       { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 80 },
  emptyIcon:   { fontSize: 48, marginBottom: 14 },
  emptyText:   { color: '#555', fontSize: 15, marginBottom: 28, letterSpacing: 0.5 },
  retakeBtn:       { borderWidth: 1, borderColor: ORANGE, paddingHorizontal: 28, paddingVertical: 12, borderRadius: 3 },
  retakeBtnText:   { color: ORANGE, fontSize: 12, fontWeight: '700', letterSpacing: 2 },

  // Footer
  footer:          { borderTopWidth: 1, borderColor: BORDER, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 30, backgroundColor: SURFACE },
  footerInfo:      { marginBottom: 12 },
  footerInfoText:  { color: '#555', fontSize: 11, letterSpacing: 0.5 },
  submitBtn:       { backgroundColor: ORANGE, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 16, borderRadius: 4, gap: 10 },
  submitBtnDisabled: { backgroundColor: '#333' },
  submitBtnText:   { color: '#FFF', fontSize: 13, fontWeight: '800', letterSpacing: 2.5 },
  submitArrow:     { color: '#FFF', fontSize: 18, fontWeight: '300' },

  // Modal
  modalBg:         { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  modalCard:       { width: '100%', backgroundColor: SURFACE, borderRadius: 6, overflow: 'hidden', borderWidth: 1, borderColor: BORDER },
  modalImg:        { width: '100%', height: 280, backgroundColor: '#111' },
  modalInfo:       { padding: 16, borderBottomWidth: 1, borderColor: BORDER },
  modalTitle:      { color: '#FFF', fontSize: 16, fontWeight: '800', letterSpacing: 2, marginBottom: 4 },
  modalMeta:       { color: '#666', fontSize: 12, letterSpacing: 0.3 },
  modalActions:    { flexDirection: 'row' },
  modalDeleteBtn:  { flex: 1, paddingVertical: 16, alignItems: 'center', borderRightWidth: 1, borderColor: BORDER, backgroundColor: 'rgba(239,68,68,0.08)' },
  modalDeleteText: { color: '#EF4444', fontSize: 12, fontWeight: '700', letterSpacing: 1.5 },
  modalCloseBtn:   { flex: 1, paddingVertical: 16, alignItems: 'center' },
  modalCloseText:  { color: '#888', fontSize: 12, fontWeight: '700', letterSpacing: 1.5 },
});