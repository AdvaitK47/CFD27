import type React from 'react';

export type TeamLogoSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';
export type TeamLogoTone = 'dark' | 'light';

export interface TeamLogoProps {
  shortCode: string;
  teamName?: string;
  primaryColor?: string;
  secondaryColor?: string;
  size?: TeamLogoSize;
  tone?: TeamLogoTone;
  className?: string;
}

export const TeamLogo: React.FC<TeamLogoProps>;
