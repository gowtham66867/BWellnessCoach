/**
 * Zero-dependency 3D software-projected articulated figure renderer for
 * the Phone Companion 3D Stretch Guide (stand-in; B glasses have no display).
 */

import { BONES, getPoseJoints3D, projectPoint3D } from './src/core/stretch3d.mjs';

export function renderStretchFigure3D(canvas, { pose = 'neutral-seated', phase = 0, yaw = 0.4, pitch = 0.12, zoom = 1.0 } = {}) {
  if (!canvas || typeof canvas.getContext !== 'function') return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const width = canvas.width;
  const height = canvas.height;
  ctx.clearRect(0, 0, width, height);

  // Subtle 3D floor grid for depth perception
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1;
  for (let gx = -0.8; gx <= 0.8; gx += 0.4) {
    const p1 = projectPoint3D([gx, -0.92, -0.8], { yaw, pitch, zoom, width, height });
    const p2 = projectPoint3D([gx, -0.92, 0.8], { yaw, pitch, zoom, width, height });
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
  }
  for (let gz = -0.8; gz <= 0.8; gz += 0.4) {
    const p1 = projectPoint3D([-0.8, -0.92, gz], { yaw, pitch, zoom, width, height });
    const p2 = projectPoint3D([0.8, -0.92, gz], { yaw, pitch, zoom, width, height });
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
  }

  const joints = getPoseJoints3D(pose, phase);
  const projected = {};
  for (const [name, pt] of Object.entries(joints)) {
    projected[name] = projectPoint3D(pt, { yaw, pitch, zoom, width, height });
  }

  // Depth-sort bones back-to-front
  const sortedBones = BONES.map(([a, b]) => ({
    a: projected[a],
    b: projected[b],
    avgDepth: (projected[a].depth + projected[b].depth) / 2,
  })).sort((u, v) => u.avgDepth - v.avgDepth);

  for (const bone of sortedBones) {
    ctx.strokeStyle = bone.avgDepth > 0 ? '#2dd4bf' : '#38bdf8';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bone.a.x, bone.a.y);
    ctx.lineTo(bone.b.x, bone.b.y);
    ctx.stroke();
  }

  // Draw head sphere & joints
  const head = projected.head;
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.arc(head.x, head.y, 13 * zoom, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f5f7fb';
  for (const [name, p] of Object.entries(projected)) {
    if (name === 'head') continue;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}
