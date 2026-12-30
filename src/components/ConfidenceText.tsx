import type { ConfidenceLevel } from '../data/kawai100fData';

interface ConfidenceTextProps {
  level: ConfidenceLevel;
  className?: string;
}

export function ConfidenceText({ level, className = '' }: ConfidenceTextProps) {
  if (level === 'CONFIRMADO') {
    return (
      <span className={`font-mono text-xs font-medium tracking-wide text-[#34D399] whitespace-nowrap ${className}`}>
        <span aria-hidden="true">● </span>CONFIRMADO
      </span>
    );
  }
  if (level === 'INFERIDO') {
    return (
      <span className={`font-mono text-xs font-medium tracking-wide text-[#FBBF24] whitespace-nowrap ${className}`}>
        <span aria-hidden="true">▲ </span>INFERIDO
      </span>
    );
  }
  return (
    <span className={`font-mono text-xs font-medium tracking-wide text-[#FB7185] whitespace-nowrap ${className}`}>
      <span aria-hidden="true">✕ </span>ILEGIBLE
    </span>
  );
}
