const COLORS = ["#FFB6D9", "#E5D4FF", "#FFE5D4", "#D4F0FF", "#FFD4E5"]

/** 서버와 브라우저가 같은 위치를 그리도록 고정된 난수를 쓴다 */
function dots(count: number) {
  let s = 7
  const next = () => (s = (s * 16807) % 2147483647) / 2147483647
  return Array.from({ length: count }, () => ({
    left: `${(next() * 100).toFixed(2)}%`,
    top: `${(next() * 100).toFixed(2)}%`,
    color: COLORS[Math.floor(next() * 5)],
    delay: `${(next() * 2).toFixed(2)}s`,
  }))
}

/** 배경 점 장식 */
export default function Sprinkles({ count, className = "opacity-40", pulse = false }: { count: number; className?: string; pulse?: boolean }) {
  return (
    <div className="absolute inset-0 pointer-events-none" aria-hidden>
      {dots(count).map((d, i) => (
        <div
          key={i}
          className={`absolute w-2 h-2 rounded-full ${className} ${pulse ? "animate-pulse" : ""}`}
          style={{
            left: d.left,
            top: d.top,
            backgroundColor: d.color,
            animationDelay: pulse ? d.delay : undefined,
          }}
        />
      ))}
    </div>
  )
}
