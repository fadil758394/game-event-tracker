import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEnkaProfileUrl,
  calculateCritValue,
  fetchEnkaShowcase,
  mapEnkaHttpError,
  normalizeGenshinEnkaPayload,
  normalizeHsrEnkaPayload,
  validateEnkaUid,
} from '../src/lib/enkaShowcase';

test('enkaShowcase: validateEnkaUid, buildEnkaProfileUrl, and calculateCritValue work cleanly', () => {
  assert.equal(validateEnkaUid('836988877'), '836988877');
  assert.equal(validateEnkaUid(' 800001234 '), '800001234');
  assert.equal(validateEnkaUid('12345'), null);
  assert.equal(validateEnkaUid('abc836988877'), null);
  assert.equal(buildEnkaProfileUrl('genshin', '836988877'), 'https://enka.network/u/836988877/');
  assert.equal(buildEnkaProfileUrl('hsr', '800001234'), 'https://enka.network/hsr/800001234/');
  assert.equal(calculateCritValue(10.5, 21.0), 42);
  assert.equal(calculateCritValue(6.6, 25.6), 38.8);
});

test('enkaShowcase: normalizeGenshinEnkaPayload extracts stats, weapon, artifacts, set bonuses, and CV', () => {
  const result = normalizeGenshinEnkaPayload(
    {
      ttl: 120,
      region: 'os_asia',
      playerInfo: {
        nickname: 'TravelerTest',
        level: 60,
        worldLevel: 9,
        signature: 'Hello Teyvat',
        finishAchievementNum: 900,
        towerFloorIndex: 12,
        towerLevelIndex: 3,
      },
      avatarInfoList: [
        {
          avatarId: 10000089,
          propMap: { '4001': { val: '90' } },
          talentIdList: [1, 2],
          skillLevelMap: { '10891': 6, '10892': 10, '10895': 10 },
          fightPropMap: {
            '2000': 37297,
            '2001': 1130,
            '2002': 763,
            '28': 21,
            '20': 0.771,
            '22': 2.665,
            '23': 1.35,
            '42': 0.466,
          },
          equipList: [
            {
              itemId: 11513,
              weapon: { level: 90, affixMap: { '111513': 0 } },
              flat: {
                nameTextMapHash: '1473398931',
                rankLevel: 5,
                itemType: 'ITEM_WEAPON',
                icon: 'UI_EquipIcon_Sword_Regalis',
                weaponStats: [
                  { appendPropId: 'FIGHT_PROP_BASE_ATTACK', statValue: 542 },
                  { appendPropId: 'FIGHT_PROP_CRITICAL_HURT', statValue: 88.2 },
                ],
              },
            },
            {
              itemId: 32543,
              reliquary: { level: 21 },
              flat: {
                rankLevel: 5,
                itemType: 'ITEM_RELIQUARY',
                icon: 'UI_RelicIcon_15032_4',
                equipType: 'EQUIP_BRACER',
                setNameTextMapHash: '3410220315',
                reliquaryMainstat: { mainPropId: 'FIGHT_PROP_HP', statValue: 4780 },
                reliquarySubstats: [
                  { appendPropId: 'FIGHT_PROP_CRITICAL', statValue: 6.6 },
                  { appendPropId: 'FIGHT_PROP_CRITICAL_HURT', statValue: 25.6 },
                ],
              },
            },
            {
              itemId: 32544,
              reliquary: { level: 21 },
              flat: {
                rankLevel: 5,
                itemType: 'ITEM_RELIQUARY',
                icon: 'UI_RelicIcon_15032_2',
                equipType: 'EQUIP_NECKLACE',
                setNameTextMapHash: '3410220315',
                reliquaryMainstat: { mainPropId: 'FIGHT_PROP_ATTACK', statValue: 311 },
                reliquarySubstats: [
                  { appendPropId: 'FIGHT_PROP_CRITICAL', statValue: 10.1 },
                ],
              },
            },
          ],
        },
      ],
    },
    '836988877',
    {
      characters: {
        '10000089': {
          Element: 'Water',
          SideIconName: 'UI_AvatarIcon_Side_Furina',
          QualityType: 'QUALITY_ORANGE',
          NameTextMapHash: '100',
          SkillOrder: [10891, 10892, 10895],
        },
      },
      locEn: {
        '100': 'Furina',
        '1473398931': 'Splendor of Tranquil Waters',
        '3410220315': 'Golden Troupe',
      },
    }
  );

  assert.equal(result.player.nickname, 'TravelerTest');
  assert.equal(result.player.abyssLabel, 'Abyss 12-3');
  assert.equal(result.characters.length, 1);
  const furina = result.characters[0];
  assert.equal(furina.name, 'Furina');
  assert.equal(furina.element, 'Hydro');
  assert.equal(furina.rank, 2);
  assert.equal(furina.rankPrefix, 'C');
  assert.deepEqual(furina.talents, [6, 10, 10]);
  assert.equal(furina.weapon?.name, 'Splendor of Tranquil Waters');
  assert.equal(furina.weapon?.refinement, 1);
  assert.equal(furina.equipment.length, 2);
  assert.equal(furina.equipment[0].level, 20);
  assert.equal(furina.equipment[0].critValue, 38.8);
  assert.equal(furina.totalCritValue, 59);
  assert.deepEqual(furina.setBonuses, [{ name: 'Golden Troupe', count: 2 }]);
});

