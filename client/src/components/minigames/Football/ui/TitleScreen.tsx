import { useState } from "react";
import { Building2, ChartNoAxesColumn, Play, Plus, Trash2, Trophy, Users } from "lucide-react";
import { findCity } from "../engine/data/countries";
import { DIFFICULTIES, seasonLabel } from "../engine/newCareer";
import type { CareerMeta } from "../engine/types";
import type { SavesStatus } from "../store/useFootball";
import Crest from "./Crest";
import { formatAgo } from "./format";

interface TitleScreenProps {
  saves: CareerMeta[];
  savesStatus: SavesStatus;
  onNew: () => void;
  onContinue: (id: string) => void;
  onDelete: (id: string) => void;
}

export default function TitleScreen({ saves, savesStatus, onNew, onContinue, onDelete }: TitleScreenProps) {
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const confirming = saves.find((s) => s.id === confirmId);

  return (
    <div className="fb-screen fb-title">
      <section className="fb-hero">
        <span className="fb-hero__ball" aria-hidden>
          ⚽
        </span>
        <h2 className="fb-hero__title">Football</h2>
        <p className="fb-hero__tagline">Bölgesel amatör ligden Şampiyonlar Ligi'ne.</p>
        <p className="fb-hero__lede">
          Küçük bir kulübün hem başkanı hem teknik direktörüsün. Kadroyu kur, tesisleri büyüt, kasayı yönet ve takımını
          kademe kademe zirveye taşı.
        </p>
        <ul className="fb-pills">
          <li>
            <Users size={13} /> Başkan + Teknik direktör
          </li>
          <li>
            <ChartNoAxesColumn size={13} /> Veriye dayalı maçlar
          </li>
          <li>
            <Building2 size={13} /> Geliştirilebilir tesisler
          </li>
          <li>
            <Trophy size={13} /> 5 lig + Avrupa
          </li>
        </ul>
      </section>

      <section className="fb-card fb-careers" aria-labelledby="fb-careers-title">
        <div className="fb-careers__head">
          <h3 id="fb-careers-title">Kariyerler</h3>
          <button type="button" className="fb-btn fb-btn--primary" onClick={onNew}>
            <Plus size={16} /> Yeni kariyer
          </button>
        </div>

        {savesStatus === "loading" && <p className="fb-muted">Kayıtlar yükleniyor…</p>}
        {savesStatus === "unavailable" && (
          <p className="fb-warning" role="status">
            Tarayıcın kayıt saklamaya izin vermiyor (gizli sekme olabilir). Oynayabilirsin ama kariyerin kaydedilmez.
          </p>
        )}
        {savesStatus === "ready" && saves.length === 0 && (
          <div className="fb-empty">
            <p>Henüz bir kariyerin yok.</p>
            <p className="fb-muted">Kulübünü kur, ilk maçına çık.</p>
          </div>
        )}

        {saves.length > 0 && (
          <ul className="fb-careers__list">
            {saves.map((s) => (
              <li key={s.id} className="fb-career-row">
                <Crest colors={s.club.colors} pattern={s.club.pattern} shortName={s.club.shortName} size={40} />
                <div className="fb-career-row__info">
                  <strong>{s.club.name}</strong>
                  <span className="fb-muted">
                    {s.managerName} · {findCity(s.club.countryId, s.club.cityId)?.name ?? "?"} · {seasonLabel(s.season)} ·{" "}
                    {DIFFICULTIES[s.difficulty].label}
                  </span>
                  <span className="fb-dim">Son oynanma: {formatAgo(s.updatedAt)}</span>
                </div>
                <div className="fb-career-row__actions">
                  <button type="button" className="fb-btn fb-btn--primary" onClick={() => onContinue(s.id)}>
                    <Play size={15} /> Devam et
                  </button>
                  <button
                    type="button"
                    className="fb-icon-btn fb-icon-btn--danger"
                    onClick={() => setConfirmId(s.id)}
                    aria-label={`${s.club.name} kariyerini sil`}
                    title="Kariyeri sil"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {confirming && (
        <div className="fb-overlay" role="dialog" aria-modal="true" aria-labelledby="fb-delete-title">
          <div className="fb-modal">
            <h3 id="fb-delete-title">Kariyer silinsin mi?</h3>
            <p>
              <b>{confirming.club.name}</b> kariyeri kalıcı olarak silinecek. Bu işlem geri alınamaz.
            </p>
            <div className="fb-modal__actions">
              <button type="button" className="fb-btn" onClick={() => setConfirmId(null)} autoFocus>
                Vazgeç
              </button>
              <button
                type="button"
                className="fb-btn fb-btn--danger"
                onClick={() => {
                  onDelete(confirming.id);
                  setConfirmId(null);
                }}
              >
                Sil
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
