import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Check, Dices, Flag } from "lucide-react";
import { ANADOLU, findCity } from "../engine/data/countries";
import { CLUB_COLORS, CREST_PATTERNS } from "../engine/data/clubStyle";
import {
  CLUB_NAME_LIMITS,
  DIFFICULTIES,
  MANAGER_NAME_LIMITS,
  SEED_MAX_LENGTH,
  SHORT_NAME_LIMITS,
  cleanShortName,
  randomIdentity,
  seasonLabel,
  suggestShortName,
  validateNewCareer,
  type NewCareerInput,
} from "../engine/newCareer";
import { Rng, randomSeedText } from "../engine/rng";
import type { Difficulty } from "../engine/types";
import Crest from "./Crest";
import { formatMoney } from "./format";

interface NewCareerWizardProps {
  onCancel: () => void;
  onStart: (input: NewCareerInput) => void;
}

const STEPS = [
  { title: "Kulüp", fields: ["managerName", "clubName", "shortName", "cityId"] },
  { title: "Renkler", fields: ["colors", "pattern"] },
  { title: "Zorluk", fields: ["difficulty", "seed"] },
] as const satisfies readonly { title: string; fields: readonly (keyof NewCareerInput)[] }[];

const sortedCities = [...ANADOLU.cities].sort((a, b) => a.name.localeCompare(b.name, "tr-TR"));

function initialInput(): NewCareerInput {
  const identity = randomIdentity(new Rng(Date.now() >>> 0));
  return {
    managerName: "",
    clubName: identity.clubName,
    shortName: identity.shortName,
    countryId: ANADOLU.id,
    cityId: identity.cityId,
    colors: identity.colors,
    pattern: identity.pattern,
    difficulty: "normal",
    seed: "",
    startYear: new Date().getFullYear(),
  };
}

