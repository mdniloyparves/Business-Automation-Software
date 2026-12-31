import type { WorkflowWireColor, WorkflowWireStyle } from '../types';

export interface WirePoint {
  x: number;
  y: number;
}

export interface ComputedWirePath {
  d: string;
  midX: number;
  midY: number;
  handleX: number;
  handleY: number;
}

export const WIRE_COLOR_HEX: Record<
  WorkflowWireColor,
  { stroke: string; badgeBg: string; badgeBorder: string; badgeText: string; label: string }
> = {
  blue: {
    stroke: '#2563eb',
    badgeBg: '#eff6ff',
    badgeBorder: '#93c5fd',
    badgeText: '#1d4ed8',
    label: 'Blue',
  },
  emerald: {
    stroke: '#059669',
    badgeBg: '#ecfdf5',
    badgeBorder: '#6ee7b7',
    badgeText: '#047857',
    label: 'Emerald',
  },
  amber: {
    stroke: '#d97706',
    badgeBg: '#fffbeb',
    badgeBorder: '#fcd34d',
    badgeText: '#b45309',
    label: 'Amber',
  },
  slate: {
    stroke: '#64748b',
    badgeBg: '#f8fafc',
    badgeBorder: '#cbd5e1',
    badgeText: '#334155',
    label: 'Slate',
  },
  rose: {
    stroke: '#e11d48',
    badgeBg: '#fff1f2',
    badgeBorder: '#fda4af',
    badgeText: '#be123c',
    label: 'Rose',
  },
};

export const WIRE_STYLE_META: Record<
  WorkflowWireStyle,
  { label: string; shortLabel: string; description: string }
> = {
  bezier: {
    label: 'Curved Bezier',
    shortLabel: 'Curved',
    description: 'Smooth organic S-curves with adjustable arc offset.',
  },
  orthogonal: {
    label: 'Orthogonal Elbow',
    shortLabel: 'Elbow',
    description: 'Crisp rounded right-angle step routing around nodes.',
  },
  straight: {
    label: 'Straight Vector',
    shortLabel: 'Straight',
    description: 'Direct clean lines between ports with optional detour point.',
  },
};

/**
 * Generates an SVG path string (`d`) plus midpoint coordinates for a connection
 * between two canvas port points, honoring style and optional bend offset.
 */
