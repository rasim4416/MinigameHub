import { useMemo, useState } from "react";
import { pendingUserMatch } from "../engine/calendar";
import { formationSlots } from "../engine/match/formations";
import { pickXI } from "../engine/match/play";
import { planOf } from "../engine/match/plan";
import { POSITIONS } from "../engine/data/positions";
import type { FormationId, MatchPlan, Player, Position } from "../engine/types";
import PlayerModal from "./PlayerModal";
import { squadOf } from "../engine/world";
import { useFootball } from "../store/useFootball";
import Overlay from "./Overlay";
import Crest from "./Crest";
import LineupBoard, { type Dest, type Origin } from "./match/LineupBoard";
import TacticControls from "./match/TacticControls";

export default function PreMatch() {
  const career = useFootball((state) => state.career);
  const kickoff = useFootball((state) => state.kickoff);
  const closePre = useFootball((state) => state.closePre);
  const fixture = career ? pendingUserMatch(career) : null;
  if (!career || !fixture) return null;

  return <Desk careerId={career.id} fixtureId={fixture.id} onClose={closePre} onStart={kickoff} />;
}

function Desk({
  careerId,
  fixtureId,
  onClose,
  onStart,
}: {
  careerId: string;
  fixtureId: string;
  onClose: () => void;
  onStart: (plan: MatchPlan) => void;
}) {
  const career = useFootball((state) => state.career);
  const fixture = career ? pendingUserMatch(career) : null;
  const ready = career && fixture && career.id === careerId && fixture.id === fixtureId ? { career, fixture } : null;
  const user = ready ? ready.career.world.clubs[ready.career.userClubId] : null;
  const opponentId = ready ? (ready.fixture.homeClubId === ready.career.userClubId ? ready.fixture.awayClubId : ready.fixture.homeClubId) : "";
  const opponent = ready ? ready.career.world.clubs[opponentId] : null;
  const squad = useMemo(() => (ready && user ? squadOf(ready.career.world, user.id) : []), [ready, user]);
  const initial = useMemo(() => {
    if (!user) return { slots: [] as (Player | null)[], tray: [] as Player[], plan: null as MatchPlan | null };
    const plan = planOf(user);
    const xi = pickXI(squad, plan.formation, plan.lineup);
    const used = new Set(xi.map((player) => player.id));
    return { slots: pad(xi, plan.formation), tray: squad.filter((player) => !used.has(player.id)), plan };
  }, [squad, user]);
  const [slots, setSlots] = useState(initial.slots);
  const [tray, setTray] = useState(initial.tray);
  const [plan, setPlan] = useState<MatchPlan | null>(initial.plan);
  const [inspect, setInspect] = useState<Player | null>(null);

  if (!ready || !user || !opponent || !plan) return null;
  const home = ready.fixture.homeClubId === ready.career.userClubId;
  const editing = home ? "home" : "away";
  const opponentXi = pickXI(squadOf(ready.career.world, opponent.id), planOf(opponent).formation);
  const fit = squad.filter((player) => player.form.injuryDays <= 0 && player.form.banMatches <= 0).length;
  const filled = slots.filter((player) => player && player.form.injuryDays <= 0 && player.form.banMatches <= 0).length;
  const canStart = filled >= Math.min(11, fit) && filled > 0;

  const move = (from: Origin, to: Dest) => {
    if (to.kind === "slot" && from.kind === "slot" && from.index === to.index) return;
    const nextSlots = slots.slice();
    let nextTray = tray.slice();
    if (from.kind === "slot" && to.kind === "slot") {
      const swap = nextSlots[from.index];
      nextSlots[from.index] = nextSlots[to.index];
      nextSlots[to.index] = swap;
    } else if (from.kind === "tray" && to.kind === "slot") {
      const player = nextTray.find((item) => item.id === from.id);
      if (!player || player.form.injuryDays > 0 || player.form.banMatches > 0) return;
      const previous = nextSlots[to.index];
      nextSlots[to.index] = player;
      nextTray = nextTray.filter((item) => item.id !== player.id);
      if (previous) nextTray = [...nextTray, previous];
    } else if (from.kind === "slot" && to.kind === "tray") {
      const previous = nextSlots[from.index];
      if (!previous) return;
      nextSlots[from.index] = null;
      nextTray = [...nextTray, previous];
    } else if (from.kind === "tray" && to.kind === "tray") {
      return;
    }
    setSlots(nextSlots);
    setTray(orderTray(nextTray));
  };

  const change = (next: MatchPlan, touched: keyof MatchPlan) => {
    if (touched === "formation" && next.formation !== plan.formation) {
      const seated = reseat(slots, next.formation);
      const used = new Set(seated.filter((player): player is Player => player !== null).map((player) => player.id));
      setSlots(seated);
      setTray(orderTray(squad.filter((player) => !used.has(player.id))));
    }
    setPlan(next);
  };

  const inspectClub = inspect ? ready.career.world.clubs[inspect.clubId ?? ""] : null;

  return (
    <>
    <Overlay labelledBy="fb-prematch-title">
    <div className="fb-stage" data-testid="prematch">
      <header className="fb-scoreboard">
        <SideName club={home ? user : opponent} />
        <div className="fb-scoreboard__score">
          <strong id="fb-prematch-title">Maç öncesi</strong>
          <span>{home ? "İç saha" : "Deplasman"}</span>
        </div>
        <SideName club={home ? opponent : user} away />
      </header>
      <div className="fb-stage__body">
        <LineupBoard
          plan={plan}
          slots={slots}
          tray={tray}
          editing={editing}
          color={user.identity.colors.primary}
          opponentColor={opponent.identity.colors.primary}
          opponentPlan={planOf(opponent)}
          opponent={pad(opponentXi, planOf(opponent).formation)}
          onMove={move}
          onInspect={setInspect}
          powers
        />
        <aside className="fb-side">
          <h3>Oyun planı</h3>
          <TacticControls plan={plan} onChange={change} />
          <p className="fb-dim">Alttaki oyunculardan tutup sahadaki yere bırak. Kendi oyuncuna çift tıkla, rakibe bir kez tıkla: statları açılır.</p>
        </aside>
      </div>
      <footer className="fb-stage__bar">
        <button type="button" className="fb-btn" onClick={onClose}>
          Masaya dön
        </button>
        <button
          type="button"
          className="fb-btn fb-btn--primary"
          disabled={!canStart}
          onClick={() => onStart({ ...plan, lineup: slots.map((player) => player?.id ?? "") })}
        >
          Maçı başlat
        </button>
      </footer>
    </div>
    </Overlay>
    {inspect && (
      <PlayerModal
        player={inspect}
        season={ready.career.date.season}
        clubName={inspectClub?.identity.name ?? ""}
        onClose={() => setInspect(null)}
      />
    )}
    </>
  );
}

