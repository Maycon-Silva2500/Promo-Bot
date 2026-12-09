export default function DashboardLoading() {
  return (
    <div className="stack-lg" aria-busy="true" aria-label="Carregando página">
      <div className="stack-sm">
        <div
          style={{
            height: 28,
            width: 220,
            borderRadius: 8,
            background: 'var(--bg-elevated)',
            opacity: 0.7,
          }}
        />
        <div
          style={{
            height: 16,
            width: 340,
            maxWidth: '100%',
            borderRadius: 6,
            background: 'var(--bg-elevated)',
            opacity: 0.5,
          }}
        />
      </div>

      <div className="kpi-grid">
        {[1, 2, 3, 4].map((item) => (
          <div key={item} className="card" style={{ minHeight: 112 }}>
            <div
              style={{
                height: 14,
                width: '55%',
                borderRadius: 6,
                background: 'var(--bg-elevated)',
                opacity: 0.6,
                marginBottom: 16,
              }}
            />
            <div
              style={{
                height: 30,
                width: '35%',
                borderRadius: 8,
                background: 'var(--bg-elevated)',
                opacity: 0.8,
              }}
            />
          </div>
        ))}
      </div>

      <div className="card" style={{ minHeight: 220 }}>
        <div
          style={{
            height: 18,
            width: 180,
            borderRadius: 6,
            background: 'var(--bg-elevated)',
            opacity: 0.65,
            marginBottom: 16,
          }}
        />
        <div className="stack-sm">
          {[1, 2, 3].map((row) => (
            <div
              key={row}
              style={{
                height: 44,
                borderRadius: 10,
                background: 'var(--bg-elevated)',
                opacity: 0.45,
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
