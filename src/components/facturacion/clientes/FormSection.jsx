export default function FormSection({ label, right, children }) {
  return (
    <div style={{ marginBottom: '20px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
        <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#3e4c59', textTransform: 'uppercase', letterSpacing: '0.06em', whiteSpace: 'nowrap' }}>
          {label}
        </span>
        <div style={{ flex: 1, height: '1px', background: '#eef2f6' }} />
        {right}
      </div>
      {children}
    </div>
  );
}
