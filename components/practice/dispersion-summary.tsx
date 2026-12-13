import { dispersionOval, practiceGoal, type DispersionOval } from "@/lib/practice/goals";
import { practiceTest } from "@/lib/practice/tests";
import type { Drill, DrillAttempt } from "@/types/practice";
import { Badge } from "@/components/ui/primitives";
import { LocalDate } from "@/components/ui/local-date";

type Point = [number, number];
type Earlier = { attempt: DrillAttempt; oval: DispersionOval };

/**
 * The end-of-practice picture: every plotted ball from this session with the
 * oval that holds the pattern, drawn over last time's oval for the same drill,
 * so a tighter (or looser) pattern is visible at a glance. Width, depth and
 * aim follow as numbers, with the change since last time and since the first.
 */
export function DispersionSummary({
  attempts,
  history,
  drills,
}: {
  attempts: DrillAttempt[];
  history: DrillAttempt[];
  drills: Drill[];
}) {
  const patterns = attempts.flatMap((attempt) => {
    const oval = dispersionOval(attempt.shot_points ?? []);
    if (!oval) return [];
    const earlier = history
      .filter(
        (other) =>
          other.drill_id === attempt.drill_id && other.id !== attempt.id && other.completed_at < attempt.completed_at,
      )
      .sort((a, b) => a.completed_at.localeCompare(b.completed_at))
      .flatMap((other): Earlier[] => {
        const fitted = dispersionOval(other.shot_points ?? []);
        return fitted ? [{ attempt: other, oval: fitted }] : [];
      });
    const name = drills.find((drill) => drill.id === attempt.drill_id)?.name ?? practiceTest(attempt.drill_id)?.name;
    return [{ attempt, oval, name, earlier }];
  });
  if (patterns.length === 0) return null;

  return (
    <section aria-labelledby="pattern-title" className="flex flex-col gap-2.5">
      <h2 id="pattern-title" className="dsp text-[24px] leading-none">
        Your shot pattern
      </h2>
      {patterns.map((pattern) => (
        <Pattern key={pattern.attempt.id} {...pattern} />
      ))}
    </section>
  );
}

