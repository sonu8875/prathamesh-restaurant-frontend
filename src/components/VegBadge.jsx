export function VegBadge({ isVeg, showLabel = false }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className={`inline-flex h-4 w-4 items-center justify-center rounded-[4px] border-2 ${
          isVeg ? 'border-emerald-600' : 'border-rose-600'
        }`}
        title={isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
      >
        <span
          className={`h-2 w-2 rounded-full ${
            isVeg ? 'bg-emerald-600' : 'bg-rose-600'
          }`}
        />
      </span>
      {showLabel && (
        <span
          className={`text-xs font-semibold ${
            isVeg ? 'text-emerald-700' : 'text-rose-700'
          }`}
        >
          {isVeg ? 'Veg' : 'Non-Veg'}
        </span>
      )}
    </span>
  );
}
