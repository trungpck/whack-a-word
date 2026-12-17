import type { ReactNode } from "react";
import { Slider } from "@/components/ui/slider";

export function Section({
  id, title, description, children,
}: { id: string; title: string; description?: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-4 rounded-2xl border bg-white">
      <div className="border-b px-5 py-4">
        <h2 className="text-lg font-extrabold">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-stone-600">{description}</p>}
      </div>
      <div className="divide-y px-5">{children}</div>
    </section>
  );
}

/** Một dòng cài đặt: nhãn + gợi ý bên trái, điều khiển bên phải. */
export function Row({
  label, hint, htmlFor, children,
}: { label: string; hint?: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="flex min-h-[60px] items-center gap-6 py-3">
      <div className="flex-1">
        <label htmlFor={htmlFor} className="font-bold">{label}</label>
        {hint && <p className="mt-0.5 text-sm text-stone-600">{hint}</p>}
      </div>
      <div className="flex flex-none items-center gap-3">{children}</div>
    </div>
  );
}

export function SliderRow({
  label, hint, value, min, max, step = 1, format, onChange,
}: {
  label: string; hint?: string; value: number; min: number; max: number; step?: number;
  format?: (v: number) => string; onChange: (v: number) => void;
}) {
  return (
    <Row label={label} hint={hint}>
      <Slider className="w-52" aria-label={label} min={min} max={max} step={step}
        value={[value]} onValueChange={([v]) => onChange(v)} />
      <span className="w-16 text-right font-extrabold tabular-nums">
        {format ? format(value) : value}
      </span>
    </Row>
  );
}
