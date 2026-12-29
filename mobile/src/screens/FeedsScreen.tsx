import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  Camera,
  ExternalLink,
  Globe,
  Newspaper,
  PlayCircle,
  RefreshCw,
  Share2,
} from 'lucide-react-native';
import { API_BASE_URL } from '../lib/firebase';
import { GAME_ORDER, GAMES } from '../lib/games';
import { formatWibDateTime } from '../lib/time';
import {
  GameId,
  OfficialNewsItem,
  XPostItem,
  YoutubeVideoItem,
} from '../types/event';

type FeedSource = 'news' | 'youtube' | 'x' | 'instagram' | 'facebook';

interface InstagramApiItem {
  id: string;
  gameId: GameId;
  handle?: string;
  authorName?: string;
  caption?: string;
  url: string;
  imageUrl?: string | null;
  publishedAt?: string | null;
}

interface FacebookApiItem {
  id: string;
  gameId: GameId;
  pageName?: string;
  text?: string;
  url: string;
  imageUrl?: string | null;
  publishedAt?: string | null;
}

interface UnifiedFeedItem {
  id: string;
  gameId: GameId;
  title: string;
  subtitle?: string;
  url: string;
  imageUrl?: string;
  badge: string;
  timestampMs?: number;
}

const FEED_SOURCES: Array<{ key: FeedSource; label: string }> = [
  { key: 'news', label: 'Berita' },
  { key: 'youtube', label: 'YouTube' },
  { key: 'x', label: 'X JP' },
  { key: 'instagram', label: 'Instagram' },
  { key: 'facebook', label: 'Facebook' },
];

