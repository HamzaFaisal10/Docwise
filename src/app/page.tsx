export default function Home() {
  return (
    <main className="min-h-screen bg-surface flex items-center justify-center px-6">
      <div className="max-w-xl text-center flex flex-col items-center gap-5">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-lg bg-ink flex items-center justify-center">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FFE3EC" strokeWidth="2" aria-hidden="true">
              <path d="M6 3h9l4 4v14H6z" />
              <path d="M9 12h6M9 16h4" />
            </svg>
          </span>
          <span className="font-heading font-extrabold text-2xl">Docwise</span>
        </div>
        <h1 className="text-4xl font-extrabold leading-tight">
          Answers from your own policies. Every one with a source.
        </h1>
        <p className="text-slate text-lg">
          The AI document assistant for clinic groups is on its way.
        </p>
      </div>
    </main>
  );
}
