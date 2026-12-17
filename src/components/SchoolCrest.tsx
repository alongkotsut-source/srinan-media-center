import { useEffect, useState } from 'react';
import { isSafeImageUrl } from '../utils/workflow';

interface SchoolCrestProps {
  className?: string;
  logoUrl?: string;
}

export function SchoolCrest({ className = 'w-10 h-10', logoUrl }: SchoolCrestProps) {
  const safeUrl = logoUrl && isSafeImageUrl(logoUrl) ? logoUrl.trim() : '';
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [safeUrl]);

  if (safeUrl && !failed) {
    return (
      <img
        src={safeUrl}
        alt="โลโก้โรงเรียนสตรีศรีน่าน"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${className} rounded-xl object-contain bg-white p-0.5`}
      />
    );
  }

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="64" height="64" rx="12" fill="#0F294A" />
      <rect x="3" y="3" width="58" height="58" rx="9" stroke="#60A5FA" strokeOpacity="0.45" strokeWidth="1.5" />
      {/* Stylized educational shield + media aperture */}
      <path
        d="M32 11L49 18.5V31.5C49 42.2 41.8 50.4 32 54C22.2 50.4 15 42.2 15 31.5V18.5L32 11Z"
        fill="#163A66"
        stroke="#93C5FD"
        strokeWidth="1.8"
      />
      <circle cx="32" cy="31" r="8.5" stroke="#FFFFFF" strokeWidth="2" />
      <polygon points="30,27 37,31 30,35" fill="#60A5FA" />
      <path d="M23 44.5H41" stroke="#93C5FD" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
