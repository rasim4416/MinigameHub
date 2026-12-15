import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { formationSlots } from "../../engine/match/formations";
import { placeTeam } from "../../engine/match/layout";
import { POSITIONS } from "../../engine/data/positions";
import { overall } from "../../engine/stats";
import type { FormationId, MatchPlan, Player } from "../../engine/types";
import { ratingTier } from "../badges";
import Pitch, { ink, pitchTop } from "./Pitch";

export type Origin = { kind: "slot"; index: number } | { kind: "tray"; id: string };
export type Dest = { kind: "slot"; index: number } | { kind: "tray" };

export default function LineupBoard({
  plan,
  slots,
  tray,
  opponentPlan,
  opponent,
  editing,
  color,
  opponentColor,
  onMove,
  onInspect,
  powers = false,
  conditions = false,
}: {
  plan: MatchPlan;
  slots: readonly (Player | null)[];
  tray: readonly Player[];
  opponentPlan?: MatchPlan | null;
  opponent?: readonly (Player | null)[] | null;
  editing: "home" | "away";
  color: string;
  opponentColor?: string;
  onMove: (from: Origin, to: Dest) => void;
  onInspect?: (player: Player) => void;
  powers?: boolean;
  conditions?: boolean;
}) {
  const [drag, setDrag] = useState<{ origin: Origin; name: string; x: number; y: number } | null>(null);
  const [selected, setSelected] = useState<Origin | null>(null);
  const moved = useRef(false);

  const userPoints = placeTeam(
    formationSlots(plan.formation).map((slot, slotIndex) => ({ id: String(slotIndex), slotIndex, out: false, role: slot.role })),
    plan.formation,
    editing,
    plan,
    { x: 50, y: 32 },
    null,
    true,
  );
  const otherSide = editing === "home" ? "away" : "home";
  const otherPoints = opponentPlan
    ? placeTeam(
        formationSlots(opponentPlan.formation).map((slot, slotIndex) => ({ id: String(slotIndex), slotIndex, out: false, role: slot.role })),
        opponentPlan.formation,
        otherSide,
        opponentPlan,
        { x: 50, y: 32 },
        null,
        true,
      )
    : [];

  const take = (origin: Origin): Player | null => {
    if (origin.kind === "slot") return slots[origin.index] ?? null;
    return tray.find((player) => player.id === origin.id) ?? null;
  };

  const begin = (event: ReactPointerEvent<HTMLButtonElement>, origin: Origin) => {
    if (event.button !== 0) return;
    const player = take(origin);
    if (!player || blocked(player)) return;
    moved.current = false;
    const startX = event.clientX;
    const startY = event.clientY;
    const name = player.lastName;
    const move = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > 4) moved.current = true;
      setDrag({ origin, name, x: ev.clientX, y: ev.clientY });
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      finish(origin, ev.clientX, ev.clientY);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    setDrag({ origin, name, x: startX, y: startY });
  };

  const finish = (origin: Origin, x: number, y: number) => {
    setDrag(null);
    const hit = document.elementsFromPoint(x, y);
    const slot = slotAt(hit, x, y);
    const onTray = hit.some((node) => node instanceof Element && node.closest("[data-tray]"));
    if (moved.current && slot) {
      onMove(origin, { kind: "slot", index: Number(slot.getAttribute("data-slot")) });
      setSelected(null);
      return;
    }
    if (moved.current && onTray && origin.kind === "slot") {
      onMove(origin, { kind: "tray" });
      setSelected(null);
      return;
    }
    if (selected && (selected.kind !== origin.kind || (selected.kind === "slot" && origin.kind === "slot" && selected.index !== origin.index) || (selected.kind === "tray" && origin.kind === "tray" && selected.id !== origin.id))) {
      const dest: Dest = origin.kind === "slot" ? { kind: "slot", index: origin.index } : { kind: "tray" };
      onMove(selected, dest);
      setSelected(null);
      return;
    }
    setSelected(origin);
  };

  return (
    <div className="fb-board">
      <Pitch>
        {otherPoints.map((point, index) => {
          const player = opponent?.[index];
          if (!player) return null;
          return (
            <button
              key={player.id}
              type="button"
              className="fb-token is-locked"
              style={{ left: `${point.x}%`, top: pitchTop(point.y), background: opponentColor ?? "#d7e0dc", color: ink(opponentColor ?? "#d7e0dc") }}
              onClick={() => onInspect?.(player)}
            >
              <strong>{index + 1}</strong>
              <em>{player.lastName}</em>
              {powers && <b className={`fb-power is-${ratingTier(overall(player))}`} title="Güç">{overall(player)}</b>}
            </button>
          );
        })}
        {userPoints.map((point, index) => {
          const player = slots[index];
          const on = selected?.kind === "slot" && selected.index === index;
          return player ? (
            <button
              key={player.id}
              type="button"
              data-slot={index}
              className={`fb-token${on ? " is-on" : ""}${blocked(player) ? " is-hurt" : ""}`}
              style={{ left: `${point.x}%`, top: pitchTop(point.y), background: color, color: ink(color) }}
              onPointerDown={(event) => begin(event, { kind: "slot", index })}
              onDoubleClick={() => onInspect?.(player)}
            >
              <strong>{index + 1}</strong>
              <em>{player.lastName}</em>
              <small>{POSITIONS[formationSlots(plan.formation)[index].role].short}</small>
              {powers && <b className={`fb-power is-${ratingTier(overall(player))}`} title="Güç">{overall(player)}</b>}
              {conditions && <b className={`fb-fit is-${ratingTier(player.form.condition)}`} title="Kondisyon">{player.form.condition}</b>}
            </button>
          ) : (
            <button
              key={`empty-${index}`}
              type="button"
              data-slot={index}
              className="fb-token is-empty"
              style={{ left: `${point.x}%`, top: pitchTop(point.y) }}
              onClick={() => {
                if (selected) {
                  onMove(selected, { kind: "slot", index });
                  setSelected(null);
                }
              }}
            >
              {POSITIONS[formationSlots(plan.formation)[index].role].short}
            </button>
          );
        })}
      </Pitch>
      <div className="fb-tray" data-tray>
        {tray.map((player) => (
          <button
            key={player.id}
            type="button"
            className={`fb-chip${selected?.kind === "tray" && selected.id === player.id ? " is-on" : ""}${blocked(player) ? " is-blocked" : ""}`}
            onPointerDown={(event) => begin(event, { kind: "tray", id: player.id })}
            onDoubleClick={() => onInspect?.(player)}
          >
            <strong>{player.lastName}</strong>
            <span>
              {POSITIONS[player.position].short}
              {powers ? ` · ${overall(player)}` : ""}
              {conditions ? ` · Kond. ${player.form.condition}` : ""}
              {player.form.injuryDays > 0 ? " · Sakat" : player.form.banMatches > 0 ? " · Cezalı" : ""}
            </span>
          </button>
        ))}
        {tray.length === 0 && <p className="fb-dim">Yedek kalmadı.</p>}
      </div>
      {drag && (
        <span className="fb-ghost" style={{ left: drag.x, top: drag.y }}>
          {drag.name}
        </span>
      )}
    </div>
  );
}

function slotAt(hit: Element[], x: number, y: number): Element | null {
  const direct = hit.find((node) => node.closest("[data-slot]"));
  const found = direct?.closest("[data-slot]");
  if (found) return found;
  let best: Element | null = null;
  let bestDist = 42;
  for (const node of document.querySelectorAll("[data-slot]")) {
    const box = node.getBoundingClientRect();
    const dist = Math.hypot(box.left + box.width / 2 - x, box.top + box.height / 2 - y);
    if (dist < bestDist) {
      best = node;
      bestDist = dist;
    }
  }
  return best;
}

function blocked(player: Player): boolean {
  return player.form.injuryDays > 0 || player.form.banMatches > 0;
}

export function tokenInk(color: string): string {
  return ink(color);
}

export function shapeOf(formation: FormationId): number {
  return formationSlots(formation).length;
}