function Pattern({
  attempt,
  oval,
  name,
  earlier,
}: {
  attempt: DrillAttempt;
  oval: DispersionOval;
  name: string | undefined;
  earlier: Earlier[];
}) {
  const unit = (practiceGoal(attempt.drill_id)?.unit ?? (practiceTest(attempt.drill_id)?.group === "range" ? "yards" : "feet")) === "yards" ? "yd" : "ft";
  const size = (value: number) => `${value < 10 ? value.toFixed(1) : Math.round(value)} ${unit}`;
  const previous = earlier.at(-1) ?? null;
  const first = earlier.length >= 2 ? earlier[0]! : null;
  // Width plus depth: still honest when misses were only typed sideways.
  const change = previous ? (oval.width + oval.depth) / (previous.oval.width + previous.oval.depth) - 1 : null;
  const verdict =
    change === null
      ? null
      : change <= -0.05
        ? { tone: "good" as const, text: `${Math.round(-change * 100)}% tighter than last time` }
        : change >= 0.05
          ? { tone: "bad" as const, text: `${Math.round(change * 100)}% wider than last time` }
          : { tone: "neutral" as const, text: "About the same as last time" };
  // An average finish within a tenth of the pattern's own size is noise, not a lean.
  const lean = (value: number, span: number, negative: string, positive: string) =>
    Math.abs(value) < Math.max(1, span / 10) ? null : `${size(Math.abs(value))} ${value < 0 ? negative : positive}`;
  const aim =
    [lean(oval.cx, oval.width, "left", "right"), lean(oval.cy, oval.depth, "short", "long")].filter(Boolean).join(", ") ||
    "On target";
  const balls = attempt.shot_points ?? [];

  return (
    <article className="flex flex-col gap-3 rounded-[28px] bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[15px] font-bold">{name ?? "Plotted balls"}</h3>
        {verdict ? <Badge tone={verdict.tone}>{verdict.text}</Badge> : null}
      </div>

      <PatternPlot points={balls} oval={oval} previous={previous?.oval ?? null} unit={unit} aim={aim} size={size} />

      <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[12px] text-fg-muted" aria-hidden>
        <span className="flex items-center gap-1.5">
          <svg width="18" height="10" viewBox="0 0 18 10">
            <ellipse cx="9" cy="5" rx="8" ry="4" className="fill-accent/20 stroke-accent" strokeWidth="1.5" />
          </svg>
          This session · {balls.length} balls
        </span>
        {previous ? (
          <span className="flex items-center gap-1.5">
            <svg width="18" height="10" viewBox="0 0 18 10">
              <ellipse cx="9" cy="5" rx="8" ry="4" className="fill-none stroke-fg-subtle" strokeWidth="1.5" strokeDasharray="3 2" />
            </svg>
            Last time · <LocalDate iso={previous.attempt.completed_at} short />
          </span>
        ) : null}
      </div>

      <dl className="grid grid-cols-3 gap-2 text-center">
        {(
          [
            ["Width", size(oval.width), previous ? `was ${size(previous.oval.width)}` : "left to right"],
            ["Depth", size(oval.depth), previous ? `was ${size(previous.oval.depth)}` : "short to long"],
            ["Average finish", aim, aim === "On target" ? "no lean" : "from the target"],
          ] as const
        ).map(([label, value, note]) => (
          <div key={label} className="flex flex-col gap-0.5 rounded-2xl bg-surface-2 px-2 py-2.5">
            <dt className="text-[10px] font-bold uppercase tracking-[0.1em] text-fg-subtle">{label}</dt>
            <dd className="font-display tabular text-[18px] leading-tight">{value}</dd>
            <dd className="text-[11px] text-fg-subtle">{note}</dd>
          </div>
        ))}
      </dl>

      <p className="text-[13px] leading-relaxed text-fg-muted">
        {previous ? (
          first ? (
            <>
              Since <LocalDate iso={first.attempt.completed_at} short />: {size(first.oval.width)} → {size(oval.width)} wide over{" "}
              {earlier.length + 1} sessions.
            </>
          ) : (
            "Two sessions so far. Each one from here is drawn over the one before."
          )
        ) : (
          "Your first pattern for this drill. Next time it is drawn under the new one, so you can see it shrink."
        )}{" "}
        The oval holds about 9 in 10 balls of a pattern like this one.
      </p>

      <details className="text-[12.5px] text-fg-muted">
        <summary className="cursor-pointer font-semibold text-fg">Ball by ball</summary>
        <ol className="tabular mt-2 grid grid-cols-2 gap-x-4 gap-y-1">
          {balls.map(([x, y], index) => (
            <li key={index}>
              {index + 1}. {describe(x, y, size)}
            </li>
          ))}
        </ol>
      </details>
    </article>
  );
}

const describe = (x: number, y: number, size: (value: number) => string) =>
  [x === 0 ? "on line" : `${size(Math.abs(x))} ${x < 0 ? "left" : "right"}`, y === 0 ? null : `${size(Math.abs(y))} ${y < 0 ? "short" : "long"}`]
    .filter(Boolean)
    .join(", ");

