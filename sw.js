const CACHE = 'robot-ruins-v679';

function buildingKitSprites() {
  return [
    './assets/buildings/floor/wood.png',
    './assets/buildings/floor/wood_alt.png',
    './assets/buildings/floor/parket.png',
    './assets/buildings/floor/parket_alt.png',
    './assets/buildings/floor/tiles.png',
    './assets/buildings/floor/tiles_alt.png',
    './assets/buildings/walls/wood.png',
    './assets/buildings/walls/brick.png',
    './assets/buildings/walls/gray.png',
    './assets/buildings/walls/blue.png',
    './assets/buildings/walls/white_wood.png',
    './assets/buildings/walls/wall_ew.png',
    './assets/buildings/windows/wood.png',
    './assets/buildings/windows/brick.png',
    './assets/buildings/windows/gray.png',
    './assets/buildings/windows/blue.png',
    './assets/buildings/windows/white_wood.png',
    './assets/buildings/doors/mat_wood.png',
    './assets/buildings/doors/closed_wood.png',
    './assets/buildings/doors/open_wood.png',
    './assets/buildings/misc/barrel_blue.png',
    './assets/buildings/misc/barrel_green.png',
    './assets/buildings/misc/barrel_red.png',
    './assets/buildings/misc/table.png',
    './assets/buildings/misc/fridge.png',
    './assets/buildings/chests/wood.png',
    './assets/buildings/chests/metal.png',
    './assets/buildings/chests/rust.png',
    './assets/buildings/chests/moss.png',
  ];
}

const BUILDING_KIT_SPRITES = buildingKitSprites();

function playerSprites() {
  // Only precache sprites that exist in assets/player/.
  return [
    './assets/player/idle.png',
    './assets/player/walk.png',
    './assets/player/run.png',
    './assets/enemies/raiders/idle1.png',
    './assets/enemies/raiders/walk1.png',
    './assets/enemies/raiders/run1.png',
    './assets/enemies/raiders/idle2.png',
    './assets/enemies/raiders/walk2.png',
    './assets/enemies/raiders/run2.png',
    './assets/enemies/raiders/idle3.png',
    './assets/enemies/raiders/walk3.png',
    './assets/enemies/raiders/run3.png',
  ];
}

function weaponSprites() {
  const guns = ['glock', 'm16', 'm870', 'm24', 'uzi', 'revolver', 'famas', 'fal'];
  const melees = ['knife', 'fire_axe', 'wooden_bat', 'crowbar', 'hand'];
  const paths = [];
  for (const base of guns) {
    paths.push(`./assets/weapons/${base}.png`);
    paths.push(`./assets/weapons/${base}_shot.png`);
    paths.push(`./assets/weapons/${base}_reload.png`);
  }
  paths.push('./assets/weapons/m870_cycle.png', './assets/weapons/m24_cycle.png');
  for (const base of melees) paths.push(`./assets/weapons/${base}.png`);
  for (const base of [...guns, ...melees.filter((name) => name !== 'hand')]) paths.push(`./assets/items/weapons/${base}.png`);
  return paths;
}

const PLAYER_SPRITES = playerSprites();
const WEAPON_SPRITES = weaponSprites();

function worldSprites() {
  const floors = ['base_grass','grass','dirt','road','path'];
  const foliage = [
    'foliage_grass', 'foliage_grass2', 'foliage_grass3', 'foliage_grass4',
    'foliage_grass_tall', 'foliage_grass_tall2', 'foliage_pebble', 'foliage_pebble2', 'foliage_rock',
    'foliage_bush', 'foliage_bush2', 'foliage_tree', 'foliage_tree2', 'foliage_tree3', 'foliage_stump',
  ];
  return [
    ...floors.map((n) => `./assets/buildings/floor/${n}.png`),
    ...foliage.map((n) => `./assets/buildings/foliage/${n}.png`),
  ];
}

const WORLD_SPRITES = worldSprites();

