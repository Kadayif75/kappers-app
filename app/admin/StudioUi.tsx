'use client'
import { useLanguage } from '@/components/LanguageProvider'
import { salonDay } from './agenda/agendaDate'
import { useState, type CSSProperties, type ReactNode } from "react";
import { atDate, dateKey, formatDate, type Page } from "./studioData";

const paths = {
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z M9 21v-7h6v7",
  calendar:
    "M8 2v4m8-4v4M3 10h18 M5 4h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z",
  card: "M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm-2 5h20m-16 5h3",
  book: "M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1v14",
  user: "M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2",
  scissors:
    "M9 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm0 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm-.7-7.7L20 21M8.3 14.7 20 3",
  team: "M15 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.9M12.5 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM17 3.2a4 4 0 0 1 0 7.6",
  screen: "M4 4h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm4 18h8m-4-3v3",
  panel: "M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm5 0v16",
  mega: "M4 9h4l12-4v14l-12-4H4a2 2 0 0 1-2-2v-2a2 2 0 0 1 2-2Zm4 6 3 6H8l-3-6M8 9v6",
  message: "M21 5v12H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2ZM7 8h10M7 12h7",
  chart: "M3 3v16a2 2 0 0 0 2 2h16M8 16v-4m5 4V8m5 8V5",
  clock: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Zm-10-5v5l3 2",
  settings:
    "M10 3h4l.6 2.4 2 .9 2.2-1.2 2.1 2.1-1.1 2.2.8 2L23 12l-.5 3-2.4.5-.9 2 1.2 2.2-2.1 2.1-2.2-1.1-2 .8-.6 2.5h-3l-.6-2.5-2-.8-2.2 1.1-2.1-2.1 1.2-2.2-.9-2L1 15l-.5-3 2.5-.6.8-2-1.1-2.2 2.1-2.1L7 6.3l2-.9L10 3Z M15 13a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  shop: "M4 10v11h16V10M9 21v-6h6v6M2 10l3-6h14l3 6v1a2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0z",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  external: "M7 17 17 7M7 7h10v10",
  right: "m9 18 6-6-6-6",
  left: "m15 18-6-6 6-6",
  down: "m6 9 6 6 6-6",
  switch: "m8 9 4-4 4 4m-8 6 4 4 4-4",
  bell: "M18 8a6 6 0 0 0-12 0c0 8-3 8-3 10h18c0-2-3-2-3-10m-8 13a2 2 0 0 0 4 0",
  plus: "M12 5v14M5 12h14",
  wallet:
    "M20 8V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-2M3 7v1h17a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-4a4 4 0 0 1 0-8m.5 4h.01",
  heart:
    "M20.8 4.6a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 1 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8Z",
  check: "m5 12 4 4L19 6",
  trophy: "M8 21h8m-4-5v5M7 4h10v7a5 5 0 0 1-10 0V4ZM7 6H3v2a4 4 0 0 0 4 4m10-6h4v2a4 4 0 0 1-4 4",
  close: "m6 6 12 12M6 18 18 6",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 5 5",
  menu: "M4 6h16M4 12h16M4 18h16",
  pin: "M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 0 1 16 0Zm-5 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  mail: "M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm-2 3 10 6 10-6",
  star: "m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.2L5.8 21 7 14.2l-5-4.9 6.9-1L12 2Z",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",
  edit: "m15 5 4 4M4 20l5-1L21 7l-4-4L5 15l-1 5Z",
  link: "M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2m2 6a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2",
} as const;

export type IconName = keyof typeof paths;
export const pageIcons: Record<Page, IconName> = {
  Overzicht: "home",
  Agenda: "calendar",
  Betalingen: "card",
  Kasboek: "book",
  Klanten: "user",
  Behandelingen: "scissors",
  Team: "team",
  Schermen: "screen",
  Boekingspagina: "panel",
  Marketing: "mega",
  Reviews: "message",
  Inzichten: "chart",
  Openingstijden: "clock",
  Instellingen: "settings",
  Locaties: "shop",
};

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}

export function Avatar({ name, small = false }: { name: string; small?: boolean }) {

  return (
    <span
      aria-hidden="true"
      className={`avatar ${small ? "avatar-small" : ""}`}

    >
      {
        name
          .trim()
          .split(" ")
          .filter(Boolean)
          .slice(0, 2)
          .map((word) => word[0])
          .join("")}
    </span>
  );
}

