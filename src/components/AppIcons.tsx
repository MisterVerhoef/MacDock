import React from 'react';
import type { AppIconId } from '../core/types';

interface AppIconProps {
  iconId: AppIconId;
  size?: number;
  className?: string;
}

/**
 * Custom macOS-inspired squircle icons tailored for Windows 11 apps.
 * Uses clean gradients, crisp vector geometry, and zero external image dependencies.
 */
export const AppIcon: React.FC<AppIconProps> = ({ iconId, size = 48, className = '' }) => {
  const uid = `ic-${iconId}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 drop-shadow-[0_4px_8px_rgba(0,0,0,0.28)] ${className}`}
      aria-hidden="true"
    >
      {iconId === 'explorer' && (
        <>
          <defs>
            <linearGradient id={`${uid}-bg`} x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
              <stop stopColor="#38BDF8" />
              <stop offset="1" stopColor="#0284C7" />
            </linearGradient>
            <linearGradient id={`${uid}-fold`} x1="16" y1="22" x2="48" y2="48" gradientUnits="userSpaceOnUse">
              <stop stopColor="#FDE68A" />
              <stop offset="1" stopColor="#F59E0B" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="14" fill={`url(#${uid}-bg)`} />
          <path d="M14 22C14 19.8 15.8 18 18 18H27L31 22H46C48.2 22 50 23.8 50 26V44C50 46.2 48.2 48 46 48H18C15.8 48 14 46.2 14 44V22Z" fill={`url(#${uid}-fold)`} />
          <rect x="14" y="27" width="36" height="21" rx="4" fill="#FEF3C7" fillOpacity="0.28" />
          <rect x="24" y="42" width="16" height="3" rx="1.5" fill="#1E293B" fillOpacity="0.4" />
        </>
      )}

      {iconId === 'edge' && (
        <>
          <defs>
            <linearGradient id={`${uid}-bg`} x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
              <stop stopColor="#F8FAFC" />
              <stop offset="1" stopColor="#E2E8F0" />
            </linearGradient>
            <linearGradient id={`${uid}-wave`} x1="14" y1="14" x2="50" y2="50" gradientUnits="userSpaceOnUse">
              <stop stopColor="#0EA5E9" />
              <stop offset="0.55" stopColor="#0284C7" />
              <stop offset="1" stopColor="#10B981" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="14" fill={`url(#${uid}-bg)`} />
          <circle cx="32" cy="32" r="19" fill={`url(#${uid}-wave)`} />
          <path d="M22 33C22 27.5 26.5 23 32 23C37.5 23 41 26.5 41 31H29C29.5 34.5 32.5 37 36.5 37C39 37 41.2 36.2 43 34.8C41.5 41.8 36 46 29.5 46C22.5 46 18 40.2 18 33.5C18 32.5 18.2 31.2 18.5 30.2C19.5 32.2 20.8 33 22 33Z" fill="#F8FAFC" />
        </>
      )}

      {iconId === 'vscode' && (
        <>
          <defs>
            <linearGradient id={`${uid}-bg`} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
              <stop stopColor="#1E293B" />
              <stop offset="1" stopColor="#0F172A" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="14" fill={`url(#${uid}-bg)`} />
          <path d="M44 15L22 35.5L15 30L12 32.5L19.5 39L12 45.5L15 48L22 42.5L44 49L51 45.5V18.5L44 15Z" fill="#0EA5E9" />
          <path d="M44 15V49L51 45.5V18.5L44 15Z" fill="#38BDF8" />
          <path d="M44 23L29 32L44 41V23Z" fill="#0F172A" />
        </>
      )}

      {iconId === 'terminal' && (
        <>
          <defs>
            <linearGradient id={`${uid}-bg`} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
              <stop stopColor="#334155" />
              <stop offset="1" stopColor="#0F172A" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="14" fill={`url(#${uid}-bg)`} />
          <rect x="9" y="10" width="46" height="44" rx="9" fill="#020617" />
          <path d="M19 25L27 32L19 39" stroke="#38BDF8" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          <line x1="31" y1="39" x2="44" y2="39" stroke="#E2E8F0" strokeWidth="3.5" strokeLinecap="round" />
        </>
      )}

      {iconId === 'notes' && (
        <>
          <rect x="4" y="4" width="56" height="56" rx="14" fill="#FFFBEB" />
          <path d="M4 18C4 10.3 10.3 4 18 4H46C53.7 4 60 10.3 60 18V20H4V18Z" fill="#F59E0B" />
          <line x1="14" y1="29" x2="50" y2="29" stroke="#CBD5E1" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="14" y1="38" x2="44" y2="38" stroke="#CBD5E1" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="14" y1="47" x2="36" y2="47" stroke="#CBD5E1" strokeWidth="2.5" strokeLinecap="round" />
        </>
      )}

      {iconId === 'calculator' && (
        <>
          <rect x="4" y="4" width="56" height="56" rx="14" fill="#1E293B" />
          <rect x="13" y="12" width="38" height="12" rx="4" fill="#0F172A" />
          <circle cx="19" cy="33" r="4.2" fill="#475569" />
          <circle cx="32" cy="33" r="4.2" fill="#475569" />
          <circle cx="45" cy="33" r="4.2" fill="#F97316" />
          <circle cx="19" cy="45" r="4.2" fill="#475569" />
          <circle cx="32" cy="45" r="4.2" fill="#475569" />
          <circle cx="45" cy="45" r="4.2" fill="#F97316" />
        </>
      )}

      {iconId === 'spotify' && (
        <>
          <defs>
            <linearGradient id={`${uid}-bg`} x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
              <stop stopColor="#22C55E" />
              <stop offset="1" stopColor="#15803D" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="14" fill={`url(#${uid}-bg)`} />
          <path d="M18 25C27 22.2 38 23.2 46 27.5" stroke="#052E16" strokeWidth="4" strokeLinecap="round" />
          <path d="M20 34C27.5 31.8 36.5 32.6 43 36.2" stroke="#052E16" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M22.5 42.5C28.5 41 35 41.6 40 44.3" stroke="#052E16" strokeWidth="3" strokeLinecap="round" />
        </>
      )}

      {iconId === 'outlook' && (
        <>
          <defs>
            <linearGradient id={`${uid}-bg`} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
              <stop stopColor="#2563EB" />
              <stop offset="1" stopColor="#1D4ED8" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="14" fill={`url(#${uid}-bg)`} />
          <rect x="13" y="20" width="38" height="25" rx="4" fill="#EFF6FF" />
          <path d="M15 22L32 34L49 22" stroke="#2563EB" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}

      {iconId === 'discord' && (
        <>
          <defs>
            <linearGradient id={`${uid}-bg`} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
              <stop stopColor="#6366F1" />
              <stop offset="1" stopColor="#4338CA" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="14" fill={`url(#${uid}-bg)`} />
          <path d="M21 22C24.5 20.5 28 20 32 20C36 20 39.5 20.5 43 22L47 39C44 41.5 40 43 36 43L34 40C35.5 39.5 37 39 38.5 38C34.5 39.5 29.5 39.5 25.5 38C27 39 28.5 39.5 30 40L28 43C24 43 20 41.5 17 39L21 22Z" fill="#EEF2FF" />
          <circle cx="26.5" cy="31.5" r="3" fill="#4338CA" />
          <circle cx="37.5" cy="31.5" r="3" fill="#4338CA" />
        </>
      )}

      {iconId === 'blender' && (
        <>
          <rect x="4" y="4" width="56" height="56" rx="14" fill="#FFF7ED" />
          <circle cx="34" cy="34" r="13" stroke="#EA580C" strokeWidth="5.5" />
          <circle cx="34" cy="34" r="5" fill="#0284C7" />
          <path d="M25 26L15 22M22 33L14 38M29 22L24 15" stroke="#EA580C" strokeWidth="4.5" strokeLinecap="round" />
        </>
      )}

      {iconId === 'figma' && (
        <>
          <rect x="4" y="4" width="56" height="56" rx="14" fill="#18181B" />
          <rect x="20" y="13" width="12" height="12" rx="6" fill="#F24E1E" />
          <rect x="32" y="13" width="12" height="12" rx="6" fill="#FF7262" />
          <rect x="20" y="25" width="12" height="12" rx="6" fill="#A259FF" />
          <circle cx="38" cy="31" r="6" fill="#1ABCFE" />
          <path d="M20 43C20 39.7 22.7 37 26 37H32V43C32 46.3 29.3 49 26 49C22.7 49 20 46.3 20 43Z" fill="#0ACF83" />
        </>
      )}

      {iconId === 'steam' && (
        <>
          <defs>
            <linearGradient id={`${uid}-bg`} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
              <stop stopColor="#1E3A8A" />
              <stop offset="1" stopColor="#0F172A" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="14" fill={`url(#${uid}-bg)`} />
          <circle cx="39" cy="24" r="8" stroke="#E2E8F0" strokeWidth="3.5" />
          <circle cx="24" cy="40" r="6" stroke="#E2E8F0" strokeWidth="3.5" />
          <line x1="28.5" y1="35.5" x2="34" y2="29" stroke="#E2E8F0" strokeWidth="4.5" strokeLinecap="round" />
        </>
      )}

      {iconId === 'slack' && (
        <>
          <rect x="4" y="4" width="56" height="56" rx="14" fill="#FFFFFF" />
          <rect x="16" y="26" width="14" height="5.5" rx="2.75" fill="#36C5F0" />
          <rect x="26" y="16" width="5.5" height="14" rx="2.75" fill="#2EB67D" />
          <rect x="34" y="32.5" width="14" height="5.5" rx="2.75" fill="#ECB22E" />
          <rect x="32.5" y="34" width="5.5" height="14" rx="2.75" fill="#E01E5A" />
        </>
      )}

      {iconId === 'photoshop' && (
        <>
          <rect x="4" y="4" width="56" height="56" rx="14" fill="#001E36" />
          <rect x="8" y="8" width="48" height="48" rx="10" stroke="#31A8FF" strokeWidth="2.5" />
          <text x="16" y="41" fill="#31A8FF" fontSize="24" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">Ps</text>
        </>
      )}

      {iconId === 'settings' && (
        <>
          <defs>
            <linearGradient id={`${uid}-bg`} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
              <stop stopColor="#94A3B8" />
              <stop offset="1" stopColor="#475569" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="14" fill={`url(#${uid}-bg)`} />
          <circle cx="32" cy="32" r="14" stroke="#F8FAFC" strokeWidth="4" strokeDasharray="5 3.8" />
          <circle cx="32" cy="32" r="6" fill="#1E293B" stroke="#F8FAFC" strokeWidth="2.5" />
        </>
      )}

      {iconId === 'winui' && (
        <>
          <defs>
            <linearGradient id={`${uid}-bg`} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
              <stop stopColor="#0284C7" />
              <stop offset="1" stopColor="#1E40AF" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="14" fill={`url(#${uid}-bg)`} />
          <rect x="14" y="14" width="16" height="16" rx="3" fill="#F8FAFC" />
          <rect x="34" y="14" width="16" height="16" rx="3" fill="#BAE6FD" />
          <rect x="14" y="34" width="16" height="16" rx="3" fill="#BAE6FD" />
          <rect x="34" y="34" width="16" height="16" rx="3" fill="#38BDF8" />
        </>
      )}

      {iconId === 'trash' && (
        <>
          <defs>
            <linearGradient id={`${uid}-bg`} x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
              <stop stopColor="#E2E8F0" />
              <stop offset="1" stopColor="#94A3B8" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="14" fill={`url(#${uid}-bg)`} />
          <path d="M21 22H43L40.5 47C40.3 48.7 38.9 50 37.2 50H26.8C25.1 50 23.7 48.7 23.5 47L21 22Z" fill="#475569" />
          <rect x="18" y="17" width="28" height="4" rx="2" fill="#334155" />
          <rect x="27" y="13" width="10" height="3" rx="1.5" fill="#334155" />
          <line x1="27" y1="27" x2="28" y2="44" stroke="#CBD5E1" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="32" y1="27" x2="32" y2="44" stroke="#CBD5E1" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="37" y1="27" x2="36" y2="44" stroke="#CBD5E1" strokeWidth="2.2" strokeLinecap="round" />
        </>
      )}

      {iconId === 'generic-exe' && (
        <>
          <rect x="4" y="4" width="56" height="56" rx="14" fill="#334155" />
          <rect x="14" y="16" width="36" height="32" rx="5" fill="#0F172A" stroke="#94A3B8" strokeWidth="2" />
          <rect x="14" y="16" width="36" height="8" rx="4" fill="#38BDF8" />
          <text x="20" y="40" fill="#E2E8F0" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">EXE</text>
        </>
      )}

      {iconId === 'generic-lnk' && (
        <>
          <rect x="4" y="4" width="56" height="56" rx="14" fill="#1E3A8A" />
          <rect x="14" y="16" width="36" height="32" rx="5" fill="#0F172A" stroke="#60A5FA" strokeWidth="2" />
          <path d="M23 39L39 23M39 23H28M39 23V34" stroke="#93C5FD" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}

      {iconId === 'folder' && (
        <>
          <rect x="4" y="4" width="56" height="56" rx="14" fill="#1E293B" />
          <path d="M14 22C14 19.8 15.8 18 18 18H27L31 22H46C48.2 22 50 23.8 50 26V44C50 46.2 48.2 48 46 48H18C15.8 48 14 46.2 14 44V22Z" fill="#FBBF24" />
        </>
      )}

      {iconId === 'document' && (
        <>
          <rect x="4" y="4" width="56" height="56" rx="14" fill="#334155" />
          <path d="M20 14H36L46 24V50H20V14Z" fill="#F8FAFC" />
          <path d="M36 14V24H46" fill="#CBD5E1" />
          <line x1="25" y1="32" x2="41" y2="32" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="25" y1="40" x2="37" y2="40" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
};