export function FeedsScreen() {
  const [source, setSource] = useState<FeedSource>('news');
  const [selectedGame, setSelectedGame] = useState<GameId | 'all'>('all');
  const [items, setItems] = useState<UnifiedFeedItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchFeed = useCallback(
    async (targetSource: FeedSource, isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const endpointMap: Record<FeedSource, string> = {
          news: '/api/news',
          youtube: '/api/youtube-feed',
          x: '/api/x-feed',
          instagram: '/api/instagram-feed',
          facebook: '/api/facebook-feed',
        };

        const res = await fetch(`${API_BASE_URL}${endpointMap[targetSource]}`);
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const json = await res.json();

        if (targetSource === 'news') {
          const raw: OfficialNewsItem[] = Array.isArray(json.items)
            ? json.items
            : [];
          setItems(
            raw.map((n) => ({
              id: `news-${n.gameId}-${n.id}`,
              gameId: n.gameId,
              title: n.title,
              subtitle: n.summary,
              url: n.url,
              imageUrl: n.imageUrl,
              badge: n.sourceLabel || n.category.toUpperCase(),
              timestampMs: n.publishedAt,
            }))
          );
        } else if (targetSource === 'youtube') {
          const raw: YoutubeVideoItem[] = Array.isArray(json.items)
            ? json.items
            : [];
          setItems(
            raw.map((v) => ({
              id: `yt-${v.gameId}-${v.id}`,
              gameId: v.gameId,
              title: v.title,
              subtitle: v.channelTitle,
              url: v.url,
              imageUrl: v.thumbnailUrl,
              badge: v.duration ? `YouTube • ${v.duration}` : 'YouTube',
              timestampMs: v.publishedAt ? Date.parse(v.publishedAt) : undefined,
            }))
          );
        } else if (targetSource === 'x') {
          const raw: XPostItem[] = Array.isArray(json.items) ? json.items : [];
          setItems(
            raw.map((p) => ({
              id: `x-${p.gameId}-${p.id}`,
              gameId: p.gameId,
              title: p.text,
              subtitle: p.authorHandle ? `@${p.authorHandle}` : undefined,
              url: p.url,
              imageUrl: p.mediaUrl,
              badge: 'X Official',
              timestampMs: p.publishedAt ? Date.parse(p.publishedAt) : undefined,
            }))
          );
        } else if (targetSource === 'instagram') {
          const raw: InstagramApiItem[] = Array.isArray(json.items)
            ? json.items
            : [];
          setItems(
            raw.map((ig) => ({
              id: `ig-${ig.gameId}-${ig.id}`,
              gameId: ig.gameId,
              title: ig.caption || ig.authorName || 'Instagram Post',
              subtitle: ig.handle ? `@${ig.handle}` : ig.authorName,
              url: ig.url,
              imageUrl: ig.imageUrl || undefined,
              badge: 'Instagram',
              timestampMs: ig.publishedAt
                ? Date.parse(ig.publishedAt)
                : undefined,
            }))
          );
        } else {
          const raw: FacebookApiItem[] = Array.isArray(json.items)
            ? json.items
            : [];
          setItems(
            raw.map((fb) => ({
              id: `fb-${fb.gameId}-${fb.id}`,
              gameId: fb.gameId,
              title: fb.text || fb.pageName || 'Facebook Post',
              subtitle: fb.pageName,
              url: fb.url,
              imageUrl: fb.imageUrl || undefined,
              badge: 'Facebook ID',
              timestampMs: fb.publishedAt
                ? Date.parse(fb.publishedAt)
                : undefined,
            }))
          );
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? `Gagal memuat feed (${err.message}). Tarik ke bawah untuk coba lagi.`
            : 'Gagal memuat feed.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  useEffect(() => {
    fetchFeed(source);
  }, [source, fetchFeed]);

  const filteredItems = useMemo(() => {
    if (selectedGame === 'all') return items;
    return items.filter((item) => item.gameId === selectedGame);
  }, [items, selectedGame]);

  const renderSourceIcon = (key: FeedSource, active: boolean) => {
    const color = active ? '#090b10' : '#94a3b8';
    switch (key) {
      case 'news':
        return <Newspaper size={14} color={color} />;
      case 'youtube':
        return <PlayCircle size={14} color={color} />;
      case 'x':
        return <Share2 size={14} color={color} />;
      case 'instagram':
        return <Camera size={14} color={color} />;
      case 'facebook':
        return <Globe size={14} color={color} />;
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.sourceScroll}
        contentContainerStyle={styles.sourceContent}
      >
        {FEED_SOURCES.map((s) => {
          const active = source === s.key;
          return (
            <Pressable
              key={s.key}
              onPress={() => setSource(s.key)}
              style={[styles.sourceTab, active && styles.sourceTabActive]}
            >
              {renderSourceIcon(s.key, active)}
              <Text
                style={[
                  styles.sourceTabText,
                  active && styles.sourceTabTextActive,
                ]}
              >
                {s.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterBar}
        contentContainerStyle={styles.filterContent}
      >
        <Pressable
          onPress={() => setSelectedGame('all')}
          style={[
            styles.filterChip,
            selectedGame === 'all' && styles.filterChipActive,
          ]}
        >
          <Text
            style={[
              styles.filterChipText,
              selectedGame === 'all' && styles.filterChipTextActive,
            ]}
          >
            Semua
          </Text>
        </Pressable>
        {GAME_ORDER.map((gid) => {
          const g = GAMES[gid];
          const active = selectedGame === gid;
          return (
            <Pressable
              key={gid}
              onPress={() => setSelectedGame(gid)}
              style={[
                styles.filterChip,
                active && {
                  backgroundColor: g.accentBg,
                  borderColor: g.accentHex,
                },
              ]}
            >
              <View style={[styles.dot, { backgroundColor: g.accentHex }]} />
              <Text
                style={[
                  styles.filterChipText,
                  active && { color: g.accentHex, fontWeight: '700' },
                ]}
              >
                {g.shortName}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#38bdf8" />
          <Text style={styles.loadingText}>Memuat feed dari server...</Text>
        </View>
      ) : error ? (
        <View style={styles.centerBox}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable
            onPress={() => fetchFeed(source)}
            style={styles.retryBtn}
          >
            <RefreshCw size={14} color="#090b10" />
            <Text style={styles.retryBtnText}>Coba Lagi</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={filteredItems}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchFeed(source, true)}
              tintColor="#38bdf8"
            />
          }
          renderItem={({ item }) => {
            const game = GAMES[item.gameId] || GAMES.genshin;
            return (
              <Pressable
                onPress={() => Linking.openURL(item.url).catch(() => {})}
                style={[styles.card, { borderLeftColor: game.accentHex }]}
              >
                {item.imageUrl ? (
                  <Image
                    source={{ uri: item.imageUrl }}
                    style={styles.thumbnail}
                    resizeMode="cover"
                  />
                ) : null}

                <View style={styles.cardBody}>
                  <View style={styles.cardMetaRow}>
                    <Text style={[styles.gameTag, { color: game.accentHex }]}>
                      {game.shortName}
                    </Text>
                    <Text style={styles.badgeText}>{item.badge}</Text>
                  </View>

                  <Text style={styles.title} numberOfLines={3}>
                    {item.title}
                  </Text>

                  {item.subtitle ? (
                    <Text style={styles.subtitle} numberOfLines={2}>
                      {item.subtitle}
                    </Text>
                  ) : null}

                  <View style={styles.footerRow}>
                    <Text style={styles.timeText}>
                      {item.timestampMs && Number.isFinite(item.timestampMs)
                        ? formatWibDateTime(item.timestampMs)
                        : 'Terbaru'}
                    </Text>
                    <View style={styles.openRow}>
                      <ExternalLink size={12} color="#38bdf8" />
                      <Text style={styles.openText}>Buka</Text>
                    </View>
                  </View>
                </View>
              </Pressable>
            );
          }}
          ListEmptyComponent={
            <View style={styles.centerBox}>
              <Text style={styles.loadingText}>
                Belum ada item feed untuk filter ini.
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  sourceScroll: { maxHeight: 44, marginBottom: 8 },
  sourceContent: { paddingHorizontal: 16, gap: 8, alignItems: 'center' },
  sourceTab: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#111622',
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  sourceTabActive: {
    backgroundColor: '#38bdf8',
    borderColor: '#38bdf8',
  },
  sourceTabText: { color: '#94a3b8', fontSize: 12, fontWeight: '700' },
  sourceTabTextActive: { color: '#090b10' },
  filterBar: { maxHeight: 42, marginBottom: 8 },
  filterContent: { paddingHorizontal: 16, gap: 8, alignItems: 'center' },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#1e293b',
    backgroundColor: '#111622',
  },
  filterChipActive: {
    borderColor: '#38bdf8',
    backgroundColor: 'rgba(56, 189, 248, 0.16)',
  },
  filterChipText: { color: '#94a3b8', fontSize: 12, fontWeight: '600' },
  filterChipTextActive: { color: '#e0f2fe' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 12,
  },
  loadingText: { color: '#94a3b8', fontSize: 13, textAlign: 'center' },
  errorText: { color: '#fb7185', fontSize: 13, textAlign: 'center' },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#38bdf8',
  },
  retryBtnText: { color: '#090b10', fontSize: 13, fontWeight: '700' },
  listContent: { paddingHorizontal: 16, paddingBottom: 24, gap: 12 },
  card: {
    backgroundColor: '#111622',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1e293b',
    borderLeftWidth: 4,
    overflow: 'hidden',
  },
  thumbnail: {
    width: '100%',
    height: 150,
    backgroundColor: '#0d111a',
  },
  cardBody: { padding: 14, gap: 6 },
  cardMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  gameTag: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  badgeText: { color: '#94a3b8', fontSize: 11, fontWeight: '600' },
  title: { color: '#f8fafc', fontSize: 14, fontWeight: '700', lineHeight: 20 },
  subtitle: { color: '#94a3b8', fontSize: 12, lineHeight: 17 },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  timeText: { color: '#64748b', fontSize: 11 },
  openRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  openText: { color: '#38bdf8', fontSize: 11, fontWeight: '700' },
});
