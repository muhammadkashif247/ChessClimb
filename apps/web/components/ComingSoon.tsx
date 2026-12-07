export function ComingSoon({ title }: { title: string }) {
  return (
    <section className="card">
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="mt-2 text-subtle">Coming soon.</p>
    </section>
  );
}
