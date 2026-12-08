export default function Loading() {
  return (
    <div role="status" aria-label="Loading" className="flex flex-col gap-4">
      <div className="h-8 w-48 skeleton animate-shimmer rounded" />
      <div className="h-32 skeleton animate-shimmer rounded-xl" />
      <div className="h-32 skeleton animate-shimmer rounded-xl" />
    </div>
  );
}
