import { useMemo, useState } from "react";
import { calendarDay, formatShortDate, MONTH_NAMES, WEEKDAY_NAMES } from "../engine/dates";
import { POSITION_ORDER } from "../engine/data/positions";
import { fullName } from "../engine/players";
import { overall } from "../engine/stats";
import {
  TRAINING_CATEGORIES,
  TRAINING_TEMPOS,
  categoryLabel,
  mondayOf,
  planKey,
  tempoLabel,
  userMatchOn,
} from "../engine/training";
import type { CareerSave, TrainingCategory, TrainingSession, TrainingTempo } from "../engine/types";
import { squadOf } from "../engine/world";
import { useFootball } from "../store/useFootball";
import { PositionBadge, Rating } from "./badges";
import Overlay from "./Overlay";

export default function TrainingView({ career }: { career: CareerSave }) {
  const setTrainingDay = useFootball((state) => state.setTrainingDay);
  const saveTrainingPrefs = useFootball((state) => state.saveTrainingPrefs);
  const fillTrainingWeek = useFootball((state) => state.fillTrainingWeek);
  const [weekShift, setWeekShift] = useState(0);
  const [picking, setPicking] = useState<{ day: number; index: number } | null>(null);
  const [editing, setEditing] = useState<{ day: number; index: number } | null>(null);
  const monday = mondayOf(career.date) + weekShift * 7;
  const days = Array.from({ length: 7 }, (_, index) => monday + index);

  return (
    <section className="fb-card fb-train" data-testid="training" aria-labelledby="fb-train-title">
      <header className="fb-train__head">
        <div>
          <h3 id="fb-train-title">Haftalık antrenman</h3>
          <p className="fb-muted">Her gün üç kategori seç, oyuncuları dağıt. Boş gün daha çok dinlendirir. Maç gününe program yazılmaz.</p>
        </div>
        <div className="fb-train__tools">
          <div className="fb-train__nav">
            <button type="button" className={`fb-btn fb-btn--small${weekShift === 0 ? " fb-btn--primary" : ""}`} onClick={() => setWeekShift(0)}>
              Bu hafta
            </button>
            <button type="button" className={`fb-btn fb-btn--small${weekShift === 1 ? " fb-btn--primary" : ""}`} onClick={() => setWeekShift(1)}>
              Sonraki hafta
            </button>
          </div>
          <div className="fb-train__nav">
            <button type="button" className="fb-btn fb-btn--small" data-testid="train-save-prefs" onClick={() => saveTrainingPrefs(monday)}>
              Tercihlerimi kaydet
            </button>
            <button type="button" className="fb-btn fb-btn--small" data-testid="train-auto" onClick={() => fillTrainingWeek(monday)}>
              Otomatik oluştur
            </button>
          </div>
          {career.trainingPrefs && <p className="fb-muted">Tercih kayıtlı.</p>}
        </div>
      </header>
      <ol className="fb-train__days">
        {days.filter((day) => day >= 0).map((day) => (
          <DayRow
            key={day}
            career={career}
            day={day}
            picking={picking?.day === day ? picking.index : null}
            onPick={(index) => {
              setEditing(null);
              setPicking({ day, index });
            }}
            onChoose={(_index, category) => {
              const sessions = sessionsFor(career, day);
              if (sessions.some((session) => session.category === category) || sessions.length >= 3) return;
              const next = [...sessions, { category, tempo: "medium" as const, playerIds: [] }];
              setTrainingDay(day, next);
              setPicking(null);
              setEditing({ day, index: next.length - 1 });
            }}
            onOpen={(index) => {
              setPicking(null);
              setEditing({ day, index });
            }}
            onCancelPick={() => setPicking(null)}
          />
        ))}
      </ol>
      {editing && (
        <PlayerSheet
          career={career}
          day={editing.day}
          index={editing.index}
          onClose={() => setEditing(null)}
          onSave={(session) => {
            const sessions = sessionsFor(career, editing.day);
            const next = sessions.slice();
            next[editing.index] = session;
            setTrainingDay(editing.day, next);
            setEditing(null);
          }}
          onClear={() => {
            const sessions = sessionsFor(career, editing.day).filter((_, index) => index !== editing.index);
            setTrainingDay(editing.day, sessions);
            setEditing(null);
          }}
        />
      )}
    </section>
  );
}

function sessionsFor(career: CareerSave, day: number): TrainingSession[] {
  return career.trainingPlans[planKey(career.date.season, day)] ?? [];
}