export function PageHeading({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  const { translate } = useLanguage()
  return (
    <div className="page-heading">
      <div>
        <h1>{translate(title)}</h1>
        <p>{translate(description)}</p>
      </div>
      {action}
    </div>
  );
}

export function PanelHeading({
  title,
  description,
  icon,
  action,
}: {
  title: string;
  description?: string;
  icon?: IconName;
  action?: ReactNode;
}) {
  const { translate } = useLanguage()
  return (
    <div className="panel-heading">
      <div className="panel-heading-title">
        {icon && (
          <span className="panel-icon">
            <Icon name={icon} />
          </span>
        )}
        <div>
          <h2>{translate(title)}</h2>
          {description && <p>{translate(description)}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

export type Metric = { title: string; value: string; note: string; icon: IconName };
export function Metrics({ items }: { items: Metric[] }) {
  const { translate } = useLanguage()
  return (
    <div className={`metric-grid ${items.length === 6 ? "metric-triple" : ""}`}>
      {items.map(({ title, value, note, icon }) => (
        <article className="metric" key={title}>
          <div className="metric-label">
            <span>{translate(title)}</span>
            <span className="metric-icon">
              <Icon name={icon} size={17} />
            </span>
          </div>
          <strong>{value}</strong>
          <p>{translate(note)}</p>
        </article>
      ))}
    </div>
  );
}

export function Empty({
  icon,
  title,
  text,
  action,
}: {
  icon: IconName;
  title: string;
  text: string;
  action?: ReactNode;
}) {
  const { translate } = useLanguage()
  return (
    <div className="empty">
      <span className="panel-icon">
        <Icon name={icon} size={22} />
      </span>
      <h3>{translate(title)}</h3>
      <p>{translate(text)}</p>
      {action}
    </div>
  );
}

export function Search({
  value,
  setValue,
  placeholder,
}: {
  value: string;
  setValue: (value: string) => void;
  placeholder: string;
}) {
  const { translate } = useLanguage()
  return (
    <label className="search-field">
      <Icon name="search" size={16} />
      <input
        aria-label={translate(placeholder)}
        placeholder={translate(placeholder)}
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
    </label>
  );
}

export function Calendar({
  selected,
  onSelect,
}: {
  selected: string;
  onSelect: (date: string) => void;
}) {
  const { locale, translate } = useLanguage()
  const [month, setMonth] = useState(() => atDate(selected));
  const year = month.getFullYear();
  const index = month.getMonth();
  const offset = (new Date(year, index, 1).getDay() + 6) % 7;
  const days = new Date(year, index + 1, 0).getDate();
  return (
    <div className="mini-calendar">
      <div className="calendar-head">
        <button
          className="icon-button"
          aria-label={translate('Vorige maand')}
          onClick={() => setMonth(new Date(year, index - 1, 1))}
        >
          <Icon name="left" size={16} />
        </button>
        <strong>{month.toLocaleDateString(locale, { month: "long", year: "numeric" })}</strong>
        <button
          className="icon-button"
          aria-label={translate('Volgende maand')}
          onClick={() => setMonth(new Date(year, index + 1, 1))}
        >
          <Icon name="right" size={16} />
        </button>
      </div>
      <div className="calendar-days">
        {Array.from({ length: 7 }, (_, day) => (
          <span key={day}>{new Date(year, index, 1 - offset + day).toLocaleDateString(locale, { weekday: 'short' })}</span>
        ))}
        {Array.from({ length: offset }, (_, i) => (
          <span key={`empty-${i}`} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const key = dateKey(new Date(year, index, i + 1));
          return (
            <button
              key={key}
              aria-label={formatDate(key, locale)}
              aria-pressed={key === selected}
              className={key === salonDay(new Date()) ? "calendar-today" : ""}
              onClick={() => onSelect(key)}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function MoveDate({
  selected,
  onSelect,
  offset,
}: {
  selected: string;
  onSelect: (date: string) => void;
  offset: -1 | 1;
}) {
  return (
    <button
      className="icon-button button-outline"
      aria-label={offset < 0 ? "Vorige dag" : "Volgende dag"}
      onClick={() => {
        const date = atDate(selected);
        date.setDate(date.getDate() + offset);
        onSelect(dateKey(date));
      }}
    >
      <Icon name={offset < 0 ? "left" : "right"} size={16} />
    </button>
  );
}

export function Stars({ rating }: { rating: number }) {
  return (
    <span className="stars" aria-label={`${rating} van 5 sterren`} role="img">
      {Array.from({ length: 5 }, (_, i) => (
        <span
          key={i}
          style={{ "--star-fill": i < rating ? "currentColor" : "none" } as CSSProperties}
        >
          <Icon name="star" size={14} />
        </span>
      ))}
    </span>
  );
}