/** Top down, target in the middle, one scale for both directions so the oval's shape is honest. */
function PatternPlot({
  points,
  oval,
  previous,
  unit,
  aim,
  size,
}: {
  points: Point[];
  oval: DispersionOval;
  previous: DispersionOval | null;
  unit: string;
  aim: string;
  size: (value: number) => string;
}) {
  const extent = (o: DispersionOval) => [Math.abs(o.cx) + o.width / 2, Math.abs(o.cy) + o.depth / 2];
  const reach =
    1.35 *
    Math.max(
      3,
      ...points.flatMap(([x, y]) => [Math.abs(x), Math.abs(y)]),
      ...extent(oval),
      ...(previous ? extent(previous) : []),
    );
  const scale = 50 / reach;
  const at = (x: number, y: number) => [50 + x * scale, 50 - y * scale] as const;
  // The same rule as the plot balls are tapped on, so both grids match.
  const step = [1, 2, 5, 10, 20, 50].find((value) => reach / value <= 8) ?? 100;
  const lines = Array.from({ length: Math.floor(reach / step) }, (_, i) => (i + 1) * step).flatMap((value) => [-value, value]);
  const ellipse = (o: DispersionOval) => {
    const [x, y] = at(o.cx, o.cy);
    // SVG's y runs down, so the tilt turns the other way.
    return { cx: x, cy: y, rx: o.rx * scale, ry: o.ry * scale, transform: `rotate(${(-o.angle * 180) / Math.PI} ${x} ${y})` };
  };
  const [centreX, centreY] = at(oval.cx, oval.cy);

  return (
    <figure className="mx-auto w-full max-w-[360px]">
      <svg
        viewBox="0 0 100 100"
        role="img"
        aria-label={`Shot pattern of ${points.length} balls: an oval ${size(oval.width)} wide and ${size(oval.depth)} deep, centered ${aim === "On target" ? "on the target" : aim}.${previous ? ` Last time ${size(previous.width)} wide and ${size(previous.depth)} deep.` : ""}`}
        className="aspect-square w-full rounded-2xl bg-surface-2"
      >
        {lines.map((value) => {
          const [x, y] = at(value, value);
          return (
            <g key={value} className="stroke-border-strong" strokeWidth={0.25} strokeDasharray="1 1.5">
              <line x1={x} x2={x} y1={0} y2={100} />
              <line x1={0} x2={100} y1={y} y2={y} />
            </g>
          );
        })}
        <line x1={50} x2={50} y1={0} y2={100} className="stroke-fg-subtle" strokeWidth={0.3} strokeDasharray="1.5 1.5" />
        <line x1={0} x2={100} y1={50} y2={50} className="stroke-border-strong" strokeWidth={0.3} />
        <text x={50} y={4.5} textAnchor="middle" className="fill-fg-subtle text-[3.2px]">Long</text>
        <text x={50} y={98} textAnchor="middle" className="fill-fg-subtle text-[3.2px]">Short</text>
        <text x={2} y={48.5} className="fill-fg-subtle text-[3.2px]">Left</text>
        <text x={98} y={48.5} textAnchor="end" className="fill-fg-subtle text-[3.2px]">Right</text>

        {previous ? (
          <ellipse {...ellipse(previous)} className="fill-none stroke-fg-subtle" strokeWidth={0.6} strokeDasharray="2 1.5" />
        ) : null}
        <ellipse {...ellipse(oval)} className="fill-accent/15 stroke-accent" strokeWidth={0.7} />

        <circle cx={50} cy={50} r={1.6} className="fill-fg" />
        <path
          d={`M ${centreX - 2} ${centreY} H ${centreX + 2} M ${centreX} ${centreY - 2} V ${centreY + 2}`}
          className="stroke-accent-strong"
          strokeWidth={0.6}
        />
        {points.map(([x, y], index) => {
          const [cx, cy] = at(x, y);
          return (
            <circle
              key={index}
              cx={Math.max(2, Math.min(98, cx))}
              cy={Math.max(2, Math.min(98, cy))}
              r={2.2}
              className="fill-accent stroke-surface-2"
              strokeWidth={0.6}
            >
              <title>{`Ball ${index + 1}: ${describe(x, y, size)}`}</title>
            </circle>
          );
        })}
      </svg>
      <figcaption className="mt-1.5 text-center text-[11px] text-fg-muted">
        + your average finish · grid lines every {step} {unit}
      </figcaption>
    </figure>
  );
}
