interface PracticeQrProps {
  seed: string;
}

function code(row: number, column: number, seed: number): boolean {
  const value = (row * 17 + column * 31 + seed * 13) % 7;
  return value === 0 || value === 3 || value === 5;
}

/**
 * Decorative, NON-scannable pseudo-QR used on synthetic demo cards.
 * It is a deterministic SVG pattern, never a real decodable QR code.
 */
export function PracticeQr({ seed }: PracticeQrProps) {
  const numericSeed = [...seed].reduce(
    (total, character) => total + character.charCodeAt(0),
    0,
  );
  const cells = [];
  for (let row = 0; row < 11; row += 1) {
    for (let column = 0; column < 11; column += 1) {
      if (code(row, column, numericSeed)) {
        cells.push(
          <rect
            key={`${row}-${column}`}
            x={column}
            y={row}
            width={1}
            height={1}
          />,
        );
      }
    }
  }

  return (
    <svg
      className="practice-qr h-[72px] w-[72px] shrink-0 rounded-[6px] bg-white"
      viewBox="0 0 11 11"
      aria-hidden="true"
      shapeRendering="crispEdges"
      data-practice-qr="true"
    >
      <rect width={11} height={11} fill="#ffffff" />
      <g fill="#004d99">{cells}</g>
    </svg>
  );
}
