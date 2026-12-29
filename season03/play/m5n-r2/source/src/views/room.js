import { escapeHtml } from './shared.js';
import { itemDefinition, ROOM_H, ROOM_W } from '../miniroom.js';
import { kindSvg } from '../../public/room-art.js';

function percent(value, total) {
  return `${(value / total) * 100}%`;
}

function clamp(value, low, high) {
  return Math.max(low, Math.min(high, value));
}

function messageBubble(room, items) {
  if (!room.message) return '';
  const minimi = items.find((item) => item.kind.startsWith('minimi-')) ?? items[items.length - 1];
  const definition = itemDefinition(minimi.kind) ?? { w: 44, h: 64 };
  const length = Array.from(room.message).length;
  const width = clamp(30 + length * 12, 78, 250);
  const height = length > 24 ? 48 : 36;
  const left = clamp(minimi.x + definition.w / 2 - width / 2, 4, ROOM_W - width - 4);
  let top = minimi.y - height - 8;
  if (top < 4) top = clamp(minimi.y + definition.h + 6, 4, ROOM_H - height - 4);
  const style = `left:${percent(left, ROOM_W)};top:${percent(top, ROOM_H)};width:${percent(width, ROOM_W)};height:${percent(height, ROOM_H)}`;
  return `<div class="room-message" data-message style="${style}"><span>${escapeHtml(room.message)}</span></div>`;
}

function renderItems(room, interactive) {
  return room.items.map((item, index) => {
    const definition = itemDefinition(item.kind);
    if (!definition) return '';
    const selected = interactive && index === (room.selectedIndex ?? -1);
    const style = `left:${percent(item.x, ROOM_W)};top:${percent(item.y, ROOM_H)};width:${percent(definition.w, ROOM_W)};height:${percent(definition.h, ROOM_H)};z-index:${index + 1}`;
    const label = interactive ? ` role="button" tabindex="0" aria-label="${escapeHtml(definition.name)} 선택"` : '';
    return `<div class="room-item${selected ? ' is-selected' : ''}${interactive ? ' is-draggable' : ''}" data-item="${index}" data-kind="${item.kind}" data-flip="${item.flip ? '1' : '0'}"${selected ? ' data-selected="1"' : ''}${label} style="${style}">${kindSvg(item.kind)}</div>`;
  }).join('');
}

function renderVisitors(visitors) {
  return visitors.map((visitor, index) => {
    const x = 314 + index * 76;
    const y = ROOM_H - 69;
    const style = `left:${percent(x, ROOM_W)};top:${percent(y, ROOM_H)}`;
    return `<div class="visitor-minimi" data-visitor="${escapeHtml(visitor.username)}" style="${style}">${kindSvg(visitor.kind)}<span class="visitor-name">${escapeHtml(visitor.nickname)}</span></div>`;
  }).join('');
}

export function renderRoom({ owner, room, visitors = [], interactive = false }) {
  const selectedIndex = interactive ? (room.selectedIndex ?? -1) : -1;
  const viewRoom = { ...room, selectedIndex };
  return `<div class="mini-room${interactive ? ' is-editor' : ''}" data-room="${escapeHtml(owner)}" data-room-wall="${room.wall}" data-room-floor="${room.floor}" data-version="${room.version ?? 0}">
    ${renderItems(viewRoom, interactive)}
    ${messageBubble(viewRoom, room.items)}
    ${renderVisitors(visitors)}
  </div>`;
}
