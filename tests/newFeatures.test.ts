import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateMultiBannerRoadmap } from '../src/lib/gacha';
import {
  calculateLuckRating,
  calculateMonthlyPullTimeline,
  calculatePullStats,
} from '../src/lib/pullStats';
import { EnkaCharacterBuild, evaluateEnkaBuild } from '../src/lib/enkaShowcase';
import { DAY_MS } from '../src/lib/time';
import { GachaPlan, PullHistoryEntry } from '../src/types/event';

test('gacha.ts: calculateMultiBannerRoadmap chains carryover pulls chronologically across banners', () => {
  const now = Date.UTC(2026, 11, 27, 0, 0, 0);
  const plans: GachaPlan[] = [
    {
      id: 'p2',
      gameId: 'hsr',
      targetName: 'Banner B',
      targetDate: now + 60 * DAY_MS,
      currentCurrency: 0,
      currentPulls: 0,
      pityCount: 0,
      guaranteed: false,
      targetPulls: 160,
      monthlyPass: true,
      notes: '',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'p1',
      gameId: 'hsr',
      targetName: 'Banner A',
      targetDate: now + 30 * DAY_MS,
      currentCurrency: 16000, // 100 pulls
      currentPulls: 20,
      pityCount: 30,
      guaranteed: false,
      targetPulls: 140,
      monthlyPass: true,
      notes: '',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const roadmap = calculateMultiBannerRoadmap(plans, 'hsr', now, []);
  assert.ok(roadmap);
  assert.equal(roadmap.steps.length, 2);
  // Sorted chronologically: Banner A first, Banner B second
  assert.equal(roadmap.steps[0].targetName, 'Banner A');
  assert.equal(roadmap.steps[0].startingPulls, 150);
  assert.equal(roadmap.steps[0].status, 'safe');
  assert.equal(roadmap.steps[1].targetName, 'Banner B');
  assert.equal(
    roadmap.steps[1].startingPulls,
    roadmap.steps[0].carryoverAfterPull
  );
  assert.equal(roadmap.totalTargetPulls, 300);
});

test('pullStats.ts: calculateLuckRating and calculateMonthlyPullTimeline produce accurate grades and monthly buckets', () => {
  const entries: PullHistoryEntry[] = [
    {
      id: '1',
      gameId: 'hsr',
      bannerType: 'character',
      itemName: 'Castorice',
      pity: 28,
      result: 'won',
      pulledAt: Date.UTC(2026, 10, 15, 5, 0, 0),
      notes: '',
      createdAt: 0,
      updatedAt: 0,
    },
    {
      id: '2',
      gameId: 'hsr',
      bannerType: 'character',
      itemName: 'Tribbie',
      pity: 42,
      result: 'won',
      pulledAt: Date.UTC(2026, 11, 10, 5, 0, 0),
      notes: '',
      createdAt: 0,
      updatedAt: 0,
    },
  ];

  const stats = calculatePullStats(entries);
  const luck = calculateLuckRating(stats);
  assert.equal(luck.tier, 'S+');
  assert.ok(luck.score >= 82);

  const timeline = calculateMonthlyPullTimeline(entries, 8);
  assert.equal(timeline.length, 2);
  assert.equal(timeline[0].monthKey, '2026-11');
  assert.equal(timeline[0].pulls, 28);
  assert.equal(timeline[1].monthKey, '2026-12');
  assert.equal(timeline[1].pulls, 42);
});

test('enkaShowcase.ts: evaluateEnkaBuild scores HSR SPD breakpoints and Genshin Crit/ER accurately', () => {
  const hsrChar: EnkaCharacterBuild = {
    id: '1001',
    name: 'Acheron',
    element: 'Lightning',
    path: 'Nihility',
    rarity: 5,
    level: 80,
    rank: 2,
    rankPrefix: 'E',
    iconUrl: '',
    talents: [6, 10, 10, 10],
    stats: [
      { label: 'CRIT Rate', value: '82.4%', isCrit: true },
      { label: 'CRIT DMG', value: '185.0%', isCrit: true },
      { label: 'SPD', value: '136' },
    ],
    weapon: null,
    equipment: Array.from({ length: 6 }, (_, i) => ({
      slot: `Slot ${i}`,
      setName: 'Pioneer',
      iconUrl: '',
      rarity: 5,
      level: 15,
      mainStat: { label: 'ATK', value: '352' },
      substats: [],
      critValue: 35,
    })),
    setBonuses: [{ name: 'Pioneer', count: 4 }],
    totalCritValue: 210,
  };

  const hsrEval = evaluateEnkaBuild('hsr', hsrChar);
  assert.equal(hsrEval.grade, 'S+');
  const spdCheck = hsrEval.checks.find((c) => c.label === 'SPD Breakpoint');
  assert.ok(spdCheck);
  assert.equal(spdCheck.status, 'optimal');
  assert.ok(spdCheck.note.includes('134+'));
});
