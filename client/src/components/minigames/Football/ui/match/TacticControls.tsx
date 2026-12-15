import type { FormationId, LineLevel, MatchPlan, Mentality, PressLevel, TempoLevel, WidthLevel } from "../../engine/types";
import { FORMATION_IDS } from "../../engine/match/formations";

const MENTALITY: readonly { id: Mentality; label: string }[] = [
  { id: "very-defensive", label: "Çok defansif" },
  { id: "defensive", label: "Defansif" },
  { id: "balanced", label: "Dengeli" },
  { id: "attacking", label: "Hücumcu" },
  { id: "very-attacking", label: "Çok hücumcu" },
];

const TEMPO: readonly { id: TempoLevel; label: string }[] = [
  { id: "low", label: "Düşük" },
  { id: "normal", label: "Normal" },
  { id: "high", label: "Yüksek" },
];

const PRESS: readonly { id: PressLevel; label: string }[] = [
  { id: "low", label: "Düşük" },
  { id: "medium", label: "Orta" },
  { id: "high", label: "Yüksek" },
];

const LINE: readonly { id: LineLevel; label: string }[] = [
  { id: "deep", label: "Geride" },
  { id: "normal", label: "Normal" },
  { id: "high", label: "Önde" },
];

const WIDTH: readonly { id: WidthLevel; label: string }[] = [
  { id: "narrow", label: "Dar" },
  { id: "normal", label: "Normal" },
  { id: "wide", label: "Geniş" },
];

export default function TacticControls({
  plan,
  onChange,
}: {
  plan: MatchPlan;
  onChange: (plan: MatchPlan, touched: keyof MatchPlan) => void;
}) {
  return (
    <div className="fb-tactics">
      <label className="fb-field">
        <span>Diziliş</span>
        <select
          value={plan.formation}
          onChange={(event) => onChange({ ...plan, formation: event.target.value as FormationId }, "formation")}
        >
          {FORMATION_IDS.map((id) => (
            <option key={id} value={id}>
              {id}
            </option>
          ))}
        </select>
      </label>
      <Band title="Oyun mentalitesi" options={MENTALITY} value={plan.mentality} onPick={(mentality) => onChange({ ...plan, mentality }, "mentality")} />
      <Band title="Oyun temposu" options={TEMPO} value={plan.tempo} onPick={(tempo) => onChange({ ...plan, tempo }, "tempo")} />
      <Band title="Pres yoğunluğu" options={PRESS} value={plan.pressing} onPick={(pressing) => onChange({ ...plan, pressing }, "pressing")} />
      <Band title="Savunma çizgisi" options={LINE} value={plan.line} onPick={(line) => onChange({ ...plan, line }, "line")} />
      <Band title="Hücum genişliği" options={WIDTH} value={plan.width} onPick={(width) => onChange({ ...plan, width }, "width")} />
    </div>
  );
}

function Band<T extends string>({
  title,
  options,
  value,
  onPick,
}: {
  title: string;
  options: readonly { id: T; label: string }[];
  value: T;
  onPick: (id: T) => void;
}) {
  return (
    <fieldset className="fb-band">
      <legend>{title}</legend>
      <div>
        {options.map((option) => (
          <button key={option.id} type="button" aria-pressed={option.id === value} onClick={() => onPick(option.id)}>
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