function DayRow({
  career,
  day,
  picking,
  onPick,
  onChoose,
  onOpen,
  onCancelPick,
}: {
  career: CareerSave;
  day: number;
  picking: number | null;
  onPick: (index: number) => void;
  onChoose: (index: number, category: TrainingCategory) => void;
  onOpen: (index: number) => void;
  onCancelPick: () => void;
}) {
  const inSeason = day >= 0;
  const past = day < career.date.day;
  const today = day === career.date.day;
  const match = inSeason && userMatchOn(career, career.date.season, day);
  const sessions = sessionsFor(career, day);
  const civil = inSeason ? calendarDay({ season: career.date.season, day }) : null;
  const taken = new Set(sessions.map((session) => session.category));

  return (
    <li className={`fb-train-day${today ? " is-today" : ""}${past ? " is-past" : ""}${match ? " is-match" : ""}`} data-testid={`train-day-${day}`}>
      <div className="fb-train-day__when">
        <strong>{civil ? WEEKDAY_NAMES[civil.weekday] : "—"}</strong>
        <span>{civil ? `${civil.day} ${MONTH_NAMES[civil.month - 1]}` : "Sezon öncesi"}</span>
        {today && <em>Bugün</em>}
      </div>
      {match ? (
        <div className="fb-train-match" data-testid={`match-day-${day}`}>
          MAÇ GÜNÜ
        </div>
      ) : (
        <div className="fb-train-slots">
          {picking !== null ? (
            <div className="fb-train-pick">
              {TRAINING_CATEGORIES.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  className="fb-btn fb-btn--small"
                  disabled={taken.has(category.id) || past || !inSeason}
                  onClick={() => onChoose(picking, category.id)}
                >
                  {category.label}
                </button>
              ))}
              <button type="button" className="fb-btn fb-btn--small" onClick={onCancelPick}>
                Vazgeç
              </button>
            </div>
          ) : (
            [0, 1, 2].map((index) => {
              const session = sessions[index];
              return (
                <button
                  key={index}
                  type="button"
                  className={`fb-train-slot${session ? " is-set" : ""}`}
                  data-testid={`train-slot-${day}-${index}`}
                  disabled={past || !inSeason}
                  onClick={() => (session ? onOpen(index) : onPick(index))}
                >
                  {session ? (
                    <>
                      <strong>{categoryLabel(session.category)}</strong>
                      <span>
                        {tempoLabel(session.tempo)} · {session.playerIds.length} oyuncu
                      </span>
                    </>
                  ) : (
                    <span>Kategori seç</span>
                  )}
                </button>
              );
            })
          )}
          {sessions.every((session) => session.playerIds.length === 0) && picking === null && (
            <p className="fb-train-rest">Boş gün. Kadro normal dinlenmenin yanında daha çok kondisyon toplar.</p>
          )}
        </div>
      )}
    </li>
  );
}

function PlayerSheet({
  career,
  day,
  index,
  onClose,
  onSave,
  onClear,
}: {
  career: CareerSave;
  day: number;
  index: number;
  onClose: () => void;
  onSave: (session: TrainingSession) => void;
  onClear: () => void;
}) {
  const session = sessionsFor(career, day)[index];
  const [tempo, setTempo] = useState<TrainingTempo>(session?.tempo ?? "medium");
  const [picked, setPicked] = useState<string[]>(session?.playerIds ?? []);
  const squad = useMemo(() => {
    return squadOf(career.world, career.userClubId).slice().sort((a, b) => POSITION_ORDER.indexOf(a.position) - POSITION_ORDER.indexOf(b.position) || fullName(a).localeCompare(fullName(b), "tr"));
  }, [career]);
  const elsewhere = new Set(
    sessionsFor(career, day)
      .filter((_, slot) => slot !== index)
      .flatMap((item) => item.playerIds),
  );
  if (!session) return null;
  const category = TRAINING_CATEGORIES.find((item) => item.id === session.category);
  const dateLabel = formatShortDate({ season: career.date.season, day });

  const toggle = (id: string) => {
    setPicked((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  };

  return (
    <Overlay labelledBy="fb-train-sheet-title" onBackdropClick={onClose}>
      <div className="fb-modal fb-train-sheet" data-testid="training-players" onClick={(event) => event.stopPropagation()}>
        <h3 id="fb-train-sheet-title">Antrenmanı yapacak oyuncuları seç</h3>
        <p className="fb-muted">
          {dateLabel} · {category?.label}. {category?.hint}
        </p>
        <div className="fb-train-tempos" role="radiogroup" aria-label="Tempo">
          {TRAINING_TEMPOS.map((item) => (
            <button key={item.id} type="button" role="radio" aria-checked={tempo === item.id} className={`fb-train-tempo${tempo === item.id ? " is-on" : ""}`} onClick={() => setTempo(item.id)}>
              <strong>{item.label}</strong>
              <span>{item.hint}</span>
            </button>
          ))}
        </div>
        <ul className="fb-train-squad">
          {squad.map((player) => {
            const blocked = elsewhere.has(player.id);
            const hurt = player.form.injuryDays > 0;
            const on = picked.includes(player.id);
            return (
              <li key={player.id}>
                <label className={blocked || hurt ? "is-blocked" : ""}>
                  <input type="checkbox" checked={on} disabled={blocked || hurt} onChange={() => toggle(player.id)} />
                  <PositionBadge position={player.position} />
                  <span>{fullName(player)}</span>
                  <Rating value={overall(player)} />
                  <em>{hurt ? `Sakat · ${player.form.injuryDays} gün` : blocked ? "Başka grupta" : `Kond. ${player.form.condition}`}</em>
                </label>
              </li>
            );
          })}
        </ul>
        <div className="fb-modal__actions">
          <button type="button" className="fb-btn" onClick={onClear}>
            Grubu kaldır
          </button>
          <button type="button" className="fb-btn" onClick={onClose}>
            Vazgeç
          </button>
          <button type="button" className="fb-btn fb-btn--primary" onClick={() => onSave({ category: session.category, tempo, playerIds: picked })}>
            Kadroyu kaydet
          </button>
        </div>
      </div>
    </Overlay>
  );
}