const SHELL = [
  './',
  './index.html',
  './maps/raid-map.json',
  './style.css',
  './manifest.webmanifest',
  './js/font-load.js',
  './js/renderConfig.js',
  './js/dayNight.js',
  './js/gameConfig.js',
  './js/main.js',
  './js/raidBase.js',
  './js/wallShadows.js',
  './js/customContent.js',
  './js/custom-content-data.js',
  './js/consumables.js',
  './js/crafting.js',
  './js/economy-data.js',
  './js/equipment.js',
  './js/highwayGen.js',
  './js/imageMap.js',
  './js/minimap.js',
  './js/pixelText.js',
  './js/register-sw.js',
  './js/roadPaint.js',
  './js/textures.js',
  './js/throwables.js',
  './js/townGen.js',
  './js/waves.js',
  './js/workbench.js',
  './js/worldMap.js',
  './js/player.js',
  './js/itemFootprint.js',
  './js/cash.js',
  './js/containers.js',
  './js/tools.js',
  './js/structures.js',
  './structures/catalog.json',
  './structures/cabin.json',
  './structures/storehouse.json',
  './js/batchInventory.js',
  './assets/items/materials/radar_on.png',
  './assets/items/materials/keycard.png',
  './assets/items/materials/keycard1.png',
  './assets/items/materials/keycard2.png',
  './assets/items/materials/keycard3.png',
  './assets/items/materials/archive_pack1.png',
  './assets/items/materials/archive_pack2.png',
  './assets/items/materials/archive_pack3.png',
  './assets/items/materials/equipment_pack1.png',
  './assets/items/materials/equipment_pack2.png',
  './assets/items/materials/equipment_pack3.png',
  './assets/items/materials/industrial_pack1.png',
  './assets/items/materials/industrial_pack2.png',
  './assets/items/materials/industrial_pack3.png',
  './assets/items/materials/military_pack1.png',
  './assets/items/materials/military_pack2.png',
  './assets/items/materials/military_pack3.png',
  './assets/items/materials/key.png',
  './assets/items/materials/laptop.png',
  './assets/items/materials/phone.png',
  './assets/items/tools/barbed_wire.png',
  './assets/items/tools/gas_bottle.png',
  './assets/items/tools/generator.png',
  './assets/items/tools/matches.png',
  './assets/items/tools/radar.png',
  './assets/ui/outline_9slice.png',
  './assets/ui/red_button_9slice.png',
  './assets/ui/1x2_slot.png',
  './assets/ui/1x3_slot.png',
  './assets/ui/2x1_slot.png',
  './assets/ui/3x1_slot.png',
  './js/bulletCollision.js',
  './js/enemies.js',
  './js/enemyNav.js',
  './js/chunkEntities.js',
  './js/chests.js',
  './js/corpses.js',
  './js/groundDrops.js',
  './js/materials.js',
  './js/buildingGen.js',
  './js/buildingTypes.js',
  './js/buildings.js',
  './js/loot.js',
  './js/audio.js',
  './js/items.js',
  './js/ammo.js',
  './js/joystick.js',
  './js/inventory.js',
  './js/collision.js',
  './js/particles.js',
  './js/sprites.js',
  './js/world.js',
  './js/authoredRaidMap.js',
  './js/worldGen.js',
  './js/saveGame.js',
  './js/viewCull.js',
  './js/collisionDebug.js',
  './assets/fonts/game-pixel.woff2',
  './assets/fonts/game-pixel.ttf',
  './assets/fonts/ascii.png',
  './assets/ui/vest.png',
  './assets/ui/backpack.png',
  './assets/items/clothes/backpack2.png',
  './assets/items/clothes/backpack3.png',
  './assets/items/clothes/backpack_1.png',
  './assets/items/clothes/hunting_vest.png',
  './assets/items/clothes/military_vest.png',
  './assets/items/clothes/police_vest.png',
  './assets/items/clothes/tool_belt.png',
  './assets/items/clothes/vest.png',
  './assets/ui/weapon1.png',
  './assets/ui/weapon2.png',
  './assets/ui/inv_slot.png',
  './assets/ui/inv_cursor.png',
  './assets/ui/inv_cursor_large.png',
  './assets/ui/ui_panel_9slice.png',
  './assets/ui/ui_button_9slice.png',
  './assets/items/misc/lock.png',
  './assets/items/misc/cash.png',
];

