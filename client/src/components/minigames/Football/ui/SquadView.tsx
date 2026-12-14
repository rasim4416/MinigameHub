import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { POSITION_ORDER } from "../engine/data/positions";
import { ageIn, fullName } from "../engine/players";
import { STAT_CATEGORIES, categoryAverage, overall } from "../engine/stats";
import type { Player, StatCategory, World } from "../engine/types";
import { averageAge, squadOf, teamStrength } from "../engine/world";
import { NationBadge, PositionBadge, Rating } from "./badges";
import PlayerModal from "./PlayerModal";

type SortKey = "position" | "name" | "age" | "overall" | "potential" | StatCategory;

interface Row {
  player: Player;
  age: number;
  overall: number;
  categories: Record<StatCategory, number>;
}

export default function SquadView({ world, clubId, season }: { world: World; clubId: string; season: number }) {
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "position", desc: false });
  const [selected, setSelected] = useState<Player | null>(null);
  const club = world.clubs[clubId];
  const squad = useMemo(() => squadOf(world, clubId), [world, clubId]);

  const rows = useMemo<Row[]>(() => {
    const built = squad.map((player) => ({
      player,
      age: ageIn(player, season),
      overall: overall(player),
      categories: Object.fromEntries(
        STAT_CATEGORIES.map((c) => [c.id, categoryAverage(player.attributes, c.id)]),
      ) as Record<StatCategory, number>,
    }));
    const value = (r: Row): number | string => {
      switch (sort.key) {
        case "position":
          return POSITION_ORDER.indexOf(r.player.position) * 1000 - r.overall;
        case "name":
          return fullName(r.player);
        case "age":
          return r.age;
        case "overall":
          return r.overall;
        case "potential":
          return r.player.potential;
        default:
          return r.categories[sort.key];
      }
    };
    return built.sort((a, b) => {
      const va = value(a);
      const vb = value(b);
      const cmp = typeof va === "string" ? va.localeCompare(vb as string, "tr-TR") : va - (vb as number);
      return sort.desc ? -cmp : cmp;
    });
  }, [squad, season, sort]);

  const toggleSort = (key: SortKey) =>
    setSort((prev) =>
      prev.key === key ? { key, desc: !prev.desc } : { key, desc: !(key === "position" || key === "name") },
    );

  const header = (key: SortKey, label: string, title?: string) => (
    <th key={key} scope="col" aria-sort={sort.key === key ? (sort.desc ? "descending" : "ascending") : undefined}>
      <button type="button" className="fb-th" onClick={() => toggleSort(key)} title={title}>
        {label}
        {sort.key === key && (sort.desc ? <ArrowDown size={11} /> : <ArrowUp size={11} />)}
      </button>
    </th>
  );

  return (
    <section className="fb-card fb-squad" aria-label={`${club.identity.name} kadrosu`}>
      <div className="fb-squad__summary">
        <span>
          <b>{squad.length}</b> oyuncu
        </span>
        <span>
          Takım gücü <Rating value={teamStrength(squad)} />
        </span>
        <span>
          Yaş ortalaması <b>{averageAge(squad, season).toFixed(1)}</b>
        </span>
      </div>
      <div className="fb-table-wrap">
        <table className="fb-table">
          <thead>
            <tr>
              {header("position", "Mevki")}
              {header("name", "Oyuncu")}
              {header("age", "Yaş")}
              {STAT_CATEGORIES.map((c) => header(c.id, c.short, c.label))}
              {header("potential", "POT", "Potansiyel")}
              {header("overall", "GNL", "Genel güç")}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.player.id} onClick={() => setSelected(r.player)} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && setSelected(r.player)}>
                <td>
                  <PositionBadge position={r.player.position} />
                </td>
                <td>
                  <span className="fb-table__name">
                    <NationBadge code={r.player.nationality} />
                    {fullName(r.player)}
                    {r.player.form.injuryDays > 0 && <span className="fb-tag">Sakat</span>}
                    {r.player.form.injuryDays <= 0 && r.player.form.banMatches > 0 && <span className="fb-tag is-warn">Cezalı</span>}
                  </span>
                </td>
                <td>{r.age}</td>
                {STAT_CATEGORIES.map((c) => (
                  <td key={c.id} className="fb-table__num">
                    {r.categories[c.id]}
                  </td>
                ))}
                <td className="fb-table__num fb-dim">{r.player.potential}</td>
                <td>
                  <Rating value={r.overall} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {selected && (
        <PlayerModal player={selected} season={season} clubName={club.identity.name} onClose={() => setSelected(null)} />
      )}
    </section>
  );
}
