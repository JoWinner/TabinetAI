interface GridSpinnerProps {
  fullScreen?: boolean;
  className?: string;
}

export default function GridSpinner({ fullScreen = false, className = '' }: GridSpinnerProps) {
  const colors = [
    "bg-blue-400", "bg-blue-500", "bg-blue-600",
    "bg-indigo-400", "bg-indigo-500", "bg-indigo-600",
    "bg-cyan-400", "bg-cyan-500", "bg-cyan-600",
  ];

  const containerClass = fullScreen
    ? "fixed inset-0 flex items-center justify-center bg-gray-900 z-50"
    : "fixed inset-0 flex items-center justify-center";

  return (
    <div className={`${containerClass} ${className}`}>
      <div className="relative w-[8rem] h-[10.5rem] grid grid-cols-3 grid-rows-3 gap-[0.3rem]">
        {colors.map((color, index) => (
          <div
            key={index}
            className={`w-full h-full ${color} opacity-0 rounded-md animate-gridSpinnerAnimation`}
            style={{
              animationDelay: `${index * 0.2}s`,
            }}
          />
        ))}
      </div>
    </div>
  );
}