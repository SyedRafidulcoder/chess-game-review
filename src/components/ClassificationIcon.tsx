import React from 'react';
import { CLASSIFICATION_META, type Classification } from '../types/chess';

interface Props {
  classification: Classification;
  size?: number;
  className?: string;
  withShadow?: boolean;
}

export const ClassificationIcon: React.FC<Props> = ({
  classification,
  size = 20,
  className = '',
  withShadow = false,
}) => {
  const meta = CLASSIFICATION_META[classification];
  const shadowStyle = withShadow ? 'drop-shadow(0 2px 4px rgba(0,0,0,0.55))' : undefined;

  const renderInner = () => {
    switch (classification) {
      case 'brilliant':
        return (
          <text
            x="16"
            y="21.5"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="16"
            fontWeight="900"
            fontFamily="Inter, sans-serif"
            letterSpacing="-1"
          >
            !!
          </text>
        );
      case 'tricky':
        return (
          <text x="16" y="21.5" textAnchor="middle" fill="#ffffff" fontSize="15.5" fontWeight="900" fontFamily="Inter, sans-serif" letterSpacing="-0.8">
            !?
          </text>
        );
      case 'great':
        return (
          <text
            x="16"
            y="22.5"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="19"
            fontWeight="900"
            fontFamily="Inter, sans-serif"
          >
            !
          </text>
        );
      case 'best':
        return (
          <path
            d="M16 6.5l2.85 5.77 6.37.93-4.61 4.49 1.09 6.34L16 21.03l-5.7 3 1.09-6.34-4.61-4.49 6.37-.93L16 6.5z"
            fill="#ffffff"
          />
        );
      case 'excellent':
        return (
          <path
            d="M9.5 16.5l4.2 4.2 8.8-9.2"
            fill="none"
            stroke="#ffffff"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        );
      case 'good':
        return (
          <path
            d="M10.5 16.5l3.5 3.5 7.5-8"
            fill="none"
            stroke="#ffffff"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        );
      case 'book':
        return (
          <g fill="none" stroke="#ffffff" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
            <path d="M8.5 10.5c2.5-1.2 5.2-.8 7.5 1v11c-2.3-1.6-5-2-7.5-1v-11z" fill="#ffffff" fillOpacity="0.2" />
            <path d="M23.5 10.5c-2.5-1.2-5.2-.8-7.5 1v11c2.3-1.6 5-2 7.5-1v-11z" fill="#ffffff" fillOpacity="0.2" />
          </g>
        );
      case 'inaccuracy':
        return (
          <text
            x="16"
            y="21.5"
            textAnchor="middle"
            fill="#2b2100"
            fontSize="15.5"
            fontWeight="900"
            fontFamily="Inter, sans-serif"
            letterSpacing="-0.8"
          >
            ?!
          </text>
        );
      case 'mistake':
        return (
          <text
            x="16"
            y="22.5"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="19"
            fontWeight="900"
            fontFamily="Inter, sans-serif"
          >
            ?
          </text>
        );
      case 'miss':
        return <path d="M11 11l10 10M21 11L11 21" stroke="#ffffff" strokeWidth="3.6" strokeLinecap="round" />;
      case 'blunder':
        return (
          <text
            x="16"
            y="21.5"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="15.5"
            fontWeight="900"
            fontFamily="Inter, sans-serif"
            letterSpacing="-1"
          >
            ??
          </text>
        );
    }
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      className={className}
      style={shadowStyle ? { filter: shadowStyle } : undefined}
      role="img"
      aria-label={meta.label}
    >
      <circle cx="16" cy="16" r="15" fill={meta.color} stroke="rgba(0,0,0,0.22)" strokeWidth="1.2" />
      {renderInner()}
    </svg>
  );
};
