'use client'
import { Translated } from '@/components/LanguageProvider'

import { useMemo, useState, type CSSProperties, type FormEvent } from "react";
import LoadingStatus from '@/components/LoadingStatus'
import { downloadCsv } from '@/lib/downloadCsv'
import { exportLocationTotals } from './exportActions'
import { atDate, euro } from '../studioData'
import { Avatar, Icon, PageHeading, type IconName } from '../StudioUi'
import { presetPeriod, summarizeReport, type InsightBooking, type Period as Range, type Ranking } from './report'
import './insights.css'

function getPeriods(today: string) {
  return {
    Vandaag: presetPeriod('today', today),
    'Afgelopen 7 dagen': presetPeriod('week', today),
    'Afgelopen 30 dagen': presetPeriod('thirty', today),
    'Deze maand': presetPeriod('month', today),
    'Vorige maand': presetPeriod('previous', today),
  }
}

type Period = keyof ReturnType<typeof getPeriods> | 'Aangepast'
type Bucket = { label: string; detail: string; revenue: number; bookings: number }
type Breakdown = { name: string; bookings: number; revenue: number }

function breakdown(rows: Ranking[]): Breakdown[] {
  return rows.map(row => ({ name: row.name, bookings: row.count, revenue: row.revenue / 100 }))
}

