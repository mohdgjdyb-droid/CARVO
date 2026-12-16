import { useState } from 'react';

export function CarvoLogo({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg className={`${className} shrink-0`} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect width="64" height="64" rx="14" className="fill-deep-navy dark:fill-light-primary" />
      <path
        d="M44.5 22.5C41.2 18.8 36.4 16.5 31 16.5C21.3 16.5 13.5 24.3 13.5 34C13.5 43.7 21.3 51.5 31 51.5C36.8 51.5 42 48.7 45.2 44.3L39.6 40.3C37.6 43 34.5 44.7 31 44.7C25.1 44.7 20.3 39.9 20.3 34C20.3 28.1 25.1 23.3 31 23.3C34.3 23.3 37.3 24.8 39.2 27.2L44.5 22.5Z"
        fill="#FFFFFF"
      />
      <path
        d="M18 33.5C22.5 30.2 28.5 28.5 35.5 29.2C39.8 29.6 43.5 31.2 46.5 33.5C43.2 32.8 39.5 32.5 35.2 32.5C28.8 32.5 23.2 33.8 18 35.5V33.5Z"
        fill="#FFFFFF"
      />
      <path
        d="M35.5 38.5L39.2 42.2L47.5 33.8"
        stroke="#16A34A"
        strokeWidth="3.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface SafeImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackIcon?: string;
  fallbackLabel?: string;
}

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackIcon = 'directions_car',
  fallbackLabel,
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`${className} bg-light-surface-container dark:bg-dark-surface-container flex flex-col items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant p-2 text-center`}
      >
        <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
          {fallbackIcon}
        </span>
        {fallbackLabel && (
          <span className="text-[11px] font-medium mt-1 truncate max-w-full">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
