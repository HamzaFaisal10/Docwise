/** Shown instantly on every click inside the workspace while the next page loads. */
export default function Loading() {
  return (
    <div className="flex animate-pulse flex-col gap-[22px] px-9 py-7" aria-busy="true" aria-label="Loading">
      <div className="flex items-center justify-between">
        <div className="flex flex-col gap-2">
          <div className="h-7 w-64 rounded-lg bg-line" />
          <div className="h-4 w-80 rounded bg-line-soft" />
        </div>
        <div className="h-10 w-36 rounded-[10px] bg-line-soft" />
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-[104px] rounded-xl border border-line bg-white" />
        ))}
      </div>
      <div className="flex flex-col gap-3 rounded-[14px] border border-line bg-white p-5">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-4 rounded bg-line-soft" style={{ width: `${92 - i * 9}%` }} />
        ))}
      </div>
    </div>
  );
}
