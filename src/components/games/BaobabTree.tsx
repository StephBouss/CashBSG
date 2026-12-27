import type { CSSProperties } from "react";
import { TREE_STAGES } from "@/lib/baobab";

/**
 * Le baobab en 8 dessins SVG (graine → baobab majestueux). Couleurs par
 * variables de thème (--tree-*), lisible de 48 à 240 px. `silhouette` : étape
 * à venir, dessinée en ombre.
 */
interface BaobabTreeProps {
  stage: number;
  size?: number;
  silhouette?: boolean;
  /** Petite animation au passage d'une étape (désactivée si mouvement réduit). */
  grow?: boolean;
  className?: string;
  /** Texte lu par les lecteurs d'écran ; par défaut « Baobab : étape <nom> ». */
  label?: string;
}

const GROUND_Y = 104;

/** Tronc en bouteille, caractéristique du baobab. */
function trunkPath(wb: number, wm: number, wt: number, h: number) {
  const x = 60;
  const y = GROUND_Y;
  return [
    `M ${x - wb / 2} ${y}`,
    `C ${x - wm / 2} ${y - h * 0.35}, ${x - wm / 2} ${y - h * 0.75}, ${x - wt / 2} ${y - h}`,
    `L ${x + wt / 2} ${y - h}`,
    `C ${x + wm / 2} ${y - h * 0.75}, ${x + wm / 2} ${y - h * 0.35}, ${x + wb / 2} ${y}`,
    "Z",
  ].join(" ");
}

interface TreeShape {
  trunk: [number, number, number, number];
  /** Branches : [x1, y1, cx, cy, x2, y2, épaisseur]. */
  branches: [number, number, number, number, number, number, number][];
  /** Couronne : ellipses [cx, cy, rx, ry, teinte 1|2]. */
  crown: [number, number, number, number, 1 | 2][];
  fruits?: [number, number][];
}

// Étapes 3 à 7 : arbuste puis baobabs de plus en plus larges.
const SHAPES: Record<number, TreeShape> = {
  3: {
    trunk: [12, 14, 6, 30],
    branches: [
      [60, 76, 54, 70, 48, 64, 3],
      [60, 76, 66, 70, 72, 64, 3],
    ],
    crown: [
      [60, 60, 20, 13, 1],
      [46, 64, 11, 8, 2],
      [74, 64, 11, 8, 2],
    ],
  },
  4: {
    trunk: [20, 24, 10, 40],
    branches: [
      [60, 66, 50, 58, 40, 52, 4],
      [60, 66, 70, 58, 80, 52, 4],
      [60, 66, 60, 56, 60, 48, 3.5],
    ],
    crown: [
      [60, 46, 18, 8, 1],
      [40, 50, 13, 6, 2],
      [80, 50, 13, 6, 2],
    ],
  },
  5: {
    trunk: [28, 34, 14, 44],
    branches: [
      [60, 62, 46, 54, 30, 46, 5],
      [60, 62, 74, 54, 90, 46, 5],
      [60, 62, 56, 50, 50, 40, 4],
      [60, 62, 64, 50, 70, 40, 4],
    ],
    crown: [
      [30, 43, 15, 6, 2],
      [90, 43, 15, 6, 2],
      [50, 37, 15, 7, 1],
      [70, 37, 15, 7, 1],
    ],
  },
  6: {
    trunk: [34, 42, 16, 48],
    branches: [
      [60, 58, 42, 50, 22, 42, 6],
      [60, 58, 78, 50, 98, 42, 6],
      [60, 58, 54, 44, 44, 32, 5],
      [60, 58, 66, 44, 76, 32, 5],
      [60, 58, 60, 44, 60, 28, 4],
    ],
    crown: [
      [20, 39, 15, 6, 2],
      [100, 39, 15, 6, 2],
      [42, 29, 16, 7, 1],
      [78, 29, 16, 7, 1],
      [60, 24, 15, 7, 2],
    ],
  },
  7: {
    trunk: [40, 50, 18, 50],
    branches: [
      [60, 56, 40, 48, 16, 40, 7],
      [60, 56, 80, 48, 104, 40, 7],
      [60, 56, 52, 42, 40, 28, 6],
      [60, 56, 68, 42, 80, 28, 6],
      [60, 56, 60, 40, 60, 22, 5],
    ],
    crown: [
      [14, 37, 13, 6, 2],
      [106, 37, 13, 6, 2],
      [38, 25, 17, 7, 1],
      [82, 25, 17, 7, 1],
      [60, 18, 17, 7, 2],
    ],
    fruits: [
      [30, 46],
      [48, 34],
      [74, 34],
      [92, 46],
    ],
  },
};

