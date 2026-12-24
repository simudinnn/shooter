import { showPackRewards } from './packRewards.js';
import { bindTouchSelection } from './touchSelection.js';
import { isAccessItem } from './doorAccess.js';
import { getSellPrice } from './raidBase.js';
import { drawOutlinedCanvasText } from './pixelText.js';
import { moveStacks } from './batchInventory.js';
import { PLACEABLE_TOOLS, isBinoculars } from './tools.js';
import { isContainer, isPack, openContainer } from './containers.js';
import { itemWidth, itemSize, canEquipHand, styleItemSlot, storageLayout, applyStorageLayout } from './itemFootprint.js';
import { normalizeThrowableItem, mergeThrowableStacks } from './throwables.js';
import { WEAPONS, MELEE_WEAPONS, ITEM_STORAGE_SIZE, EQUIPMENT_SLOT_COUNT, HAND_SLOT_COUNT } from './player.js';
import { weaponItemSpritePath } from './sprites.js';
import { CHEST_SLOT_COUNT, getItemDisplayName, getItemDescription, getItemIconSrc, itemTextRarity, ITEM_TEXT_COLORS } from './loot.js';
import { mergeMaterialStacks, MATERIAL_STACK_MAX, materialStackMax, materialItemsMatch, isCarKeyItem } from './materials.js';
import {
  AMMO_STACK_MAX,
  ammoSpritePath,
  ammoFamily,
  AMMO_TYPES,
  getWeaponAmmoType,
  BANDAGE_STACK_MAX,
  ammoItemsMatch,
  bandageItemsMatch,
  mergeAmmoStacks,
  mergeBandageStacks,
} from './ammo.js';
import {
  consumableItemsMatch,
  mergeConsumableStacks,
  normalizeConsumableItem,
} from './consumables.js';
import { equipmentSlotFor, itemDurability, normalizeEquipmentItem } from './equipment.js';
import { getConsumableHealAmount } from './consumables.js';
import {
  applyRecycleYields,
  canCraftRecipe,
  canRecycleItem,
  craftRecipe,
  getCraftableRecipes,
  getRecipeLabel,
  getRecycleYields,
  recipeMaterialCosts,
  CRAFT_RECIPES,
  CRAFT_MAX_MATERIALS,
} from './crafting.js';
import { INTERNAL_W, INTERNAL_H } from './renderConfig.js';
import { createPixelTextImg, preloadPixelTextAtlas, setElementPixelText, setElementWrappedPixelText, PIXEL_TEXT_SCALE, PIXEL_TEXT_SCALE_SM, PIXEL_TEXT_SCALE_XS } from './pixelText.js';

export const INV_SLOT_SRC = 'assets/ui/inv_slot.png';
export const INV_CURSOR_SRC = 'assets/ui/inv_cursor_large.png';
export const CRAFT_PANEL_SRC = 'assets/ui/crafting.png';
export const CRAFT_TOGGLE_SRC = 'assets/ui/craft_toggle.png';
export const INV_LOCK_SRC = 'assets/items/misc/lock.png';

const ANIM_MS = 320;
const EQUIPMENT_LABELS = ['Vest', 'Backpack'];
const EQUIPMENT_ICONS = ['vest.png', 'backpack.png'];
const HAND_SLOT_ICONS = ['weapon1.png', 'weapon2.png'];
const CRAFT_PICK_COLS = 5;
const CRAFT_PICK_GAP_PX = 4;

export function positionTouchItemTooltip(anchor, box, left, top, right, bottom) {
  const gap = 6;
  const maxX = Math.max(left, right - box.width);
  const maxY = Math.max(top, bottom - box.height);
  const sideY = Math.max(top, Math.min(anchor.top + 16, maxY));
  if (anchor.right + gap + box.width <= right) return { x: anchor.right + gap, y: sideY };
  if (anchor.left - gap - box.width >= left) return { x: anchor.left - gap - box.width, y: sideY };

  const above = Math.max(0, anchor.top - top - gap);
  const below = Math.max(0, bottom - anchor.bottom - gap);
  const useBelow = below >= Math.min(above, box.height);
  const height = Math.min(box.height, useBelow ? below : above);
  return {
    x: Math.max(left, Math.min(anchor.left, maxX)),
    y: useBelow ? anchor.bottom + gap : anchor.top - gap - height,
    maxHeight: height,
  };
}