export default function NewCareerWizard({ onCancel, onStart }: NewCareerWizardProps) {
  const [input, setInput] = useState<NewCareerInput>(initialInput);
  const [shortTouched, setShortTouched] = useState(false);
  const [step, setStep] = useState(0);
  const [showErrors, setShowErrors] = useState(false);

  const errors = useMemo(() => validateNewCareer(input), [input]);
  const stepErrors = STEPS[step].fields.filter((f) => errors[f]);
  const isLast = step === STEPS.length - 1;
  const errorFor = (field: keyof NewCareerInput) => (showErrors ? errors[field] : undefined);

  const patch = (changes: Partial<NewCareerInput>) => setInput((prev) => ({ ...prev, ...changes }));

  const changeClubName = (clubName: string) =>
    patch(shortTouched ? { clubName } : { clubName, shortName: suggestShortName(clubName) });

  const rollIdentity = () => {
    const identity = randomIdentity(new Rng(Math.floor(Math.random() * 2 ** 32)));
    setShortTouched(false);
    patch(identity);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (stepErrors.length > 0) {
      setShowErrors(true);
      return;
    }
    setShowErrors(false);
    if (isLast) onStart(input);
    else setStep(step + 1);
  };

  const city = findCity(input.countryId, input.cityId);
  const difficulty = DIFFICULTIES[input.difficulty];

  return (
    <div className="fb-screen fb-wizard">
      <ol className="fb-steps" aria-label="Adımlar">
        {STEPS.map((s, i) => (
          <li key={s.title} className={i === step ? "is-current" : i < step ? "is-done" : ""} aria-current={i === step ? "step" : undefined}>
            <span className="fb-steps__num">{i < step ? <Check size={13} /> : i + 1}</span>
            {s.title}
          </li>
        ))}
      </ol>

      <div className="fb-wizard__body">
        <form className="fb-card fb-wizard__form" onSubmit={submit} noValidate>
          {step === 0 && (
            <>
              <Field label="Menajer adın" error={errorFor("managerName")} htmlFor="fb-manager">
                <input
                  id="fb-manager"
                  className="fb-input"
                  value={input.managerName}
                  maxLength={MANAGER_NAME_LIMITS.max}
                  placeholder="Adın soyadın"
                  autoComplete="off"
                  autoFocus
                  onChange={(e) => patch({ managerName: e.target.value })}
                />
              </Field>

              <Field label="Kulüp adı" error={errorFor("clubName")} htmlFor="fb-club">
                <div className="fb-inline">
                  <input
                    id="fb-club"
                    className="fb-input"
                    value={input.clubName}
                    maxLength={CLUB_NAME_LIMITS.max}
                    autoComplete="off"
                    onChange={(e) => changeClubName(e.target.value)}
                  />
                  <button type="button" className="fb-btn" onClick={rollIdentity} title="Rastgele kulüp kimliği">
                    <Dices size={16} /> Rastgele
                  </button>
                </div>
              </Field>

              <div className="fb-grid-2">
                <Field label="Kısaltma" error={errorFor("shortName")} htmlFor="fb-short" hint="Armada görünür.">
                  <input
                    id="fb-short"
                    className="fb-input fb-input--short"
                    value={input.shortName}
                    maxLength={SHORT_NAME_LIMITS.max}
                    autoComplete="off"
                    onChange={(e) => {
                      setShortTouched(true);
                      patch({ shortName: cleanShortName(e.target.value) });
                    }}
                  />
                </Field>
                <Field label="Şehir" error={errorFor("cityId")} htmlFor="fb-city" hint="Büyük şehir, büyük taraftar potansiyeli.">
                  <select
                    id="fb-city"
                    className="fb-input"
                    value={input.cityId}
                    onChange={(e) => patch({ cityId: e.target.value })}
                  >
                    {sortedCities.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <ColorPicker
                label="Ana renk"
                value={input.colors.primary}
                onChange={(primary) => patch({ colors: { ...input.colors, primary } })}
              />
              <ColorPicker
                label="İkinci renk"
                value={input.colors.secondary}
                onChange={(secondary) => patch({ colors: { ...input.colors, secondary } })}
              />
              {errorFor("colors") && <p className="fb-field__error">{errorFor("colors")}</p>}

              <fieldset className="fb-field">
                <legend className="fb-label">Arma deseni</legend>
                <div className="fb-patterns" role="radiogroup">
                  {CREST_PATTERNS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      role="radio"
                      aria-checked={input.pattern === p.id}
                      className={`fb-pattern${input.pattern === p.id ? " is-on" : ""}`}
                      onClick={() => patch({ pattern: p.id })}
                    >
                      <Crest colors={input.colors} pattern={p.id} shortName={input.shortName} size={44} />
                      <span>{p.name}</span>
                    </button>
                  ))}
                </div>
              </fieldset>
            </>
          )}

          {step === 2 && (
            <>
              <fieldset className="fb-field">
                <legend className="fb-label">Zorluk</legend>
                <div className="fb-difficulties" role="radiogroup">
                  {(Object.keys(DIFFICULTIES) as Difficulty[]).map((d) => (
                    <button
                      key={d}
                      type="button"
                      role="radio"
                      aria-checked={input.difficulty === d}
                      className={`fb-difficulty${input.difficulty === d ? " is-on" : ""}`}
                      onClick={() => patch({ difficulty: d })}
                    >
                      <strong>{DIFFICULTIES[d].label}</strong>
                      <span>{DIFFICULTIES[d].description}</span>
                      <em>Başlangıç kasası: {formatMoney(DIFFICULTIES[d].startingBalance)}</em>
                    </button>
                  ))}
                </div>
              </fieldset>

              <Field
                label="Dünya tohumu (isteğe bağlı)"
                error={errorFor("seed")}
                htmlFor="fb-seed"
                hint="Aynı tohum aynı oyuncuları ve kulüpleri üretir. Boş bırakırsan rastgele seçilir."
              >
                <div className="fb-inline">
                  <input
                    id="fb-seed"
                    className="fb-input fb-input--mono"
                    value={input.seed}
                    maxLength={SEED_MAX_LENGTH}
                    placeholder="rastgele"
                    autoComplete="off"
                    spellCheck={false}
                    onChange={(e) => patch({ seed: e.target.value })}
                  />
                  <button type="button" className="fb-btn" onClick={() => patch({ seed: randomSeedText() })} title="Tohum üret">
                    <Dices size={16} />
                  </button>
                </div>
              </Field>
            </>
          )}

          <div className="fb-wizard__nav">
            <button type="button" className="fb-btn" onClick={step === 0 ? onCancel : () => setStep(step - 1)}>
              <ArrowLeft size={16} /> {step === 0 ? "Vazgeç" : "Geri"}
            </button>
            <button type="submit" className="fb-btn fb-btn--primary">
              {isLast ? (
                <>
                  <Flag size={16} /> Kariyere başla
                </>
              ) : (
                <>
                  İleri <ArrowRight size={16} />
                </>
              )}
            </button>
          </div>
        </form>

        <aside className="fb-card fb-preview" aria-label="Kulüp önizlemesi">
          <div
            className="fb-preview__banner"
            style={{ background: `linear-gradient(135deg, ${input.colors.primary}, ${input.colors.secondary})` }}
          />
          <Crest colors={input.colors} pattern={input.pattern} shortName={input.shortName} size={96} className="fb-preview__crest" />
          <strong className="fb-preview__name">{input.clubName.trim() || "Kulüp adı"}</strong>
          <span className="fb-muted">
            {city?.name ?? "?"}, {ANADOLU.name}
          </span>
          <dl className="fb-preview__facts">
            <div>
              <dt>Başkan & TD</dt>
              <dd>{input.managerName.trim() || "—"}</dd>
            </div>
            <div>
              <dt>Lig</dt>
              <dd>{ANADOLU.leagueNames[ANADOLU.leagueNames.length - 1]}</dd>
            </div>
            <div>
              <dt>Sezon</dt>
              <dd>{seasonLabel(input.startYear)}</dd>
            </div>
            <div>
              <dt>Kasa</dt>
              <dd>{formatMoney(difficulty.startingBalance)}</dd>
            </div>
          </dl>
        </aside>
      </div>
    </div>
  );
}

function Field({
  label,
  error,
  hint,
  htmlFor,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  htmlFor: string;
  children: ReactNode;
}) {
  return (
    <div className="fb-field">
      <label className="fb-label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {error ? <p className="fb-field__error">{error}</p> : hint ? <p className="fb-field__hint">{hint}</p> : null}
    </div>
  );
}

function ColorPicker({ label, value, onChange }: { label: string; value: string; onChange: (hex: string) => void }) {
  return (
    <fieldset className="fb-field">
      <legend className="fb-label">{label}</legend>
      <div className="fb-swatches" role="radiogroup">
        {CLUB_COLORS.map((c) => (
          <button
            key={c.hex}
            type="button"
            role="radio"
            aria-checked={value === c.hex}
            aria-label={c.name}
            title={c.name}
            className={`fb-swatch${value === c.hex ? " is-on" : ""}`}
            style={{ background: c.hex }}
            onClick={() => onChange(c.hex)}
          />
        ))}
      </div>
    </fieldset>
  );
}
