const COLORS = ['#FFEB00', '#004D99'] as const;

const PIECES = Array.from({ length: 30 }, (_, index) => ({
  left: (index * 37 + 11) % 100,
  delay: (index % 10) * 45,
  color: COLORS[index % COLORS.length],
  width: 6 + (index % 3) * 3,
  height: 10 + (index % 4) * 3,
  rotation: (index * 47) % 180,
}));

export function Confetti() {
  return (
    <div
      id="gym-confetti"
      className="gym-confetti pointer-events-none absolute inset-0 overflow-hidden"
      aria-hidden="true"
    >
      {PIECES.map((piece, index) => (
        <span
          key={index}
          className="gym-confetti-piece absolute top-0 block"
          data-confetti-color={piece.color}
          style={{
            left: `${piece.left}%`,
            width: `${piece.width}px`,
            height: `${piece.height}px`,
            backgroundColor: piece.color,
            animationDelay: `${piece.delay}ms`,
            transform: `rotate(${piece.rotation}deg)`,
          }}
        />
      ))}
    </div>
  );
}
