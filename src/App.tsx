export default function App() {
  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        backgroundColor: '#0b0f14',
        color: '#e6edf3',
      }}
    >
      <section style={{ textAlign: 'center', maxWidth: 560, padding: 24 }}>
        <h1 style={{ margin: '0 0 8px', fontSize: 24, fontWeight: 600 }}>
          MTB Suspension Simulator
        </h1>
        <p style={{ margin: 0, color: '#8b949e', fontSize: 14 }}>
          Engineering foundation scaffolded (Vite 6 · React 19 · R3F v9 · uPlot · Zustand v5 · Vitest 3).
        </p>
      </section>
    </main>
  );
}