function SideName({ club, away }: { club: { identity: { name: string; shortName: string; colors: { primary: string; secondary: string }; pattern: "solid" | "stripes" | "halves" | "sash" | "hoops" | "chevron" } }; away?: boolean }) {
  return (
    <div className={`fb-scoreboard__side${away ? " is-away" : ""}`}>
      {!away && <Crest colors={club.identity.colors} pattern={club.identity.pattern} shortName={club.identity.shortName} size={36} />}
      <span>{club.identity.name}</span>
      {away && <Crest colors={club.identity.colors} pattern={club.identity.pattern} shortName={club.identity.shortName} size={36} />}
    </div>
  );
}

function pad(players: readonly Player[], formation: FormationId): (Player | null)[] {
  const slots = formationSlots(formation);
  return slots.map((_, index) => players[index] ?? null);
}

function reseat(current: readonly (Player | null)[], formation: FormationId): (Player | null)[] {
  const eleven = current.filter((player): player is Player => player !== null && player.form.injuryDays <= 0 && player.form.banMatches <= 0);
  const slots = formationSlots(formation);
  const used = new Set<string>();
  return slots.map((slot) => {
    let best: Player | null = null;
    let score = -Infinity;
    for (const player of eleven) {
      if (used.has(player.id)) continue;
      const fit = roleFit(player.position, slot.role);
      if (fit > score || (fit === score && best && player.id < best.id)) {
        best = player;
        score = fit;
      }
    }
    if (best) used.add(best.id);
    return best;
  });
}

function roleFit(player: Position, slot: Position): number {
  if (player === slot) return 30;
  const line = (position: Position) => (position === "GK" ? 0 : position === "CB" || position === "LB" || position === "RB" ? 1 : position === "ST" || position === "LW" || position === "RW" ? 3 : 2);
  return line(player) === line(slot) ? 12 : 0;
}

function orderTray(players: readonly Player[]): Player[] {
  const order = Object.keys(POSITIONS);
  return [...players].sort((a, b) => order.indexOf(a.position) - order.indexOf(b.position) || a.lastName.localeCompare(b.lastName, "tr"));
}
