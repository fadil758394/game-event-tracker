import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { GameId } from '../types/event';

const ENDGAME_KEY = 'game-event-tracker-mobile-endgame-v1';
const PREFARM_KEY = 'game-event-tracker-mobile-prefarm-v1';

export interface EndgameModeItem {
  id: string;
  gameId: GameId;
  name: string;
  maxStars: number;
  currentStars: number;
  rewardLabel: string;
}

export interface PrefarmItem {
  id: string;
  gameId: GameId;
  characterName: string;
  materialName: string;
  currentCount: number;
  targetCount: number;
}

const DEFAULT_ENDGAME: EndgameModeItem[] = [
  {
    id: 'genshin_abyss',
    gameId: 'genshin',
    name: 'Spiral Abyss',
    maxStars: 36,
    currentStars: 0,
    rewardLabel: '800 Primogem',
  },
  {
    id: 'genshin_theater',
    gameId: 'genshin',
    name: 'Imaginarium Theater',
    maxStars: 10,
    currentStars: 0,
    rewardLabel: '800 Primogem',
  },
  {
    id: 'hsr_moc',
    gameId: 'hsr',
    name: 'Memory of Chaos',
    maxStars: 36,
    currentStars: 0,
    rewardLabel: '800 Stellar Jade',
  },
  {
    id: 'hsr_pf',
    gameId: 'hsr',
    name: 'Pure Fiction',
    maxStars: 12,
    currentStars: 0,
    rewardLabel: '800 Stellar Jade',
  },
  {
    id: 'hsr_as',
    gameId: 'hsr',
    name: 'Apocalyptic Shadow',
    maxStars: 12,
    currentStars: 0,
    rewardLabel: '800 Stellar Jade',
  },
];

const DEFAULT_PREFARM: PrefarmItem[] = [
  {
    id: 'prefarm-demo-1',
    gameId: 'genshin',
    characterName: 'Target 5★ Genshin',
    materialName: 'Boss Material',
    currentCount: 18,
    targetCount: 46,
  },
  {
    id: 'prefarm-demo-2',
    gameId: 'hsr',
    characterName: 'Target 5★ HSR',
    materialName: 'Trace Purple Material',
    currentCount: 42,
    targetCount: 139,
  },
];

export function useEndgamePrefarm() {
  const [endgame, setEndgame] = useState<EndgameModeItem[]>(DEFAULT_ENDGAME);
  const [prefarm, setPrefarm] = useState<PrefarmItem[]>(DEFAULT_PREFARM);

  useEffect(() => {
    let active = true;
    Promise.all([
      AsyncStorage.getItem(ENDGAME_KEY),
      AsyncStorage.getItem(PREFARM_KEY),
    ])
      .then(([rawEndgame, rawPrefarm]) => {
        if (!active) return;
        if (rawEndgame) {
          const parsed = JSON.parse(rawEndgame) as EndgameModeItem[];
          if (Array.isArray(parsed) && parsed.length > 0) setEndgame(parsed);
        }
        if (rawPrefarm) {
          const parsed = JSON.parse(rawPrefarm) as PrefarmItem[];
          if (Array.isArray(parsed)) setPrefarm(parsed);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const stepEndgameStars = useCallback((id: string, delta: number) => {
    setEndgame((prev) => {
      const updated = prev.map((item) => {
        if (item.id !== id) return item;
        const nextStars = Math.max(
          0,
          Math.min(item.maxStars, item.currentStars + delta)
        );
        return { ...item, currentStars: nextStars };
      });
      AsyncStorage.setItem(ENDGAME_KEY, JSON.stringify(updated)).catch(() => {});
      return updated;
    });
  }, []);

  const toggleEndgameFullClear = useCallback((id: string) => {
    setEndgame((prev) => {
      const updated = prev.map((item) => {
        if (item.id !== id) return item;
        const nextStars =
          item.currentStars >= item.maxStars ? 0 : item.maxStars;
        return { ...item, currentStars: nextStars };
      });
      AsyncStorage.setItem(ENDGAME_KEY, JSON.stringify(updated)).catch(() => {});
      return updated;
    });
  }, []);

  const stepPrefarmCount = useCallback((id: string, delta: number) => {
    setPrefarm((prev) => {
      const updated = prev.map((item) => {
        if (item.id !== id) return item;
        const nextCount = Math.max(
          0,
          Math.min(item.targetCount, item.currentCount + delta)
        );
        return { ...item, currentCount: nextCount };
      });
      AsyncStorage.setItem(PREFARM_KEY, JSON.stringify(updated)).catch(() => {});
      return updated;
    });
  }, []);

  const addPrefarmItem = useCallback(
    (
      gameId: GameId,
      characterName: string,
      materialName: string,
      targetCount: number
    ) => {
      const next: PrefarmItem = {
        id: `prefarm-${gameId}-${Date.now()}`,
        gameId,
        characterName: characterName.trim(),
        materialName: materialName.trim() || 'Material',
        currentCount: 0,
        targetCount: Math.max(1, targetCount),
      };
      setPrefarm((prev) => {
        const updated = [next, ...prev];
        AsyncStorage.setItem(PREFARM_KEY, JSON.stringify(updated)).catch(
          () => {}
        );
        return updated;
      });
    },
    []
  );

  const deletePrefarmItem = useCallback((id: string) => {
    setPrefarm((prev) => {
      const updated = prev.filter((i) => i.id !== id);
      AsyncStorage.setItem(PREFARM_KEY, JSON.stringify(updated)).catch(() => {});
      return updated;
    });
  }, []);

  return {
    endgame,
    prefarm,
    stepEndgameStars,
    toggleEndgameFullClear,
    stepPrefarmCount,
    addPrefarmItem,
    deletePrefarmItem,
  };
}
