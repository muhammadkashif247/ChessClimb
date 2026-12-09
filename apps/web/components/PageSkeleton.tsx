// Loading placeholder for a route: a title bar, then one block per entry in heights (px).
export function PageSkeleton({ label, heights }: { label: string; heights: number[] }) {
  return (
    <div role="status" aria-label={label} className="flex flex-col gap-4">
      <div className="h-8 w-40 skeleton animate-shimmer rounded-md" />
      {heights.map((height, i) => (
        <div key={i} className="skeleton animate-shimmer rounded-lg" style={{ height }} />
      ))}
    </div>
  );
}
