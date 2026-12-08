export function Placeholder({ title }: { title: string }) {
  return (
    <section>
      <h2>{title}</h2>
      <p className="muted">Not built yet. See the phased plan in the spec.</p>
    </section>
  );
}