export function computeWirePath(
  start: WirePoint,
  end: WirePoint,
  style: WorkflowWireStyle = 'bezier',
  bendOffset = 0,
  isForkOrLoop = false
): ComputedWirePath {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const absDy = Math.abs(dy);
  const absDx = Math.abs(dx);
  const isUpward = dy < -10;

  if (style === 'straight') {
    if (Math.abs(bendOffset) < 2 && !isUpward) {
      const midX = (start.x + end.x) / 2;
      const midY = (start.y + end.y) / 2;
      return {
        d: `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} L ${end.x.toFixed(1)} ${end.y.toFixed(1)}`,
        midX,
        midY,
        handleX: midX,
        handleY: midY,
      };
    }

    const detourX = (start.x + end.x) / 2 + (isUpward && Math.abs(bendOffset) < 20 ? 180 : bendOffset);
    const midY = (start.y + end.y) / 2;
    return {
      d: `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} L ${detourX.toFixed(1)} ${midY.toFixed(1)} L ${end.x.toFixed(1)} ${end.y.toFixed(1)}`,
      midX: detourX,
      midY,
      handleX: detourX,
      handleY: midY,
    };
  }

  if (style === 'orthogonal') {
    const r = 10;
    const isVerticalAligned = absDx < 4 && Math.abs(bendOffset) < 4 && !isUpward;

    if (isVerticalAligned) {
      const midY = (start.y + end.y) / 2;
      return {
        d: `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} L ${end.x.toFixed(1)} ${end.y.toFixed(1)}`,
        midX: start.x,
        midY,
        handleX: start.x,
        handleY: midY,
      };
    }

    // Upward loop or custom bent vertical wire routes out the side channel
    if (isUpward || (absDx < 24 && Math.abs(bendOffset) >= 6)) {
      const sideOffset =
        Math.abs(bendOffset) >= 6
          ? bendOffset
          : Math.max(185, Math.min(260, absDy * 0.45 + 140));
      const railX = (start.x + end.x) / 2 + sideOffset;
      const exitY = start.y + 18;
      const enterY = end.y - 18;
      const dirX1 = railX >= start.x ? 1 : -1;
      const dirX2 = end.x >= railX ? 1 : -1;
      const dirY = enterY >= exitY ? 1 : -1;
      const rad = Math.min(r, Math.abs(railX - start.x) / 2, Math.abs(enterY - exitY) / 2, 12);

      const d = [
        `M ${start.x.toFixed(1)} ${start.y.toFixed(1)}`,
        `L ${start.x.toFixed(1)} ${(exitY - rad).toFixed(1)}`,
        `Q ${start.x.toFixed(1)} ${exitY.toFixed(1)} ${(start.x + dirX1 * rad).toFixed(1)} ${exitY.toFixed(1)}`,
        `L ${(railX - dirX1 * rad).toFixed(1)} ${exitY.toFixed(1)}`,
        `Q ${railX.toFixed(1)} ${exitY.toFixed(1)} ${railX.toFixed(1)} ${(exitY + dirY * rad).toFixed(1)}`,
        `L ${railX.toFixed(1)} ${(enterY - dirY * rad).toFixed(1)}`,
        `Q ${railX.toFixed(1)} ${enterY.toFixed(1)} ${(railX + dirX2 * rad).toFixed(1)} ${enterY.toFixed(1)}`,
        `L ${(end.x - dirX2 * rad).toFixed(1)} ${enterY.toFixed(1)}`,
        `Q ${end.x.toFixed(1)} ${enterY.toFixed(1)} ${end.x.toFixed(1)} ${(enterY + rad).toFixed(1)}`,
        `L ${end.x.toFixed(1)} ${end.y.toFixed(1)}`,
      ].join(' ');

      const midY = (exitY + enterY) / 2;
      return { d, midX: railX, midY, handleX: railX, handleY: midY };
    }

    // Standard rounded elbow down with optional horizontal bend shift
    const midY = start.y + dy * 0.5;
    const rad = Math.min(r, absDx / 2, absDy / 2);
    const dirX = end.x >= start.x ? 1 : -1;

    if (Math.abs(bendOffset) >= 6) {
      const detourX = (start.x + end.x) / 2 + bendOffset;
      const y1 = start.y + Math.min(22, Math.max(12, absDy * 0.22));
      const y2 = end.y - Math.min(22, Math.max(12, absDy * 0.22));
      const d1x = detourX >= start.x ? 1 : -1;
      const d2x = end.x >= detourX ? 1 : -1;
      const safeR1 = Math.min(rad, Math.abs(detourX - start.x) / 2, Math.abs(y1 - start.y) / 2, 10);
      const safeR2 = Math.min(rad, Math.abs(end.x - detourX) / 2, Math.abs(end.y - y2) / 2, 10);
      const d = [
        `M ${start.x.toFixed(1)} ${start.y.toFixed(1)}`,
        `L ${start.x.toFixed(1)} ${(y1 - safeR1).toFixed(1)}`,
        `Q ${start.x.toFixed(1)} ${y1.toFixed(1)} ${(start.x + d1x * safeR1).toFixed(1)} ${y1.toFixed(1)}`,
        `L ${(detourX - d1x * safeR1).toFixed(1)} ${y1.toFixed(1)}`,
        `Q ${detourX.toFixed(1)} ${y1.toFixed(1)} ${detourX.toFixed(1)} ${(y1 + safeR1).toFixed(1)}`,
        `L ${detourX.toFixed(1)} ${(y2 - safeR2).toFixed(1)}`,
        `Q ${detourX.toFixed(1)} ${y2.toFixed(1)} ${(detourX + d2x * safeR2).toFixed(1)} ${y2.toFixed(1)}`,
        `L ${(end.x - d2x * safeR2).toFixed(1)} ${y2.toFixed(1)}`,
        `Q ${end.x.toFixed(1)} ${y2.toFixed(1)} ${end.x.toFixed(1)} ${(y2 + safeR2).toFixed(1)}`,
        `L ${end.x.toFixed(1)} ${end.y.toFixed(1)}`,
      ].join(' ');
      const cy = (y1 + y2) / 2;
      return { d, midX: detourX, midY: cy, handleX: detourX, handleY: cy };
    }

    const d = [
      `M ${start.x.toFixed(1)} ${start.y.toFixed(1)}`,
      `L ${start.x.toFixed(1)} ${(midY - rad).toFixed(1)}`,
      `Q ${start.x.toFixed(1)} ${midY.toFixed(1)} ${(start.x + dirX * rad).toFixed(1)} ${midY.toFixed(1)}`,
      `L ${(end.x - dirX * rad).toFixed(1)} ${midY.toFixed(1)}`,
      `Q ${end.x.toFixed(1)} ${midY.toFixed(1)} ${end.x.toFixed(1)} ${(midY + rad).toFixed(1)}`,
      `L ${end.x.toFixed(1)} ${end.y.toFixed(1)}`,
    ].join(' ');

    return {
      d,
      midX: (start.x + end.x) / 2,
      midY,
      handleX: (start.x + end.x) / 2,
      handleY: midY,
    };
  }

  // Default: Smooth Cubic Bezier curve
  if (isUpward || isForkOrLoop) {
    const loopSide =
      Math.abs(bendOffset) >= 6
        ? bendOffset
        : isUpward
          ? Math.max(175, Math.min(270, absDy * 0.45 + 140))
          : bendOffset;
    const c1x = start.x + loopSide * 1.15;
    const c1y = start.y + (isUpward ? 32 : Math.max(36, absDy * 0.42));
    const c2x = end.x + loopSide * 1.15;
    const c2y = end.y - (isUpward ? 32 : Math.max(36, absDy * 0.42));

    // Exact cubic Bezier point at t = 0.5
    const midX = 0.125 * start.x + 0.375 * c1x + 0.375 * c2x + 0.125 * end.x;
    const midY = 0.125 * start.y + 0.375 * c1y + 0.375 * c2y + 0.125 * end.y;
    return {
      d: `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${end.x.toFixed(1)} ${end.y.toFixed(1)}`,
      midX,
      midY,
      handleX: midX,
      handleY: midY,
    };
  }

  const tension = Math.max(28, Math.min(120, absDy * 0.52));
  const c1x = start.x + bendOffset * 1.25;
  const c1y = start.y + tension;
  const c2x = end.x + bendOffset * 1.25;
  const c2y = end.y - tension;

  const midX = 0.125 * start.x + 0.375 * c1x + 0.375 * c2x + 0.125 * end.x;
  const midY = 0.125 * start.y + 0.375 * c1y + 0.375 * c2y + 0.125 * end.y;

  return {
    d: `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${end.x.toFixed(1)} ${end.y.toFixed(1)}`,
    midX,
    midY,
    handleX: midX,
    handleY: midY,
  };
}