export class InventoryUI {
  constructor(game) {
    this.game = game;
    this.open = false;
    this.chestMode = false;
    this.chest = null;
    this.animating = false;
    this.selectedSlot = null;
    this.selectedChestSlot = null;
    this.drag = null;
    this._skipClick = false;
    this._tooltipEl = null;
    this._contextMenuEl = null;
    this._contextSlot = null;
    this._contextAnchorEl = null;
    this._cursorEl = null;
    this._hoverTooltipText = null;
    this._stackTapKey = null;
    this._stackTapAt = 0;
    this.selectedCraftRecipeId = null;
    this.craftOpen = false;
    this._onDragMove = (e) => this._handleDragMove(e);
    this._onDragEnd = (e) => this._handleDragEnd(e);
    this._dragListenerOpts = { capture: true };
    this._onInvPointerMove = (e) => this._moveInvCursor(e);
    this.root = document.getElementById('inventory');
    this.panel = document.getElementById('inventory-panel');
    this.dualWrap = document.getElementById('inventory-dual-wrap');
    this.slideTrack = document.getElementById('inv-slide-track');
    this.mainCluster = document.getElementById('inv-main-cluster');
    this.craftPanel = document.getElementById('craft-panel');
    this.craftToggleBtn = document.getElementById('inv-craft-toggle');
    this.craftPickerEl = document.getElementById('inv-craft-picker');
    this.craftCostGridEl = document.getElementById('inv-craft-cost-grid');
    this.craftBtnEl = document.getElementById('inv-craft-btn');
    preloadPixelTextAtlas();
    this.weaponsEl = document.getElementById('inv-weapons-grid');
    this.equipmentEl = document.getElementById('inv-equipment-grid');
    this.itemsEl = document.getElementById('inv-items-grid');
    this.chestPanelRoot = document.getElementById('chest-panel');
    this.chestEl = document.getElementById('inv-chest-grid');
    const takeAll = document.getElementById('inv-take-all');
    if (takeAll) {
      this._setBtnLabel(takeAll, 'Take all');
      takeAll.addEventListener('click', () => this._takeAllLoot());
    }

    this.backdrop = this.root?.querySelector('.inv-backdrop');
    this.backdrop?.addEventListener('pointerdown', (e) => {
      if (this.drag?.moved) return;
      e.preventDefault();
      this.close();
    });
    this.panel?.addEventListener('click', (e) => e.stopPropagation());
    this.craftPanel?.addEventListener('click', (e) => e.stopPropagation());
    this.craftToggleBtn?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.toggleCraftPanel();
    });
    this.craftBtnEl?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const player = this.game.player;
      if (!player) return;
      const recipe = getCraftableRecipes(player).filter(({ output }) => output.kind === 'ammo'
      || ['wooden_bat', 'bandage', 'backpack_1'].includes(output.key)).find((r) => r.id === this.selectedCraftRecipeId);
      this._tryCraftRecipe(recipe);
    });
    this._ensureCraftPickerResizeObserver();
    this._ensureMobileScaleObserver();
    this._syncCraftBtnLabel();
    preloadPixelTextAtlas().then(() => {
      this._syncCraftBtnLabel();
      this._syncCraftToggleLabel();
    });
    document.addEventListener('pointerdown', (e) => this._onDocumentPointerDown(e));
    const syncMods = (e) => {
      if (!this.game.modifiers) return;
      this.game.modifiers.shift = e.shiftKey;
      this.game.modifiers.ctrl = e.ctrlKey;
    };
    document.addEventListener('keydown', (e) => {
      if (!this.open || e.code !== 'KeyR' || e.repeat || !this.drag?.moved) return;
      e.preventDefault(); e.stopImmediatePropagation();
      const item=this.drag.stashedItem;
      if(itemWidth(item)<=1)return;
      item.rotated=!item.rotated;
      this.drag.ghost?.remove();this._createDragGhost();
      this.drag.ghost.style.left=this.drag.lastX+'px';this.drag.ghost.style.top=this.drag.lastY+'px';
    }, true);
    this._initBatchSelection();
    this.root?.addEventListener('keydown', syncMods);
    this.root?.addEventListener('keyup', syncMods);
  }

  _initBatchSelection(){
    this.batchSelection=new Map();
    bindTouchSelection(this.root,{
      enabled:()=>this.game.mobile&&this.open,
      resolve:target=>{
        const slot=target.closest('.inv-item-slot:not(.inv-locked, #inv-safe-pocket),.inv-chest-slot');if(!slot)return null;
        const container=slot.classList.contains('inv-chest-slot')?'chest':'item',index=Number(slot.dataset.slotIndex);
        return this._itemForContainer(container,index,this.game.player)?{slot,container,index}:null;
      },
      clear:()=>{this.batchSelection.clear();this._syncBatchSelection();},
      cancelDrag:()=>{this._cancelDrag();this._skipClick=false;},
      toggle:({container,index})=>{const token=container+':'+index;if(this.batchSelection.has(token))this.batchSelection.delete(token);else this.batchSelection.set(token,{container,index});this._quickTap=null;this._hideContextMenu();this._syncBatchSelection();}
    });
    this.root.addEventListener('pointerdown',e=>{
      if(e.touchMultiSelection||e.ctrlKey||e.metaKey||!this.batchSelection.size||e.target.closest('.inventory-batch-actions,dialog'))return;
      const slot=e.target.closest('.inv-item-slot,.inv-chest-slot');
      const selected=slot?.classList.contains('item-multi-selected');
      const clear=()=>{this.batchSelection.clear();this._syncBatchSelection();};
      if(!selected){clear();return;}
      const x=e.clientX,y=e.clientY;
      document.addEventListener('pointerup',up=>{if(Math.hypot(up.clientX-x,up.clientY-y)<5)clear();},{once:true,capture:true});
    },true);
    document.addEventListener('pointerdown',e=>{if(!e.ctrlKey&&!e.metaKey&&this.batchSelection.size&&!this.root.contains(e.target)){this.batchSelection.clear();this._syncBatchSelection();}},true);

    this.root?.addEventListener('pointerdown',e=>{
      if(!(e.ctrlKey||e.metaKey)||e.button!==0)return;
      const slot=e.target.closest('.inv-item-slot:not(.inv-locked, #inv-safe-pocket),.inv-chest-slot');if(!slot)return;
      const container=slot.classList.contains('inv-chest-slot')?'chest':'item',index=Number(slot.dataset.slotIndex);
      if(!this._itemForContainer(container,index,this.game.player))return;
      e.preventDefault();e.stopImmediatePropagation();
      const token=container+':'+index;if(this.batchSelection.has(token))this.batchSelection.delete(token);else this.batchSelection.set(token,{container,index});
      this._hideContextMenu();this._syncBatchSelection();
    },true);
    this.root?.addEventListener('click',e=>{if((e.ctrlKey||e.metaKey)&&e.target.closest('.inv-item-slot,.inv-chest-slot')){e.preventDefault();e.stopImmediatePropagation();}},true);
  }
  _syncBatchSelection(){
    if(!this.batchSelection)return;
    for(const [token,p] of this.batchSelection)if(!this._itemForContainer(p.container,p.index,this.game.player))this.batchSelection.delete(token);
    for(const slot of this.root.querySelectorAll('.inv-item-slot:not(#inv-safe-pocket),.inv-chest-slot')){const container=slot.classList.contains('inv-chest-slot')?'chest':'item';slot.classList.toggle('item-multi-selected',this.batchSelection.has(container+':'+slot.dataset.slotIndex));}
  }
  _finishBatchDrag(e){
    const {player,dropTarget}=this.drag;
    this._restoreDragItem();
    const container=dropTarget?.dataset.dropZone === 'pocket' ? null
      : dropTarget?.classList.contains('inv-item-slot')?'item':dropTarget?.classList.contains('inv-chest-slot')?'chest':null;
    const ground=!dropTarget&&!this._isPointerOverInventoryPanels(e.clientX,e.clientY);
    if(container||ground){
      const result=moveStacks({item:player.itemSlots,chest:this.chest?.slots??[],ground:Array(this.batchSelection.size).fill(null)},[...this.batchSelection.values()],{container:ground?'ground':container,index:ground?0:Number(dropTarget.dataset.slotIndex)},{item:player.inventoryCapacity,chest:this.chest?.slots.length??0,ground:this.batchSelection.size});
      if(result){player.itemSlots=result.item;if(this.chest)for(let i=0;i<result.chest.length;i++)this.chest.slots[i]=result.chest[i];if(ground)for(const item of result.ground)if(item)this.tryDropOnGround(e,item);this.batchSelection.clear();this.game.audio?.inventoryPlace();}
      else this.game.items?.setPickupMsg('Not enough room for the selected items.');
    }
    this._clearDragVisuals();this.drag=null;this._skipClick=true;this.render();this._syncBatchSelection();
  }

  _isShiftClick(e) {
    return !!(e?.shiftKey || this.game?._isShiftHeld?.());
  }

  _onDocumentPointerDown(e) {
    if (this._sliderPointerId != null) return;
    if (!this._contextMenuEl || this._contextMenuEl.classList.contains('hidden')) return;
    if (e.target.closest('.inv-context-menu')) return;
    if (e.target.closest('.inv-context-btn')) return;
    if (e.target.closest('.inv-item-slot, .inv-chest-slot, .inv-weapon-slot') === this._contextAnchorEl) return;
    this._hideContextMenu();
  }

  isOpen() { return this.open; }
  isChestMode() { return this.chestMode; }
  isCraftOpen() { return this.craftOpen; }

  toggleCraftPanel() {
    // Crafting is provided by the safe-zone station only.
  }

  _setCraftOpen(open) {
    this.craftOpen = !!open;
    this.root?.classList.toggle('craft-open', this.craftOpen);
    this.craftToggleBtn?.setAttribute('aria-expanded', String(this.craftOpen));
  }

  toggle() {
    if (this.animating) return;
    if (this.open) this.close();
    else this.openPanel();
  }

  openPanel() {
    if (!this.running() || this.animating) return;
    this.chestMode = false;
    this.chest = null;
    this._setChestLayout(false);
    this._openUi();
  }

  openChest(chest) {
    if (!this.running() || this.animating || !chest) return;
    const inRange = chest.vehicle
      ? this.game._isVehicleTrunkInRange(chest.vehicle, this.game.player)
      : chest.isCorpse
      ? this.game.corpses?.isInInteractRange(this.game.player, chest)
      : this.game.chests?.isInInteractRange(this.game.player, chest);
    if (!inRange) return;
    if (!chest.isCorpse && !chest.opened) {
      if (!this.pendingChest || this.pendingChest.player !== this.game.player) {
        const duration = 0.9;
        this.pendingChest = { chest, player: this.game.player, duration, remaining: duration };
        this.game.audio.cue('chestSearch', this.game._soundOffset(chest, chest.z));
      }
      return;
    }
    this.pendingChest = null;
    this._finishOpenChest(chest);
  }

  _finishOpenChest(chest) {
    this.chestMode = true;
    this.chest = chest;
    if (!chest.isCorpse) {
      const stats = this.game.player.raidStats;
      if (!chest.opened && stats && !chest.vehicle) stats.chestsSearched = (stats.chestsSearched ?? 0) + 1;
      chest.opened = true;
      this.game.audio?.chestOpen(this.game._soundOffset(chest, chest.z));
    } else this.game.audio.cue('corpseLoot', this.game._soundOffset(chest, chest.z));
    this._setChestLayout(true);
    this.chestPanelRoot?.classList.toggle('vehicle-trunk', Boolean(chest.vehicle));
    if (chest.vehicle) setElementPixelText(document.getElementById('inv-trunk-title'), 'Trunk', PIXEL_TEXT_SCALE_SM);
    this._openUi();
  }

  updatePendingUses(dt) {
    const player = this.game.player;
    if (this.open && this.chest?.vehicle && !this.game._isVehicleTrunkInRange(this.chest.vehicle, player)) {
      this.close();
    }
    const opening = this.pendingChest;
    if (opening) {
      const inRange = opening.chest.vehicle
        ? this.game._isVehicleTrunkInRange(opening.chest.vehicle, player)
        : this.game.chests.isInInteractRange(player, opening.chest);
      if (opening.player !== player || !player.alive || this.open || !inRange) {
        this.pendingChest = null;
      } else if ((opening.remaining -= dt) <= 0) {
        this.pendingChest = null;
        this._finishOpenChest(opening.chest);
      }
    }
    const healing = this.pendingHeal;
    if (!healing) return;
    if (healing.player !== player || !player.alive || player.itemSlots[healing.index] !== healing.item
      || !player.isItemSlotUnlocked(healing.index)) {
      this.pendingHeal = null;
    } else if ((healing.remaining -= dt) <= 0) {
      this.pendingHeal = null;
      this._useConsumable(player, healing.index, true);
      if (this.open) this.render();
    }
  }

  _openUi() {
    if (!this.chestMode) this.game.audio.cue('inventoryOpen');
    this.open = true;
    this.animating = true;
    this.selectedSlot = null;
    this.selectedChestSlot = null;
    if (this.game.player?.melee) {
      this.game.player.melee.chargeStartedAt = null;
      this.game.player.melee.swingUntil = 0;
    }
    this.game.mouseDown = false;
    this.game.prevMouseDown = false;
    this.root?.classList.remove('hidden');
    document.activeElement?.blur?.();
    this._enableInvCursor();
    this._syncCraftBtnLabel();
    this._syncCraftToggleLabel();
    this.render();
    this._syncMobilePanelScaleSoon();
    this._prewarmInventoryIcons().then(() => {
      if (this.open && !this.drag?.moved) this.render();
    });
    requestAnimationFrame(() => {
      this.root?.classList.add('open');
      setTimeout(() => { this.animating = false; }, ANIM_MS);
    });
  }

  _setChestLayout(chestMode) {
    this.chestPanelRoot?.classList.remove('vehicle-trunk');
    this.root?.classList.remove('ground-loot-open');
    this.chestEl?.classList.remove('ground-loot-list');
    if (chestMode) {
      this.root?.classList.add('chest-mode');
      this.chestPanelRoot?.classList.remove('hidden');
    } else {
      this.root?.classList.remove('chest-mode');
      this.chestPanelRoot?.classList.add('hidden');
    }
    this._syncMobilePanelScaleSoon();
  }

  close() {
    if (!this.open || this.animating) return;
    this.game.audio.cue('inventoryClose');
    this.open = false;
    this._quickTap = null;
    this._cancelDrag();
    this._hideContextMenu();
    this._disableInvCursor();
    this.animating = true;
    this.selectedSlot = null;
    this.selectedChestSlot = null;
    this.chestMode = false;
    this.chest = null;
    this._setCraftOpen(false);
    this._setChestLayout(false);
    this.batchSelection?.clear();
    this.root?.classList.remove('open');
    setTimeout(() => {
      this.root?.classList.add('hidden');
      this.open = false;
      this.animating = false;
    }, ANIM_MS);
  }

  forceClose() {
    this._quickTap = null;
    if (this.quantityDialog?.open) this.quantityDialog.close();
    this.root?.querySelectorAll('dialog.pack-rewards-dialog[open]').forEach(dialog => dialog.close());
    this._cancelDrag();
    this._hideContextMenu();
    this._disableInvCursor();
    this.open = false;
    this.chestMode = false;
    this.chest = null;
    this.animating = false;
    this.selectedSlot = null;
    this.selectedChestSlot = null;
    this._setCraftOpen(false);
    this._setChestLayout(false);
    this.root?.classList.remove('open');
    this.root?.classList.add('hidden');
  }

  running() {
    return this.game.running && this.game.player?.alive;
  }

  _makeSlot(className, extra = '') {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `${className} inv-slot-sprite ${extra}`.trim();
    return el;
  }

  _makeCraftPickSlot() {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'inv-craft-pick-slot';
    const inner = document.createElement('span');
    inner.className = 'inv-craft-pick-inner';
    el.appendChild(inner);
    return el;
  }

  _makeCraftCostSlot() {
    const el = document.createElement('div');
    el.className = 'inv-craft-cost-slot';
    const inner = document.createElement('span');
    inner.className = 'inv-craft-cost-inner';
    el.appendChild(inner);
    return el;
  }

  _ensureCraftPickerResizeObserver() {
    if (this._craftPickerResizeObs || !this.craftPickerEl) return;
    this._craftPickerResizeObs = new ResizeObserver(() => this._syncCraftPickerLayout());
    this._craftPickerResizeObs.observe(this.craftPickerEl);
    if (this.craftCostGridEl) this._craftPickerResizeObs.observe(this.craftCostGridEl);
    const craftRow = this.craftCostGridEl?.parentElement;
    if (craftRow) this._craftPickerResizeObs.observe(craftRow);
  }

  _syncCraftPickerLayout() {
    if (!this.craftOpen) return;
    const picker = this.craftPickerEl;
    if (picker) {
      const width = picker.clientWidth;
      if (width > 0) {
        const scrollbarAllowance = picker.scrollHeight > picker.clientHeight ? 10 : 0;
        const cell = Math.max(
          36,
          Math.floor((width - scrollbarAllowance - CRAFT_PICK_GAP_PX * (CRAFT_PICK_COLS - 1)) / CRAFT_PICK_COLS),
        );
        picker.style.setProperty('--craft-pick-cell', `${cell}px`);
      }
    }
    const costGrid = this.craftCostGridEl;
    if (costGrid) {
      const row = costGrid.parentElement;
      const btnW = this.craftBtnEl?.offsetWidth ?? 96;
      const rowGap = 6;
      const slotGap = 5;
      const width = row?.clientWidth
        ? row.clientWidth - btnW - rowGap
        : costGrid.clientWidth;
      if (width > 0) {
        const minCell = this.game.mobile ? 24 : 36;
        const cell = Math.max(minCell, Math.floor((width - slotGap * (CRAFT_MAX_MATERIALS - 1)) / CRAFT_MAX_MATERIALS));
        costGrid.style.setProperty('--craft-cost-cell', `${cell}px`);
      }
    }
  }

  _syncCraftPickerLayoutSoon() {
    requestAnimationFrame(() => {
      this._syncCraftPickerLayout();
      requestAnimationFrame(() => {
        this._syncCraftPickerLayout();
        this._syncMobilePanelScale();
      });
    });
  }

  _ensureMobileScaleObserver() {
    if (this._mobileScaleObs) return;
    const onResize = () => {
      this._syncMobilePanelScale();
      if (this._isContextMenuOpen()) this._positionContextMenu(this._contextAnchorEl);
    };
    this._mobileScaleObs = new ResizeObserver(onResize);
    if (this.dualWrap) this._mobileScaleObs.observe(this.dualWrap);
    window.addEventListener('resize', onResize);
    window.visualViewport?.addEventListener('resize', onResize);
    window.visualViewport?.addEventListener('scroll', onResize);
  }

  _syncMobilePanelScale() {
    if (!this.dualWrap) {
      this.dualWrap?.style.removeProperty('--inv-mobile-scale');
      return;
    }
    const w = this.dualWrap.offsetWidth;
    const h = this.dualWrap.offsetHeight;
    if (w <= 0 || h <= 0) return;
    const viewport = window.visualViewport;
    const padding = getComputedStyle(this.root);
    const maxW = (viewport?.width ?? window.innerWidth)
      - parseFloat(padding.paddingLeft) - parseFloat(padding.paddingRight);
    const maxH = (viewport?.height ?? window.innerHeight)
      - parseFloat(padding.paddingTop) - parseFloat(padding.paddingBottom);
    const desktopScale = Math.min(2, Math.max(1.15, maxH / 620));
    const scale = Math.max(0, Math.min(this.game.mobile ? 1 : desktopScale, maxW / w, maxH / h));
    this.dualWrap.style.setProperty('--inv-mobile-scale', String(scale));
  }

  _syncMobilePanelScaleSoon() {
    requestAnimationFrame(() => {
      this._syncMobilePanelScale();
      requestAnimationFrame(() => this._syncMobilePanelScale());
    });
  }

  _syncCraftBtnLabel() {
    if (!this.craftBtnEl) return;
    this.craftBtnEl.setAttribute('aria-label', 'Craft');
    setElementPixelText(this.craftBtnEl, 'Craft', PIXEL_TEXT_SCALE_SM);
  }

  _syncCraftToggleLabel() {
    if (!this.craftToggleBtn) return;
    this.craftToggleBtn.setAttribute('aria-label', 'Toggle crafting');
    this.craftToggleBtn.classList.add('pixel-text-host');
    setElementPixelText(this.craftToggleBtn, 'Crafting', PIXEL_TEXT_SCALE_XS);
  }

  _contextDetailText(item) {
    const full = getItemDescription(item);
    const name = getItemDisplayName(item);
    const baseName = name.replace(/\s+x\d+$/i, '').trim();
    if (baseName && full.startsWith(baseName)) {
      const rest = full.slice(baseName.length).replace(/^\s*[—–-]\s*/, '').trim();
      if (rest) return rest;
    }
    if (name && full.startsWith(name)) {
      const rest = full.slice(name.length).replace(/^\s*[—–-]\s*/, '').trim();
      if (rest) return rest;
    }
    return full;
  }

  _canDropOnEquipment(index) {
    const data = this._dragItemData();
    return equipmentSlotFor(data) === index;
  }

  _handZoneName(handIndex) {
    return handIndex === 1 ? 'hand1' : 'hand0';
  }

  _handIndexFromZone(zone) {
    if (zone === 'hand1' || zone === 'melee') return 1;
    if (zone === 'hand0' || zone === 'main') return 0;
    return -1;
  }

  _legacyZone(zone) {
    const hand = this._handIndexFromZone(zone);
    if (hand === 0) return 'main';
    if (hand === 1) return 'melee';
    return zone;
  }

  _itemForContainer(container, index, player) {
    if (container === 'pocket') return player?.safePocket ?? null;
    const hand = this._handIndexFromZone(container);
    if (hand >= 0) return player?.getHandSlotItem(hand);
    if (container === 'equipment') return player?.equipmentSlots[index] ?? null;
    if (container === 'chest') return this.chest?.slots[index] ?? null;
    return player?.itemSlots[index] ?? null;
  }

  _canDropOnHand(handIndex) {
    const data = this._dragItemData();
    if (data?.kind === 'ammo') return this.game.player?.getHandSlotItem(handIndex)?.kind === 'weapon';
    return !!(data && (data.kind === 'weapon' || data.kind === 'melee' || isAccessItem(data))
      && canEquipHand(handIndex, data)
      && (data.kind !== 'weapon' || WEAPONS[data.key])
      && (data.kind !== 'melee' || MELEE_WEAPONS[data.key]));
  }

  _slotIcon(src) {
    const bank = this.game.sprites;
    const iconUrl = bank?.getIconUrl(src);
    const img = document.createElement('img');
    img.className = 'inv-slot-icon';
    img.alt = '';
    img.draggable = false;
    img.loading = 'eager';
    img.decoding = 'async';
    img.src = iconUrl || src;
    img.onerror = () => { img.style.visibility = 'hidden'; };
    return img;
  }

  _collectInventoryIconPaths() {
    const paths = new Set([INV_LOCK_SRC, 'assets/ui/safe_pocket.png']);
    const player = this.game.player;
    if (!player) return paths;
    for (let h = 0; h < HAND_SLOT_COUNT; h++) {
      const handItem = player.getHandSlotItem(h);
      if (handItem) {
        const src = getItemIconSrc(handItem);
        if (src) paths.add(src);
      }
    }
    for (const item of player.itemSlots) {
      if (item) {
        const src = getItemIconSrc(item);
        if (src) paths.add(src);
      }
    }
    if (this.chest?.slots) {
      for (const item of this.chest.slots) {
        if (item) {
          const src = getItemIconSrc(item);
          if (src) paths.add(src);
        }
      }
    }
    for (const recipe of CRAFT_RECIPES) {
      const outSrc = getItemIconSrc(recipe.output);
      if (outSrc) paths.add(outSrc);
      for (const costItem of recipeMaterialCosts(recipe)) {
        const costSrc = getItemIconSrc(costItem);
        if (costSrc) paths.add(costSrc);
      }
    }
    return paths;
  }

  async _prewarmInventoryIcons() {
    const bank = this.game.sprites;
    if (!bank) return;
    await bank.ensurePaths(this._collectInventoryIconPaths());
  }

  _appendStackCount(slot, amount) {
    if (!amount || amount <= 1) return;
    const label = createPixelTextImg(String(amount), this.game.mobile ? PIXEL_TEXT_SCALE_SM : PIXEL_TEXT_SCALE,{shadow: false, outlineColor:[0,0,0]});
    label.className = 'inv-stack-count inv-pixel-text-img';
    slot.appendChild(label);
  }

  _stackAmount(data) {
    if (data?.kind === 'ammo') return data.amount;
    if (data?.kind === 'consumable' || data?.kind === 'bandage') return data.amount ?? 1;
    if (data?.kind === 'material') return data.amount ?? 1;
    if (data?.kind === 'throwable') return data.amount ?? 1;
    return 0;
  }

  _weaponIcon(sprite) {
    return this._slotIcon(weaponItemSpritePath(sprite));
  }

  _itemIcon(item) {
    return this._slotIcon(getItemIconSrc(item));
  }

  _lockIcon() {
    const icon=this._slotIcon(INV_LOCK_SRC);icon.classList.add('inv-slot-lock');return icon;
  }

  _bindTooltip(slot, text, item) {
    if (!text) return;
    const show = (e) => {
      if (e.pointerType === 'touch' || this._isContextMenuOpen()) return;
      this._hoverTooltipText = text;
      this._hoverTooltipColor = ITEM_TEXT_COLORS[itemTextRarity(item)];
      this._showTooltipAt(e.clientX, e.clientY, text);
    };
    const move = (e) => {
      if (this._isContextMenuOpen()) return;
      if (this._hoverTooltipText !== text) return;
      this._showTooltipAt(e.clientX, e.clientY, text);
    };
    const hide = () => {
      if (this._hoverTooltipText === text) this._hoverTooltipText = null;
      this._hideTooltip();
    };
    slot.addEventListener('pointerenter', show);
    slot.addEventListener('pointermove', move);
    slot.addEventListener('pointerleave', hide);
  }

  _isContextMenuOpen() {
    return !!this._contextSlot && !this._contextMenuEl?.classList.contains('hidden');
  }

  _ensureInvCursor() {
    if (this._cursorEl) return;
    this._cursorEl = document.createElement('img');
    this._cursorEl.className = 'inv-cursor-follow';
    this._cursorEl.src = INV_CURSOR_SRC;
    this._cursorEl.alt = '';
    this._cursorEl.draggable = false;
    document.body.appendChild(this._cursorEl);
  }

  _enableInvCursor() {
    if (this.game.mobile) return;
    this._ensureInvCursor();
    this.root?.classList.add('inv-custom-cursor');
    document.body.classList.add('inv-custom-cursor');
    document.addEventListener('pointermove', this._onInvPointerMove);
  }

  _disableInvCursor() {
    document.removeEventListener('pointermove', this._onInvPointerMove);
    this.root?.classList.remove('inv-custom-cursor');
    document.body.classList.remove('inv-custom-cursor');
    this._hoverTooltipText = null;
    this._hideTooltip();
    if (this._cursorEl) this._cursorEl.style.visibility = 'hidden';
  }

  _moveInvCursor(e) {
    if (!this.open || !this._cursorEl || this.game.mobile) return;
    this._syncInvCursorAt(e.clientX, e.clientY);
    if (this._hoverTooltipText && !this._isContextMenuOpen()) {
      this._showTooltipAt(e.clientX, e.clientY, this._hoverTooltipText);
    }
  }

  _showTooltipAt(clientX, clientY, text) {
    if (!text) return;
    if (!this._tooltipEl) {
      this._tooltipEl = document.createElement('div');
      this._tooltipEl.className = 'inv-tooltip';
      document.body.appendChild(this._tooltipEl);
    }
    setElementPixelText(this._tooltipEl, text, PIXEL_TEXT_SCALE, { fillColor: this._hoverTooltipColor });
    this._tooltipEl.classList.add('visible');
    this._tooltipEl.style.visibility = 'hidden';
    this._tooltipEl.style.left = '0';
    this._tooltipEl.style.top = '0';
    const tip = this._tooltipEl.getBoundingClientRect();
    let left = clientX - tip.width / 2;
    let top = this.game.mobile?clientY+22:clientY - tip.height - 16;
    if (top < 8) top = clientY + 20;
    left = Math.max(8, Math.min(left, window.innerWidth - tip.width - 8));
    this._tooltipEl.style.left = `${left}px`;
    top=Math.max(12,Math.min(top,(window.visualViewport?.height??window.innerHeight)-tip.height-12));
    this._tooltipEl.style.top = `${top}px`;
    this._tooltipEl.style.visibility = 'visible';
  }

  _hideTooltip() {
    if (!this._tooltipEl) return;
    this._tooltipEl.classList.remove('visible');
    this._tooltipEl.style.visibility = 'hidden';
  }

  _ensureContextMenu() {
    if (this._contextMenuEl) return;
    const el = document.createElement('div');
    el.className = 'inv-context-menu inv-raid-context hidden';
    el.innerHTML = `
      <div class="item-tooltip-heading">
        <img class="item-tooltip-preview" alt="">
        <p class="inv-context-title"></p>
      </div>
      <p class="inv-context-desc"></p>
      <div class="inv-context-actions"></div>
    `;
    el.addEventListener('pointerleave', (e) => this._onContextMenuPointerLeave(e));
    document.body.appendChild(el);
    this._contextMenuEl = el;
    this._contextMenuResizeObserver = new ResizeObserver(() => {
      if (this._isContextMenuOpen()) this._positionContextMenu(this._contextAnchorEl);
    });
    this._contextMenuResizeObserver.observe(el);
  }

  _onContextMenuPointerLeave(e) {
    if(this._contextPinned)return;
    if (this.game.mobile || this._sliderPointerId != null
      || document.activeElement?.matches('.inv-context-amount-slider')) return;
    if (!this._contextSlot || this._contextMenuEl?.classList.contains('hidden')) return;
    const next = e.relatedTarget;
    if (next && (next === this._contextAnchorEl || this._contextAnchorEl?.contains(next))) return;
    this._hideContextMenu();
  }

  _onContextSlotPointerLeave(e) {
    if(this._contextPinned)return;
    if (this.game.mobile || this._sliderPointerId != null) return;
    if (!this._contextSlot || this._contextAnchorEl !== e.currentTarget) return;
    const next = e.relatedTarget;
    if (next?.closest?.('.inv-context-menu')) return;
    this._hideContextMenu();
  }

  _bindContextAction(btn, handler) {
    const run = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      handler();
    };
    btn.addEventListener('pointerup', run);
  }

  _setBtnLabel(btn, text, scale = PIXEL_TEXT_SCALE) {
    if (!btn) return;
    setElementPixelText(btn, text, scale);
    btn.classList.add('inv-pixel-text-btn');
    if (btn.classList.contains('inv-context-btn')) btn.classList.add('ui-slice-button');
  }

  _getContextAnchorEl(container, index) {
    const hand = this._handIndexFromZone(container);
    if (hand >= 0) {
      return this.weaponsEl?.querySelector(`[data-drop-zone="${this._handZoneName(hand)}"]`);
    }
    if (container === 'equipment') {
      return this.equipmentEl?.querySelector(`.inv-equip-slot[data-slot-index="${index}"]`);
    }
    const root = container === 'chest' ? this.chestEl : this.itemsEl;
    const cls = container === 'chest' ? 'inv-chest-slot' : 'inv-item-slot';
    return root?.querySelector(`.${cls}[data-slot-index="${index}"]`);
  }

  _reopenContextMenu() {
    if (!this._contextSlot || this._contextMenuEl?.classList.contains('hidden')) return;
    const { container, index } = this._contextSlot;
    const anchor = this._getContextAnchorEl(container, index);
    if (!anchor) {
      this._hideContextMenu();
      return;
    }
    const player = this.game.player;
    const item = this._itemForContainer(container, index, player);
    if (!item) {
      this._hideContextMenu();
      return;
    }
    this._contextAnchorEl = anchor;
    this._refreshContextMenuContent(container, index, anchor);
  }

  _renderAfterContextAction() {
    this.render({ keepContextMenu: true });
  }

  _hideContextMenu() {
    this._contextPinned=false;
    this._sliderGesture?.abort();
    this._sliderGesture = null;
    this._sliderPointerId = null;
    this._contextSlot = null;
    this._contextAnchorEl = null;
    if (!this._contextMenuEl) return;
    this._contextMenuEl.classList.add('hidden');
  }

  _positionContextMenu(anchorEl) {
    if (!this._contextMenuEl || !anchorEl) return;
    const slotRect = anchorEl.getBoundingClientRect();
    this._contextMenuEl.style.visibility = 'hidden';
    const viewport = window.visualViewport;
    const minX = (viewport?.offsetLeft ?? 0) + 8;
    const minY = (viewport?.offsetTop ?? 0) + 8;
    const maxX = minX + (viewport?.width ?? window.innerWidth) - 16;
    const maxY = minY + (viewport?.height ?? window.innerHeight) - 16;
    this._contextMenuEl.style.maxWidth = Math.max(0, maxX - minX) + 'px';
    this._contextMenuEl.style.maxHeight = Math.max(0, maxY - minY) + 'px';
    this._contextMenuEl.classList.remove('hidden');
    const box = this._contextMenuEl.getBoundingClientRect();

    let left = slotRect.right - 6;
    let top = slotRect.top + (slotRect.height - box.height) * 0.5;
    if (this.game.mobile) {
      const touch = positionTouchItemTooltip(slotRect, box, minX, minY, maxX, maxY);
      left = touch.x;
      top = touch.y;
      if (touch.maxHeight !== undefined) this._contextMenuEl.style.maxHeight = touch.maxHeight + 'px';
    } else {
      if (left + box.width > maxX) left = slotRect.left - box.width + 6;
      left = Math.max(minX, Math.min(left, maxX - box.width));
      top = Math.max(minY, Math.min(top, maxY - box.height));
    }
    this._contextMenuEl.style.left = `${left}px`;
    this._contextMenuEl.style.top = `${top}px`;
    this._contextMenuEl.style.visibility = 'visible';
  }

  _showContextMenu(e, container, index, anchorEl) {
    if (!this.open || !this.root?.classList.contains('open') || !anchorEl?.isConnected) return;
    const player = this.game.player;
    const item = this._itemForContainer(container, index, player);
    if (!item || !anchorEl) return;

    e?.preventDefault?.();
    e?.stopPropagation?.();
    this._hoverTooltipText = null;
    this._hideTooltip();
    this._ensureContextMenu();
    this._contextSlot = { container, index };
    this._contextAnchorEl = anchorEl;
    this._refreshContextMenuContent(container, index, anchorEl);
    this._positionContextMenu(anchorEl);
    if (e) this._syncInvCursorAt(e.clientX, e.clientY);
  }

  _refreshContextMenuContent(container, index, anchorEl) {
    const player = this.game.player;
    const item = this._itemForContainer(container, index, player);
    if (!item || !anchorEl) return;

    const handIndex = this._handIndexFromZone(container);
    const isEquippedHand = handIndex >= 0;

    const preview = this._contextMenuEl.querySelector('.item-tooltip-preview');
    const iconSrc = getItemIconSrc(item);
    preview.hidden = !iconSrc;
    if (iconSrc && preview.getAttribute('src') !== iconSrc) preview.src = iconSrc;
    const title = this._contextMenuEl.querySelector('.inv-context-title');
    const desc = this._contextMenuEl.querySelector('.inv-context-desc');
    const actions = this._contextMenuEl.querySelector('.inv-context-actions');
    const maxTextW = Math.max(120, Math.min(this.game.mobile ? 326 : 410, (this._contextMenuEl.offsetWidth || (this.game.mobile ? 280 : 420)) - 28));
    title.dataset.rarity = itemTextRarity(item);
    setElementWrappedPixelText(title, getItemDisplayName(item), maxTextW, this.game.mobile ? PIXEL_TEXT_SCALE : PIXEL_TEXT_SCALE + 1, { fillColor: ITEM_TEXT_COLORS[title.dataset.rarity] });
    setElementWrappedPixelText(desc, this._contextDetailText(item), maxTextW, this.game.mobile ? PIXEL_TEXT_SCALE_SM : PIXEL_TEXT_SCALE);
    const salePrice = getSellPrice(item);
    if (salePrice > 0 && item.key !== 'cash' && !isCarKeyItem(item)) {
      const sale = document.createElement('span');
      sale.className = 'item-sell-price';
      setElementPixelText(sale, 'Sell price: ' + salePrice * (item.amount ?? 1), PIXEL_TEXT_SCALE_SM);
      desc.append(sale);
    }
    if (item.kind === 'weapon' && WEAPONS[item.key]) {
      const required = getWeaponAmmoType(item.key);
      const ammo = item.ammo ?? WEAPONS[item.key].magSize;
      const ammoType = ammo > 0 && ammoFamily(item.loadedAmmoType) === required ? item.loadedAmmoType : required;
      const text = ammo + '/' + WEAPONS[item.key].magSize;
      const row = document.createElement('span');
      row.className = 'weapon-tooltip-ammo-row';
      const label = createPixelTextImg(text, PIXEL_TEXT_SCALE_SM);
      label.alt = text;
      const icon = document.createElement('img');
      icon.className = 'weapon-tooltip-ammo';
      icon.src = ammoSpritePath(ammoType);
      icon.alt = AMMO_TYPES[ammoType]?.name ?? 'Ammo';
      row.append(label, icon);
      desc.append(row);
    }
    actions.innerHTML = '';
    if (container === 'item' && this.game.raidProfile?.deployed && !isCarKeyItem(item)) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'inv-context-btn';
      this._setBtnLabel(button, 'Safe Pocket');
      this._bindContextAction(button, () => {
        if (player.itemSlots[index] !== item || !player.isItemSlotUnlocked(index)) return;
        player.itemSlots[index] = player.safePocket ?? null;
        player.safePocket = item;
        this._hideContextMenu();
        this.render();
        this.game._saveRaidCheckpoint();
      });
      actions.append(button);
    }
    if((container==='item'||container==='chest')&&isContainer(item)){
      const btn=document.createElement('button');btn.type='button';btn.className='inv-context-btn';this._setBtnLabel(btn,'Open');
      this._bindContextAction(btn,()=>{
        let storage=player;
        if(container==='chest'){
          storage=Object.create(player);storage.itemSlots=this.chest.slots;storage.storageCapacity=this.chest.slots.length;storage.storageColumns=storage.storageCapacity===5?5:4;storage.isItemSlotUnlocked=i=>i>=0&&i<storage.storageCapacity;
        }
        const ground = container === 'item' ? this.game.groundDrops : null;
        const rewards = openContainer(storage, index, ground && (overflow => {
          for (const reward of overflow) ground.dropAt(player.x, player.z, reward, player, { preserve: true });
          this.game.items?.setPickupMsg('Extra rewards dropped nearby.');
          return true;
        }));
        if (!rewards) this.game.items?.setPickupMsg('Not enough room to open this container.');
        if(container==='chest')this.chest.slots=storage.itemSlots;
        this.game.audio.cue(rewards ? (isPack(item) ? 'packOpen' : 'containerOpen') : 'error');
        this._renderAfterContextAction();
        if (rewards && isPack(item)) {
          this._hideContextMenu();
          showPackRewards(this.root, item, rewards);
        }
      });actions.appendChild(btn);
    }
    if(itemWidth(item)>1 && (container==='item'||container==='chest')) {
      const rotate=document.createElement('button');rotate.type='button';rotate.className='inv-context-btn';this._setBtnLabel(rotate,'Rotate');
      this._bindContextAction(rotate,()=>{
        const slots=container==='item'?player.itemSlots:this.chest?.slots;if(!slots)return;
        const previous=item.rotated;item.rotated=!item.rotated;
        const cap=container==='item'?player.inventoryCapacity:slots.length, cols=container==='item'?5:slots.length===5?5:4;
        if(storageLayout(slots,cap,cols).overflow)item.rotated=previous;
        this.render();
      });actions.appendChild(rotate);
    }

    if (item.kind === 'weapon' && WEAPONS[item.key]) {
      if (container === 'item') {
        const equipBtn = document.createElement('button');
        equipBtn.type = 'button';
        equipBtn.className = 'inv-context-btn';
        this._setBtnLabel(equipBtn, 'Equip');
        this._bindContextAction(equipBtn, () => {
          this._contextEquipWeapon(index, container);
        });
        actions.appendChild(equipBtn);
      }

      const magAmmo = Math.max(0, Math.floor(item.ammo ?? 0));
      if (magAmmo > 0 && (container === 'item' || container === 'chest' || isEquippedHand)) {
        const ammoBtn = document.createElement('button');
        ammoBtn.type = 'button';
        ammoBtn.className = 'inv-context-btn';
        this._setBtnLabel(ammoBtn, 'Take ammo');
        this._bindContextAction(ammoBtn, () => {
          if (isEquippedHand && handIndex === player.activeHandSlot) {
            const result = player.takeAmmoFromEquippedGun();
            if (result.ok) {
              this.game.items.setPickupMsg(`+${result.taken} ammo`);
              this.game.audio.pickup();
            }
          } else if (isEquippedHand) {
            const handItem = player.getHandSlotItem(handIndex);
            const result = player.takeLoadedAmmoFromWeapon(handItem);
            if (result.ok) {
              player.restoreHandSlot(handIndex, handItem);
              this.game.items.setPickupMsg(`+${result.taken} ammo`);
              this.game.audio.pickup();
            }
          } else {
            this._contextTakeAmmo(index, container);
            return;
          }
          this._renderAfterContextAction();
        });
        actions.appendChild(ammoBtn);
      }
    } else if (item.kind === 'melee' && MELEE_WEAPONS[item.key]) {
      if (container === 'item' || container === 'chest') {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'inv-context-btn';
        this._setBtnLabel(btn, 'Equip');
        this._bindContextAction(btn, () => {
          this._contextEquipMelee(index, container);
        });
        actions.appendChild(btn);
      }
    } else if (equipmentSlotFor(item) >= 0 && container === 'item') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'inv-context-btn';
      this._setBtnLabel(btn, 'Equip');
      this._bindContextAction(btn, () => {
        const target = equipmentSlotFor(item);
        if (player.equipEquipmentFromInventory(index, target)) this.game.audio?.inventoryEquip();
        this._renderAfterContextAction();
      });
      actions.appendChild(btn);
    } else if (container === 'equipment') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'inv-context-btn';
      this._setBtnLabel(btn, 'Unequip');
      this._bindContextAction(btn, () => {
        const equipped = player.suspendEquipmentForDrag(index);
        if (!equipped) return;
        const result = player.tryStoreItem(equipped);
        if (!result.ok) {
          this.game.groundDrops.dropAt(player.x, player.z, equipped, player, { preserve: true });
        }
        this._renderAfterContextAction();
      });
      actions.appendChild(btn);
    }

    if (canRecycleItem(item, this.game.player?.raidLevel ?? 1) && container === 'item') {
      this._appendRaidQuantityAction(actions, 'Recycle', item, this._stackAmountForSplit(item) || 1,
        (count) => this._tryRecycleItem(index, container, count));
    }

    if (container === 'item' && item.kind === 'material' && ['fuel', 'car_repair_kit'].includes(item.key)) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'inv-context-btn ui-action-red';
      this._setBtnLabel(button, item.key === 'fuel' ? 'Refuel' : 'Repair car');
      this._bindContextAction(button, () => {
        this.game.serviceCar(index);
        this._renderAfterContextAction();
      });
      actions.append(button);
    }

    if ((isBinoculars(item) || isAccessItem(item) || normalizeConsumableItem(item) || normalizeThrowableItem(item) || (item.kind==='material'&&PLACEABLE_TOOLS.includes(item.key))) && container === 'item') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'inv-context-btn';
      this._setBtnLabel(btn, 'Use');
      btn.classList.add('ui-action-red');
      this._bindContextAction(btn, () => {
        this._useConsumable(this.game.player, index);
        this._renderAfterContextAction();
      });
      actions.appendChild(btn);

    }

    if (this._canSplitStack(item) && (container === 'item' || container === 'chest')) {
      this._appendRaidQuantityAction(actions, 'Split', item, this._stackAmountForSplit(item) - 1,
        (count) => this._splitStack(container, index, count));
    }
  }

  _appendRaidQuantityAction(actions, action, item, maximum, apply) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'inv-context-btn';
    this._setBtnLabel(button, action);
    this._bindContextAction(button, () => {
      const anchor = this._contextAnchorEl;
      this._hideContextMenu();
      this.quantityDialog = this.game.raidBase.openQuantityDialog(action, item, maximum, (count, report) => {
        if (!apply(count)) {
          report(action === 'Split' ? 'No empty slot' : 'Cannot recycle this item');
          return false;
        }
        this.render();
        return true;
      }, null, { host: this.root, anchor, level: this.game.player.raidLevel });
      const cursor = this._cursorEl;
      if (cursor && !this.game.mobile && cursor.showPopover) {
        cursor.setAttribute('popover', 'manual');
        cursor.showPopover();
        this.quantityDialog.addEventListener('close', () => {
          if (cursor.matches(':popover-open')) cursor.hidePopover();
          cursor.removeAttribute('popover');
        }, { once: true });
      }
    });
    actions.append(button);
  }

  _syncInvCursorAt(clientX, clientY) {
    if (!this.open || !this._cursorEl || this.game.mobile) return;
    this._cursorEl.style.visibility = 'visible';
    this._cursorEl.style.left = `${clientX}px`;
    this._cursorEl.style.top = `${clientY}px`;
  }

  _isStackableItem(item) {
    return item?.kind === 'ammo' || item?.kind === 'bandage' || item?.kind === 'material';
  }

  _groupStacksInContainer(container, focusIndex) {
    const slots = container === 'chest' ? this.chest?.slots : this.game.player?.itemSlots;
    if (!slots) return;
    const focus = slots[focusIndex];
    if (!this._isStackableItem(focus)) return;

    let total = focus.kind === 'bandage' || focus.kind === 'material'
      ? (focus.amount ?? 1)
      : (focus.amount ?? 0);
    for (let i = 0; i < slots.length; i++) {
      if (i === focusIndex) continue;
      const s = slots[i];
      const matches = focus.kind === 'bandage'
        ? bandageItemsMatch(s, focus)
        : focus.kind === 'material'
          ? materialItemsMatch(s, focus)
          : ammoItemsMatch(s, focus);
      if (!matches) continue;
      total += focus.kind === 'bandage' || focus.kind === 'material'
        ? (s.amount ?? 1)
        : (s.amount ?? 0);
      slots[i] = null;
    }

    const stackMax = focus.kind === 'bandage'
      ? BANDAGE_STACK_MAX
      : focus.kind === 'material'
        ? materialStackMax(focus)
        : AMMO_STACK_MAX;
    const inFocus = Math.min(stackMax, total);
    if (focus.kind === 'bandage') {
      slots[focusIndex] = { kind: 'bandage', amount: inFocus };
    } else if (focus.kind === 'material') {
      slots[focusIndex] = { ...focus, amount: inFocus };
    } else {
      slots[focusIndex] = { kind: 'ammo', ammoType: focus.ammoType, amount: inFocus };
    }
    total -= inFocus;

    while (total > 0) {
      const empty = this._findEmptySlot(slots, container, -1);
      if (empty < 0) break;
      const add = Math.min(stackMax, total);
      if (focus.kind === 'bandage') {
        slots[empty] = { kind: 'bandage', amount: add };
      } else if (focus.kind === 'material') {
        slots[empty] = { ...focus, amount: add };
      } else {
        slots[empty] = { kind: 'ammo', ammoType: focus.ammoType, amount: add };
      }
      total -= add;
    }

    this.game.audio?.inventoryMove();
  }

  _stackAmountForSplit(item) {
    if (item?.kind === 'ammo') return item.amount ?? 0;
    if (item?.kind === 'bandage' || item?.kind === 'consumable' || item?.kind === 'throwable') return item.amount ?? 1;
    if (item?.kind === 'material') return item.amount ?? 1;
    return 0;
  }

  _canSplitStack(item) {
    return (this._isStackableItem(item) || !!normalizeConsumableItem(item) || !!normalizeThrowableItem(item)) && this._stackAmountForSplit(item) > 1;
  }

  _findEmptySlot(slots, container, skipIndex) {
    const player = this.game.player;
    for (let i = 0; i < slots.length; i++) {
      if (i === skipIndex || slots[i] != null) continue;
      if (container === 'item' && !player?.isItemSlotUnlocked(i)) continue;
      return i;
    }
    return -1;
  }

  _splitStack(container, index, splitOff = null) {
    const slots = container === 'chest' ? this.chest?.slots : this.game.player?.itemSlots;
    if (!slots) return false;
    const item = slots[index];
    if (!this._canSplitStack(item)) return false;

    const total = this._stackAmountForSplit(item);
    if (splitOff == null) splitOff = total - Math.ceil(total / 2);
    splitOff = Math.max(1, Math.min(total - 1, Math.floor(splitOff)));
    const keep = total - splitOff;
    if (splitOff <= 0 || keep <= 0) return false;

    const emptyIdx = this._findEmptySlot(slots, container, index);
    if (emptyIdx < 0) return false;

    if (item.kind === 'ammo') {
      slots[index] = { kind: 'ammo', ammoType: item.ammoType, amount: keep };
      slots[emptyIdx] = { kind: 'ammo', ammoType: item.ammoType, amount: splitOff };
    } else if (item.kind === 'bandage') {
      slots[index] = { kind: 'bandage', amount: keep };
      slots[emptyIdx] = { kind: 'bandage', amount: splitOff };
    } else if (item.kind === 'consumable' || item.kind === 'throwable') {
      slots[index] = { ...item, amount: keep };
      slots[emptyIdx] = { ...item, amount: splitOff };
    } else if (item.kind === 'material') {
      slots[index] = { ...item, amount: keep };
      slots[emptyIdx] = { ...item, amount: splitOff };
    } else {
      return false;
    }

    this.game.audio?.inventoryMove();
    return true;
  }

  _bindStackDoubleClick(slot, container, index, item) {
    if (!this._isStackableItem(item)) return;

    const group = (e) => {
      e.preventDefault();
      e.stopPropagation();
      this._stackTapKey = null;
      this._hideContextMenu();
      this._groupStacksInContainer(container, index);
      this.render();
    };

    slot.addEventListener('dblclick', (e) => {
      if (this.game.mobile) return;
      group(e);
    });


  }

  _contextEquipWeapon(index, container) {
    const player = this.game.player;
    if (!player) return;
    if (container === 'item') {
      player.swapItemSlotWithMain(index);
      this.game.audio?.inventoryEquip();
    } else if (container === 'chest' && this.chest) {
      const item = this.chest.slots[index];
      if (!item) return;
      player.equipWeaponFromChest(this.chest.slots, index, item);
      this.game.audio?.inventoryEquip();
    }
    this._hideContextMenu();
    this.render();
  }

  _contextEquipMelee(index, container) {
    const player = this.game.player;
    if (!player) return;
    if (container === 'item') {
      player.equipMeleeFromSlot(index);
      this.game.audio?.inventoryEquip();
    } else if (container === 'chest' && this.chest) {
      const item = this.chest.slots[index];
      if (!item) return;
      player.equipMeleeFromChest(this.chest.slots, index, item);
      this.game.audio?.inventoryEquip();
    }
    this._hideContextMenu();
    this.render();
  }

  _contextTakeAmmo(index, container) {
    const player = this.game.player;
    if (!player) return;
    const item = container === 'chest'
      ? this.chest?.slots[index]
      : player.itemSlots[index];
    if (!item) return;
    const result = player.takeLoadedAmmoFromWeapon(item);
    if (result.ok) {
      this.game.items.setPickupMsg(`+${result.taken} ammo`);
      this.game.audio.pickup();
    }
    this._renderAfterContextAction();
  }

  _bindContextMenu(slot, container, index) {
    slot.addEventListener('contextmenu', (e) => {
      if (slot.disabled) return;
      const player = this.game.player;
      if (!this._itemForContainer(container, index, player)) return;
      this._showContextMenu(e, container, index, slot);
    });
    slot.addEventListener('pointerleave', (e) => this._onContextSlotPointerLeave(e));
    slot.addEventListener('click',e=>{
      if(slot.disabled||e.ctrlKey||e.metaKey||this._isShiftClick(e))return;
      if(this._skipClick){this._skipClick=false;e.preventDefault();e.stopImmediatePropagation();return;}
      if(this.drag?.moved)return;
      const item=this._itemForContainer(container,index,this.game.player);if(!item)return;
      if (this.game.mobile) {
        const tapKey = container + ':' + index, now = performance.now();
        const doubleTap = this._quickTap?.key === tapKey && now - this._quickTap.time < 400;
        this._quickTap = doubleTap ? null : { key: tapKey, time: now };
        if (doubleTap) {
          e.preventDefault(); e.stopImmediatePropagation(); this._hideContextMenu();
          if (container === 'chest') {
            const result = this.game.player.tryLootItem(item);
            if (result.ok) { this.chest.slots[index] = result.remainder; this.game.audio?.pickup(); }
            this.render();
          } else if (container === 'item' && !this.chestMode && this._useConsumable(this.game.player, index)) {
            if (this.open) this.render();
          } else this._runShiftClick(container, index);
          return;
        }
      }
      e.preventDefault();e.stopImmediatePropagation();this.selectedSlot=null;this.selectedChestSlot=null;
      this._showContextMenu(e,container,index,slot);this._contextPinned=true;
    },true);
  }

  findQuickUseSlot() {
    const player = this.game.player;
    if (!player) return -1;
    return player.itemSlots.findIndex((item, index) => {
      if (!item || !player.isItemSlotUnlocked(index) || isAccessItem(item) || isCarKeyItem(item)) return false;
      if (normalizeConsumableItem(item)) return true;
      return Boolean(isBinoculars(item) || normalizeThrowableItem(item)
        || (item.kind === 'material' && (item.key === 'fuel' || item.key === 'car_repair_kit'
          || PLACEABLE_TOOLS.includes(item.key))));
    });
  }

  quickUse() {
    const index = this.findQuickUseSlot();
    if (index < 0) return;
    const item = this.game.player.itemSlots[index];
    if (item.kind === 'material' && (item.key === 'fuel' || item.key === 'car_repair_kit')) {
      this.game.serviceCar(index);
    } else {
      this._useConsumable(this.game.player, index);
    }
  }

  _useConsumable(player, index, ready = false) {
    const item = player.itemSlots[index];
    if (isBinoculars(item) || isAccessItem(item) || normalizeThrowableItem(item) || (item?.kind==='material'&&PLACEABLE_TOOLS.includes(item.key))) {
      if (isBinoculars(item)) this.game._raiseBinoculars(index);
      else this.game.heldThrowable = { index, key: item.key };
      this.close();
      return true;
    }
    const normalized = normalizeConsumableItem(item);
    if (!normalized) return false;
    const heal = getConsumableHealAmount(normalized.key);
    if (normalized.key === 'armor_plate' && player.armor >= 50) return false;
    if (!ready && (heal > 0 || normalized.key === 'vaccine' || normalized.key === 'armor_plate')) {
      if (this.pendingHeal?.player === player || !player.isItemSlotUnlocked(index)) return false;
      if (heal > 0 && player.health >= player.maxHealth) {
        this.game.items.setPickupMsg('Already at full health', { error: true });
        return false;
      }
      const duration = normalized.key === 'medkit' ? 1.8 : 1;
      this.pendingHeal = { player, index, item, key: normalized.key, duration, remaining: duration };
      this.game.audio.cue('healStart');
      const time = performance.now() / 1000;
      player.cancelReload(time);
      player.melee.chargeStartedAt = null;
      player.melee.swingUntil = time;
      this.close();
      return true;
    }
    if (normalized.key === 'armor_plate') {
      player.armor = 50;
    } else if (normalized.key === 'vaccine') {
      const time = performance.now() / 1000;
      player.adrenaline = { speedUntil: time + 5, nextTick: time + 1, ticks: 10 };
    } else {
      if (heal <= 0) return false;
      if (player.health >= player.maxHealth) {
        this.game.items.setPickupMsg('Already at full health', { error: true });
        return false;
      }
      if (!player.heal(heal)) return false;
      if (player.raidStats) player.raidStats.healsUsed = (player.raidStats.healsUsed ?? 0) + 1;
    }
    const left = (normalized.amount ?? 1) - 1;
    if (left <= 0) player.itemSlots[index] = null;
    else player.itemSlots[index] = { kind: 'consumable', key: normalized.key, amount: left };
    this.game.items.setPickupMsg(heal ? `+${heal} HP` : normalized.key === 'armor_plate' ? 'Armor equipped' : 'Adrenaline active');
    this.game.audio.cue(normalized.key === 'armor_plate' ? 'armorEquip' : normalized.key === 'vaccine' ? 'adrenaline' : 'healDone');
    return true;
  }

  _tryRecycleItem(index, container = 'item', count = 1) {
    if (container !== 'item') return false;
    const player = this.game.player;
    const item = player?.itemSlots[index];
    if (!item || !canRecycleItem(item, player.raidLevel ?? 1)) {
      this.game.items?.setPickupMsg?.('Cannot recycle that item', { error: true });
      return false;
    }
    const maxCount = this._stackAmountForSplit(item);
    const recycleCount = Math.max(1, Math.min(maxCount, Math.floor(count)));
    const yields = getRecycleYields(item, recycleCount, player.raidLevel ?? 1);
    if (!yields?.length || !this.game.groundDrops || !player.isItemSlotUnlocked(index)) return false;
    if (item.kind === 'material' || item.kind === 'bandage' || item.kind === 'consumable' || item.kind === 'ammo') {
      const amount = item.amount ?? 1;
      if (amount <= recycleCount) player.itemSlots[index] = null;
      else player.itemSlots[index] = { ...item, amount: amount - recycleCount };
    } else if (recycleCount > 1) {
      this.game.items?.setPickupMsg?.('Can only recycle one at a time', { error: true });
      return false;
    } else {
      player.itemSlots[index] = null;
    }
    const overflow = applyRecycleYields(player, yields);
    for (const material of overflow) {
      this.game.groundDrops.dropAt(player.x, player.z, material, player, { preserve: true });
    }
    if (this.selectedSlot === index && !player.itemSlots[index]) this.selectedSlot = null;
    this.game.audio?.inventoryPlace();
    this.game.items?.setPickupMsg?.(overflow.length ? 'Recycled. Extra materials dropped.' : 'Item recycled');
    return true;
  }

  _onItemSlotClick(index, player) {
    if (this.selectedSlot === null) {
      this.selectedSlot = index;
      this.render();
      return;
    }
    if (this.selectedSlot === index) {
      this.selectedSlot = null;
      this.render();
      return;
    }
    player.swapItemSlots(this.selectedSlot, index);
    this.game.audio?.inventoryMove();
    this.selectedSlot = null;
    this.render();
  }

  _onChestSlotClick(index) {
    if (!this.chest) return;
    if (this.selectedChestSlot === null) {
      this.selectedChestSlot = index;
      this.render();
      return;
    }
    if (this.selectedChestSlot === index) {
      this.selectedChestSlot = null;
      this.render();
      return;
    }
    const tmp = this.chest.slots[this.selectedChestSlot];
    this.chest.slots[this.selectedChestSlot] = this.chest.slots[index];
    this.chest.slots[index] = tmp;
    this.game.audio?.inventoryMove();
    this.selectedChestSlot = null;
    this.render();
  }

  _canDropOnMain() {
    return this._canDropOnHand(0);
  }

  _canDropOnMelee() {
    return this._canDropOnHand(1);
  }

  _dragItemData() {
    if (this.drag?.stashedItem) return this.drag.stashedItem;
    if (this.drag?.fromType === 'pocket') return this.drag.player.safePocket;
    if (this.drag?.fromType === 'chest') {
      return this.chest?.slots[this.drag.fromIndex ?? -1] ?? null;
    }
    return this.drag?.player?.itemSlots[this.drag?.fromIndex ?? -1] ?? null;
  }

  _pickUpDragItem() {
    const { fromType, fromIndex, player } = this.drag ?? {};
    if (fromType === 'pocket') {
      this.drag.stashedItem = player.safePocket;
      player.safePocket = null;
    } else if (fromType === 'hand0' || fromType === 'main') {
      const item = player?.suspendHandSlotForDrag(0);
      if (!item) return;
      this.drag.stashedItem = item;
    } else if (fromType === 'hand1' || fromType === 'melee') {
      const item = player?.suspendHandSlotForDrag(1);
      if (!item) return;
      this.drag.stashedItem = item;
    } else if (fromType === 'equipment') {
      const item = player?.suspendEquipmentForDrag(fromIndex);
      if (!item) return;
      this.drag.stashedItem = item;
    } else if (fromType === 'chest') {
      const item = this.chest?.slots[fromIndex];
      if (!item) return;
      this.drag.stashedItem = item;
      this.chest.slots[fromIndex] = null;
    } else if (player && fromIndex != null) {
      const item = player.itemSlots[fromIndex];
      if (!item) return;
      this.drag.stashedItem = item;
      player.itemSlots[fromIndex] = null;
    }
    if(this.drag?.stashedItem)this.drag.originalItem=structuredClone(this.drag.stashedItem);
    this.drag?.sourceEl?.classList.add('inv-drag-source');
    this.game.audio?.inventoryMove();
  }

  _restoreDragItem() {
    const { fromType, fromIndex, player, stashedItem } = this.drag ?? {};
    if (!stashedItem) return;
    if(this.drag.originalItem){for(const key of Object.keys(stashedItem))delete stashedItem[key];Object.assign(stashedItem,this.drag.originalItem);}
    if (fromType === 'pocket') {
      player.safePocket = stashedItem;
    } else if (fromType === 'hand0' || fromType === 'main') {
      if (!player?.getHandSlotItem(0)) player?.restoreHandSlot(0, stashedItem);
    } else if (fromType === 'hand1' || fromType === 'melee') {
      if (!player?.getHandSlotItem(1)) player?.restoreHandSlot(1, stashedItem);
    } else if (fromType === 'equipment') {
      if (!player?.equipmentSlots[fromIndex]) player?.restoreEquipmentSlot(fromIndex, stashedItem);
    } else if (fromType === 'chest') {
      if (this.chest?.slots[fromIndex] == null) this.chest.slots[fromIndex] = stashedItem;
    } else if (player && fromIndex != null && player.itemSlots[fromIndex] == null) {
      player.itemSlots[fromIndex] = stashedItem;
    }
  }

  _bindHandSlotDrag(slot, handIndex, player) {
    const zone = this._handZoneName(handIndex);
    slot.addEventListener('pointerdown', (e) => {
      if (this._isShiftClick(e)) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (!player.getHandSlotItem(handIndex)) return;
      e.preventDefault();
      slot.setPointerCapture?.(e.pointerId);
      this._beginDrag(e, zone, -1, player, slot);
    });
  }

  _bindEquipmentSlotDrag(slot, index, player) {
    slot.addEventListener('pointerdown', (e) => {
      if (this._isShiftClick(e)) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (!player.equipmentSlots[index]) return;
      e.preventDefault();
      slot.setPointerCapture?.(e.pointerId);
      this._beginDrag(e, 'equipment', index, player, slot);
    });
  }

  _bindItemSlotDrag(slot, index, player, container = 'item') {
    slot.dataset.slotIndex = String(index);
    slot.dataset.slotContainer = container;
    slot.addEventListener('pointerdown', (e) => {
      if (this._isShiftClick(e)) return;
      if (slot.disabled) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (!this._slotItemAt(container, index, player)) return;
      e.preventDefault();
      slot.setPointerCapture?.(e.pointerId);
      this._beginDrag(e, container, index, player, slot);
    });
  }

  _slotItemAt(container, index, player) {
    if (container === 'pocket') return player?.safePocket ?? null;
    if (container === 'chest') return this.chest?.slots[index] ?? null;
    return player?.itemSlots[index] ?? null;
  }

  _beginDrag(e, fromType, index, player, sourceEl) {
    this._cancelDrag();
    this._hoverTooltipText = null;
    this._hideTooltip();
    this.drag = {
      fromType,
      fromIndex: index,
      player,
      sourceEl,
      pointerId: e.pointerId,
      stashedItem: null,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
      ghost: null,
      dropTarget: null,
    };
    document.addEventListener('pointermove', this._onDragMove, this._dragListenerOpts);
    document.addEventListener('pointerup', this._onDragEnd, this._dragListenerOpts);
    document.addEventListener('pointercancel', this._onDragEnd, this._dragListenerOpts);
  }

  _handleDragMove(e) {
    if (!this.drag) return;
    this.drag.lastX=e.clientX;this.drag.lastY=e.clientY;
    const dx = e.clientX - this.drag.startX;
    const dy = e.clientY - this.drag.startY;
    if (!this.drag.moved) {
      if (Math.hypot(dx, dy) < 5) return;
      this._pickUpDragItem();
      if (!this.drag.stashedItem) {
        this._cancelDrag();
        return;
      }
      this.drag.moved = true;
      this.selectedSlot = null;
      this.selectedChestSlot = null;
      this._createDragGhost();
    }
    if (this.drag.ghost) {
      this.drag.ghost.style.left = `${e.clientX}px`;
      this.drag.ghost.style.top = `${e.clientY}px`;
    }
    this._updateDropTarget(e);
  }

  _createDragGhost() {
    const data = this._dragItemData();
    const ghost = document.createElement('div');
    ghost.className = 'inv-drag-ghost';
    const {width,height}=itemSize(data);
    ghost.style.width=width*80+'px';ghost.style.height=height*80+'px';
    ghost.classList.toggle('inventory-rotated-item',!!data?.rotated&&itemWidth(data)>1);
    ghost.style.setProperty('--item-width',width);ghost.style.setProperty('--item-height',height);
    const iconSrc = getItemIconSrc(data);
    if (iconSrc) ghost.appendChild(this._slotIcon(iconSrc));
    else ghost.textContent = '—';
    if(this.batchSelection?.size>1){const count=document.createElement('span');count.className='batch-drag-count';count.textContent=String(this.batchSelection.size);ghost.append(count);}
    document.body.appendChild(ghost);
    this.drag.ghost = ghost;
  }

  _isPointerOverInventoryPanels(clientX, clientY) {
    const panels = [this.panel, this.chestPanelRoot];
    for (const el of panels) {
      if (!el || el.classList.contains('hidden')) continue;
      const r = el.getBoundingClientRect();
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        return true;
      }
    }
    return false;
  }

  tryDropOnGround(e, stashedItem) {
    if (!stashedItem || !this.open) return false;
    if (this._isPointerOverInventoryPanels(e.clientX, e.clientY)) return false;
    const game = this.game;
    if (!game?.groundDrops || !game.player || !game.canvas) return false;
    const canvasRect = game.canvas.getBoundingClientRect();
    const sx = ((e.clientX - canvasRect.left) / canvasRect.width) * INTERNAL_W;
    const sy = ((e.clientY - canvasRect.top) / canvasRect.height) * INTERNAL_H;
    const w = game._screenToWorld(sx, sy);
    game.groundDrops.dropAt(w.x, w.z, stashedItem, game.player);
    game.items?.setPickupMsg(`Dropped ${getItemDisplayName(stashedItem)}`, { duration: 1.5 });
    return true;
  }

  _dropTargetFromElement(el) {
    if (!el?.closest) return null;
    const pocket = el.closest('#inv-safe-pocket');
    if (pocket) return pocket;
    const hand0 = el.closest('.inv-weapon-slot[data-drop-zone="hand0"]');
    if (hand0 && this._canDropOnHand(0)) return hand0;
    const hand1 = el.closest('.inv-weapon-slot[data-drop-zone="hand1"]');
    if (hand1 && this._canDropOnHand(1)) return hand1;
    const main = el.closest('.inv-weapon-slot[data-drop-zone="main"]');
    if (main && this._canDropOnHand(0)) return main;
    const melee = el.closest('.inv-weapon-slot[data-drop-zone="melee"]');
    if (melee && this._canDropOnHand(1)) return melee;
    const equip = el.closest('.inv-equip-slot[data-slot-index]');
    if (equip && this._canDropOnEquipment(Number(equip.dataset.slotIndex))) return equip;
    const item = el.closest('.inv-item-slot[data-slot-index]:not(.inv-locked)');
    if (item) return item;
    const chest = el.closest('.inv-chest-slot[data-slot-index]');
    if (chest) return chest;
    return null;
  }

  _updateDropTarget(e) {
    const stack = document.elementsFromPoint(e.clientX, e.clientY);
    let next = null;
    for (const el of stack) {
      if (el.classList?.contains('inv-drag-ghost')) continue;
      next = this._dropTargetFromElement(el);
      if (next) break;
    }

    if (this.drag.dropTarget === next) return;
    this.drag.dropTarget?.classList.remove('inv-drop-target');
    this.drag.dropTarget = next;
    next?.classList.add('inv-drop-target');
  }

  _mergeItemIntoSlot(player, index, item, displaced) {
    const throwable = mergeThrowableStacks(item, displaced);
    if (throwable) {
      player.itemSlots[index] = throwable.merged;
      return throwable.overflow;
    }
    if (item?.kind === 'ammo' && displaced && ammoItemsMatch(item, displaced)) {
      const merged = mergeAmmoStacks(item, displaced);
      if (merged && !merged.overflow) {
        player.itemSlots[index] = merged;
        return null;
      }
      if (merged?.merged) {
        player.itemSlots[index] = merged.merged;
        return merged.overflow;
      }
    }
    if (item?.kind === 'bandage' && displaced && bandageItemsMatch(item, displaced)) {
      const merged = mergeBandageStacks(item, displaced);
      if (merged && !merged.overflow) {
        player.itemSlots[index] = merged;
        return null;
      }
      if (merged?.merged) {
        player.itemSlots[index] = merged.merged;
        return merged.overflow;
      }
    }
    if ((item?.kind === 'consumable' || item?.kind === 'bandage') && displaced && consumableItemsMatch(item, displaced)) {
      const merged = mergeConsumableStacks(item, displaced);
      if (merged && !merged.overflow) {
        player.itemSlots[index] = merged;
        return null;
      }
      if (merged?.merged) {
        player.itemSlots[index] = merged.merged;
        return merged.overflow;
      }
    }
    if (item?.kind === 'material' && displaced && materialItemsMatch(item, displaced)) {
      const merged = mergeMaterialStacks(item, displaced);
      if (merged && !merged.overflow) {
        player.itemSlots[index] = merged;
        return null;
      }
      if (merged?.merged) {
        player.itemSlots[index] = merged.merged;
        return merged.overflow;
      }
    }
    player.itemSlots[index] = item;
    return displaced;
  }

  _placeInSlot(container, index, item) {
    if (container === 'chest') {
      if (!this.chest) return null;
      const displaced = this.chest.slots[index];
      if(displaced)delete displaced.storageCell;
      const throwable = mergeThrowableStacks(item, displaced);
      if (throwable) {
        this.chest.slots[index] = throwable.merged;
        return throwable.overflow;
      }
      if (item?.kind === 'ammo' && displaced && ammoItemsMatch(item, displaced)) {
        const merged = mergeAmmoStacks(item, displaced);
        if (merged && !merged.overflow) {
          this.chest.slots[index] = merged;
          return null;
        }
        if (merged?.merged) {
          this.chest.slots[index] = merged.merged;
          return merged.overflow;
        }
      }
      if (item?.kind === 'bandage' && displaced && bandageItemsMatch(item, displaced)) {
        const merged = mergeBandageStacks(item, displaced);
        if (merged && !merged.overflow) {
          this.chest.slots[index] = merged;
          return null;
        }
        if (merged?.merged) {
          this.chest.slots[index] = merged.merged;
          return merged.overflow;
        }
      }
      if (item?.kind === 'material' && displaced && materialItemsMatch(item, displaced)) {
        const merged = mergeMaterialStacks(item, displaced);
        if (merged && !merged.overflow) {
          this.chest.slots[index] = merged;
          return null;
        }
        if (merged?.merged) {
          this.chest.slots[index] = merged.merged;
          return merged.overflow;
        }
      }
      this.chest.slots[index] = item;
      return displaced;
    }
    const player = this.drag.player;
    if (!player?.isItemSlotUnlocked(index)) return null;
    const displaced = player.itemSlots[index];
    if(displaced)delete displaced.storageCell;
    if (item?.kind === 'weapon') return this._mergeItemIntoSlot(player, index, player._normalizeWeaponItem(item), displaced);
    return this._mergeItemIntoSlot(player, index, item, displaced);
  }

  _storeBandageInChest(bandageItem, chest) {
    let remaining = { ...bandageItem, amount: Math.floor(bandageItem.amount ?? 1) };
    if (remaining.amount <= 0) return null;

    for (let i = 0; i < chest.length && remaining.amount > 0; i++) {
      const existing = chest[i];
      if (!existing || !bandageItemsMatch(existing, remaining)) continue;
      if ((existing.amount ?? 1) >= BANDAGE_STACK_MAX) continue;
      const merged = mergeBandageStacks(remaining, existing);
      if (!merged) continue;
      if (merged.overflow) {
        chest[i] = merged.merged;
        remaining = { ...merged.overflow };
      } else {
        chest[i] = merged;
        remaining = { ...remaining, amount: 0 };
        break;
      }
    }

    while (remaining.amount > 0) {
      const emptyIdx = chest.findIndex((s) => s == null);
      if (emptyIdx < 0) break;
      const add = Math.min(BANDAGE_STACK_MAX, remaining.amount);
      chest[emptyIdx] = { kind: 'bandage', amount: add };
      remaining.amount -= add;
    }

    return remaining.amount > 0 ? remaining : null;
  }

  _storeItemInChest(item) {
    if (!this.chest || !item) return false;
    const incoming={...item};delete incoming.storageCell;
    const slots=this.chest.slots,cols=slots.length===5?5:4;
    const emptyIdx=slots.findIndex((entry,index)=>{if(entry)return false;const test=slots.slice();test[index]=incoming;return !storageLayout(test,slots.length,cols).overflow;});
    if (emptyIdx < 0) return false;
    this.chest.slots[emptyIdx] = incoming;
    return true;
  }

  _runShiftClick(container, index) {
    const player = this.game.player;
    if (!player) return;

    if (container === 'item') {
      if (!player.isItemSlotUnlocked(index)) return;
      const data = player.itemSlots[index];
      if (!data) return;
      if (this.chestMode && this.chest) {
        this._shiftInventorySlotToChest(index);
        return;
      }
      if (data.kind === 'weapon') {
        this._contextEquipWeapon(index, container);
        return;
      }
      if (data.kind === 'melee') {
        this._contextEquipMelee(index, container);
        return;
      }
      const equipmentIndex = equipmentSlotFor(data);
      if (equipmentIndex >= 0 && player.equipEquipmentFromInventory(index, equipmentIndex)) {
        this.game.audio?.inventoryEquip();
        this.render();
      } else if (this._useConsumable(player, index)) this.render();
      return;
    }

    if (container === 'chest' && this.chest) {
      const data = this.chest.slots[index];
      if (!data) return;
      const result = player.tryLootItem(data);
      if (result.ok) {
        this.chest.slots[index] = result.remainder;
        this.game.audio?.pickup();
      }
      this.render();
    }
  }

  _shiftInventorySlotToChest(index) {
    const player = this.game.player;
    if (!this.chest || !player) return;
    if (!player.isItemSlotUnlocked(index)) return;
    const item = player.itemSlots[index];
    if (!item) return;

    const chest = this.chest.slots;
    const tryStoreAmmo = (ammoItem) => {
      let remaining = { ...ammoItem, amount: Math.floor(ammoItem.amount ?? 0) };
      if (!remaining.amount || remaining.amount <= 0) return null;

      // Merge into existing ammo stacks first.
      for (let i = 0; i < chest.length && remaining.amount > 0; i++) {
        const existing = chest[i];
        if (!existing) continue;
        if (!ammoItemsMatch(existing, remaining)) continue;
        if ((existing.amount ?? 0) >= AMMO_STACK_MAX) continue;

        const merged = mergeAmmoStacks(remaining, existing);
        if (!merged) continue;

        // mergeAmmoStacks returns either:
        // - an ammo item (fully merged), or
        // - { merged, overflow } when it overflows.
        if (merged.overflow) {
          chest[i] = merged.merged;
          remaining = { ...merged.overflow };
        } else {
          chest[i] = merged;
          remaining = { ...remaining, amount: 0 };
          break;
        }
      }

      // Fill empty slots with any overflow remainder.
      while (remaining.amount > 0) {
        const emptyIdx = chest.findIndex((s) => s == null);
        if (emptyIdx < 0) break;
        const add = Math.min(AMMO_STACK_MAX, remaining.amount);
        chest[emptyIdx] = { kind: 'ammo', ammoType: remaining.ammoType, amount: add };
        remaining.amount -= add;
      }

      return remaining.amount > 0 ? remaining : null;
    };

    const itemKind = item.kind;
    let remainder = null;
    if (itemKind === 'ammo') {
      remainder = tryStoreAmmo(item);
    } else if (itemKind === 'bandage') {
      remainder = this._storeBandageInChest(item, chest);
    } else {
      if (!this._storeItemInChest(item)) return;
    }

    // Only clear the inventory slot if we stored everything.
    if (!remainder) player.itemSlots[index] = null;
    else player.itemSlots[index] = remainder;

    this.game.audio?.inventoryPlace();
    this.render();
  }

  _placeDragFromHand(handIndex, dropTarget, item, player) {
    const zone = dropTarget.dataset.dropZone;
    const targetHand = this._handIndexFromZone(zone);
    if (targetHand === handIndex) {
      player.restoreHandSlot(handIndex, item);
      return true;
    }
    if (targetHand >= 0) {
      const displaced = player.getHandSlotItem(targetHand);
      if(!canEquipHand(targetHand,item)||!canEquipHand(handIndex,displaced))return false;
      player.restoreHandSlot(targetHand, item);
      if (displaced) player.restoreHandSlot(handIndex, displaced);
      return true;
    }
    if (dropTarget.classList.contains('inv-item-slot')) {
      const toIndex = Number(dropTarget.dataset.slotIndex);
      if (!player.isItemSlotUnlocked(toIndex)) return false;
      const displaced = player.itemSlots[toIndex];
      if (displaced && (!player._normalizeHandItem(displaced)||!canEquipHand(handIndex,displaced))) return false;
      player.itemSlots[toIndex] = item.kind === 'weapon' ? player._normalizeWeaponItem(item) : item;
      if (displaced) player.restoreHandSlot(handIndex, displaced);
      else player.handSlots[handIndex] = null;
      return true;
    }
    if (dropTarget.classList.contains('inv-chest-slot') && this.chest) {
      const toIndex = Number(dropTarget.dataset.slotIndex);
      const target = this.chest.slots[toIndex];
      if (target && (!player._normalizeHandItem(target)||!canEquipHand(handIndex,target))) return false;
      const displaced = this._placeInSlot('chest', toIndex, item.kind === 'weapon' ? player._normalizeWeaponItem(item) : item);
      if (displaced) player.restoreHandSlot(handIndex, displaced);
      else player.handSlots[handIndex] = null;
      return true;
    }
    return false;
  }

  _placeDragFromEquipment(eqIndex, dropTarget, item, player) {
    const incoming = normalizeEquipmentItem(item);
    if (!incoming) return false;
    if (dropTarget.classList.contains('inv-equip-slot')) {
      const toIndex = Number(dropTarget.dataset.slotIndex);
      if (toIndex !== eqIndex) return false;
      player.restoreEquipmentSlot(eqIndex, incoming);
      return true;
    }
    if (dropTarget.classList.contains('inv-item-slot')) {
      const toIndex = Number(dropTarget.dataset.slotIndex);
      if (!player.isItemSlotUnlocked(toIndex)) return false;
      const displaced = player.itemSlots[toIndex];
      if (displaced && equipmentSlotFor(displaced) !== eqIndex) return false;
      player.itemSlots[toIndex] = { ...incoming };
      player.equipmentSlots[eqIndex] = displaced;
      return true;
    }
    if (dropTarget.classList.contains('inv-chest-slot') && this.chest) {
      const toIndex = Number(dropTarget.dataset.slotIndex);
      const target = this.chest.slots[toIndex];
      if (target && equipmentSlotFor(target) !== eqIndex) return false;
      const displaced = this._placeInSlot('chest', toIndex, incoming);
      player.equipmentSlots[eqIndex] = displaced;
      return true;
    }
    return false;
  }

  _handleDragEnd(e) {
    if (!this.drag) return;
    if (e.type === 'pointercancel') {
      this._cancelDrag();
      return;
    }
    document.removeEventListener('pointermove', this._onDragMove, this._dragListenerOpts);
    document.removeEventListener('pointerup', this._onDragEnd, this._dragListenerOpts);
    document.removeEventListener('pointercancel', this._onDragEnd, this._dragListenerOpts);
    const { pointerId, sourceEl, fromType, fromIndex, moved } = this.drag;
    if (moved) this._updateDropTarget(e);
    if (sourceEl?.hasPointerCapture?.(pointerId)) {
      sourceEl.releasePointerCapture(pointerId);
    }

    if (!moved && this._isShiftClick(e) && (fromType === 'item' || fromType === 'chest')) {
      this._clearDragVisuals();
      this._runShiftClick(fromType, fromIndex);
      this._skipClick = true;
      this.drag = null;
      return;
    }

    if(moved&&e.type==='pointerup'&&['item','chest'].includes(fromType)&&this.batchSelection.size>1&&this.batchSelection.has(fromType+':'+fromIndex)){
      this._finishBatchDrag(e);return;
    }
    const { player, dropTarget, stashedItem } = this.drag;
    this._clearDragVisuals();
    let placed = false;
    const beforeDrop = {
      items: structuredClone(player.itemSlots),
      hands: structuredClone(player.handSlots),
      equipment: structuredClone(player.equipmentSlots),
      chest: this.chest ? structuredClone(this.chest.slots) : null,
      pocket: player.safePocket,
    };

    const pocketDrop = dropTarget?.dataset.dropZone === 'pocket';
    if (moved && e.type === 'pointerup' && dropTarget && stashedItem?.kind === 'ammo'
      && fromType !== 'pocket' && !pocketDrop) {
      const zone = dropTarget.classList.contains('inv-chest-slot') ? 'chest' : dropTarget.dataset.dropZone;
      const index = Number(dropTarget.dataset.slotIndex);
      const hand = this._handIndexFromZone(zone);
      const gun = this._itemForContainer(zone, index, player);
      if (gun?.kind === 'weapon') {
        this._restoreDragItem();
        this.drag = null;
        this._skipClick = true;
        const ammoType = stashedItem.ammoType;
        if (ammoFamily(ammoType) === getWeaponAmmoType(gun.key) && !player.weapon?.reloading) {
          if (fromType === 'chest') {
            const result = player.tryLootItem(this.chest.slots[fromIndex]);
            if (result.ok) this.chest.slots[fromIndex] = result.remainder;
          }
          if (player.countInventoryAmmo(ammoType) > 0) {
            const target = hand >= 0 ? hand : player._preferredHandSlotForItem(gun);
            const equipped = hand >= 0 || (zone === 'chest'
              ? player.equipWeaponFromChest(this.chest.slots, index, gun, target)
              : player.equipIntoHandSlot(target, gun, index));
            if (equipped) {
              player.setActiveHandSlot(target);
              this.close();
              this.game._tryStartReload(performance.now() / 1000, ammoType);
              return;
            }
          }
        }
        this.render();
        return;
      }
    }

    const dropCell=dropTarget?.dataset.storageCell;
    if(stashedItem && dropCell!=null) stashedItem.storageCell=Number(dropCell);
    if (moved && dropTarget && stashedItem) {
      const fromHand = this._handIndexFromZone(fromType);
      if (pocketDrop || fromType === 'pocket') {
        placed = this._placePocketDrag(dropTarget, stashedItem, player);
        this._skipClick = true;
      } else if (fromHand >= 0) {
        placed = this._placeDragFromHand(fromHand, dropTarget, stashedItem, player);
        if (placed) this._skipClick = true;
      } else if (fromType === 'equipment') {
        placed = this._placeDragFromEquipment(fromIndex, dropTarget, stashedItem, player);
        if (placed) this._skipClick = true;
      } else if (this._handIndexFromZone(dropTarget.dataset.dropZone) >= 0
        && (stashedItem.kind === 'weapon' || stashedItem.kind === 'melee' || isAccessItem(stashedItem))) {
        const handIndex = this._handIndexFromZone(dropTarget.dataset.dropZone);
        if (fromType === 'item' && fromIndex != null) {
          placed = player.equipIntoHandSlot(handIndex, stashedItem, fromIndex);
        } else if (fromType === 'chest' && fromIndex != null && this.chest) {
          const outgoing = player.getHandSlotItem(handIndex);
          placed = player.equipIntoHandSlot(handIndex, stashedItem);
          if (placed) this.chest.slots[fromIndex] = outgoing;
        }
        if (placed) {
          this.selectedSlot = null;
          this._skipClick = true;
        }
      } else if (dropTarget.classList.contains('inv-equip-slot') && equipmentSlotFor(stashedItem) === Number(dropTarget.dataset.slotIndex)) {
        const toIndex = Number(dropTarget.dataset.slotIndex);
        const incoming = normalizeEquipmentItem(stashedItem);
        if (fromType === 'item' && fromIndex != null) {
          const outgoing = player.equipmentSlots[toIndex];
          player.equipmentSlots[toIndex] = { ...incoming };
          player.itemSlots[fromIndex] = outgoing;
          placed = true;
        } else if (fromType === 'chest' && fromIndex != null && this.chest) {
          const outgoing = player.equipmentSlots[toIndex];
          player.equipmentSlots[toIndex] = { ...incoming };
          this.chest.slots[fromIndex] = outgoing;
          placed = true;
        } else if (fromType === 'equipment' && fromIndex != null) {
          placed = this._placeDragFromEquipment(fromIndex, dropTarget, stashedItem, player);
        }
        if (placed) {
          this.selectedSlot = null;
          this._skipClick = true;
        }
      } else if (dropTarget.classList.contains('inv-chest-slot')) {
        const toIndex = Number(dropTarget.dataset.slotIndex);
        if (fromType === 'chest' && toIndex === fromIndex) {
          this.chest.slots[fromIndex] = stashedItem;
          placed = true;
        } else {
          const displaced = this._placeInSlot('chest', toIndex, stashedItem);
          if (fromType === 'item') {
            player.itemSlots[fromIndex] = displaced;
            placed = true;
          } else {
            this.chest.slots[fromIndex] = displaced;
            placed = true;
          }
        }
      } else if (dropTarget.classList.contains('inv-item-slot')) {
        const toIndex = Number(dropTarget.dataset.slotIndex);
        if (fromType === 'item' && toIndex === fromIndex) {
          player.itemSlots[fromIndex] = stashedItem;
          placed = true;
        } else if (fromType === 'chest') {
          const displaced = this._placeInSlot('item', toIndex, stashedItem);
          this.chest.slots[fromIndex] = displaced;
          placed = true;
        } else if (toIndex !== fromIndex && player.isItemSlotUnlocked(toIndex)) {
          const displaced = this._placeInSlot('item', toIndex, stashedItem);
          player.itemSlots[fromIndex] = displaced;
          this.selectedSlot = null;
          this._skipClick = true;
          placed = true;
        }
      }
    }

    if (placed && (storageLayout(player.itemSlots, player.inventoryCapacity, 5).overflow
      || (this.chest && !this.chest.isGround && beforeDrop.chest
        && storageLayout(this.chest.slots, this.chest.slots.length, this.chest.slots.length === 5 ? 5 : 4).overflow
          > storageLayout(beforeDrop.chest, beforeDrop.chest.length, beforeDrop.chest.length === 5 ? 5 : 4).overflow))) {
      player.itemSlots = beforeDrop.items;
      player.handSlots = beforeDrop.hands;
      player.equipmentSlots = beforeDrop.equipment;
      player.safePocket = beforeDrop.pocket;
      player._applyActiveHand();
      if (this.chest && beforeDrop.chest) this.chest.slots = beforeDrop.chest;
      placed = false;
    }
    if (moved && stashedItem && !placed) {
      if (this.game._tryDropFromInventoryDrag(e, stashedItem)) {
        placed = true;
      } else {
        this._restoreDragItem();
      }
    }

    if (placed) {
      const zone = dropTarget?.dataset?.dropZone;
      if (this._handIndexFromZone(zone) >= 0 || dropTarget?.classList?.contains('inv-equip-slot')) {
        this.game.audio?.inventoryEquip();
      } else {
        this.game.audio?.inventoryPlace();
      }
    }

    this.drag = null;
    if (moved) this.render();
    if (placed && (pocketDrop || fromType === 'pocket')) this.game._saveRaidCheckpoint();
  }

  _placePocketDrag(target, item, player) {
    const { fromType, fromIndex } = this.drag;
    const zone = target.dataset.dropZone;
    const index = Number(target.dataset.slotIndex);
    if (zone === 'pocket') {
      if (isCarKeyItem(item)) return false;
      const previous = player.safePocket;
      if (fromType === 'item') player.itemSlots[fromIndex] = previous;
      else if (fromType === 'chest') this.chest.slots[fromIndex] = previous;
      else if (previous) {
        const free = player.findStorageSlot(previous);
        if (free < 0) return false;
        player.itemSlots[free] = previous;
      }
      player.safePocket = item;
      return true;
    }
    if (target.classList.contains('inv-item-slot') || target.classList.contains('inv-chest-slot')) {
      const container = target.classList.contains('inv-item-slot') ? 'item' : 'chest';
      if (isCarKeyItem(this._itemForContainer(container, index, player))) return false;
      player.safePocket = this._placeInSlot(container, index, item);
      return true;
    }
    const hand = this._handIndexFromZone(zone);
    if (hand >= 0 && canEquipHand(hand, item)) {
      const previous = player.getHandSlotItem(hand);
      if (isCarKeyItem(previous) || !player._normalizeHandItem(item)) return false;
      player.restoreHandSlot(hand, item);
      player.safePocket = previous;
      return true;
    }
    if (zone === 'equipment' && equipmentSlotFor(item) === index) {
      const previous = player.equipmentSlots[index];
      player.restoreEquipmentSlot(index, item);
      player.safePocket = previous;
      return true;
    }
    return false;
  }

  _clearDragVisuals() {
    this.drag?.ghost?.remove();
    this.drag?.sourceEl?.classList.remove('inv-drag-source');
    this.root?.querySelectorAll('.inv-drop-target').forEach((el) => {
      el.classList.remove('inv-drop-target');
    });
  }

  _cancelDrag() {
    if (!this.drag) return;
    document.removeEventListener('pointermove', this._onDragMove, this._dragListenerOpts);
    document.removeEventListener('pointerup', this._onDragEnd, this._dragListenerOpts);
    document.removeEventListener('pointercancel', this._onDragEnd, this._dragListenerOpts);
    const { pointerId, sourceEl } = this.drag;
    if (sourceEl?.hasPointerCapture?.(pointerId)) {
      sourceEl.releasePointerCapture(pointerId);
    }
    const moved = this.drag.moved;
    this._restoreDragItem();
    this._clearDragVisuals();
    this.drag = null;
    if (moved) this.render();
  }

  _bindPlayerItemSlot(slot, index, player, data) {
    slot.appendChild(this._itemIcon(data));

    this._appendDurability(slot, data);
    this._appendStackCount(slot, this._stackAmount(data));
    this._bindTooltip(slot, getItemDisplayName({ ...data, amount: 1 }), data);
    this._bindItemSlotDrag(slot, index, player, 'item');
    this._bindContextMenu(slot, 'item', index);
    this._bindStackDoubleClick(slot, 'item', index, data);

    slot.addEventListener('click', (e) => {
      if (this._skipClick) { this._skipClick = false; return; }
      if (!this._isShiftClick(e)) return;
      e.preventDefault();
      this._runShiftClick('item', index);
    });
  }

  _takeAllLoot() {
    if (!this.chest?.slots) return;
    let moved = false;
    for (let i = 0; i < this.chest.slots.length; i++) {
      const item = this.chest.slots[i];
      if (!item) continue;
      const result = this.game.player.tryLootItem(item);
      if (result.ok) { this.chest.slots[i] = result.remainder; moved = true; }
    }
    if (moved) this.game.audio?.pickup();
    if (this.chest.slots.some(Boolean)) this.game.items?.setPickupMsg('Inventory full', { error: true });
    this.render();
  }

  _renderChestSlots() {
    if (!this.chestEl || !this.chest) return;
    const slotCount = this.chest.slots?.length ?? CHEST_SLOT_COUNT;
    const isGround = this.chest.isGround;
    this.root.querySelector('#chest-panel')?.style.setProperty('--loot-columns', !isGround && slotCount === 5 ? '5' : '4');
    this.root.querySelector('#chest-panel')?.style.setProperty('--loot-rows', !isGround ? String(Math.ceil(slotCount/(slotCount===5?5:4))) : '2');
    if (isGround) {
      this.chestEl.style.gridTemplateColumns = '';
      this.chestEl.style.gridTemplateRows = '';
      this.chestEl.style.width = '';
    } else if (slotCount === 5) {
      this.chestEl.style.gridTemplateColumns = 'repeat(5, var(--chest-slot-size))';
      this.chestEl.style.gridTemplateRows = 'var(--chest-slot-size)';
      this.chestEl.style.width = 'calc(var(--chest-slot-size) * 5 + 44px)';
    } else {
      this.chestEl.style.gridTemplateColumns = 'repeat(4, var(--chest-slot-size))';
      this.chestEl.style.gridTemplateRows = 'repeat('+Math.ceil(slotCount/4)+', var(--chest-slot-size))';
      this.chestEl.style.width = 'calc(var(--chest-slot-size) * 4 + 38px)';
    }
    if (this._renderedChest !== (isGround ? this.game.groundDrops : this.chest)) {
      this.chestEl.replaceChildren();
      this._renderedChest = isGround ? this.game.groundDrops : this.chest;
    }
    if (isGround && !this.chestEl.firstElementChild?.classList.contains('ground-loot-heading')) {
      const heading = document.createElement('div');
      heading.className = 'ground-loot-heading';
      heading.textContent = 'Nearby loot';
      this.chestEl.appendChild(heading);
    }
    const offset = isGround ? 1 : 0;
    for (let i = 0; i < slotCount; i++) {
      const signature = JSON.stringify(this.chest.slots[i] ?? null);
      if (this._slotMatches(this.chestEl, i + offset, signature, this.game.player)) continue;
      const slot = this._makeSlot('inv-chest-slot');
      slot.dataset.slotIndex = String(i);
      slot.dataset.slotContainer = 'chest';
      const data = this.chest.slots[i];
      if (data) {
        slot.appendChild(this._itemIcon(data));
        this._appendDurability(slot, data);
        this._appendStackCount(slot, this._stackAmount(data));
        this._bindTooltip(slot, getItemDisplayName({ ...data, amount: 1 }), data);
        this._bindItemSlotDrag(slot, i, this.game.player, 'chest');
        this._bindContextMenu(slot, 'chest', i);
        this._bindStackDoubleClick(slot, 'chest', i, data);
        slot.addEventListener('click', (e) => {
          if (this._skipClick) { this._skipClick = false; return; }
          if (!isGround && !this._isShiftClick(e)) return;
          e.preventDefault();
          const player = this.game.player;
          const result = player.tryLootItem(this.chest.slots[i]);
          if (result.ok) {
            this.chest.slots[i] = result.remainder;
            this.game.audio?.pickup();
          } else if (isGround) {
            this.game.items?.setPickupMsg('Inventory full', { error: true });
          }
          this.render();
        });
      } else {
        slot.classList.add('inv-empty-slot');
        slot.addEventListener('click', () => { /* no-op: drag/drop only */ });
      }
      this._patchSlot(this.chestEl, i + offset, slot, signature, this.game.player);
    }
    if (!isGround) applyStorageLayout(this.chestEl, this.chest.slots, slotCount, slotCount === 5 ? 5 : 4);
    while (this.chestEl.childElementCount > slotCount + offset) this.chestEl.lastElementChild.remove();
  }

  _renderGroundLoot(player) {
    const manager = this.game.groundDrops;
    const slots = manager?.createLootSlots(player, 4) ?? [];
    const visible = slots.length > 0;
    this.chestMode = visible;
    this.chest = visible ? { isGround: true, slots } : null;
    this.root.classList.toggle('ground-loot-open', visible);
    this.chestPanelRoot.classList.toggle('hidden', !visible);
    this.chestEl.classList.toggle('ground-loot-list', visible);
    if (visible) this._renderChestSlots();
  }

  _appendDurability(slot, item) {
    if (!['weapon', 'melee', 'equipment'].includes(item?.kind)) return;
    const percent = itemDurability(item);
    slot.classList.add('inv-has-durability');
    const bar = document.createElement('span');
    bar.className = 'inv-durability';
    bar.setAttribute('aria-hidden', 'true');
    bar.style.setProperty('--durability', `${percent}%`);
    bar.style.setProperty('--durability-color', percent <= 25 ? '#d64b3b' : percent <= 60 ? '#d4a24a' : '#74a95c');
    slot.appendChild(bar);
  }

  _tryCraftRecipe(recipe) {
    return false;
  }

  _renderCraftPanel(player) {
    if (!this.craftPickerEl || !this.craftCostGridEl) return;
    const recipes = getCraftableRecipes(player).filter(({ output }) => output.kind === 'ammo'
      || ['wooden_bat', 'bandage', 'backpack_1'].includes(output.key));
    if (!recipes.length) {
      this.selectedCraftRecipeId = null;
      this.craftPickerEl.innerHTML = '';
      this.craftCostGridEl.innerHTML = '';
      if (this.craftBtnEl) {
        this.craftBtnEl.disabled = true;
        this.craftBtnEl.classList.remove('inv-craft-btn-ready');
      }
      return;
    }

    if (!recipes.some((r) => r.id === this.selectedCraftRecipeId)) {
      this.selectedCraftRecipeId = recipes[0].id;
    }

    const pickerFrag = document.createDocumentFragment();
    for (const recipe of recipes) {
      const pick = this._makeCraftPickSlot();
      const canCraft = canCraftRecipe(player, recipe);
      pick.classList.toggle('inv-craft-pick-selected', recipe.id === this.selectedCraftRecipeId);
      pick.classList.toggle('inv-craft-pick-disabled', !canCraft);
      const inner = pick.querySelector('.inv-craft-pick-inner');
      inner?.appendChild(this._itemIcon(recipe.output));
      this._bindTooltip(pick, getRecipeLabel(recipe));
      pick.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.selectedCraftRecipeId = recipe.id;
        this.render({ keepContextMenu: true });
      });
      pickerFrag.appendChild(pick);
    }
    this.craftPickerEl.replaceChildren(pickerFrag);

    const recipe = recipes.find((r) => r.id === this.selectedCraftRecipeId);
    const costs = recipe ? recipeMaterialCosts(recipe) : [];
    const costFrag = document.createDocumentFragment();
    for (let i = 0; i < CRAFT_MAX_MATERIALS; i++) {
      const costItem = costs[i];
      const slot = this._makeCraftCostSlot();
      const inner = slot.querySelector('.inv-craft-cost-inner');
      if (costItem && inner) {
        inner.appendChild(this._itemIcon(costItem));
        this._appendStackCount(slot, this._stackAmount(costItem));
        const enough = (player.countMaterial(costItem.key) ?? 0) >= costItem.amount;
        slot.classList.toggle('inv-craft-cost-missing', !enough);
        this._bindTooltip(slot, getItemDisplayName(costItem));
      } else {
        slot.classList.add('inv-craft-cost-empty');
      }
      costFrag.appendChild(slot);
    }
    this.craftCostGridEl.replaceChildren(costFrag);

    if (this.craftBtnEl) {
      const canCraft = !!recipe && canCraftRecipe(player, recipe);
      this.craftBtnEl.disabled = !canCraft;
      this.craftBtnEl.classList.toggle('inv-craft-btn-ready', canCraft);
      this._syncCraftBtnLabel();
    }
    this._syncCraftPickerLayoutSoon();
  }

  _slotMatches(grid, index, signature, owner) {
    const slot = grid.children[index];
    return slot?._renderOwner === owner && slot.dataset.renderSignature === signature;
  }

  _patchSlot(grid, index, slot, signature, owner) {
    slot._renderOwner = owner;
    slot.dataset.renderSignature = signature;
    const previous = grid.children[index];
    if (previous) previous.replaceWith(slot);
    else grid.append(slot);
  }

  _renderSafePocket(player) {
    const wrap = document.getElementById('inv-safe-pocket-wrap');
    wrap.hidden = !this.game.raidProfile?.deployed;
    if (wrap.hidden) return;
    const data = player.safePocket;
    const signature = JSON.stringify(data ?? null);
    if (this._slotMatches(wrap, 0, signature, player)) return;
    const slot = this._makeSlot('inv-item-slot');
    slot.id = 'inv-safe-pocket';
    slot.dataset.dropZone = 'pocket';
    slot.setAttribute('aria-label', 'Safe Pocket / ' + (data ? getItemDisplayName(data) : 'Empty'));
    slot.title = 'Safe Pocket';
    if (data) {
      slot.append(this._itemIcon(data));
      this._appendDurability(slot, data);
      this._appendStackCount(slot, this._stackAmount(data));
      this._bindTooltip(slot, getItemDisplayName(data), data);
      this._bindItemSlotDrag(slot, 0, player, 'pocket');
    } else {
      const icon = this._slotIcon('assets/ui/safe_pocket.png');
      icon.classList.add('inv-slot-label');
      slot.append(icon);
      this._bindTooltip(slot, 'Safe Pocket');
    }
    slot.addEventListener('click', () => {
      if (this._skipClick) { this._skipClick = false; return; }
      const item = player.safePocket;
      if (!item) return;
      const index = player.findStorageSlot(item);
      if (index < 0) {
        this.game.items.setPickupMsg('Inventory is full.', { error: true });
        return;
      }
      player.itemSlots[index] = item;
      player.safePocket = null;
      this.render();
      this.game._saveRaidCheckpoint();
    });
    this._patchSlot(wrap, 0, slot, signature, player);
  }

  render(options = {}) {
    const player = this.game.player;
    if (!player || !this.weaponsEl || !this.itemsEl) return;
    if (this.drag?.moved) return;
    this._renderSafePocket(player);
    this.game._spillLockedInventory();
    this.game._refreshRadar?.();
    const keepContextMenu = !!options.keepContextMenu;
    if (!keepContextMenu) this._hideContextMenu();
    this._hoverTooltipText = null;
    this._hideTooltip();
    const lootScroll = this.chestEl?.scrollTop ?? 0;

    if (this.equipmentEl) {
      for (let i = 0; i < EQUIPMENT_SLOT_COUNT; i++) {
        const signature = JSON.stringify(player.equipmentSlots[i] ?? null);
        if (this._slotMatches(this.equipmentEl, i, signature, player)) continue;
        const slot = this._makeSlot('inv-equip-slot');
        slot.dataset.slotIndex = String(i);
        slot.dataset.slotContainer = 'equipment';
        slot.dataset.dropZone = 'equipment';
        const data = player.equipmentSlots[i];
        const label = EQUIPMENT_LABELS[i] ?? 'Gear';
        if (data) {
          slot.appendChild(this._itemIcon(data));
          this._appendDurability(slot, data);
          this._bindTooltip(slot, `${getItemDisplayName({ ...data, amount: 1 })}`, data);
          this._bindEquipmentSlotDrag(slot, i, player);
          this._bindContextMenu(slot, 'equipment', i);
        } else {
          const icon = this._slotIcon(`assets/ui/${EQUIPMENT_ICONS[i]}`);
          icon.classList.add('inv-slot-label');
          slot.appendChild(icon);
          slot.setAttribute('aria-label', label);
          this._bindTooltip(slot, label);
        }
        this._patchSlot(this.equipmentEl, i, slot, signature, player);
      }
    }

    for (let h = 0; h < HAND_SLOT_COUNT; h++) {
      const zone = this._handZoneName(h);
      const signature = JSON.stringify([player.getHandSlotItem(h), h === player.activeHandSlot]);
      if (this._slotMatches(this.weaponsEl, h, signature, player)) continue;
      const slot = this._makeSlot('inv-weapon-slot');
      slot.dataset.dropZone = zone;
      styleItemSlot(slot, null, h === 0 ? 3 : 2);
      slot.dataset.handWidth = '1';
      if (h === player.activeHandSlot) slot.classList.add('inv-hand-active');
      const handItem = player.getHandSlotItem(h);
      if (handItem) {
        this._appendDurability(slot, handItem);
        if (handItem.kind === 'weapon') {
          slot.appendChild(this._slotIcon(getItemIconSrc(handItem)));
        } else {
          slot.appendChild(this._slotIcon(getItemIconSrc(handItem)));
        }
        this._bindTooltip(slot, `${getItemDisplayName({ ...handItem, amount: 1 })}`, handItem);
        this._bindHandSlotDrag(slot, h, player);
        this._bindContextMenu(slot, zone, -1);
      } else {
        slot.classList.add('inv-empty-slot');
        const label = this._slotIcon(`assets/ui/${HAND_SLOT_ICONS[h]}`);
        label.classList.add('inv-slot-label');
        slot.appendChild(label);
        slot.setAttribute('aria-label', `Weapon slot ${h + 1}`);
        this._bindTooltip(slot, `Weapon slot ${h + 1}`);
        this._bindHandSlotDrag(slot, h, player);
      }
      slot.addEventListener('click', (e) => {
        if (this._skipClick) { this._skipClick = false; return; }
        if (this._isShiftClick(e)) return;
        if (this.game.mobile && handItem) return;
        if (handItem) {
          this.game._selectRaidHand(h);
          this.render();
        }
      });
      this._patchSlot(this.weaponsEl, h, slot, signature, player);
    }

    if (this.craftOpen) this._renderCraftPanel(player);
    this._syncCraftPickerLayoutSoon();

    for (let i = 0; i < ITEM_STORAGE_SIZE; i++) {
      const unlocked = player.isItemSlotUnlocked(i);
      const signature = JSON.stringify([unlocked, player.itemSlots[i], this.selectedSlot === i]);
      if (this._slotMatches(this.itemsEl, i, signature, player)) continue;
      const slot = this._makeSlot('inv-item-slot', unlocked ? '' : 'inv-locked');
      const data = player.itemSlots[i];

      if (unlocked) {
        slot.dataset.slotIndex = String(i);
        slot.dataset.slotContainer = 'item';
      }

      if (!unlocked) {
        slot.disabled = true;
        slot.appendChild(this._lockIcon());
      } else if (data) {

        this._bindPlayerItemSlot(slot, i, player, data);
      } else {
        slot.classList.add('inv-empty-slot');
        slot.addEventListener('click', (e) => {
          if (this._skipClick) { this._skipClick = false; return; }
          // no-op: click does nothing; hold+drag is the mechanic
        });
      }

      this._patchSlot(this.itemsEl, i, slot, signature, player);
    }

    applyStorageLayout(this.itemsEl, player.itemSlots, ITEM_STORAGE_SIZE, 5, player.inventoryCapacity);
    this.root.classList.remove('ground-loot-open');
    this.chestEl?.classList.remove('ground-loot-list');
    if (this.chestMode && !this.chest?.isGround) this._renderChestSlots();
    else if (this.open) {
      this._renderGroundLoot(player);
      if (this.chestEl) this.chestEl.scrollTop = lootScroll;
    }
    if (keepContextMenu) this._reopenContextMenu();
    this._syncBatchSelection();
  }
}
