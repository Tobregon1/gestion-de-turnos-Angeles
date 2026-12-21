export default function StudioLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="h-28 rounded-3xl bg-white/80 border border-beige-100" />
        <div className="h-28 rounded-3xl bg-white/80 border border-beige-100" />
        <div className="h-28 rounded-3xl bg-white/80 border border-beige-100" />
        <div className="h-28 rounded-3xl bg-white/80 border border-beige-100" />
      </div>
      <div className="h-80 rounded-3xl bg-white/80 border border-beige-100" />
    </div>
  );
}
