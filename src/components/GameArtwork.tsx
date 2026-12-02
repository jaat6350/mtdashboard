import React, { useState } from 'react';

const GENRE_ACCENTS: Record<string, [string, string]> = {
  RPG: ['#8B7CFF', '#4338CA'],
  Simulation: ['#42D6C5', '#0F766E'],
  Horror: ['#F87171', '#7F1D1D'],
  Shooter: ['#FB923C', '#9A3412'],
  Survival: ['#36D399', '#065F46'],
  Roleplay: ['#60A5FA', '#1E3A8A'],
  Strategy: ['#A78BFA', '#4C1D95'],
  'Obby & Platformer': ['#34D399', '#047857'],
  Adventure: ['#38BDF8', '#0369A1'],
  Fighting: ['#F43F5E', '#881337'],
  Racing: ['#FBBF24', '#92400E'],
  Sports: ['#22D3EE', '#155E75'],
  Action: ['#F87171', '#991B1B'],
  Social: ['#C084FC', '#6B21A8'],
};

interface GameArtworkProps {
  name: string;
  genre: string;
  universeId: number;
  iconUrl: string | null;
  thumbnailUrl?: string | null;
  variant?: 'icon' | 'banner';
  className?: string;
}

export const GameArtwork: React.FC<GameArtworkProps> = ({
  name,
  genre,
  universeId,
  iconUrl,
  thumbnailUrl,
  variant = 'icon',
  className = '',
}) => {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const primarySrc = variant === 'banner' ? thumbnailUrl || iconUrl : iconUrl || thumbnailUrl;
  const secondarySrc = variant === 'banner' ? iconUrl : thumbnailUrl;
  const activeSrc =
    failedSrc === primarySrc
      ? secondarySrc && secondarySrc !== primarySrc
        ? secondarySrc
        : null
      : primarySrc;
  const [c1, c2] = GENRE_ACCENTS[genre] ?? ['#8B7CFF', '#1E293B'];

  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

  if (activeSrc && failedSrc !== activeSrc) {
    return (
      <img
        src={activeSrc}
        alt={`${name} ${variant === 'banner' ? 'thumbnail' : 'icon'}`}
        referrerPolicy="no-referrer"
        onError={() => setFailedSrc(activeSrc)}
        className={`object-cover bg-[var(--mt-elevated)] ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={`${name} artwork`}
      className={`relative overflow-hidden flex items-center justify-center select-none ${className}`}
      style={{
        background: `linear-gradient(135deg, ${c2} 0%, #111622 100%)`,
      }}
    >
      <svg
        viewBox="0 0 120 120"
        className="absolute inset-0 w-full h-full opacity-25"
        aria-hidden="true"
      >
        <circle cx={20 + (universeId % 60)} cy={25} r="36" fill={c1} />
        <rect x="64" y="62" width="44" height="44" rx="8" fill={c1} opacity="0.5" />
      </svg>
      <span
        className="relative font-display font-bold tracking-tight text-white/95"
        style={{ fontSize: variant === 'banner' ? '1.35rem' : '0.8rem' }}
      >
        {initials || 'MT'}
      </span>
    </div>
  );
};