const ASSETS = [
  './assets/ui/actions/e.png',
  './assets/ui/actions/right_click.png',
  './assets/ui/actions/reload.png',
  './assets/ui/actions/inventory.png',
  './assets/ui/actions/fire.png',
  './assets/ui/actions/melee.png',
  './assets/ui/actions/open_door.png',
  './assets/ui/actions/pick_up.png',
  './assets/weapons/axe.png',
  './assets/weapons/shovel.png',
  './assets/weapons/broom.png',
  './assets/items/weapons/axe.png',
  './assets/items/weapons/shovel.png',
  './assets/items/weapons/broom.png',
  './assets/weapons/nailed_bat.png',
  './assets/weapons/metal_bat.png',
  './assets/weapons/machete.png',
  './assets/items/consumable/armor_plate.png',
  './assets/items/weapons/mine.png',
  './assets/items/weapons/metal_bat.png',
  './assets/items/weapons/machete.png',
  './assets/items/weapons/pistol_ammo_hollowtip.png',
  './assets/items/weapons/nailed_bat.png',
  './assets/items/weapons/pistol_box_hollowtip.png',
  './assets/items/weapons/sniper_box_explosive.png',
  './assets/items/weapons/sniper_ammo_explosive.png',
  './assets/items/weapons/shotgun_box_dragonbreath.png',
  './assets/items/weapons/shotgun_ammo_dragonbreath.png',
  './assets/items/weapons/rifle_box_ap.png',
  './assets/items/weapons/rifle_ammo_ap.png',
  './js/assetPaths.js',
  './js/blueprints.js',
  './js/packRewards.js',
  './assets/items/weapons/ak47.png',
  './assets/items/weapons/machete.png',
  './assets/items/weapons/sig.png',
  './assets/items/weapons/mp5.png',
  './assets/items/weapons/kar98.png',
  './assets/items/weapons/ar15.png',
  './assets/buildings/fences/bars1.png',
  './assets/buildings/fences/bars2.png',
  './assets/buildings/fences/white_fence.png',
  './js/touchSelection.js',
  './js/doorAccess.js',
  './assets/buildings/misc/cardboard_box.png',
  './assets/buildings/misc/couch.png',
  './assets/buildings/chests/crate.png',
  './assets/buildings/chests/millitary.png',
  './assets/buildings/doors/mat_metal.png',
  './assets/buildings/doors/closed_keycard.png',
  './assets/buildings/doors/open_keycard.png',
  "./assets/items/materials/battery.png",
  "./assets/items/materials/book.png",
  "./assets/items/materials/nails.png",
  "./assets/items/materials/plank.png",
  "./assets/items/materials/spring.png",
  "./assets/items/materials/tape.png",
  "./assets/items/materials/wires.png",
  './sounds/entities/hit-enemy-1.ogg',
  './sounds/entities/hit-enemy-2.ogg',
  './sounds/entities/hit-enemy-3.ogg',
  './assets/ui/loading_circle.png',
  './assets/ui/filling_circle.png',
  './sounds/ui/click1.ogg',
  './sounds/ui/button1.ogg',
  './sounds/ui/buy.ogg',
  './sounds/ui/deploy.ogg',
  './assets/buildings/misc/hatch_closed.png',
  './assets/buildings/misc/hatch_open.png',
  ...PLAYER_SPRITES,
  ...WEAPON_SPRITES,
  ...WORLD_SPRITES,
  ...BUILDING_KIT_SPRITES,
  './assets/ui/joystick_background.png',
  './assets/ui/joystick.png',
  './assets/enemies/zombies/spitter/spitter.png',
  './assets/enemies/zombies/spitter/spitter_walk.png',
  './assets/enemies/zombies/spitter/spitter_run.png',
  './assets/enemies/zombies/spitter/spitter_dead1.png',
  './assets/enemies/zombies/walker/zombie.png',
  './assets/enemies/zombies/walker/zombie_walk.png',
  './assets/enemies/zombies/walker/zombie_run.png',
  './assets/enemies/zombies/walker/zombie_dead1.png',
  './assets/enemies/zombies/walker/zombie_dead2.png',
  './assets/enemies/zombies/walker/zombie_dead3.png',
  './assets/enemies/scout.png',
  './assets/enemies/scout_walk.png',
  './assets/enemies/charge.png',
  './assets/enemies/spider_dead.png',
  './assets/enemies/scout_dead.png',
  './assets/items/materials/blueprint.png',
  './assets/items/materials/blueprint_old.png',
  './assets/items/materials/electrical_comp.png',
  './assets/items/materials/electrical_trans.png',
  './assets/items/materials/fuel.png',
  './assets/items/materials/military_comp.png',
  './assets/items/materials/repair_kit.png',
  './assets/items/materials/sewing_kit.png',
  './assets/items/materials/upgrade_kit.png',
  './assets/items/weapons/grenade.png',
  './assets/items/weapons/flare.png',
  './assets/items/weapons/molotov.png',
  './assets/items/weapons/pistol_ammo.png',
  './assets/items/weapons/rifle_ammo.png',
  './assets/items/weapons/shotgun_ammo.png',
  './assets/items/weapons/sniper_ammo.png',
  './assets/items/materials/jewlery.png',
  './assets/items/consumable/bandage.png',
  './assets/items/weapons/sniper_box.png',
  './assets/items/weapons/shotgun_box.png',
  './assets/items/weapons/rifle_box.png',
  './assets/items/weapons/pistol_box.png',
  './assets/items/consumable/vaccine.png',
  './assets/items/consumable/medkit.png',
  './assets/items/consumable/apple.png',
  './assets/items/materials/archive_pack.png',
  './assets/items/materials/industrial_pack.png',
  './assets/items/materials/military_pack.png',
  './assets/items/materials/equipment_pack.png',
  './assets/items/weapons/bullet.png',
  './assets/items/particles/casing.png',
  './assets/items/particles/casing_red.png',
  './assets/items/particles/particle_spark.png',
  './assets/items/particles/particle_smoke.png',
  './assets/items/particles/particle_fire.png',
  './assets/ui/cursor.png',
  './assets/ui/cursor_melee.png',
  './assets/ui/cursor_shotgun.png',
  './assets/ui/enemy_aggro.png',
  './assets/ui/enemy_search.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

async function cacheUrl(cache, url) {
  try {
    const res = await fetch(url);
    if (res.ok) await cache.put(url, res);
  } catch {
    /* optional file — skip */
  }
}

async function precache() {
  const cache = await caches.open(CACHE);
  const urls = [...SHELL, ...ASSETS];
  for (let i = 0; i < urls.length; i += 8) {
    await Promise.all(urls.slice(i, i + 8).map((url) => cacheUrl(cache, url)));
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith('robot-ruins-') && k !== CACHE).map((k) => caches.delete(k))),
    ).then(() => self.clients.claim()),
  );
});

async function serve(request, url) {
  const cache = await caches.open(CACHE);
  const navigation = request.mode === 'navigate';
  const code = /\/structures\//.test(url.pathname) || navigation || /\.(?:js|css|html|webmanifest)$/.test(url.pathname);
  const cached = await cache.match(request);
  if (!code && cached) return cached;

  try {
    const response = await fetch(request);
    if (response.ok && response.status === 200) {
      try {
        await cache.put(navigation ? './index.html' : request, response.clone());
      } catch {
        // The browser can deny storage when its cache is full.
      }
    }
    return response;
  } catch {
    return cached
      ?? (navigation ? await cache.match('./index.html') : undefined)
      ?? new Response('Offline resource unavailable.', { status: 503 });
  }
}

self.addEventListener('fetch', (event) => {
  const path = new URL(event.request.url).pathname;
  if (path.endsWith('/tools/map-editor-assets.json') || path.includes('/maps/')) return;
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || request.headers.has('range')) return;
  if (request.mode !== 'navigate' && !/\/(?:js|assets|icons|sounds|structures)\//.test(url.pathname)
    && !/\/(?:style\.css|manifest\.webmanifest)$/.test(url.pathname)) return;
  event.respondWith(serve(request, url));
});