function Ground({ wide }: { wide?: boolean }) {
  return <ellipse cx={60} cy={GROUND_Y + 2} rx={wide ? 50 : 30} ry={5} fill="var(--tree-ground)" />;
}

function SmallStage({ stage }: { stage: number }) {
  if (stage === 0) {
    return (
      <>
        <path d="M 30 106 Q 60 90 90 106 Z" fill="var(--tree-ground)" />
        <ellipse cx={60} cy={97} rx={7} ry={5} fill="var(--tree-trunk)" transform="rotate(-18 60 97)" />
        <path d="M 57 95 Q 60 92 63 94" stroke="var(--tree-leaf)" strokeWidth={1.6} fill="none" strokeLinecap="round" />
      </>
    );
  }
  if (stage === 1) {
    return (
      <>
        <Ground />
        <path d="M 60 106 Q 59 96 60 86" stroke="var(--tree-trunk)" strokeWidth={3} fill="none" strokeLinecap="round" />
        <path d="M 60 88 Q 50 80 44 84 Q 50 92 60 88 Z" fill="var(--tree-leaf)" />
        <path d="M 60 86 Q 70 77 77 81 Q 70 90 60 86 Z" fill="var(--tree-leaf-2)" />
      </>
    );
  }
  // 2 : jeune plant
  return (
    <>
      <Ground />
      <path d="M 60 106 Q 58 88 60 66" stroke="var(--tree-trunk)" strokeWidth={4} fill="none" strokeLinecap="round" />
      <path d="M 59 90 Q 46 84 40 90 Q 48 97 59 90 Z" fill="var(--tree-leaf-2)" />
      <path d="M 60 82 Q 74 75 80 81 Q 72 89 60 82 Z" fill="var(--tree-leaf)" />
      <path d="M 60 72 Q 48 62 42 67 Q 49 76 60 72 Z" fill="var(--tree-leaf)" />
      <path d="M 60 68 Q 70 56 78 60 Q 72 70 60 68 Z" fill="var(--tree-leaf-2)" />
    </>
  );
}

function BigStage({ stage }: { stage: number }) {
  const s = SHAPES[stage];
  return (
    <>
      <Ground wide={stage >= 5} />
      {s.branches.map(([x1, y1, cx, cy, x2, y2, w], i) => (
        <path
          key={i}
          d={`M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`}
          stroke="var(--tree-trunk)"
          strokeWidth={w}
          fill="none"
          strokeLinecap="round"
        />
      ))}
      <path d={trunkPath(...s.trunk)} fill="var(--tree-trunk)" />
      {/* Ombre douce sur un côté du tronc : donne du volume. */}
      <path
        d={trunkPath(s.trunk[0] * 0.45, s.trunk[1] * 0.45, s.trunk[2] * 0.45, s.trunk[3] * 0.92)}
        transform={`translate(${s.trunk[1] * 0.22} 0)`}
        fill="var(--tree-trunk-shade)"
      />
      {s.crown.map(([cx, cy, rx, ry, tint], i) => (
        <ellipse key={i} cx={cx} cy={cy} rx={rx} ry={ry} fill={tint === 1 ? "var(--tree-leaf)" : "var(--tree-leaf-2)"} />
      ))}
      {s.fruits?.map(([x, y], i) => (
        <g key={i}>
          <path d={`M ${x} ${y - 4} L ${x} ${y}`} stroke="var(--tree-trunk)" strokeWidth={1} />
          <ellipse cx={x} cy={y + 3} rx={2.2} ry={3.4} fill="var(--tree-fruit)" />
        </g>
      ))}
    </>
  );
}

export function BaobabTree({ stage, size = 48, silhouette, grow, className, label }: BaobabTreeProps) {
  const index = Math.min(Math.max(Math.round(stage), 0), TREE_STAGES.length - 1);
  const name = TREE_STAGES[index].name;
  const style = silhouette
    ? ({
        "--tree-trunk": "var(--tree-silhouette)",
        "--tree-trunk-shade": "var(--tree-silhouette)",
        "--tree-leaf": "var(--tree-silhouette)",
        "--tree-leaf-2": "var(--tree-silhouette)",
        "--tree-fruit": "var(--tree-silhouette)",
        "--tree-ground": "var(--tree-silhouette)",
      } as CSSProperties)
    : undefined;

  return (
    <svg
      viewBox="0 0 120 120"
      width={size}
      height={size}
      role="img"
      aria-label={label ?? `Baobab : étape ${name}${silhouette ? " (à venir)" : ""}`}
      className={[grow ? "animate-tree-grow" : "", className ?? ""].join(" ").trim() || undefined}
      style={style}
    >
      {index <= 2 ? <SmallStage stage={index} /> : <BigStage stage={index} />}
    </svg>
  );
}