type Measure = "revenue" | "bookings";
const defaultPeriod = "Afgelopen 30 dagen";
const customPeriod = "Aangepast";
const count = new Intl.NumberFormat("nl-NL");
const shortEuro = new Intl.NumberFormat("nl-NL", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
const rangeFormatter = new Intl.DateTimeFormat("nl-NL", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const weekdays = ["Maandag", "Dinsdag", "Woensdag", "Donderdag", "Vrijdag", "Zaterdag", "Zondag"];
const clock = (hour: number) => `${String(hour).padStart(2, "0")}:00`;
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

function scale(buckets: Bucket[], metric: Measure) {
  const max = Math.max(4, ...buckets.map((item) => item[metric]));
  const unit = 10 ** Math.floor(Math.log10(max / 4));
  const step =
    [1, 2, 2.5, 5, 10]
      .map((factor) => factor * unit)
      .find((size) => size * 4 >= max && Number.isInteger(size)) ?? unit * 10;
  return { max: step * 4, ticks: [4, 3, 2, 1, 0].map((tick) => tick * step) };
}

function Trend({
  buckets,
  measure,
  active,
  select,
  hourly,
}: {
  buckets: Bucket[];
  measure: Measure;
  active: number;
  select: (index: number) => void;
  hourly: boolean;
}) {
  const isRevenue = measure === "revenue";
  const title = isRevenue ? "Omzetontwikkeling" : "Boekingsvolume";
  const formatter = isRevenue ? euro : (value: number) => count.format(value);
  const { max, ticks } = scale(buckets, measure);
  const points = buckets.map((bucket, i) => ({
    x: ((i + 0.5) * 1000) / buckets.length,
    y: 200 - (bucket[measure] * 200) / max,
  }));
  const line = points.map(({ x, y }, i) => `${i === 0 ? "M" : "L"}${x} ${y}`).join(" ");
  const selected = buckets[active];
  const seriesNote = hourly
    ? "Per dagdeel"
    : buckets.some((bucket) => bucket.detail.includes(" – "))
      ? "Per groep dagen"
      : "Per dag";

  return (
    <section
      className={`panel report-trend ${isRevenue ? "report-trend-revenue" : "report-trend-bookings"}`}
      aria-label={title}
    >
      <div className="report-chart-head">
        <div>
          <span className="report-kicker">{seriesNote}</span>
          <h2>{title}</h2>
        </div>
        <div className="report-chart-figure">
          <span>{selected.detail}</span>
          <strong>
            {formatter(selected[measure])}
            {!isRevenue && <small> {selected.bookings === 1 ? "boeking" : "boekingen"}</small>}
          </strong>
        </div>
      </div>
      <div className="report-chart-grid">
        <div className="report-axis" aria-hidden="true">
          {ticks.map((tick) => (
            <span key={tick}>{isRevenue ? shortEuro.format(tick) : tick}</span>
          ))}
        </div>
        <div className="report-plot">
          {isRevenue && (
            <svg
              className="report-area"
              viewBox="0 0 1000 200"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="report-revenue-fill" x2="0" y2="1">
                  <stop stopColor="#e7c8a4" stopOpacity=".29" />
                  <stop offset="1" stopColor="#e7c8a4" stopOpacity=".025" />
                </linearGradient>
              </defs>
              <path
                d={`${line} L${points.at(-1)?.x} 200 L${points[0].x} 200 Z`}
                fill="url(#report-revenue-fill)"
              />
              <path
                d={line}
                fill="none"
                stroke="var(--accent)"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
                strokeLinejoin="round"
              />
            </svg>
          )}
          <div className="report-targets" style={{ "--buckets": buckets.length } as CSSProperties}>
            {buckets.map((bucket, i) => (
              <button
                key={i}
                type="button"
                aria-pressed={i === active}
                aria-label={`${bucket.detail}: ${formatter(bucket[measure])}${isRevenue ? " omzet" : " boekingen"}`}
                onMouseEnter={() => select(i)}
                onFocus={() => select(i)}
                onClick={() => select(i)}
              >
                <span
                  aria-hidden="true"
                  className={isRevenue ? "report-point" : "report-bar"}
                  style={{ "--level": `${(bucket[measure] * 100) / max}%` } as CSSProperties}
                />
              </button>
            ))}
          </div>
        </div>
        <div
          className="report-x-axis"
          aria-hidden="true"
          style={{ "--buckets": buckets.length } as CSSProperties}
        >
          {buckets.map((bucket, i) => (
            <span
              key={i}
              data-active={i === active}
              data-edge={i === 0 || i === buckets.length - 1}
              data-skip={buckets.length > 8 && i % 2 !== 0}
            >
              {bucket.label}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

function Heatmap({ heat }: { heat: number[][] }) {
  const [allHours, setAllHours] = useState(false);
  const [selection, setSelection] = useState<{ hour: number; day: number }>();
  const peak = heat
    .flatMap((row, hour) => row.map((value, day) => ({ hour, day, value })))
    .reduce((best, slot) => (slot.value > best.value ? slot : best));
  const selected = selection ?? peak;
  const occupied = heat.map(sum);
  const firstOccupied = occupied.findIndex((value) => value > 0);
  const first = allHours ? 0 : Math.min(9, firstOccupied === -1 ? 9 : firstOccupied);
  const last = allHours
    ? 23
    : Math.max(19, ...occupied.map((value, hour) => (value > 0 ? hour : 0)));
  return (
    <section className="panel report-heat">
      <header className="report-section-head">
        <div>
          <span className="report-kicker"><Translated value={"Bezettingspatroon"} /></span>
          <h2><Translated value={"Drukste momenten"} /></h2>
          <p><Translated value={"Wanneer beginnen de meeste afspraken?"} /></p>
        </div>
        <button
          className="button button-outline"
          type="button"
          aria-pressed={allHours}
          onClick={() => {
            setSelection(undefined);
            setAllHours(!allHours);
          }}
        >
          {allHours ? "Compacte weergave" : "Toon 24 uur"}
        </button>
      </header>
      <div className="report-heat-body">
        <div className="report-heat-aside">
          <div className="report-peak">
            <Icon name="clock" size={18} />
            <span className="report-kicker">{selection ? "Geselecteerd" : "Piekmoment"}</span>
            <strong>{selection || peak.value ? weekdays[selected.day] : "Geen afspraken"}</strong>
            <p>
              {selection || peak.value
                ? `${clock(selected.hour)} · ${heat[selected.hour][selected.day]} afspraken`
                : "Kies een andere periode om patronen te zien."}
            </p>
          </div>
          <div
            className="report-heat-legend"
            aria-label={`Kleurschaal: 0 tot ${peak.value} afspraken`}
          >
            <span>0</span>
            {[0, 1, 2, 3, 4].map((level) => (
              <i key={level} className={`report-heat-tone-${level}`} />
            ))}
            <span>{peak.value}</span>
          </div>
        </div>
        <div className="report-heat-scroll">
          <table className="heat-table">
            <thead>
              <tr>
                <th scope="col"><Translated value={"Tijd"} /></th>
                {weekdays.map((day) => (
                  <th key={day} scope="col" aria-label={day}>
                    {day.slice(0, 2)}
                  </th>
                ))}
                <th scope="col"><Translated value={"Totaal"} /></th>
              </tr>
            </thead>
            <tbody>
              {heat.slice(first, last + 1).map((row, index) => {
                const hour = first + index;
                return (
                  <tr key={hour}>
                    <th scope="row">{clock(hour)}</th>
                    {row.map((value, day) => {
                      const level = value === 0 ? 0 : Math.ceil((value * 4) / peak.value);
                      return (
                        <td key={day}>
                          <button
                            type="button"
                            className={`report-heat-tone-${level}`}
                            aria-label={`${weekdays[day]} ${clock(hour)}: ${value} afspraken`}
                            aria-pressed={
                              !!(selection || peak.value) &&
                              selected.hour === hour &&
                              selected.day === day
                            }
                            tabIndex={
                              value || (selection?.hour === hour && selection.day === day) ? 0 : -1
                            }
                            onClick={() => setSelection({ hour, day })}
                          >
                            {value || "·"}
                          </button>
                        </td>
                      );
                    })}
                    <td>{sum(row)}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row"><Translated value={"Totaal"} /></th>
                {weekdays.map((day, i) => (
                  <td key={day}>{sum(heat.map((row) => row[i]))}</td>
                ))}
                <td>{sum(occupied)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </section>
  );
}

function Rankings({
  title,
  rows,
  barber,
  measure,
}: {
  title: string;
  rows: Breakdown[];
  barber?: boolean;
  measure: Measure;
}) {
  const order = [...rows].sort((a, b) => b[measure] - a[measure]);
  return (
    <section className="panel report-ranking">
      <div className="report-section-head">
        <div>
          <span className="report-kicker">{barber ? "Team" : "Behandelingen"}</span>
          <h3>{title}</h3>
        </div>
        <Icon name={barber ? "team" : "scissors"} size={19} />
      </div>
      {order.length ? (
        <ol>
          {order.map(({ name, bookings, revenue }, i) => (
            <li key={`${i}-${name}`}>
              <span className="report-rank-number">{String(i + 1).padStart(2, "0")}</span>
              {barber ? <Avatar name={name} small /> : <Icon name="scissors" size={16} />}
              <div className="report-rank-name">
                <strong>{name}</strong>
                <span aria-hidden="true">
                  <i
                    style={{
                      width: `${((measure === "bookings" ? bookings : revenue) / (order[0][measure] || 1)) * 100}%`,
                    }}
                  />
                </span>
              </div>
              <span className="report-rank-count">
                {bookings} <span><Translated value={"afspraken"} /></span>
              </span>
              <strong className="report-rank-revenue">{euro(revenue)}</strong>
            </li>
          ))}
        </ol>
      ) : (
        <p className="report-empty"><Translated value={"Geen afspraken in deze periode."} /></p>
      )}
    </section>
  );
}

export default function Insights({
  bookings, today, error: loadError, onRetry, canExportBarbers, canExportLocations,
}: {
  bookings: InsightBooking[] | null
  today: string
  error?: boolean
  onRetry?: () => void
  canExportBarbers?: boolean
  canExportLocations?: boolean
}) {
  const periods = useMemo(() => getPeriods(today), [today])
  const [period, setPeriod] = useState<Period>(defaultPeriod);
  const [custom, setCustom] = useState<Range>(periods[defaultPeriod]);
  const [customOpen, setCustomOpen] = useState(false);
  const [error, setError] = useState("");
  const [highlight, setHighlight] = useState<number>();
  const [rankBy, setRankBy] = useState<Measure>("bookings");
  const [exportingLocations, setExportingLocations] = useState(false)
  const [exportError, setExportError] = useState('')
  const range = period === customPeriod ? custom : periods[period];
  const report = useMemo(
    () => summarizeReport(bookings ?? [], range),
    [range, bookings],
  );

  function exportTotals(label: 'Barber' | 'Vestiging', rows: Ranking[]) {
    downloadCsv(`${label.toLowerCase()}s-${range.from}-${range.to}.csv`, [
      [label, 'Boekingen', 'Omzet (EUR)'],
      ...rows.map(row => [row.name, String(row.count), (row.revenue / 100).toFixed(2).replace('.', ',')]),
    ])
  }

  async function downloadLocations() {
    setExportingLocations(true)
    setExportError('')
    try {
      const result = await exportLocationTotals(range.from, range.to)
      if (result.rows) exportTotals('Vestiging', result.rows)
      else setExportError(result.error || 'Exporteren is niet gelukt. Probeer het opnieuw.')
    } catch {
      setExportError('Exporteren is niet gelukt. Probeer het opnieuw.')
    } finally {
      setExportingLocations(false)
    }
  }
  const peakIndex = report.buckets.reduce(
    (best, bucket, i) => (bucket.revenue > report.buckets[best].revenue ? i : best),
    0,
  );
  const active = highlight ?? peakIndex;
  const metrics: { label: string; value: string; detail: string; icon: IconName }[] = [
    {
      label: "Omzet",
      value: euro(report.revenue / 100),
      detail: "Excl. annuleringen en no-shows",
      icon: "wallet",
    },
    {
      label: "Boekingen",
      value: count.format(report.count),
      detail: "Exclusief annuleringen",
      icon: "calendar",
    },
    { label: "Fooien", value: euro(report.tips / 100), detail: "Totaal ontvangen", icon: "heart" },
    {
      label: "Klanten",
      value: count.format(report.customers),
      detail: "Unieke klanten",
      icon: "team",
    },
    { label: "No-shows", value: `${report.noShows}%`, detail: "Van alle boekingen", icon: "clock" },
    {
      label: "Geannuleerd",
      value: `${report.cancelled}%`,
      detail: "Van alle afspraken",
      icon: "close",
    },
  ];
  function applyPeriod(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const from = String(data.get("from"));
    const to = String(data.get("to"));
    if (!from || !to || from > to || to > today) {
      setError("Kies een einddatum op of na de begindatum.");
      return;
    }
    setCustom({ from, to });
    setPeriod(customPeriod);
    setCustomOpen(false);
    setHighlight(undefined);
  }
  const rangeLabel =
    range.from === range.to
      ? rangeFormatter.format(atDate(range.from))
      : rangeFormatter.formatRange(atDate(range.from), atDate(range.to));
  const reportKey = `${range.from}/${range.to}`;
  return (
    <div className="insights-report">
      <PageHeading
        title="Inzichten"
        description="Van dagomzet tot piekuren: volg hoe je salon draait."
        action={(canExportBarbers || canExportLocations) && <div className="button-row report-export-actions">
          {canExportBarbers && <button type="button" className="button button-outline" disabled={!bookings || Boolean(loadError)}
            onClick={() => exportTotals('Barber', report.barbers)}><Icon name="download" size={15} /> <Translated value={"Barbers exporteren"} /></button>}
          {canExportLocations && <button type="button" className="button button-outline" disabled={exportingLocations}
            onClick={() => void downloadLocations()}><Icon name="download" size={15} />
            {exportingLocations ? 'Vestigingen ophalen…' : 'Vestigingen exporteren'}
          </button>}
        </div>}
      />
      {exportError && <p role="alert">{exportError}</p>}
      {loadError ? <p role="alert"><Translated value={"Boekingen konden niet worden geladen."} /> <button className="button button-outline" onClick={onRetry}><Translated value={"Opnieuw proberen"} /></button></p>
        : !bookings && <LoadingStatus><Translated value={"Boekingen laden…"} /></LoadingStatus>}
      <section className="report-period" aria-label="Rapportageperiode">
        <div className="report-period-bar">
          <div className="report-segments" role="group" aria-label="Kies een periode">
            {(Object.keys(periods) as (keyof typeof periods)[]).map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={item === period}
                onClick={() => {
                  setPeriod(item);
                  setHighlight(undefined);
                  setCustomOpen(false);
                }}
              >
                {item}
              </button>
            ))}
            <button
              type="button"
              aria-expanded={customOpen}
              aria-controls="report-custom-range"
              className={period === customPeriod ? "report-custom-active" : undefined}
              onClick={() => {
                setError("");
                setCustomOpen(!customOpen);
              }}
            >
              <Icon name="calendar" size={14} /> <Translated value={"Aangepast"} />
            </button>
          </div>
          <span className="report-range-label">{rangeLabel}</span>
        </div>
        {customOpen && (
          <form
            id="report-custom-range"
            className="form-grid report-range-form"
            onSubmit={applyPeriod}
            onChange={() => setError("")}
          >
            <label>
              <Translated value={"Van"} />
              <input
                name="from"
                type="date"
                required
                min="2020-01-01"
                max={today}
                defaultValue={range.from}
              />
            </label>
            <label>
              <Translated value={"Tot en met"} />
              <input
                name="to"
                type="date"
                required
                min="2020-01-01"
                max={today}
                defaultValue={range.to}
              />
            </label>
            <button className="button button-primary"><Translated value={"Toepassen"} /></button>
            {error && <p role="alert">{error}</p>}
          </form>
        )}
      </section>
      <dl className="report-metrics">
        {metrics.map((item) => (
          <div key={item.label} className="report-metric">
            <dt>
              <span>{item.label}</span>
              <Icon name={item.icon} size={16} />
            </dt>
            <dd>
              <strong>{bookings ? item.value : "—"}</strong>
              <small>{item.detail}</small>
            </dd>
          </div>
        ))}
      </dl>
      <div className="report-trends">
        <Trend
          buckets={report.buckets}
          measure="revenue"
          active={active}
          select={setHighlight}
          hourly={range.from === range.to}
        />
        <Trend
          buckets={report.buckets}
          measure="bookings"
          active={active}
          select={setHighlight}
          hourly={range.from === range.to}
        />
      </div>
      <Heatmap key={reportKey} heat={report.heat} />
      <section className="report-breakdown" aria-labelledby="report-breakdown-title">
        <header className="report-section-head">
          <div>
            <span className="report-kicker"><Translated value={"Verdeling"} /></span>
            <h2 id="report-breakdown-title"><Translated value={"Wie en wat is het meest geboekt?"} /></h2>
          </div>
          <div className="report-segments" role="group" aria-label="Sorteer de ranglijsten">
            <button
              type="button"
              aria-pressed={rankBy === "bookings"}
              onClick={() => setRankBy("bookings")}
            >
              <Translated value={"Afspraken"} />
            </button>
            <button
              type="button"
              aria-pressed={rankBy === "revenue"}
              onClick={() => setRankBy("revenue")}
            >
              <Translated value={"Omzet"} />
            </button>
          </div>
        </header>
        <div className="report-rankings">
          <Rankings title="Per barber" rows={breakdown(report.barbers)} measure={rankBy} barber />
          <Rankings title="Per behandeling" rows={breakdown(report.treatments)} measure={rankBy} />
        </div>
      </section>
    </div>
  );
}