test('enkaShowcase: normalizeHsrEnkaPayload parses HSR character, Light Cone, relics, and CV', () => {
  const result = normalizeHsrEnkaPayload(
    {
      ttl: 120,
      detailInfo: {
        nickname: 'TrailblazerTest',
        level: 70,
        worldLevel: 6,
        signature: 'Reach the end',
        recordInfo: { achievementCount: 650 },
        avatarDetailList: [
          {
            avatarId: 1407,
            level: 80,
            rank: 1,
            equipment: {
              tid: 23038,
              level: 80,
              rank: 1,
              _flat: {
                name: '5079774664946893569',
                props: [{ type: 'BaseHP', value: 1270 }],
              },
            },
            relicList: [
              {
                tid: 61241,
                type: 1,
                level: 15,
                _flat: {
                  setName: '16325994846712718880',
                  props: [
                    { type: 'HPDelta', value: 705.6 },
                    { type: 'CriticalChance', value: 0.058 },
                    { type: 'CriticalDamage', value: 0.18 },
                  ],
                },
              },
            ],
          },
        ],
      },
    },
    '800001234',
    {
      characters: {
        '1407': {
          AvatarName: { Hash: '999' },
          Rarity: 5,
          Element: 'Quantum',
          AvatarBaseType: 'Memory',
          AvatarSideIconPath: 'SpriteOutput/AvatarRoundIcon/1407.png',
        },
      },
      weapons: {
        '23038': {
          Rarity: 5,
          ImagePath: 'SpriteOutput/LightConeFigures/23038.png',
        },
      },
      relics: {
        '61241': {
          Rarity: 5,
          Icon: 'SpriteOutput/RelicFigures/61241.png',
        },
      },
      locEn: {
        '999': 'Castorice',
        '5079774664946893569': 'Make Farewells More Beautiful',
        '16325994846712718880': 'Poet of Mourning Collapse',
      },
    }
  );

  assert.equal(result.player.nickname, 'TrailblazerTest');
  assert.equal(result.characters.length, 1);
  const ch = result.characters[0];
  assert.equal(ch.name, 'Castorice');
  assert.equal(ch.path, 'Remembrance');
  assert.equal(ch.rankPrefix, 'E');
  assert.equal(ch.weapon?.name, 'Make Farewells More Beautiful');
  assert.equal(ch.weapon?.refinementPrefix, 'S');
  assert.equal(ch.equipment.length, 1);
  assert.equal(ch.equipment[0].slot, 'Head');
  assert.equal(ch.equipment[0].critValue, 29.6);
});

test('enkaShowcase: mapEnkaHttpError and fetchEnkaShowcase handle errors gracefully', async () => {
  assert.ok(mapEnkaHttpError(404).includes('tidak ditemukan'));
  assert.ok(mapEnkaHttpError(424).includes('maintenance'));
  assert.ok(mapEnkaHttpError(429).includes('rate limit'));

  await assert.rejects(
    () =>
      fetchEnkaShowcase('genshin', '836988877', {
        skipMetadataFetch: true,
        fetchImpl: (async () => new Response('Not found', { status: 404 })) as typeof fetch,
      }),
    /tidak ditemukan/
  );
});
