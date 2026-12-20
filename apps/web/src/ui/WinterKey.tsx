export function WinterKey(): JSX.Element {
  return (
    <aside
      aria-label="Winter overlay legend"
      className="rounded-md border border-line bg-surface/[0.92] px-3.5 py-2.5 text-[13px] shadow-2 backdrop-blur-[14px]"
    >
      <div className="flex flex-wrap items-center gap-3 text-brown">
        <span className="flex items-center gap-1.5 font-medium">
          <span className="h-2.5 w-2.5 rounded-full bg-heat-warm" aria-hidden="true" />
          Warm (0.60 or more)
        </span>
        <span className="flex items-center gap-1.5 font-medium">
          <span className="h-2.5 w-2.5 rounded-full bg-heat-cold" aria-hidden="true" />
          Cold (below 0.35)
        </span>
      </div>
      <p className="mt-1 text-[13px] text-ink-3">12 heaters, Draught from doors</p>
    </aside>
  );
}
